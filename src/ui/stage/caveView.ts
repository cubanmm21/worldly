/**
 * What a cave needs besides the ground. The ground itself is drawn open to the
 * sky, with floors and walls (ground.ts); this file puts the roof of rock on
 * it, and takes it away around the hero once they are inside. Rock that would
 * still stand in the way is cut off a little above the hero's head.
 *
 * Every material asks a small picture of the cave from above how high it is
 * cut, how dark it is, and how high the roof is (`CAVE_GLSL` in look.ts). Only
 * the cave nearest the hero has its roof and its picture.
 *
 * Depends on: three.js, core/land.ts, core/caves.ts, core/sites.ts (types),
 * ground.ts, groundColour.ts, look.ts, random.ts, work.ts.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RGBAFormat,
  DataUtils,
  type Material,
} from 'three';
import { ceilingOf, type Hollow } from '../../core/caves';
import type { Land } from '../../core/land';
import type { PlacedSite } from '../../core/sites';
import { GROUND, ROCK_STEP, type Ground } from './ground';
import { groundColour, litterAt } from './groundColour';
import type { Look } from './look';
import { hash } from './random';
import type { Work } from './work';

/** How near its middle the hero must be for a cave to get its roof, in metres. */
const WITHIN = 200;
/** Rock is cut off this far above the floor, in metres: over the hero's head. */
const CUT = 2;
/** Farther than this from the rooms the cut rises, and this steeply. */
const CUT_RISES = { from: 3, by: 0.14 } as const;
/** Metres around the rooms within which anything is cut at all. */
const CUT_REACH = 13;
/** Metres between two dots of the picture from above. */
const DOT = 0.5;
/** A cut higher than any land. */
const NO_CUT = 500;
/** How quickly the roof opens and closes, per second. */
const OPENING = 4.5;
/** The roof reaches this far into the rock around the rooms, and lies this much under its top there. */
const ROOF_REACH = 1.3;
const SUNK = 0.05;
/** The least thickness of the roof, in metres. */
const THINNEST = 0.5;
/** Within this many metres of the rooms the roof has an underside. */
const HOLLOW = 0.9;

/**
 * The rock face that is drawn before the walls stands this far past the edge of a room: a little
 * inside it, since the ground's own squares begin to rise there.
 */
const FACE_AT = -0.2;
/** Metres between two samples of it, rows of stone up it, and how far stones stand out. */
const FACE = { step: 0.5, rows: 5, out: 0.2 } as const;

interface Shown {
  readonly placed: PlacedSite;
  roof: Mesh | undefined;
  face: Mesh | undefined;
  picture: DataTexture | undefined;
}

/** The roof over the nearest cave, and the light in it. */
export class CaveView {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #ground: Ground;
  readonly #material: Material;
  readonly #caves: readonly PlacedSite[];
  #shown: Shown | undefined;
  #work: Work | undefined;

  constructor(land: Land, look: Look, ground: Ground) {
    this.#land = land;
    this.#look = look;
    this.#ground = ground;
    this.#material = ground.roofMaterial();
    this.#caves = land.sites.all.filter((s) => s.cave);
  }

  /** Whether a roof is still being built. */
  get busy(): boolean {
    return this.#work !== undefined;
  }

