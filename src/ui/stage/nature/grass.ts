/**
 * The grass layer: dense tufts, flowers in drifts, ferns, and reeds close
 * around the focus. Tufts take the colour and slope of the ground they stand
 * on, so grass and ground read as one.
 *
 * Depends on: three.js, core/land.ts, core/noise.ts, habitats.ts, planter.ts,
 * grassSprites.ts, work.ts, random.ts.
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Sphere,
  Vector3,
  type Material,
} from 'three';
import type { Ground, Land } from '../../../core/land';
import { createNoise, smoothstep } from '../../../core/noise';
import { hash } from '../random';
import { SMALL_PLANTS, type SmallPlant } from './grassSprites';
import { pickGrowth, type Growth } from './habitats';
import type { Planter } from './planter';
import { awayFrom, squaresAround, type Layer, type Work } from '../work';

/** The side of a patch of grass that is built at once, in metres. */
const PATCH = 24;
/** The ground is measured this many times along each side of a patch. */
const KNOTS = 11;
/** Tufts along each side of a patch, before any are left out. */
const TUFTS = 53;
/** How much further than it is seen grass is kept ready, in metres. */
const SPARE = 14;
/** How far the focus can move before `follow` is called again, and a little more. */
const SLACK = 8;

/** The tones grass tips take: multiplied into the ground's colour, then mixed toward a colour. */
interface Tips {
  readonly light: number;
  readonly toward: Color;
  readonly share: number;
}

/** How grass grows in one kind of land. */
interface Sward {
  /** The share of places that hold a tuft. */
  readonly cover: number;
  /** How seldom there are bare patches: 0 as in most land, 1 for hardly any. 0 if left out. */
  readonly even?: number;
  /** The usual height of a tuft, in metres. */
  readonly height: number;
  readonly tips: Tips;
  readonly plants: readonly (readonly [plant: SmallPlant, share: number])[];
  /** Flowers, and the share of the land their drifts cover. */
  readonly flowers: readonly SmallPlant[];
  readonly drifts: number;
}

const tips = (light: number, toward: string, share: number): Tips => ({
  light,
  toward: new Color(toward),
  share,
});

