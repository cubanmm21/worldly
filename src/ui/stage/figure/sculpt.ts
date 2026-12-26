/**
 * Sculpting: builds a figure as one mesh with one texture. Shapes are smooth
 * surfaces hung on bones; each wears a patch of pixel art. At the end all
 * patches are packed into one picture, so a whole figure, armour and all, is
 * drawn in a single call. If any patch has relief or shine of its own, a second
 * picture of the same size holds that (see `Relief` in relief.ts).
 *
 * Depends on: three.js, pixels.ts, relief.ts, skeleton.ts, paint.ts, and
 * content/model.ts.
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Uint16BufferAttribute,
  Vector3,
  type DataTexture,
} from 'three';
import { Painting } from '../pixels';
import type { ModelShape } from '../../../content/model';
import { finishNow, type Work } from '../work';
import type { Dab, Painter } from './paint';
import { paintRelief } from './relief';
import type { BoneName, Rig } from './skeleton';
import { boneIndex } from './skeleton';

/** A point in space, in metres. */
export type Point = readonly [number, number, number];
/** Which bones move a point, and how strongly. At most four count. */
export type Weights = readonly (readonly [BoneName, number])[];
/** Decides which bones move a point. Points are in the space being sculpted in. */
export type Hang = BoneName | ((point: Point, u: number, v: number) => Weights);

/** How a patch takes the light. */
export interface Finish {
  /** 0 for cloth and skin, 1 for polished metal. */
  readonly metal?: number;
  /** 0 for none, 1 for something that gives light, such as a flame. */
  readonly glow?: number;
}

/** A piece of the picture, painted for one or more shapes. */
export interface Patch {
  readonly width: number;
  readonly height: number;
  readonly painter: Painter;
  readonly finish: Finish;
}

/** A ring of a round shape: its height, half width, and half depth. */
export interface Ring {
  readonly y: number;
  readonly x: number;
  readonly z: number;
  /** Half depth behind, if it differs from the front. */
  readonly back?: number;
  /** Where its middle is. */
  readonly cx?: number;
  readonly cz?: number;
  /** 2 is an ellipse; higher is squarer. */
  readonly square?: number;
}

/** A layer that lies close around a part of the body, such as a sleeve around an arm. */
export interface Layer {
  /** The part of the body. */
  readonly around: string;
  /** How far it stands off the skin at a height of the space it is sculpted in, in metres. */
  readonly thick: (y: number) => number;
}

/** What a point of a layer keeps, to find out later whether something covers it. */
interface Laid {
  readonly around: string;
  readonly y: number;
  readonly thick: number;
}

/** How far inside its ends a layer hides what is under it, in metres: one can look into an opening a little. */
const PEEK = 0.02;

/** Settings shared by all shapes. */
export interface ShapeOptions {
  readonly hang: Hang;
  readonly patch: Patch;
  /** Gives every face its own flat shading, for blades and plates. */
  readonly flat?: boolean;
  /** Where each row sits in the picture, 0 to 1, if rows are not evenly spaced. */
  readonly rise?: (v: number) => number;
  /** The same for columns, to give more of the picture to some of them. */
  readonly across?: (u: number) => number;
  /** Leaves out faces that lie wholly where this is true, because something always hides them. */
  readonly hidden?: (point: Point) => boolean;
  /** Marks a close layer around a part of the body, so that what is worn over it can `cover` it. */
  readonly layer?: Layer;
  /** Moves points after the shape is made. */
  readonly warp?: (point: Point, u: number, v: number) => Point;
}

/** Pixels per metre on the body, on the face, and on things held. */
export const PIXELS = { body: 46, head: 208, held: 60 } as const;

/** Makes a patch from a size in pixels. */
export function patch(width: number, height: number, painter: Painter, finish: Finish = {}): Patch {
  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
    painter,
    finish,
  };
}

/** A finished shape, with everything needed to draw it. */
export interface Sculpted {
  readonly geometry: BufferGeometry;
  readonly texture: DataTexture;
  /** Relief and shine for each pixel, if any patch has them. */
  readonly relief: DataTexture | null;
}

