/**
 * Crops of large fields, in two finenesses. From afar a row of grain is one
 * long, low ridge in its colour, part of the town's own model. Near the camera
 * every row is planted for real, blade by blade, as copies of a few ready-made
 * pieces of a row, laid anew as the camera moves. In between, one gives way to
 * the other pixel by pixel (surface.ts), so no edge is seen. So a village can
 * lie in a square kilometre of fields for the price of a garden.
 *
 * Depends on: three.js, core/townPlan.ts (types), fields.ts (how each crop is
 * planted), mason.ts, surface.ts, random.ts, work.ts.
 */
import { Group, InstancedMesh, Matrix4, Sphere, Vector3, type PerspectiveCamera } from 'three';
import type { Field } from '../../../core/townPlan';
import type { Look } from '../look';
import { sequence } from '../random';
import type { Work } from '../work';
import { burnOf, CROPS, fenceField, scorch, SOIL } from './fields';
import { darker, Mason, type Coat, type P3 } from './mason';
import type { Crop, Style } from './style';
import { townMaterials } from './surface';

/** The length of a ready-made piece of a row, and how many there are of each crop. */
const PIECE = 2;
const SHAPES = 3;
/** Metres between points where the ground's height is really asked for. */
const GRID = 4;
/** The length of a piece of a far row, and of one in a field with burnt patches. */
const FAR_PIECE = 5;
const FAR_PIECE_BURNT = 1.6;
/** How far the camera may move or turn before the near rows are laid anew, and the spare they have. */
const MOVES = 2.5;
const TURNS = 0.985;
const SPARE = 4;
/** What lies outside this cone around the way the camera looks is left out, as a cosine. */
const CONE = 0.6;
/** How many pieces the stalks of one piece of a row are cut in, so that they are not a box. */
const STALKS = 5;
/** The most pieces of one shape at once. */
const MOST = 2600;

/** How a row looks from afar: how high and broad it is, and its colour. */
interface FarRow {
  readonly high: number;
  readonly wide: number;
  readonly coat: Coat;
  /** The colour of the stalks near the ground, which stand too close to be planted one by one. */
  readonly stalks?: string;
  /** How the near pieces are cut: what `plantRow` leaves free at the ends of a row. */
  readonly ends: number;
}

/** The crops that are laid this way. */
const FAR: Readonly<Partial<Record<Crop, FarRow>>> = {
  wheat: {
    high: 0.86,
    wide: 0.66,
    coat: { skin: 'thatch', tint: '#f0d587' },
    stalks: '#d6ba70',
    ends: 0.6,
  },
  barley: {
    high: 0.72,
    wide: 0.66,
    coat: { skin: 'thatch', tint: '#c6c26c' },
    stalks: '#b4b060',
    ends: 0.6,
  },
  stubble: { high: 0.1, wide: 0.34, coat: { skin: 'thatch', tint: '#d9c486' }, ends: 0.6 },
  cabbage: { high: 0.3, wide: 0.6, coat: { skin: 'leaves', tint: '#8fb068' }, ends: 1 },
  beans: { high: 1.25, wide: 0.62, coat: { skin: 'leaves', tint: '#6d8d42' }, ends: 1 },
  fallow: { high: 0.13, wide: 0.6, coat: { skin: 'soil', tint: '#dcc8b0' }, ends: 1 },
};

/** A field as the near rows need it. */
export interface Plot {
  readonly crop: Crop;
  /** Its middle in the world, and how far its corners are from it. */
  readonly x: number;
  readonly z: number;
  readonly reach: number;
  /** For every piece: x, y, z in the world, how steeply the ground rises along it and across it, and its shape. */
  readonly pieces: Float32Array;
  /** The way its rows run, as the turn of its frame. */
  readonly turn: number;
}

const NUMBERS = 6;