  /** Opens or closes the roof for where the hero is, and builds what is missing until `deadline`. */
  update(seconds: number, x: number, z: number, deadline: number): void {
    const nearest = this.#nearest(x, z);
    if (nearest !== this.#shown?.placed) {
      this.#drop();
      if (nearest) {
        this.#shown = { placed: nearest, roof: undefined, face: undefined, picture: undefined };
        this.#work = this.#build(this.#shown);
      }
    }
    while (this.#work && performance.now() < deadline) {
      if (this.#work.next().done) this.#work = undefined;
    }
    const { uCaveOpen } = this.#look;
    const wanted = this.#shown?.picture && this.#land.roofAt(x, z) ? 1 : 0;
    uCaveOpen.value += (wanted - uCaveOpen.value) * (1 - Math.exp(-seconds * OPENING));
    if (Math.abs(wanted - uCaveOpen.value) < 0.004) uCaveOpen.value = wanted;
  }

  /** Builds everything near a spot at once, for the first frame. */
  settle(x: number, z: number): void {
    this.update(10, x, z, Infinity);
  }

  /** The height of what is seen from above at a spot: the roof, or the open cave under it. */
  seenAt(x: number, z: number): number {
    const found = this.#land.sites.near(x, z) && this.#land.sites.caveAt(x, z);
    const surface = this.#ground.surfaceAt(x, z);
    if (!found) return surface;
    if (this.#look.uCaveOpen.value < 0.5) return Math.max(surface, this.#land.coverAt(x, z));
    return Math.min(surface, cutOver(found.hollow));
  }

  dispose(): void {
    this.#drop();
    this.#material.dispose();
  }

  #nearest(x: number, z: number): PlacedSite | undefined {
    let nearest: PlacedSite | undefined;
    let best = WITHIN;
    for (const placed of this.#caves) {
      if (!placed.cave) continue;
      const middle = this.#land.onMap(placed.cave.at);
      const away = Math.hypot(middle.x - x, middle.z - z);
      if (away < best) [nearest, best] = [placed, away];
    }
    return nearest;
  }

  #drop(): void {
    this.#work = undefined;
    this.#look.uCaveBox.value.set(0, 0, 0, 0);
    this.#look.uCaveOpen.value = 0;
    if (!this.#shown) return;
    const { roof, face, picture } = this.#shown;
    for (const mesh of [roof, face]) {
      mesh?.removeFromParent();
      mesh?.geometry.dispose();
    }
    picture?.dispose();
    this.#shown = undefined;
  }

  *#build(shown: Shown): Work {
    const { cave } = shown.placed;
    if (!cave) return;
    const middle = this.#land.onMap(cave.at);
    const reach = cave.radius;
    const [left, top] = [middle.x - reach, middle.z - reach];
    shown.roof = yield* this.#roof(left, top, reach * 2);
    this.group.add(shown.roof);
    shown.face = yield* this.#face(left, top, reach * 2);
    this.group.add(shown.face);
    yield* this.#picture(shown, left, top, reach * 2);
  }