/** The grass of each kind of land, and of the growths chosen by hand. */
const SWARDS: Readonly<Record<Growth, Sward>> = {
  plains: {
    cover: 0.92,
    height: 0.5,
    tips: tips(1.3, '#a3b052', 0.2),
    plants: [
      ['grassA', 6],
      ['grassB', 5],
      ['grassC', 4],
      ['meadow', 1],
      ['clover', 1],
    ],
    flowers: ['daisy', 'poppy', 'cornflower', 'buttercup'],
    drifts: 0.3,
  },
  forest: {
    cover: 0.7,
    height: 0.42,
    tips: tips(1.3, '#86984a', 0.18),
    plants: [
      ['grassA', 4],
      ['grassC', 4],
      ['fern', 2.6],
      ['fernB', 2.2],
      ['clover', 2],
      ['litter', 1.1],
      ['brownCap', 0.1],
      ['redCap', 0.07],
    ],
    flowers: ['foxglove', 'daisy', 'cotton'],
    drifts: 0.12,
  },
  hills: {
    cover: 0.86,
    height: 0.4,
    tips: tips(1.3, '#a8ab5c', 0.2),
    plants: [
      ['grassA', 4],
      ['grassB', 4],
      ['grassC', 4],
      ['meadow', 1.2],
    ],
    flowers: ['heather', 'daisy', 'lavender', 'buttercup'],
    drifts: 0.3,
  },
  mountains: {
    cover: 0.5,
    height: 0.32,
    tips: tips(1.25, '#a5a86c', 0.2),
    plants: [
      ['grassC', 6],
      ['grassA', 3],
      ['meadow', 1],
    ],
    flowers: ['heather', 'cotton', 'lavender'],
    drifts: 0.2,
  },
  marsh: {
    cover: 0.86,
    height: 0.66,
    tips: tips(1.3, '#9ea055', 0.22),
    plants: [
      ['sedge', 7],
      ['grassB', 4],
      ['meadow', 0.8],
      ['reeds', 0.8],
      ['clover', 0.6],
    ],
    flowers: ['cotton', 'buttercup'],
    drifts: 0.2,
  },
  steppe: {
    cover: 0.95,
    height: 0.62,
    tips: tips(1.3, '#bfa964', 0.24),
    plants: [
      ['steppeA', 2.6],
      ['steppeB', 1.6],
      ['grassB', 6],
      ['grassA', 4],
      ['sedge', 2],
    ],
    flowers: ['poppy', 'lavender', 'buttercup'],
    drifts: 0.12,
  },
  pasture: {
    cover: 0.93,
    height: 0.4,
    tips: tips(1.3, '#a9b355', 0.2),
    plants: [
      ['grassA', 6],
      ['grassB', 4],
      ['grassC', 6],
      ['clover', 2],
      ['meadow', 1.4],
    ],
    flowers: ['daisy', 'buttercup', 'poppy', 'cornflower'],
    drifts: 0.3,
  },
  'dry-hill': {
    cover: 0.97,
    even: 1,
    height: 0.66,
    tips: tips(1.32, '#d2b262', 0.36),
    plants: [
      ['steppeA', 3],
      ['steppeB', 2.4],
      ['grassB', 6],
      ['grassA', 4],
    ],
    flowers: ['heather', 'poppy'],
    drifts: 0.05,
  },
  'light-wood': {
    cover: 0.84,
    height: 0.44,
    tips: tips(1.32, '#a0ac50', 0.2),
    plants: [
      ['grassA', 6],
      ['grassC', 5],
      ['fern', 1.4],
      ['fernB', 0.8],
      ['clover', 2],
      ['meadow', 1],
    ],
    flowers: ['foxglove', 'daisy', 'buttercup', 'cotton'],
    drifts: 0.24,
  },
  'high-wood': {
    cover: 0.68,
    height: 0.38,
    tips: tips(1.28, '#84964a', 0.18),
    plants: [
      ['grassA', 4],
      ['grassC', 4],
      ['fern', 3],
      ['fernB', 2.6],
      ['clover', 1.6],
      ['litter', 1.6],
      ['brownCap', 0.12],
    ],
    flowers: ['foxglove', 'cotton'],
    drifts: 0.08,
  },
  'old-wood': {
    cover: 0.58,
    height: 0.34,
    tips: tips(1.2, '#6c7e44', 0.18),
    plants: [
      ['grassC', 4],
      ['fern', 4.4],
      ['fernB', 4.4],
      ['litter', 3],
      ['clover', 0.8],
      ['brownCap', 0.2],
      ['redCap', 0.08],
    ],
    flowers: ['foxglove'],
    drifts: 0,
  },
  'dark-wood': {
    cover: 0.34,
    height: 0.28,
    tips: tips(1.1, '#5c6a42', 0.2),
    plants: [
      ['grassC', 3],
      ['fernB', 2.4],
      ['litter', 5],
      ['brownCap', 0.4],
    ],
    flowers: [],
    drifts: 0,
  },
  creek: {
    cover: 0.66,
    height: 0.5,
    tips: tips(1.25, '#7f9448', 0.2),
    plants: [
      ['fern', 6],
      ['fernB', 6],
      ['sedge', 3.4],
      ['grassB', 2],
      ['grassC', 2],
      ['clover', 1],
    ],
    flowers: ['buttercup'],
    drifts: 0.06,
  },
  scorched: {
    cover: 0.3,
    height: 0.3,
    tips: tips(1.05, '#8a7a4a', 0.3),
    plants: [
      ['grassC', 5],
      ['steppeA', 1],
      ['litter', 1],
    ],
    flowers: [],
    drifts: 0,
  },
};

/** Plants with a height of their own, in metres. The rest grow as high as the grass. */
const HEIGHTS: Readonly<Partial<Record<SmallPlant, number>>> = {
  fern: 0.72,
  fernB: 0.85,
  reeds: 1.55,
  cattail: 1.75,
  clover: 0.4,
  litter: 0.3,
  redCap: 0.42,
  brownCap: 0.42,
  daisy: 0.55,
  poppy: 0.68,
  cornflower: 0.62,
  buttercup: 0.52,
  lavender: 0.66,
  foxglove: 0.95,
  cotton: 0.7,
  heather: 0.48,
};