/** What grows on a field, given what its culture grows. Nothing on a pasture. */
export function cropOf(field: Field, style: Style): Crop | undefined {
  if (field.crop === 'pasture') return undefined;
  // Safe: every style lists at least one crop.
  return field.crop ?? (style.crops[field.variety % style.crops.length] as Crop);
}

/** Fields from this size on, in square metres, are laid by this file. */
const LARGE = 200;

/** Whether a field is laid by this file. */
export const isLarge = (field: Field, crop: Crop): boolean =>
  field.width * field.depth >= LARGE && FAR[crop] !== undefined;

/**
 * Lays a field as it looks from afar, with its fences and burnt patches, and
 * gives what its near rows need. In a frame at its middle, facing its way;
 * `y` is the height of that frame in the world.
 */
export function layPlot(
  m: Mason,
  field: Field,
  crop: Crop,
  style: Style,
  groundAt: (x: number, z: number) => number,
  y: number,
): Plot {
  const far = FAR[crop] as FarRow;
  const { rows: gap, ridge } = CROPS[crop];
  const rand = sequence(field.variety * 31 + 7);
  const [w, d] = [field.width / 2, field.depth / 2];
  const columns = Math.ceil(field.width / GRID) + 2;
  const lines = Math.ceil(field.depth / GRID) + 2;
  const heights = Array.from({ length: columns * lines }, (_, i) =>
    groundAt(-w - 1 + (i % columns) * GRID, -d - 1 + Math.floor(i / columns) * GRID),
  );
  const ground = (x: number, z: number): number => {
    const gx = Math.max(0, Math.min(columns - 1.001, (x + w + 1) / GRID));
    const gz = Math.max(0, Math.min(lines - 1.001, (z + d + 1) / GRID));
    const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
    const [fx, fz] = [gx - ix, gz - iz];
    const at = (i: number, j: number): number => heights[(iz + j) * columns + ix + i] as number;
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz
    );
  };
  const patches = field.scorched ?? [];
  const burn = burnOf(field);
  const burnt = (x: number, z: number): boolean => patches.length > 0 && burn(x, z) > 0;

  const rows = Math.floor(field.depth / gap);
  const count = Math.max(
    1,
    Math.round(field.width / (patches.length > 0 ? FAR_PIECE_BURNT : FAR_PIECE)),
  );
  const long = field.width / count;
  m.as('farCrop', () => {
    for (let r = 0; r < rows; r++) {
      const z = -d + (r + 0.5) * gap;
      const coat = { ...far.coat, tint: darker(far.coat.tint ?? '#ffffff', 0.9 + rand() * 0.16) };
      // The ends of rows are never quite in line.
      const [first, last] = [rand() * 0.5, rand() * 0.5];
      const rise = (i: number): number => far.high * (0.9 + ((i * 7 + r * 13) % 5) * 0.05);
      const [half, top] = [far.wide / 2, far.wide * 0.22];
      const side: Coat = { ...coat, low: far.high > 0.5 ? 0.66 : 0.8 };
      for (let i = 0; i < count; i++) {
        const [a, b] = [
          -w + i * long + (i === 0 ? first : 0),
          -w + (i + 1) * long - (i === count - 1 ? last : 0),
        ];
        if (burnt((a + b) / 2, z)) continue;
        const [ya, yb] = [ground(a, z) + 0.02, ground(b, z) + 0.02];
        const [ha, hb] = [rise(i), rise(i + 1)];
        m.quad(
          [a, ya, z + half],
          [b, yb, z + half],
          [b, yb + hb, z + top],
          [a, ya + ha, z + top],
          side,
        );
        m.quad(
          [a, ya + ha, z + top],
          [b, yb + hb, z + top],
          [b, yb + hb, z - top],
          [a, ya + ha, z - top],
          coat,
        );
        m.quad(
          [b, yb, z - half],
          [a, ya, z - half],
          [a, ya + ha, z - top],
          [b, yb + hb, z - top],
          side,
        );
      }
    }
  });

  const turn = Math.atan2(field.faceX, field.faceZ);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const along = Math.floor(field.width / PIECE);
  const pieces: number[] = [];
  for (let r = 0; r < rows; r++) {
    const z = -d + (r + 0.5) * gap;
    for (let i = 0; i < along; i++) {
      const x = (i + 0.5 - along / 2) * PIECE;
      if (burnt(x, z)) continue;
      const [left, right] = [ground(x - 1, z), ground(x + 1, z)];
      const across = (ground(x, z + 1) - ground(x, z - 1)) / 2;
      pieces.push(
        field.x + c * x + s * z,
        y + (left + right) / 2 + ridge * 0.3,
        field.z - s * x + c * z,
        (right - left) / 2,
        across,
        Math.floor(rand() * SHAPES),
      );
    }
  }

  for (const patch of patches) {
    // The earth itself is black there.
    const step = 1.1;
    const char: Coat = { skin: 'soil', tint: '#5c4c42' };
    for (let px = patch.x - patch.radius * 1.3; px < patch.x + patch.radius * 1.3; px += step) {
      for (let pz = patch.z - patch.radius * 1.3; pz < patch.z + patch.radius * 1.3; pz += step) {
        const [mx, mz] = [px + step / 2, pz + step / 2];
        if (burn(mx, mz) < -0.06 || Math.abs(mx) > w || Math.abs(mz) > d) continue;
        const lift = (x: number, z: number): readonly [number, number, number] => [
          x,
          ground(x, z) + 0.07,
          z,
        ];
        m.quad(
          lift(px, pz + step),
          lift(px + step, pz + step),
          lift(px + step, pz),
          lift(px, pz),
          char,
        );
      }
    }
    m.detail(() => scorch({ m, field, ground: (x, z) => ground(x, z) + 0.1, rand, burnt }, patch));
  }
  fenceField(m, field, style, ground, rand);
  return {
    crop,
    x: field.x,
    z: field.z,
    reach: Math.hypot(w, d),
    pieces: new Float32Array(pieces),
    turn,
  };
}

