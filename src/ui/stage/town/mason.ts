/**
 * The mason: puts together the shapes of a whole town into one big model.
 * Everything is laid face by face into growing lists of numbers, so a city
 * ends up as only a couple of draw calls.
 *
 * Shapes are placed in a frame (a position and a turn). `at` moves the frame
 * for a while, so a window can be described once and put on any wall. In a
 * frame, x runs to the right, y up, and z toward the viewer.
 *
 * Every corner also remembers which building it belongs to and which part of
 * it it is (`PARTS`), so that one building can be cut open or burn while the
 * whole town stays one model. What is too small to be seen from afar is laid
 * with `detail`, and is only drawn near the camera.
 *
 * Depends on: three.js, skins.ts (the texture layers).
 */
import type { Work } from '../work';
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { rgb } from '../pixels';
import { SKIN_PIXELS, type Skin, skinLayer } from './skins';

/** A point: x, y, z. */
export type P3 = readonly [number, number, number];

/** What a face is covered with. */
export interface Coat {
  readonly skin: Skin;
  /** A colour the texture is multiplied by, such as "#e8d5a8". White if left out. */
  readonly tint?: string;
  /** How bright the lower edge is compared with the top. Fakes grime and soft shade. */
  readonly low?: number;
  /** Glow: 0 none, up to 0.9 lit at night, 1 burning day and night. */
  readonly lit?: number;
  /** How far it sways in the wind, in metres at most 1. */
  readonly sway?: number;
  /** Turns the texture a quarter, so grain runs up instead of along. */
  readonly upright?: boolean;
  /** Shows exactly this part of the texture, in pixels: x, y, width, height. */
  readonly part?: readonly [number, number, number, number];
}

/** Texture pixels on each metre of surface (see STYLE.md: 16 to 24). */
export const PIXELS_PER_METRE = 20;
const TILES_PER_METRE = PIXELS_PER_METRE / SKIN_PIXELS;

/**
 * Which faces of a box to draw. `post` is the front and both ends, and `rail`
 * the front, top, and bottom: enough for beams set into a wall.
 */
export type Faces = 'all' | 'sides' | 'noBottom' | 'post' | 'rail';

/** A frame: where local x, y, and z point, and where the origin is. */
type Frame = readonly number[];
/** Skins with grain, which follows the longest side of a box. */
const GRAINED: ReadonlySet<Skin> = new Set<Skin>(['timber', 'planks', 'painted', 'bark']);
const STILL: Frame = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

const tints = new Map<string, readonly number[]>();
/** A colour as three bytes, remembered. */
function tintOf(hex: string): readonly number[] {
  let found = tints.get(hex);
  if (!found) {
    found = rgb(hex);
    tints.set(hex, found);
  }
  return found;
}

/** What a face is part of. The number goes into the model; see surface.ts. */
export const PARTS = {
  /** Things standing about, and whatever does not burn or open. */
  thing: 0,
  /** Stone and plaster: what a fire leaves standing. */
  wall: 1,
  /** Beams, doors, shutters: what a fire turns to charcoal. */
  frame: 2,
  /** Thatch, tiles, rafters: what falls in first. */
  roof: 3,
  /** Rooms: floors, the inner faces of walls, and what stands in them. */
  room: 4,
  /** Walls between rooms, cut low while someone looks in. */
  partition: 5,
  /** Crops as they look from afar, and up close. One gives way to the other in the distance. */
  farCrop: 6,
  nearCrop: 7,
  /** What is only there once its building has burnt (blaze/ruins.ts). */
  ruin: 8,
} as const;
/** What a face is part of. */
export type Part = keyof typeof PARTS;

/** Skins that burn, wherever they are on a building. */
const BURNS: ReadonlySet<Skin> = new Set<Skin>([
  'timber',
  'planks',
  'painted',
  'bark',
  'cloth',
  'leaves',
]);

/** The side of a block, in metres. Smaller ones leave out more, but each is another drawing. */
const BLOCK = 48;
const CROP_BLOCK = 110;

/** Growing lists of the numbers that make up one mesh. */
class Pile {
  count = 0;
  indexCount = 0;
  #room: number;
  place: Float32Array;
  skinUv: Float32Array;
  normal: Int8Array;
  tint: Uint8Array;
  skin: Uint8Array;
  index: Uint32Array;