/** One patch. */
interface Patch {
  readonly i: number;
  readonly j: number;
  readonly mesh: Mesh<InstancedBufferGeometry> | undefined;
  /** Each tuft's lot, from 1 down to 0. Those with high ones are seen from farther. */
  readonly lots: Float32Array;
}

type GroundColour = (x: number, z: number, into: Color) => Color;

/** Grass and small plants. */
export class Grass implements Layer {
  readonly group = new Group();
  /** Metres to which grass is built. */
  reach = 0;
  /** The share of tufts that are drawn. Set it before `follow`. */
  density = 1;
  readonly #land: Land;
  readonly #planter: Planter;
  readonly #colourAt: GroundColour;
  readonly #material: Material;
  readonly #patches = new Map<string, Patch>();
  /** Patches that must be made anew. The old ones stay until then. */
  readonly #stale = new Set<string>();
  readonly #drifts = createNoise('nature:drifts');
  readonly #tuft = crossedCards();
  #x = 0;
  #z = 0;

  constructor(land: Land, planter: Planter, colourAt: GroundColour, material: Material) {
    this.#land = land;
    this.#planter = planter;
    this.#colourAt = colourAt;
    this.#material = material;
  }

  follow(x: number, z: number): void {
    this.#x = x;
    this.#z = z;
    for (const [key, patch] of this.#patches) {
      const { i, j, mesh } = patch;
      this.#thin(patch);
      if (awayFrom(x, z, i, j, PATCH) < this.reach + SPARE * 2) continue;
      if (mesh) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
      this.#patches.delete(key);
    }
  }

  /** Has the grass within some metres of a spot made anew, after a plan was changed. */
  renew(x: number, z: number, reach: number): void {
    for (const { i, j } of squaresAround(x, z, reach, PATCH)) this.#stale.add(`${i}:${j}`);
  }