/** The ready-made pieces of rows of every crop, as copies laid near the camera. */
export class NearCrops {
  readonly group = new Group();
  readonly #plots: readonly Plot[];
  readonly #meshes = new Map<Crop, InstancedMesh[]>();
  readonly #eye = new Vector3(Infinity, 0, 0);
  readonly #way = new Vector3();
  readonly #ahead = new Vector3();
  readonly #matrix = new Matrix4();
  #range = 0;

  constructor(plots: readonly Plot[]) {
    this.#plots = plots;
  }

  /** Makes the pieces of every crop that is grown here. */
  *build(look: Look): Work {
    const materials = townMaterials(look);
    for (const crop of new Set(this.#plots.map((p) => p.crop))) {
      const list: InstancedMesh[] = [];
      for (let shape = 0; shape < SHAPES; shape++) {
        const m = new Mason();
        const planting = CROPS[crop];
        const rand = sequence(shape * 977 + crop.length * 31);
        const { ends, stalks, high, wide, coat: far } = FAR[crop] as FarRow;
        m.as('nearCrop', () => {
          // Both sides, so that grain and earth are one shape and one drawing.
          m.thin(() => {
            const [half, up] = [planting.rows / 2, planting.ridge];
            m.quad([-1, -0.03, half], [1, -0.03, half], [1, up, 0], [-1, up, 0], {
              ...SOIL,
              low: 0.8,
            });
            m.quad([-1, up, 0], [1, up, 0], [1, -0.03, -half], [-1, -0.03, -half], SOIL);
            if (stalks) {
              // Uneven along the way, and alike at both ends, where the next piece begins.
              const coat: Coat = { skin: 'thatch', tint: stalks, low: 0.6 };
              const cuts = Array.from({ length: STALKS + 1 }, (_, i) => {
                const end = i === 0 || i === STALKS;
                const height = up + high * (end ? 0.6 : 0.5 + rand() * 0.26);
                const foot = (wide / 2) * (end ? 1 : 0.86 + rand() * 0.3);
                return { x: -1 + (2 * i) / STALKS, height, foot, top: foot * 0.62 };
              });
              for (let i = 0; i < STALKS; i++) {
                // Safe: there is one more cut than there are pieces between them.
                const [a, b] = [cuts[i] as (typeof cuts)[0], cuts[i + 1] as (typeof cuts)[0]];
                const [an, bn]: [P3, P3] = [
                  [a.x, a.height, a.top],
                  [b.x, b.height, b.top],
                ];
                const [af, bf]: [P3, P3] = [
                  [a.x, a.height, -a.top],
                  [b.x, b.height, -b.top],
                ];
                m.quad([a.x, 0, a.foot], [b.x, 0, b.foot], bn, an, coat);
                m.quad([b.x, 0, -b.foot], [a.x, 0, -a.foot], af, bf, coat);
                m.quad(an, bn, bf, af, far);
              }
            }
            planting.plantRow(
              {
                m,
                field: { width: PIECE + ends - 0.001, depth: planting.rows },
                ground: () => up,
                rand,
                burnt: () => false,
              },
              0,
            );
          });
        });
        const { thin } = yield* m.finish(true);
        const [geometry] = thin;
        if (!geometry) continue;
        const mesh = new InstancedMesh(geometry, materials.thin, MOST);
        mesh.count = 0;
        mesh.receiveShadow = true;
        // Where the copies are changes all the time; they are picked by hand below.
        mesh.frustumCulled = false;
        mesh.boundingSphere = new Sphere(new Vector3(), Infinity);
        list.push(mesh);
        this.group.add(mesh);
        yield;
      }
      this.#meshes.set(crop, list);
    }
  }

  /** Lays the rows around the camera, out to `range` metres, if it has moved. */
  update(camera: PerspectiveCamera, range: number): void {
    const eye = camera.position;
    camera.getWorldDirection(this.#ahead);
    if (
      range === this.#range &&
      eye.distanceTo(this.#eye) < MOVES &&
      this.#ahead.dot(this.#way) > TURNS
    ) {
      return;
    }
    this.#range = range;
    this.#eye.copy(eye);
    this.#way.copy(this.#ahead);
    for (const list of this.#meshes.values()) for (const mesh of list) mesh.count = 0;
    const far = range + SPARE;
    const { x: ex, y: ey, z: ez } = eye;
    const { x: ax, y: ay, z: az } = this.#ahead;
    const e = this.#matrix.elements;
    for (const plot of this.#plots) {
      if (Math.hypot(plot.x - ex, plot.z - ez) > plot.reach + far) continue;
      const meshes = this.#meshes.get(plot.crop);
      if (!meshes) continue;
      const [c, s] = [Math.cos(plot.turn), Math.sin(plot.turn)];
      const p = plot.pieces;
      for (let i = 0; i < p.length; i += NUMBERS) {
        // Safe: every piece has all its numbers.
        const [x, y, z] = [p[i] as number, p[i + 1] as number, p[i + 2] as number];
        const [dx, dy, dz] = [x - ex, y - ey, z - ez];
        const away = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (away > far || (away > 6 && dx * ax + dy * ay + dz * az < away * CONE)) continue;
        const mesh = meshes[p[i + 5] as number];
        if (!mesh || mesh.count >= MOST) continue;
        // Turned with the field, and leaning with the ground.
        e[0] = c;
        e[1] = p[i + 3] as number;
        e[2] = -s;
        e[8] = s;
        e[9] = p[i + 4] as number;
        e[10] = c;
        e[12] = x;
        e[13] = y;
        e[14] = z;
        mesh.setMatrixAt(mesh.count++, this.#matrix);
      }
    }
    for (const list of this.#meshes.values()) {
      for (const mesh of list) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const list of this.#meshes.values()) {
      for (const mesh of list) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    }
    this.group.removeFromParent();
  }
}