  /** Draws the cave from above for the materials. */
  *#picture(shown: Shown, left: number, top: number, side: number): Work {
    const land = this.#land;
    const dots = Math.ceil(side / DOT);
    const step = side / dots;
    const level = land.coverAt(left, top);
    const data = new Uint16Array(dots * dots * 4);
    const half = (value: number): number => DataUtils.toHalfFloat(value);
    for (let j = 0; j < dots; j++) {
      for (let i = 0; i < dots; i++) {
        const [x, z] = [left + (i + 0.5) * step, top + (j + 0.5) * step];
        const hollow = land.sites.caveAt(x, z)?.hollow;
        const n = (j * dots + i) * 4;
        const isUnder = hollow !== undefined && hollow.roofed < ROOF_REACH && hollow.open > 0;
        data[n] = half(hollow ? cutOver(hollow) - level : NO_CUT);
        data[n + 1] = half(isUnder ? hollow.dark : 0);
        data[n + 2] = half(hollow && hollow.roofed < CUT_REACH ? hollow.tall - level : NO_CUT);
      }
      if (j % 4 === 3) yield;
    }
    const picture = new DataTexture(data, dots, dots, RGBAFormat, HalfFloatType);
    picture.magFilter = LinearFilter;
    picture.minFilter = LinearFilter;
    picture.needsUpdate = true;
    shown.picture = picture;
    this.#look.uCave.value = picture;
    this.#look.uCaveBox.value.set(left, top, 1 / side, level);
  }

  /**
   * The rock face inside: the ground's own squares are too coarse to stand
   * upright, and make teeth of a wall. This one follows the edge of the rooms
   * exactly, with stones that stand out of it.
   */
  *#face(left: number, top: number, side: number): Work<Mesh> {
    const land = this.#land;
    const count = Math.ceil(side / FACE.step) + 1;
    /** How far past the edge a spot is, or far beyond it where there is no wall to draw. */
    const past = new Float32Array(count * count);
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        const found = land.sites.caveAt(left + i * FACE.step, top + j * FACE.step)?.hollow;
        past[j * count + i] = (found?.roofed ?? 9) - FACE_AT;
      }
      if (j % 8 === 7) yield;
    }
    const positions: number[] = [];
    const normals: number[] = [];
    const colours: number[] = [];
    const places: number[] = [];
    const index: number[] = [];
    const colour = new Color();
    /** Stones of the face: the same bulge wherever two pieces of it meet. */
    const bulge = (x: number, z: number, row: number): number =>
      row === 0 ? 0 : (hash(Math.round(x * 1.7), Math.round(z * 1.7), row) - 0.35) * FACE.out;
    /** The way into the room from a spot on its edge. Neighbours agree on it, so no crack opens. */
    const inward = (x: number, z: number): Edge => {
      const away = (px: number, pz: number): number =>
        land.sites.caveAt(px, pz)?.hollow.roofed ?? 0;
      const dx = away(x - FACE.step, z) - away(x + FACE.step, z);
      const dz = away(x, z - FACE.step) - away(x, z + FACE.step);
      const long = Math.hypot(dx, dz) || 1;
      return [dx / long, dz / long];
    };
    const wall = (a: Edge, b: Edge): void => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const long = Math.hypot(dx, dz);
      if (long < 0.01) return;
      // Where a cutting meets the rooms there is the way in, and no wall.
      const middle = land.sites.caveAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)?.hollow;
      if (!middle || middle.open < 0.5) return;
      const first = positions.length / 3;
      for (let row = 0; row <= FACE.rows; row++) {
        for (const [x, z] of [a, b]) {
          const hollow = land.sites.caveAt(x, z)?.hollow;
          const floor = hollow?.floor ?? 0;
          const [nx, nz] = inward(x, z);
          const out = bulge(x, z, row);
          const y = floor - 0.15 + ((CUT + 0.4) * row) / FACE.rows;
          positions.push(x + nx * out - left, y, z + nz * out - top);
          const lift = (hash(Math.round(x * 1.7), Math.round(z * 1.7), row + 9) - 0.5) * 0.9;
          const size = Math.hypot(1, lift);
          normals.push(nx / size, lift / size, nz / size);
          const ground = land.groundAt(x, z);
          groundColour(ground, x, z, colour);
          colours.push(colour.r, colour.g, colour.b);
          places.push(9, ground.terrain[1] ?? 0, 0, 0);
        }
        if (row === 0) continue;
        const n = first + row * 2;
        index.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    };
    for (let j = 0; j < count - 1; j++) {
      for (let i = 0; i < count - 1; i++) {
        const [x, z] = [left + i * FACE.step, top + j * FACE.step];
        const corner = (di: number, dj: number): readonly [number, number, number] => [
          x + di * FACE.step,
          z + dj * FACE.step,
          past[(j + dj) * count + i + di] ?? 9,
        ];
        const [a, b, c, d] = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
        if ([a, b, c, d].every((p) => p[2] > 0) || [a, b, c, d].every((p) => p[2] <= 0)) continue;
        crossTriangle(a, b, d, wall);
        crossTriangle(a, d, c, wall);
      }
      if (j % 4 === 3) yield;
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
    geometry.setAttribute('aPlace', new BufferAttribute(new Float32Array(places), 4));
    geometry.computeBoundingSphere();
    const face = new Mesh(geometry, this.#ground.material);
    face.position.set(left, 0, top);
    face.receiveShadow = true;
    return face;
  }

  /** The roof: its top like the ground around it, its underside, and the edge over the mouth. */
  *#roof(left: number, top: number, side: number): Work<Mesh> {
    const land = this.#land;
    // The same points as the finest ground has, so that the two meet.
    const first = Math.floor((left - GROUND.x) / ROCK_STEP);
    const second = Math.floor((top - GROUND.z) / ROCK_STEP);
    const wide = Math.ceil(side / ROCK_STEP) + 1;
    const [x0, z0] = [GROUND.x + first * ROCK_STEP, GROUND.z + second * ROCK_STEP];

    const positions: number[] = [];
    const normals: number[] = [];
    const colours: number[] = [];
    const places: number[] = [];
    const index: number[] = [];
    const colour = new Color();
    /** The number of the point on top at each spot of the grid; the one below it comes next. */
    const points = new Int32Array(wide * wide).fill(-1);
    const isHollow = new Uint8Array(wide * wide);

    for (let j = 0; j < wide; j++) {
      for (let i = 0; i < wide; i++) {
        const [x, z] = [x0 + i * ROCK_STEP, z0 + j * ROCK_STEP];
        const hollow = land.sites.caveAt(x, z)?.hollow;
        if (!hollow || hollow.roofed > ROOF_REACH || hollow.open < 0) continue;
        const cover = (dx: number, dz: number): number => land.coverAt(x + dx, z + dz);
        const height = cover(0, 0);
        const [dx, dz] = [cover(-0.4, 0) - cover(0.4, 0), cover(0, -0.4) - cover(0, 0.4)];
        const length = Math.hypot(dx, 0.8, dz);
        const ground = land.groundAt(x, z);
        groundColour(ground, x, z, colour);
        const n = j * wide + i;
        points[n] = positions.length / 3;
        isHollow[n] = hollow.roofed < HOLLOW ? 1 : 0;
        const over = height - (hollow.roofed > 0.5 ? SUNK : 0);
        const under = Math.min(ceilingOf(hollow), over - THINNEST);
        positions.push(x - x0, over, z - z0, x - x0, under, z - z0);
        normals.push(dx / length, 0.8 / length, dz / length, 0, -1, 0);
        for (let k = 0; k < 2; k++) {
          colours.push(colour.r, colour.g, colour.b);
          places.push(9, litterAt(ground), 0, 0);
        }
      }
      if (j % 2 === 1) yield;
    }

    /** The four corners of a piece, if the roof covers it. */
    const corners = (i: number, j: number): [number, number, number, number] | undefined => {
      if (i < 0 || j < 0 || i >= wide - 1 || j >= wide - 1) return undefined;
      const n = j * wide + i;
      const all = [n, n + 1, n + wide, n + wide + 1].map((m) => points[m] ?? -1);
      return all.some((p) => p < 0) ? undefined : (all as [number, number, number, number]);
    };
    /** The edge from one point to another, seen from the open side. */
    const edge = (a: number, b: number, nx: number, nz: number): void => {
      const n = positions.length / 3;
      for (const p of [a, a + 1, b, b + 1]) {
        positions.push(...positions.slice(p * 3, p * 3 + 3));
        normals.push(nx, 0, nz);
        colours.push(...colours.slice(p * 3, p * 3 + 3));
        places.push(...places.slice(p * 4, p * 4 + 4));
      }
      index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    };
    for (let j = 0; j < wide - 1; j++) {
      for (let i = 0; i < wide - 1; i++) {
        const piece = corners(i, j);
        if (!piece) continue;
        const [a, b, c, d] = piece;
        index.push(a, c, b, b, c, d);
        if (!isHollow[j * wide + i]) continue;
        index.push(a + 1, b + 1, c + 1, b + 1, d + 1, c + 1);
        if (!corners(i, j - 1)) edge(b, a, 0, -1);
        if (!corners(i, j + 1)) edge(c, d, 0, 1);
        if (!corners(i - 1, j)) edge(a, c, -1, 0);
        if (!corners(i + 1, j)) edge(d, b, 1, 0);
      }
      if (j % 16 === 15) yield;
    }

    const geometry = new BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
    geometry.setAttribute('aPlace', new BufferAttribute(new Float32Array(places), 4));
    geometry.computeBoundingSphere();
    const roof = new Mesh(geometry, this.#material);
    roof.position.set(x0, 0, z0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    return roof;
  }
}

/** How high above the sea the rock at a spot is cut off while the cave is open. */
function cutOver(hollow: Hollow): number {
  if (hollow.roofed > CUT_REACH) return NO_CUT;
  return hollow.floor + CUT + Math.max(0, hollow.roofed - CUT_RISES.from) ** 2 * CUT_RISES.by;
}

/** A spot on the edge of a room. */
type Edge = readonly [x: number, z: number];

/**
 * Finds where the edge of the rooms crosses a triangle, whose corners know how
 * far past it they are, and lays a piece of wall there with the room on its
 * right hand.
 */
function crossTriangle(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  wall: (from: Edge, to: Edge) => void,
): void {
  const cuts: Edge[] = [];
  const all = [a, b, c] as const;
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, a],
  ] as const) {
    if (p[2] > 0 === q[2] > 0) continue;
    const t = p[2] / (p[2] - q[2]);
    cuts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  const [from, to] = cuts;
  const inside = all.find((p) => p[2] <= 0);
  if (!from || !to || !inside) return;
  const right =
    (inside[0] - from[0]) * -(to[1] - from[1]) + (inside[1] - from[1]) * (to[0] - from[0]) > 0;
  if (right) wall(from, to);
  else wall(to, from);
}