  next(): Work | undefined {
    for (const key of this.#stale) {
      const old = this.#patches.get(key);
      if (old) return this.#make(old.i, old.j);
      this.#stale.delete(key);
    }
    if (this.reach <= 0) return undefined;
    for (const { i, j } of squaresAround(this.#x, this.#z, this.reach + SPARE, PATCH)) {
      if (!this.#patches.has(`${i}:${j}`)) return this.#make(i, j);
    }
    return undefined;
  }

  dispose(): void {
    for (const { mesh } of this.#patches.values()) mesh?.geometry.dispose();
    this.#tuft.dispose();
  }

  /**
   * Draws only the tufts of a patch that can be seen: the shader shrinks each
   * to nothing at a distance that depends on its lot, and they are in that order.
   */
  #thin({ i, j, mesh, lots }: Patch): void {
    if (!mesh) return;
    const near = (awayFrom(this.#x, this.#z, i, j, PATCH) - SLACK) / Math.max(1, this.reach);
    // The shader's edge is reach * (0.4 + 0.6 * sqrt(lot)), solved for the lot.
    const least = near <= 0.4 ? 0 : ((near - 0.4) / 0.6) ** 2;
    let [from, to] = [0, lots.length];
    while (from < to) {
      const middle = (from + to) >> 1;
      if ((lots[middle] as number) >= least) from = middle + 1;
      else to = middle;
    }
    const count = Math.min(from, Math.round(lots.length * this.density));
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
  }

  *#make(i: number, j: number): Work {
    const land = this.#land;
    const x0 = i * PATCH;
    const z0 = j * PATCH;
    const gap = PATCH / (KNOTS - 1);
    // Measure the ground at a few knots; everything between is blended.
    const heights = new Float32Array(KNOTS * KNOTS);
    const roads = new Float32Array(KNOTS * KNOTS);
    const wooded = new Float32Array(KNOTS * KNOTS);
    const colours = new Float32Array(KNOTS * KNOTS * 3);
    const grounds: Ground[] = [];
    const colour = new Color();
    for (let b = 0; b < KNOTS; b++) {
      for (let a = 0; a < KNOTS; a++) {
        const k = b * KNOTS + a;
        const x = x0 + a * gap;
        const z = z0 + b * gap;
        const ground = land.groundAt(x, z);
        heights[k] = ground.height;
        roads[k] = Math.min(20, ground.road);
        wooded[k] = this.#planter.woodedAt(x, z, ground);
        grounds.push(ground);
        this.#colourAt(x, z, colour).toArray(colours, k * 3);
      }
      yield;
    }
    const blend = (field: Float32Array, x: number, z: number, step = 1, part = 0): number => {
      const u = Math.min(KNOTS - 1.001, (x - x0) / gap);
      const v = Math.min(KNOTS - 1.001, (z - z0) / gap);
      const a = Math.floor(u);
      const b = Math.floor(v);
      const fu = u - a;
      const fv = v - b;
      const k = (b * KNOTS + a) * step + part;
      const down = KNOTS * step;
      // Safe: the clamps keep all four knots inside the grid.
      return (
        ((field[k] as number) * (1 - fu) + (field[k + step] as number) * fu) * (1 - fv) +
        ((field[k + down] as number) * (1 - fu) + (field[k + down + step] as number) * fu) * fv
      );
    };
    const settled = this.#planter
      .townsNear(x0 + PATCH / 2, z0 + PATCH / 2)
      .some((t) => Math.hypot(t.x - x0, t.z - z0) < t.worked + PATCH * 1.5);

    const spots: number[] = [];
    const shapes: number[] = [];
    const roots: number[] = [];
    const tipColours: number[] = [];
    const slopes: number[] = [];
    const originX = x0 + PATCH / 2;
    const originZ = z0 + PATCH / 2;
    const cell = PATCH / TUFTS;
    let highest = -Infinity;
    let lowest = Infinity;
    for (let b = 0; b < TUFTS; b++) {
      if (b % 3 === 2) yield;
      for (let a = 0; a < TUFTS; a++) {
        const m = i * TUFTS + a;
        const n = j * TUFTS + b;
        const x = x0 + (a + hash(m, n, 101)) * cell;
        const z = z0 + (b + hash(m, n, 102)) * cell;
        const road = blend(roads, x, z);
        // Grass creeps unevenly over the edge of the road.
        const worn = 0.25 + hash(m, n, 103) * 1.6;
        if (road < worn) continue;
        const height = blend(heights, x, z);
        const knot = Math.round((z - z0) / gap) * KNOTS + Math.round((x - x0) / gap);
        // Safe: there is a ground for each knot, and this is one.
        const terrain = pickGrowth(grounds[knot] as Ground, hash(m, n, 104));
        const sward = SWARDS[terrain];
        const wet = terrain === 'marsh' && height < 1;
        const low = terrain === 'creek' ? 0.4 : 0;
        if (height < (wet ? -0.22 : 0.45 - low)) continue;
        const dx =
          (blend(heights, Math.min(x + 1, x0 + PATCH), z) -
            blend(heights, Math.max(x - 1, x0), z)) /
          2;
        const dz =
          (blend(heights, x, Math.min(z + 1, z0 + PATCH)) -
            blend(heights, x, Math.max(z - 1, z0))) /
          2;
        const slope = Math.hypot(dx, dz);
        const shade = blend(wooded, x, z);
        // Bare patches, sand, and steep ground hold less.
        const patchy = this.#drifts(x / 6.5, z / 6.5) + this.#drifts(x / 27 + 40, z / 27) * 0.7;
        const even = sward.even ?? 0;
        const cover =
          sward.cover *
          smoothstep(-0.95 - even, -0.25 - even, patchy) *
          smoothstep(1, 0.55, slope) *
          smoothstep(0.4, 1.3, height + (wet ? 1.2 : low)) *
          (terrain === 'mountains' ? smoothstep(80, 45, height) : 1);
        if (hash(m, n, 105) > cover) continue;
        if (settled && this.#planter.townUse(x, z, 0.4) === 'used') continue;

        let plant = pick(sward.plants, hash(m, n, 106));
        if (wet && height < 0.75 && hash(m, n, 107) < 0.5) {
          plant = hash(m, n, 108) < 0.35 ? 'cattail' : 'reeds';
        } else if (height < 0.4 - low) {
          continue;
        } else {
          // Each flower has its own drifts. They like the sun.
          const kind = Math.floor(hash(m, n, 109) * sward.flowers.length);
          const flower = sward.flowers[kind];
          const drift =
            this.#drifts(x / 11 + kind * 61, z / 11) * 0.75 +
            this.#drifts(x / 70 + kind * 17, z / 70 + 9) * 0.6;
          const sunny = 1 - shade * 0.5;
          if (flower && drift > 0.72 - sward.drifts && hash(m, n, 110) < 0.7 * sunny)
            plant = flower;
        }
        // Ferns keep to the woods; outside them there is more grass.
        const isShady = plant === 'fern' || plant === 'fernB' || plant === 'litter';
        if (isShady && shade < 0.3 && terrain !== 'creek') plant = 'grassA';

        const own = HEIGHTS[plant];
        const lush = 0.72 + smoothstep(-0.6, 0.6, patchy) * 0.55;
        const tall =
          (own ?? sward.height * lush) *
          (0.72 + hash(m, n, 111) * 0.56) *
          (own ? 1 : smoothstep(-0.4, 5, road) * 0.45 + 0.55);
        const wide =
          (own ? own * 1.15 : 0.75 + sward.height * 0.5) * (0.85 + hash(m, n, 112) * 0.4);
        spots.push(x - originX, height - 0.04, z - originZ, hash(m, n, 113) * Math.PI);
        shapes.push(wide, tall, SMALL_PLANTS[plant], hash(m, n, 114));
        const r = blend(colours, x, z, 3, 0);
        const g = blend(colours, x, z, 3, 1);
        const bl = blend(colours, x, z, 3, 2);
        roots.push(r, g, bl);
        const { light, toward, share } = sward.tips;
        const vary = 0.86 + hash(m, n, 115) * 0.3;
        tipColours.push(
          (r * light * (1 - share) + toward.r * share) * vary,
          (g * light * (1 - share) + toward.g * share) * vary,
          (bl * light * (1 - share) + toward.b * share) * vary,
        );
        slopes.push(-dx, -dz);
        highest = Math.max(highest, height);
        lowest = Math.min(lowest, height);
      }
    }
    yield;
    let mesh: Mesh<InstancedBufferGeometry> | undefined;
    // From the highest lot to the lowest; see `#thin`.
    const order = Array.from({ length: spots.length / 4 }, (_, n) => n).sort(
      (a, b) => (shapes[b * 4 + 3] as number) - (shapes[a * 4 + 3] as number),
    );
    const lots = Float32Array.from(order, (n) => shapes[n * 4 + 3] as number);
    yield;
    if (spots.length > 0) {
      const geometry = new InstancedBufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        geometry.setAttribute(name, this.#tuft.getAttribute(name));
      }
      geometry.setIndex(this.#tuft.getIndex());
      const add = (name: string, values: number[], size: number): void => {
        const sorted = new Float32Array(values.length);
        order.forEach((from, to) => {
          for (let k = 0; k < size; k++) sorted[to * size + k] = values[from * size + k] as number;
        });
        geometry.setAttribute(name, new InstancedBufferAttribute(sorted, size));
      };
      add('aSpot', spots, 4);
      add('aShape', shapes, 4);
      add('aRoot', roots, 3);
      add('aTip', tipColours, 3);
      add('aSlope', slopes, 2);
      geometry.boundingSphere = new Sphere(
        new Vector3(0, (highest + lowest) / 2 + 0.5, 0),
        PATCH * 0.75 + (highest - lowest) / 2 + 1,
      );
      mesh = new Mesh(geometry, this.#material);
      mesh.position.set(originX, 0, originZ);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    const patch = { i, j, mesh, lots };
    this.#thin(patch);
    const key = `${i}:${j}`;
    const old = this.#patches.get(key)?.mesh;
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
    }
    this.#stale.delete(key);
    this.#patches.set(key, patch);
  }
}

/** Three upright cards crossing in the middle: one tuft, 1 m wide and high. */
function crossedCards(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const x = Math.cos(a) / 2;
    const z = Math.sin(a) / 2;
    const first = positions.length / 3;
    positions.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Picks a plant by a number from 0 to 1. */
function pick(mix: Sward['plants'], roll: number): SmallPlant {
  let left = roll * mix.reduce((sum, [, share]) => sum + share, 0);
  return mix.find(([, share]) => (left -= share) <= 0)?.[0] ?? 'grassA';
}