  constructor(room = 65536) {
    this.#room = room;
    this.place = new Float32Array(room * 3);
    this.skinUv = new Float32Array(room * 2);
    this.normal = new Int8Array(room * 4);
    this.tint = new Uint8Array(room * 4);
    this.skin = new Uint8Array(room * 4);
    this.index = new Uint32Array(room * 2);
  }

  /** Makes room for one more face. */
  reserve(corners: number, indices: number): void {
    if (this.count + corners > this.#room) {
      this.#room *= 2;
      const grow = <T extends Float32Array | Int8Array | Uint8Array>(old: T, into: T): T => {
        into.set(old);
        return into;
      };
      this.place = grow(this.place, new Float32Array(this.#room * 3));
      this.skinUv = grow(this.skinUv, new Float32Array(this.#room * 2));
      this.normal = grow(this.normal, new Int8Array(this.#room * 4));
      this.tint = grow(this.tint, new Uint8Array(this.#room * 4));
      this.skin = grow(this.skin, new Uint8Array(this.#room * 4));
    }
    if (this.indexCount + indices > this.index.length) {
      const next = new Uint32Array(this.index.length * 2);
      next.set(this.index);
      this.index = next;
    }
  }
}

/** A town's finished geometry, each kind as a list of blocks. */
export interface Shapes {
  readonly solid: BufferGeometry[];
  /** What must be drawn from both sides. */
  readonly thin: BufferGeometry[];
  /** What is only worth drawing near the camera. */
  readonly solidDetail: BufferGeometry[];
  readonly thinDetail: BufferGeometry[];
  readonly chalk: BufferGeometry[];
  /** Fields from afar. They throw no shadows. */
  readonly crops: BufferGeometry[];
  readonly triangles: number;
}

/** Builds one town's geometry. */
export class Mason {
  /** Closed, solid shapes. */
  readonly #solid = new Pile();
  /** Thin things seen from both sides: cloth, leaves, crops. */
  readonly #thin = new Pile();
  /** The same for what is too small to be seen from afar. */
  readonly #solidDetail = new Pile(4096);
  readonly #thinDetail = new Pile(4096);
  /** Numbers in chalk, which are not always there. */
  readonly #chalk = new Pile(1024);
  /** Crops as they look from afar. */
  readonly #crops = new Pile(4096);
  #isThin = false;
  #isDetail = false;
  #isChalk = false;
  #part: Part = 'thing';
  /** The number of the building being put up, from 1. 0 is none. */
  building = 0;
  #pile = this.#solid;
  #frame: Frame = STILL;
  /** The colours of the coat used last, since most corners share one with the corner before. */
  #lastCoat: Coat | undefined;
  #tint: readonly number[] = [255, 255, 255];
  #layer = 0;
  /** Shifts textures, so neighbouring houses do not show the same spot. In metres. */
  shiftU = 0;
  shiftV = 0;

  /** Runs `build` in a frame moved by x, y, z and turned around the upright axis. */
  at(x: number, y: number, z: number, turn: number, build: () => void): void {
    this.placed(x, y, z, [Math.cos(turn), 0, -Math.sin(turn)], [0, 1, 0], build);
  }

  /** Runs `build` in a frame whose x and y axes point the given ways (unit vectors). */
  placed(x: number, y: number, z: number, right: P3, up: P3, build: () => void): void {
    const old = this.#frame;
    const o = this.#point(x, y, z);
    const r = this.#way(right[0], right[1], right[2]);
    const u = this.#way(up[0], up[1], up[2]);
    const f = [
      r[1] * u[2] - r[2] * u[1],
      r[2] * u[0] - r[0] * u[2],
      r[0] * u[1] - r[1] * u[0],
    ] as const;
    this.#frame = [...r, ...u, ...f, ...o];
    build();
    this.#frame = old;
  }

  /** Runs `build` with every shape seen from both sides. For cloth and leaves. */
  thin(build: () => void): void {
    const old = this.#isThin;
    this.#isThin = true;
    this.#choosePile();
    build();
    this.#isThin = old;
    this.#choosePile();
  }

  /** Runs `build` with shapes that are only drawn near the camera. */
  detail(build: () => void): void {
    const old = this.#isDetail;
    this.#isDetail = true;
    this.#choosePile();
    build();
    this.#isDetail = old;
    this.#choosePile();
  }

  /** Runs `build` with shapes that are only drawn once doors have been chalked. */
  chalk(build: () => void): void {
    this.#isChalk = true;
    this.#choosePile();
    build();
    this.#isChalk = false;
    this.#choosePile();
  }

  /** Runs `build` with every face belonging to a part of the building. */
  as(part: Part, build: () => void): void {
    const old = this.#part;
    this.#part = part;
    this.#choosePile();
    build();
    this.#part = old;
    this.#choosePile();
  }

  #choosePile(): void {
    if (this.#isChalk) this.#pile = this.#chalk;
    else if (this.#part === 'farCrop') this.#pile = this.#crops;
    else if (this.#isThin) this.#pile = this.#isDetail ? this.#thinDetail : this.#thin;
    else this.#pile = this.#isDetail ? this.#solidDetail : this.#solid;
  }

  /** Where a point of the current frame lies in the whole model. */
  spot(x: number, y: number, z: number): Vector3 {
    return new Vector3(...this.#point(x, y, z));
  }

  /**
   * A four-cornered face. Corners run anticlockwise as seen from outside,
   * from the bottom left. `normals` gives smooth shading, one per corner.
   * `across` says where each corner lies along the texture, in metres, for
   * faces whose neighbours must line up.
   */
  quad(
    a: P3,
    b: P3,
    c: P3,
    d: P3,
    coat: Coat,
    normals?: readonly [P3, P3, P3, P3],
    across?: readonly [number, number, number, number],
  ): void {
    const pile = this.#pile;
    pile.reserve(4, 6);
    const first = pile.count;
    const wide = Math.max(apart(a, b), apart(d, c));
    const tall = Math.max(apart(a, d), apart(b, c));
    const { part, upright } = coat;
    let u0: number, v0: number, u1: number, v1: number;
    if (part) {
      u0 = part[0] / SKIN_PIXELS;
      v0 = part[1] / SKIN_PIXELS;
      u1 = u0 + part[2] / SKIN_PIXELS;
      v1 = v0 + part[3] / SKIN_PIXELS;
    } else {
      u0 = this.shiftU * TILES_PER_METRE;
      v0 = this.shiftV * TILES_PER_METRE;
      u1 = u0 + (upright ? tall : wide) * TILES_PER_METRE;
      v1 = v0 + (upright ? wide : tall) * TILES_PER_METRE;
    }
    const flat = normals ? undefined : facing(a, b, c, d);
    const low = coat.low ?? 1;
    const put = (p: P3, i: number, u: number, v: number, dim: number): void =>
      this.#corner(p, normals ? (normals[i] as P3) : (flat as P3), u, v, coat, dim);
    if (upright) {
      put(a, 0, u0, v1, low);
      put(b, 1, u0, v0, low);
      put(c, 2, u1, v0, 1);
      put(d, 3, u1, v1, 1);
    } else if (across) {
      put(a, 0, across[0] * TILES_PER_METRE, v0, low);
      put(b, 1, across[1] * TILES_PER_METRE, v0, low);
      put(c, 2, across[2] * TILES_PER_METRE, v1, 1);
      put(d, 3, across[3] * TILES_PER_METRE, v1, 1);
    } else {
      put(a, 0, u0, v0, low);
      put(b, 1, u1, v0, low);
      put(c, 2, u1, v1, 1);
      put(d, 3, u0, v1, 1);
    }
    // Where two corners meet, as at the tip of a cone, one triangle is enough.
    const { index } = pile;
    let i = pile.indexCount;
    if (!same(a, b)) {
      index[i++] = first;
      index[i++] = first + 1;
      index[i++] = first + 2;
    }
    if (!same(c, d)) {
      index[i++] = first;
      index[i++] = first + 2;
      index[i++] = first + 3;
    }
    pile.indexCount = i;
  }

  /** A flat face with any number of corners, bulging outward (a gable, for example). */
  polygon(points: readonly P3[], coat: Coat): void {
    const [a, b] = points;
    const last = points[points.length - 1];
    if (!a || !b || !last || points.length < 3) return;
    const pile = this.#pile;
    pile.reserve(points.length, (points.length - 2) * 3);
    const middle = points.length > 3 ? (points[Math.floor(points.length / 2)] ?? last) : last;
    const normal = facing(a, b, middle, last);
    // The texture lies flat: along the level direction, and up the face.
    const level = Math.hypot(normal[2], normal[0]);
    const right: P3 = level < 0.01 ? [1, 0, 0] : [normal[2] / level, 0, -normal[0] / level];
    const up: P3 = [
      normal[1] * right[2] - normal[2] * right[1],
      normal[2] * right[0] - normal[0] * right[2],
      normal[0] * right[1] - normal[1] * right[0],
    ];
    const first = pile.count;
    for (const p of points) {
      const u = (dot(p, right) + this.shiftU) * TILES_PER_METRE;
      const v = (dot(p, up) + this.shiftV) * TILES_PER_METRE;
      this.#corner(p, normal, coat.upright ? v : u, coat.upright ? -u : v, coat, 1);
    }
    for (let i = 1; i < points.length - 1; i++) {
      pile.index[pile.indexCount++] = first;
      pile.index[pile.indexCount++] = first + i;
      pile.index[pile.indexCount++] = first + i + 1;
    }
  }

  /** A block standing on y = `y`, centred on x and z. The grain of wood runs along its longest side. */
  box(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    coat: Coat,
    faces: Faces = 'all',
  ): void {
    const l = x - width / 2;
    const r = x + width / 2;
    const n = z - depth / 2;
    const f = z + depth / 2;
    const t = y + height;
    const grained = GRAINED.has(coat.skin);
    const sides = grained && height > width ? { ...coat, upright: true } : coat;
    const ends = grained && height > depth ? { ...coat, upright: true } : coat;
    this.quad([l, y, f], [r, y, f], [r, t, f], [l, t, f], sides);
    if (faces !== 'post' && faces !== 'rail') {
      this.quad([r, y, n], [l, y, n], [l, t, n], [r, t, n], sides);
    }
    if (faces !== 'rail') {
      this.quad([r, y, f], [r, y, n], [r, t, n], [r, t, f], ends);
      this.quad([l, y, n], [l, y, f], [l, t, f], [l, t, n], ends);
    }
    if (faces === 'sides' || faces === 'post') return;
    const level = { ...coat, low: 1, upright: grained && depth > width };
    this.quad([l, t, f], [r, t, f], [r, t, n], [l, t, n], level);
    if (faces === 'all' || faces === 'rail') {
      const under = { ...level, tint: darker(coat.tint ?? '#ffffff', 0.6) };
      this.quad([l, y, n], [r, y, n], [r, y, f], [l, y, f], under);
    }
  }

  /** A straight beam between two points. */
  beam(from: P3, to: P3, thick: number, coat: Coat, wide = thick, faces: Faces = 'all'): void {
    const way = minus(to, from);
    const long = length(way);
    if (long < 0.001) return;
    const right: P3 = [way[0] / long, way[1] / long, way[2] / long];
    // Any direction square to the beam will do; as upright as possible looks best.
    const side = Math.abs(right[1]) > 0.98 ? ([0, 0, 1] as const) : ([0, 1, 0] as const);
    const d = dot(side, right);
    const up = unit([side[0] - right[0] * d, side[1] - right[1] * d, side[2] - right[2] * d]);
    this.placed(from[0], from[1], from[2], right, up, () =>
      this.box(long / 2, -thick / 2, 0, long, thick, wide, coat, faces),
    );
  }

  /**
   * A shape turned on a lathe: `outline` lists radius and height from the
   * bottom up. `squash` narrows it front to back; `boxy` above 2 squares it off.
   */
  lathe(
    outline: readonly (readonly [number, number])[],
    sides: number,
    coat: Coat | ((ring: number) => Coat),
    { squash = 1, boxy = 2, sharp = false, turn = 0 } = {},
  ): void {
    const ways = Array.from({ length: sides + 1 }, (_, i): readonly [number, number] => {
      const angle = turn + (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const out = (Math.abs(c) ** boxy + Math.abs(s) ** boxy) ** (-1 / boxy);
      return [s * out, c * out * squash];
    });
    for (let ring = 0; ring < outline.length - 1; ring++) {
      const [r0, y0] = outline[ring] as readonly [number, number];
      const [r1, y1] = outline[ring + 1] as readonly [number, number];
      const wear = typeof coat === 'function' ? coat(ring) : coat;
      const slope = unit([y1 - y0, r0 - r1, 0]);
      const steep = (way: readonly [number, number]): P3 =>
        unit([way[0] * slope[0], slope[1], (way[1] * slope[0]) / (squash * squash)]);
      for (let i = 0; i < sides; i++) {
        const a = ways[i] as readonly [number, number];
        const b = ways[i + 1] as readonly [number, number];
        this.quad(
          [a[0] * r0, y0, a[1] * r0],
          [b[0] * r0, y0, b[1] * r0],
          [b[0] * r1, y1, b[1] * r1],
          [a[0] * r1, y1, a[1] * r1],
          wear,
          sharp ? undefined : [steep(a), steep(b), steep(b), steep(a)],
        );
      }
    }
  }

  /**
   * The finished geometry, cut into blocks of ground so that only those in view
   * need drawing. `whole` leaves it in one piece, for what is drawn many times.
   */
  *finish(whole = false): Work<Shapes> {
    const side = whole ? Infinity : BLOCK;
    const piles = [
      this.#solid,
      this.#thin,
      this.#solidDetail,
      this.#thinDetail,
      this.#chalk,
      this.#crops,
    ];
    return {
      solid: yield* toBlocks(this.#solid, side),
      thin: yield* toBlocks(this.#thin, side),
      solidDetail: yield* toBlocks(this.#solidDetail, side),
      thinDetail: yield* toBlocks(this.#thinDetail, side),
      chalk: yield* toBlocks(this.#chalk, side),
      crops: yield* toBlocks(this.#crops, CROP_BLOCK),
      triangles: piles.reduce((sum, { indexCount }) => sum + indexCount, 0) / 3,
    };
  }

  /** Adds one corner. Written out long, because a city has hundreds of thousands. */
  #corner(p: P3, normal: P3, u: number, v: number, coat: Coat, dim: number): void {
    const pile = this.#pile;
    const i = pile.count++;
    // Safe: a frame always holds twelve numbers, and a tint three.
    const f = this.#frame;
    const [x, y, z] = p;
    const [nx, ny, nz] = normal;
    const { place, normal: normals, skinUv, tint, skin } = pile;
    place[i * 3] = f[0]! * x + f[3]! * y + f[6]! * z + f[9]!;
    place[i * 3 + 1] = f[1]! * x + f[4]! * y + f[7]! * z + f[10]!;
    place[i * 3 + 2] = f[2]! * x + f[5]! * y + f[8]! * z + f[11]!;
    normals[i * 4] = (f[0]! * nx + f[3]! * ny + f[6]! * nz) * 127;
    normals[i * 4 + 1] = (f[1]! * nx + f[4]! * ny + f[7]! * nz) * 127;
    normals[i * 4 + 2] = (f[2]! * nx + f[5]! * ny + f[8]! * nz) * 127;
    skinUv[i * 2] = u;
    skinUv[i * 2 + 1] = v;
    if (coat !== this.#lastCoat) {
      this.#lastCoat = coat;
      this.#tint = tintOf(coat.tint ?? '#ffffff');
      this.#layer = skinLayer(coat.skin);
    }
    tint[i * 4] = this.#tint[0]! * dim;
    tint[i * 4 + 1] = this.#tint[1]! * dim;
    tint[i * 4 + 2] = this.#tint[2]! * dim;
    tint[i * 4 + 3] = (coat.lit ?? 0) * 255;
    skin[i * 4] = this.#layer;
    skin[i * 4 + 1] = (coat.sway ?? 0) * 255;
    // On a wall, whatever is of wood or cloth burns like the frame.
    const part = this.#part === 'wall' && BURNS.has(coat.skin) ? 'frame' : this.#part;
    skin[i * 4 + 2] = PARTS[part];
    skin[i * 4 + 3] = this.building;
  }

  #point(x: number, y: number, z: number): [number, number, number] {
    const f = this.#frame as number[];
    const at = (k: number): number =>
      (f[k] as number) * x +
      (f[k + 3] as number) * y +
      (f[k + 6] as number) * z +
      (f[k + 9] as number);
    return [at(0), at(1), at(2)];
  }

  #way(x: number, y: number, z: number): P3 {
    const f = this.#frame as number[];
    const at = (k: number): number =>
      (f[k] as number) * x + (f[k + 3] as number) * y + (f[k + 6] as number) * z;
    return [at(0), at(1), at(2)];
  }
}

/** Cuts a pile into blocks. Each face goes whole to the block its first corner is in. */
function* toBlocks(pile: Pile, side: number): Work<BufferGeometry[]> {
  const { place, index, indexCount } = pile;
  // Which triangles each block has, by where they start in the index.
  const blocks = new Map<number, number[]>();
  for (let t = 0; t < indexCount; t += 3) {
    // Safe: every index is below `count`. Faces list their first corner first.
    const corner = (index[t] as number) * 3;
    const column = Math.floor((place[corner] as number) / side) + 512;
    const row = Math.floor((place[corner + 2] as number) / side) + 512;
    const key = row * 1024 + column;
    const block = blocks.get(key);
    if (block) block.push(t);
    else blocks.set(key, [t]);
  }
  yield;
  const renamed = new Int32Array(pile.count).fill(-1);
  const found: BufferGeometry[] = [];
  for (const triangles of blocks.values()) {
    const corners: number[] = [];
    const order = new Uint32Array(triangles.length * 3);
    triangles.forEach((t, n) => {
      for (let k = 0; k < 3; k++) {
        const old = index[t + k] as number;
        if (renamed[old] === -1) renamed[old] = corners.push(old) - 1;
        order[n * 3 + k] = renamed[old] as number;
      }
    });
    const take = <T extends Float32Array | Int8Array | Uint8Array>(
      from: T,
      into: T,
      n: number,
    ): T => {
      corners.forEach((old, i) => {
        for (let k = 0; k < n; k++) into[i * n + k] = from[old * n + k] as number;
      });
      return into;
    };
    const many = corners.length;
    const geometry = new BufferGeometry();
    const add = (
      name: string,
      values: Float32Array | Int8Array | Uint8Array,
      n: number,
      unit = false,
    ): void => {
      geometry.setAttribute(name, new BufferAttribute(values, n, unit));
    };
    add('position', take(place, new Float32Array(many * 3), 3), 3);
    add('normal', take(pile.normal, new Int8Array(many * 4), 4), 4, true);
    add('aSkinUv', take(pile.skinUv, new Float32Array(many * 2), 2), 2);
    add('aTint', take(pile.tint, new Uint8Array(many * 4), 4), 4, true);
    add('aSkin', take(pile.skin, new Uint8Array(many * 4), 4), 4);
    geometry.setIndex(new BufferAttribute(many < 65536 ? new Uint16Array(order) : order, 1));
    geometry.computeBoundingSphere();
    found.push(geometry);
    yield;
  }
  return found;
}

/** A colour made darker (below 1) by a share. */
export function darker(hex: string, share: number): string {
  const c = tintOf(hex);
  const part = (i: number): string =>
    Math.round(Math.min(255, (c[i] as number) * share))
      .toString(16)
      .padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}

/** Whether two points are as good as one. */
function same(a: P3, b: P3): boolean {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.004;
}

/** `a` minus `b`. */
export function minus(a: P3, b: P3): P3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function length(a: P3): number {
  return Math.sqrt(dot(a, a));
}
function apart(a: P3, b: P3): number {
  return length(minus(a, b));
}
function unit(a: P3): P3 {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
/** The way a face looks, from its diagonals, so slightly bent faces work too. */
function facing(a: P3, b: P3, c: P3, d: P3): P3 {
  const p = minus(c, a);
  const q = c === d ? minus(c, b) : minus(d, b);
  return unit([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]);
}