/** Collects shapes and turns them into one mesh with one texture. */
export class Sculpt {
  readonly #rig: Rig;
  #space = new Matrix4();
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #uvs: number[] = [];
  readonly #patchOf: Patch[] = [];
  readonly #bones: number[] = [];
  readonly #weights: number[] = [];
  #index: number[] = [];
  /** For points of layers, by their place in the list of points. */
  readonly #laid = new Map<number, Laid>();

  readonly #share: number;

  /** `share` below 1 makes every shape from fewer points, for figures seen from far away. */
  constructor(rig: Rig, share = 1) {
    this.#rig = rig;
    this.#share = share;
  }

  /** How many triangles have been made. */
  get triangles(): number {
    return this.#index.length / 3;
  }

  /** The names of all bones that move any point. */
  get bones(): ReadonlySet<BoneName> {
    const used = new Set(this.#bones.filter((_, i) => (this.#weights[i] ?? 0) > 0));
    return new Set([...used].map((i) => this.#rig.list[i]?.name ?? ''));
  }

  /**
   * Takes away the faces of layers already made around a part of the body,
   * between two heights, where a new layer lies over them. Nobody can see
   * them, and a well-dressed person has a great many.
   */
  cover({ around, thick }: Layer, low: number, high: number): void {
    const under = new Set<number>();
    for (const [i, laid] of this.#laid) {
      const inside = laid.y > low + PEEK && laid.y < high - PEEK;
      if (laid.around === around && inside && laid.thick < thick(laid.y)) under.add(i);
    }
    if (under.size === 0) return;
    const kept: number[] = [];
    for (let i = 0; i < this.#index.length; i += 3) {
      const [a, b, c] = [this.#index[i], this.#index[i + 1], this.#index[i + 2]] as Point;
      if (!(under.has(a) && under.has(b) && under.has(c))) kept.push(a, b, c);
    }
    this.#index = kept;
  }

  /** Sculpts inside another space, such as an arm's. Spaces can be nested. */
  within(space: Matrix4, work: () => void): void {
    const outer = this.#space;
    this.#space = outer.clone().multiply(space);
    work();
    this.#space = outer;
  }

  /**
   * A surface made of a grid of points. `at` gives the point for `u` (across)
   * and `v` (up), both 0 to 1. `closed` joins the left edge to the right one.
   */
  surface(
    fullColumns: number,
    fullRows: number,
    at: (u: number, v: number) => Point,
    options: ShapeOptions & { readonly closed?: boolean },
  ): void {
    const fewer = (full: number, least: number): number =>
      Math.min(full, Math.max(least, Math.round(full * this.#share)));
    const columns = fewer(fullColumns, options.closed ? 5 : 2);
    const rows = fewer(fullRows, 2);
    const { hang, patch: worn, flat = false, warp, closed = false, rise, across } = options;
    const { hidden, layer } = options;
    const wide = columns + 1;
    const local: Point[] = [];
    const placed: Vector3[] = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= columns; c++) {
        const u = c / columns;
        const v = r / rows;
        // The seam must meet exactly, so the last column reuses the first.
        const raw = at(closed && c === columns ? 0 : u, v);
        const point = warp ? warp(raw, u, v) : raw;
        local.push(point);
        placed.push(new Vector3(...point).applyMatrix4(this.#space));
      }
    }
    const spot = (i: number): Vector3 => placed[i] as Vector3;

    // Face directions, summed at every point.
    const sums = placed.map(() => new Vector3());
    const middle = new Vector3();
    const quads: (readonly [number, number, number, number])[] = [];
    let outward = 0;
    const a = new Vector3();
    const b = new Vector3();
    for (let r = 0; r < rows; r++) {
      middle.set(0, 0, 0);
      for (let c = 0; c < columns; c++) {
        middle.add(spot(r * wide + c)).add(spot((r + 1) * wide + c));
      }
      middle.divideScalar(columns * 2);
      for (let c = 0; c < columns; c++) {
        const i = r * wide + c;
        const quad = [i, i + 1, i + wide + 1, i + wide] as const;
        quads.push(quad);
        a.subVectors(spot(quad[2]), spot(quad[0]));
        b.subVectors(spot(quad[3]), spot(quad[1]));
        const face = a.cross(b);
        outward += face.dot(b.copy(spot(i)).sub(middle));
        for (const corner of quad) sums[corner]?.add(face);
      }
    }
    const turn = outward < 0 ? -1 : 1;
    const sum = (i: number): Vector3 => sums[i] as Vector3;
    for (let r = 0; r <= rows; r++) {
      const first = r * wide;
      if (closed) {
        sum(first).add(sum(first + columns));
        sum(first + columns).copy(sum(first));
      }
      // Where a whole row meets in one point, the point faces their average.
      if (spot(first).distanceToSquared(spot(first + (columns >> 1))) < 1e-9) {
        const all = new Vector3();
        for (let c = 0; c <= columns; c++) all.add(sum(first + c));
        for (let c = 0; c <= columns; c++) sum(first + c).copy(all);
      }
    }
    for (const normal of sums) normal.multiplyScalar(turn).normalize();

    const add = (i: number, normal: Vector3): number => {
      const c = i % wide;
      const r = Math.floor(i / wide);
      const u = c / columns;
      const v = r / rows;
      const p = spot(i);
      this.#positions.push(p.x, p.y, p.z);
      this.#normals.push(normal.x, normal.y, normal.z);
      this.#uvs.push(across ? across(u) : u, rise ? rise(v) : v);
      this.#patchOf.push(worn);
      const own = local[i] as Point;
      this.#hang(hang, own, u, v);
      if (layer) {
        const laid = { around: layer.around, y: own[1], thick: layer.thick(own[1]) };
        this.#laid.set(this.#patchOf.length - 1, laid);
      }
      return this.#patchOf.length - 1;
    };
    const triangle = (i: number, j: number, k: number, from: readonly number[]): void => {
      const [pi, pj, pk] = [
        spot(from[i] as number),
        spot(from[j] as number),
        spot(from[k] as number),
      ];
      if (hidden && [i, j, k].every((c) => hidden(local[from[c] as number] as Point))) return;
      // Leave out triangles squeezed flat where rows meet in a point.
      if (a.subVectors(pj, pi).cross(b.subVectors(pk, pi)).lengthSq() < 1e-14) return;
      if (turn > 0)
        this.#index.push(corners[i] as number, corners[j] as number, corners[k] as number);
      else this.#index.push(corners[i] as number, corners[k] as number, corners[j] as number);
    };
    let corners: number[] = [];
    if (flat) {
      for (const quad of quads) {
        const normal = new Vector3()
          .subVectors(spot(quad[2]), spot(quad[0]))
          .cross(new Vector3().subVectors(spot(quad[3]), spot(quad[1])))
          .multiplyScalar(turn)
          .normalize();
        corners = quad.map((i) => add(i, normal));
        triangle(0, 1, 2, quad);
        triangle(0, 2, 3, quad);
      }
    } else {
      const start = this.#patchOf.length;
      for (let i = 0; i < placed.length; i++) add(i, sum(i));
      for (const quad of quads) {
        corners = quad.map((i) => start + i);
        triangle(0, 1, 2, quad);
        triangle(0, 2, 3, quad);
      }
    }
  }

  /** A shape made elsewhere, hung on bones and wearing a patch like any other. */
  model(shape: ModelShape, options: Pick<ShapeOptions, 'hang' | 'patch'>): void {
    const first = this.#patchOf.length;
    const turn = new Matrix3().getNormalMatrix(this.#space);
    const [spot, facing] = [new Vector3(), new Vector3()];
    const { points, normals, places, faces } = shape;
    for (let i = 0; i * 3 < points.length; i++) {
      const point: Point = [points[i * 3] ?? 0, points[i * 3 + 1] ?? 0, points[i * 3 + 2] ?? 0];
      spot.set(...point).applyMatrix4(this.#space);
      facing
        .fromArray(normals, i * 3)
        .applyMatrix3(turn)
        .normalize();
      const [u, v] = [(places[i * 2] ?? 0) / 65535, (places[i * 2 + 1] ?? 0) / 65535];
      this.#positions.push(spot.x, spot.y, spot.z);
      this.#normals.push(facing.x, facing.y, facing.z);
      this.#uvs.push(u, v);
      this.#patchOf.push(options.patch);
      this.#hang(options.hang, point, u, v);
    }
    for (const corner of faces) this.#index.push(first + corner);
  }

  /** Whether this is the coarser version, for figures seen from far away. */
  get far(): boolean {
    return this.#share < 1;
  }

  /** Records which bones move the point just added. */
  #hang(hang: Hang, point: Point, u: number, v: number): void {
    const wanted: Weights = typeof hang === 'string' ? [[hang, 1]] : hang(point, u, v);
    const strongest = [...wanted].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, weight]) => sum + weight, 0) || 1;
    for (let i = 0; i < 4; i++) {
      const entry = strongest[i];
      this.#bones.push(entry ? boneIndex(this.#rig, entry[0]) : 0);
      this.#weights.push(entry ? entry[1] / total : 0);
    }
  }

  /**
   * A round shape through a list of rings, from the bottom up. `u` runs
   * around it from the back (0) over +X... to the front (0.5). `gap` leaves
   * the front open by an angle to each side, for hoods and coats.
   */
  loft(
    rings: readonly Ring[],
    options: ShapeOptions & {
      readonly around?: number;
      /** Rows between each pair of rings; more is smoother. */
      readonly steps?: number;
      readonly gap?: (v: number) => number;
      /** Spaces the picture by height instead of along the surface, for faces. */
      readonly upright?: boolean;
    },
  ): void {
    const { around = 14, steps = 1, gap } = options;
    const rows = (rings.length - 1) * steps;
    const heights = spread(rings, options.upright ?? false);
    this.surface(
      around,
      rows,
      (u, v) => {
        const ring = ringAt(rings, v * (rings.length - 1));
        // With a gap, `u` runs from one side of the opening round the back to the other.
        const open = gap?.(v);
        const angle =
          open === undefined ? (u - 0.5) * Math.PI * 2 : Math.PI + (u - 0.5) * 2 * (Math.PI - open);
        return ringPoint(ring, angle);
      },
      {
        ...options,
        closed: gap === undefined,
        rise: (v) => {
          const place = v * (heights.length - 1);
          const i = Math.min(heights.length - 2, Math.floor(place));
          const from = heights[i] ?? 0;
          return from + ((heights[i + 1] ?? 1) - from) * (place - i);
        },
      },
    );
  }

  /**
   * A tube along a path. `half` gives its half width and half thickness at
   * `v`, from the start of the path (0) to its end (1).
   */
  tube(
    path: readonly Point[],
    half: (v: number) => readonly [number, number],
    options: ShapeOptions & {
      readonly around?: number;
      readonly rows?: number;
      /** Roughly the direction of its width; for straps, by the place on the path. */
      readonly side?: Point | ((at: Vector3, forward: Vector3) => Vector3);
      readonly square?: number;
      readonly capped?: boolean;
      /** Leaves its start open, for tubes that begin inside something else. */
      readonly buried?: boolean;
    },
  ): void {
    const {
      around = 6,
      rows = path.length - 1,
      side = [1, 0, 0],
      square = 2,
      capped = true,
      buried = false,
    } = options;
    const frames = Array.from({ length: rows + 1 }, (_, r) => {
      const v = r / rows;
      const p = along(path, v);
      const forward = along(path, Math.min(1, v + 0.02))
        .sub(along(path, Math.max(0, v - 0.02)))
        .normalize();
      const wide = typeof side === 'function' ? side(p, forward) : new Vector3(...side);
      const x = wide.clone().addScaledVector(forward, -wide.dot(forward)).normalize();
      return { p, x, z: new Vector3().crossVectors(x, forward), v };
    });
    // Two extra rows, squeezed to a point, close the ends.
    const first = frames[0];
    const last = frames[frames.length - 1];
    const all = capped && first && last ? [first, ...frames, last] : frames;
    this.surface(
      around,
      all.length - 1,
      (u, v) => {
        const r = Math.round(v * (all.length - 1));
        const frame = all[r] ?? all[0];
        if (!frame) return [0, 0, 0];
        const shut = capped && ((r === 0 && !buried) || r === all.length - 1);
        const [w, t] = shut ? [0, 0] : half(frame.v);
        const angle = (u - 0.5) * Math.PI * 2;
        const [dx, dz] = squircle(angle, square);
        const { p, x, z } = frame;
        return [
          p.x + x.x * dx * w + z.x * dz * t,
          p.y + x.y * dx * w + z.y * dz * t,
          p.z + x.z * dx * w + z.z * dz * t,
        ];
      },
      { ...options, closed: true },
    );
  }

  /** A ball, stretched along each direction. */
  ball(
    centre: Point,
    half: Point,
    options: ShapeOptions & { readonly around?: number; readonly rows?: number },
  ): void {
    const { around = 8, rows = 5 } = options;
    this.surface(
      around,
      rows,
      (u, v) => {
        const angle = (u - 0.5) * Math.PI * 2;
        const lift = (v - 0.5) * Math.PI;
        return [
          centre[0] + Math.sin(angle) * Math.cos(lift) * half[0],
          centre[1] + Math.sin(lift) * half[1],
          centre[2] + Math.cos(angle) * Math.cos(lift) * half[2],
        ];
      },
      { ...options, closed: true },
    );
  }

  /** A block with sharp edges, from its middle and half sizes. */
  block(centre: Point, half: Point, options: ShapeOptions): void {
    const [cx, cy, cz] = centre;
    const [hx, hy, hz] = half;
    this.surface(
      4,
      3,
      (u, v) => {
        const angle = (u + 0.125) * Math.PI * 2;
        const x = Math.sign(Math.round(Math.sin(angle) * 2));
        const z = Math.sign(Math.round(Math.cos(angle) * 2));
        const cap = v === 0 || v === 1 ? 0 : 1;
        return [cx + x * hx * cap, cy + (v < 0.5 ? -hy : hy), cz + z * hz * cap];
      },
      { ...options, closed: true, flat: true },
    );
  }

  /** Joins everything into one geometry and paints its texture. */
  finish(): Sculpted {
    return finishNow(this.finishSlowly());
  }

  /** The same as `finish`, but bit by bit. */
  *finishSlowly(): Work<Sculpted> {
    const packed = packPatches([...new Set(this.#patchOf)]);
    const geometry = this.#toGeometry(packed);
    yield;
    const painting = yield* paintPatches(packed);
    const relief = yield* paintRelief(packed, GUTTER);
    return { geometry, texture: painting.toTexture(), relief };
  }

  /**
   * Only the shape, for a coarser version of a figure. It fits the texture of
   * the full one, because the same patches always get the same places.
   */
  shape(): BufferGeometry {
    return this.#toGeometry(packPatches([...new Set(this.#patchOf)]));
  }

  #toGeometry({ places, width, height }: Packed): BufferGeometry {
    const uv: number[] = [];
    const finishes: number[] = [];
    this.#patchOf.forEach((worn, i) => {
      const place = places.get(worn) ?? { x: 0, y: 0 };
      // Kept just inside the patch so neighbours never show at the edges.
      const u = Math.min(worn.width - 0.02, Math.max(0.02, (this.#uvs[i * 2] ?? 0) * worn.width));
      const v = Math.min(
        worn.height - 0.02,
        Math.max(0.02, (this.#uvs[i * 2 + 1] ?? 0) * worn.height),
      );
      uv.push((place.x + u) / width, (place.y + v) / height);
      finishes.push(worn.finish.metal ?? 0, worn.finish.glow ?? 0);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.#positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.#normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setAttribute('aFinish', new Float32BufferAttribute(finishes, 2));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.#bones, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.#weights, 4));
    geometry.setIndex(this.#index);
    return geometry;
  }
}

/** The point of a ring at an angle: 0 is the front, a quarter turn is +X. */
export function ringPoint(ring: Ring, angle: number): Point {
  const [sin, cos] = squircle(angle, ring.square ?? 2);
  return [
    (ring.cx ?? 0) + sin * ring.x,
    ring.y,
    (ring.cz ?? 0) + cos * (cos < 0 ? (ring.back ?? ring.z) : ring.z),
  ];
}

/** Sine and cosine of an angle, pushed out towards a square. */
function squircle(angle: number, square: number): readonly [number, number] {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  if (square === 2) return [s, c];
  const k = 2 / square;
  return [Math.sign(s) * Math.pow(Math.abs(s), k), Math.sign(c) * Math.pow(Math.abs(c), k)];
}

/** A smooth curve through four numbers, between the middle two. */
export function curve(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** The ring at a place in a list; places between two rings are blended smoothly. */
export function ringAt(rings: readonly Ring[], place: number): Ring {
  const i = Math.max(0, Math.min(rings.length - 2, Math.floor(place)));
  const t = place - i;
  const at = (j: number): Ring => rings[Math.max(0, Math.min(rings.length - 1, j))] as Ring;
  if (t < 1e-6) return at(i);
  if (t > 1 - 1e-6) return at(i + 1);
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const blend = (get: (ring: Ring) => number): number => curve(get(a), get(b), get(c), get(d), t);
  return {
    y: blend((r) => r.y),
    x: Math.max(
      0,
      blend((r) => r.x),
    ),
    z: Math.max(
      0,
      blend((r) => r.z),
    ),
    back: Math.max(
      0,
      blend((r) => r.back ?? r.z),
    ),
    cx: blend((r) => r.cx ?? 0),
    cz: blend((r) => r.cz ?? 0),
    square: b.square ?? 2,
  };
}

/** A point on a smooth curve through a path, from 0 (start) to 1 (end). */
export function along(path: readonly Point[], v: number): Vector3 {
  const place = v * (path.length - 1);
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(place)));
  const t = place - i;
  const at = (j: number): Point => path[Math.max(0, Math.min(path.length - 1, j))] as Point;
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return new Vector3(
    curve(a[0], b[0], c[0], d[0], t),
    curve(a[1], b[1], c[1], d[1], t),
    curve(a[2], b[2], c[2], d[2], t),
  );
}

/** Where each ring sits from bottom to top, 0 to 1: along the surface, or by height. */
function spread(rings: readonly Ring[], upright: boolean): readonly number[] {
  const sums = [0];
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1] as Ring;
    const b = rings[i] as Ring;
    const step = upright ? b.y - a.y : Math.hypot(b.y - a.y, b.z - a.z, (b.x - a.x) * 0.5);
    sums.push((sums[i - 1] ?? 0) + step);
  }
  const total = sums[sums.length - 1] || 1;
  return sums.map((sum) => sum / total);
}

/** Pixels repeated around each patch, so neighbours do not bleed in from afar. */
const GUTTER = 2;

/** Where each patch goes in a picture, and the size of the picture. */
export interface Packed {
  readonly places: ReadonlyMap<Patch, { readonly x: number; readonly y: number }>;
  readonly width: number;
  readonly height: number;
}

/** Packs patches into one picture, tallest first, in rows, and paints them. */
function packPatches(patches: readonly Patch[]): Packed {
  const sorted = [...patches].sort((a, b) => b.height - a.height);
  const area = sorted.reduce((sum, p) => sum + (p.width + GUTTER * 2) * (p.height + GUTTER * 2), 0);
  let width = 128;
  while (width * width < area * 1.1) width *= 2;
  const places = new Map<Patch, { x: number; y: number }>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const p of sorted) {
    if (x + p.width + GUTTER * 2 > width) {
      x = 0;
      y += row;
      row = 0;
    }
    places.set(p, { x: x + GUTTER, y: y + GUTTER });
    x += p.width + GUTTER * 2;
    row = Math.max(row, p.height + GUTTER * 2);
  }
  let height = 64;
  while (height < y + row) height *= 2;
  return { places, width, height };
}

/** Paints every patch in its place. */
/** How many pixels are painted before pausing: about a millisecond's worth. */
const PAINT_STEP = 1000;

function* paintPatches({ places, width, height }: Packed): Work<Painting> {
  const painting = new Painting(width, height);
  let done = 0;
  for (const [p, place] of places) {
    for (let py = -GUTTER; py < p.height + GUTTER; py++) {
      for (let px = -GUTTER; px < p.width + GUTTER; px++) {
        const dx = Math.max(0, Math.min(p.width - 1, px));
        const dy = Math.max(0, Math.min(p.height - 1, py));
        const dab: Dab = {
          x: dx,
          y: dy,
          w: p.width,
          h: p.height,
          u: (dx + 0.5) / p.width,
          v: (dy + 0.5) / p.height,
        };
        const colour = p.painter(dab);
        if (colour) painting.set(place.x + px, place.y + py, colour);
        else painting.set(place.x + px, place.y + py, [60, 48, 44], 0);
      }
      // Large patches, such as those of fur and of models, are too much for one go.
      done += p.width;
      if (done > PAINT_STEP) {
        done = 0;
        yield;
      }
    }
    yield;
  }
  return painting;
}
