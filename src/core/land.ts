/**
 * The land: what lies at any spot of the world, in metres. It turns the map
 * (world.ts) into ground to walk on: heights, water, rivers, and roads. See
 * docs/design/open-world.md.
 *
 * Nothing here is saved. `landOf` works everything out from the seed and the
 * world, and remembers the last result. Broad shapes are computed once on a
 * coarse grid; fine detail comes from noise when a spot is asked about, so
 * the land has no resolution limit.
 *
 * Depends on: noise.ts, geometry.ts, world.ts, culture.ts, roadPaths.ts,
 * townPlan.ts.
 */
import { TERRAINS, type Terrain } from './culture';
import { distanceSquared, distanceToEdge, isInside, type Point } from './geometry';
import { createNoise, layered, ridged, smoothstep } from './noise';
import { findRoadPaths, RoadIndex, type RoadHit, type RoadPath } from './roadPaths';
import { planTown, TOWN_RADIUS, type TownPlan } from './townPlan';
import { MAP_HEIGHT, MAP_WIDTH, settlementById, type Settlement, type World } from './world';

/** Metres in one unit of the world map. */
export const METRES = 10;
/** The size of the world in metres. */
export const LAND_WIDTH = MAP_WIDTH * METRES;
/** See `LAND_WIDTH`. */
export const LAND_HEIGHT = MAP_HEIGHT * METRES;

/** Spacing of the coarse grid, in metres. */
const CELL = 40;
/** How far the coarse grid reaches past the world on every side. */
const MARGIN = 600;
const COLUMNS = (LAND_WIDTH + 2 * MARGIN) / CELL + 1;
const ROWS = (LAND_HEIGHT + 2 * MARGIN) / CELL + 1;
/** Cells over which one kind of land melts into the next, per blur pass. */
const BLUR = 2;

/** The shape of each kind of land, in metres. */
const SHAPES: Readonly<Record<Terrain, { base: number; hills: number; ridges: number }>> = {
  plains: { base: 4, hills: 5, ridges: 0 },
  steppe: { base: 9, hills: 8, ridges: 0 },
  forest: { base: 8, hills: 12, ridges: 4 },
  hills: { base: 14, hills: 26, ridges: 14 },
  mountains: { base: 26, hills: 22, ridges: 120 },
  marsh: { base: 1.3, hills: 2.4, ridges: 0 },
};
/** How far apart hills and ridges are, in metres. */
const HILL_SIZE = 210;
const RIDGE_SIZE = 520;
/** Rivers follow the line where a very broad noise crosses zero. */
const RIVER_SIZE = 1100;
/** The depth of a river bed below the sea's level, in metres. */
const RIVER_DEPTH = 1.7;
/** Rivers run only in land with a base lower than this. */
const RIVER_MAX_BASE = 13;
/** The sea floor's lowest point. */
const SEA_FLOOR = -16;
/** Settlements keep at least this far above the water. */
const TOWN_MIN_LEVEL = 2.4;

/** Half the width of the levelled strip under each kind of road, and where its banks end. */
export const ROAD_HALF_WIDTH = { road: 2.6, track: 1.7 } as const;
const ROAD_BANK = 13;

/** Water deeper than this cannot be walked through. */
export const WADING_DEPTH = 0.55;
/** Ground rising more than this many metres per metre is too steep to climb. */
export const MAX_SLOPE = 1.15;

/** What the ground is like at a spot, for drawing it and for walking on it. */
export interface Ground {
  height: number;
  /** Metres to the edge of the nearest road's surface; negative on the road. Infinity if far. */
  road: number;
  /** How much each kind of land shapes this spot, in the order of `TERRAINS`. Adds up to 1. */
  terrain: number[];
}

/** The land of one world. */
export class Land {
  readonly world: World;
  /** The way every land road takes. */
  readonly roads: readonly RoadPath[];
  /** Settlements in metres, with the level each is built on. */
  readonly towns: readonly {
    settlement: Settlement;
    x: number;
    z: number;
    level: number;
    radius: number;
  }[];

  readonly #seed: string;
  readonly #hills;
  readonly #ridges;
  readonly #detail;
  readonly #river;
  /** Metres inland from the coast; negative at sea. */
  readonly #shore = new Float32Array(COLUMNS * ROWS);
  readonly #base = new Float32Array(COLUMNS * ROWS);
  readonly #hillSize = new Float32Array(COLUMNS * ROWS);
  readonly #ridgeSize = new Float32Array(COLUMNS * ROWS);
  readonly #terrain = TERRAINS.map(() => new Float32Array(COLUMNS * ROWS));
  readonly #roadIndex: RoadIndex;
  readonly #plans = new Map<string, TownPlan>();

  constructor(seed: string, world: World) {
    this.world = world;
    this.#seed = seed;
    this.#hills = createNoise(`hills:${seed}`);
    this.#ridges = createNoise(`ridges:${seed}`);
    this.#detail = createNoise(`detail:${seed}`);
    this.#river = createNoise(`river:${seed}`);
    this.#shapeLand();
    this.towns = world.settlements.map((settlement) => {
      const x = settlement.x * METRES;
      const z = settlement.y * METRES;
      const level = Math.max(TOWN_MIN_LEVEL, this.#rawHeight(x, z));
      return { settlement, x, z, level, radius: TOWN_RADIUS[settlement.kind] };
    });
    // Roads are laid over the land as it is with only the settlements levelled.
    this.roads = findRoadPaths(world, (x, z) => this.#townHeight(x, z));
    this.#roadIndex = new RoadIndex(this.roads, ROAD_BANK + ROAD_HALF_WIDTH.road);
  }

  /** The height of the ground, in metres above the sea. Below 0 it is under water. */
  heightAt(x: number, z: number): number {
    return this.#withRoad(x, z, this.#roadIndex.nearest(x, z));
  }

  /** The height of the earth itself: like `heightAt`, but under bridges instead of on them. */
  bedAt(x: number, z: number): number {
    const hit = this.#roadIndex.nearest(x, z);
    return this.#withRoad(x, z, hit?.bridge ? undefined : hit);
  }

  /** Everything about the ground at a spot. */
  groundAt(x: number, z: number): Ground {
    const hit = this.#roadIndex.nearest(x, z);
    return {
      height: this.#withRoad(x, z, hit),
      road: hit ? hit.distance - ROAD_HALF_WIDTH[hit.kind] : Infinity,
      terrain: this.#terrain.map((field) => sample(field, x, z)),
    };
  }

  /** The kind of land that shapes a spot the most. */
  terrainAt(x: number, z: number): Terrain {
    let best = 0;
    let most = -1;
    this.#terrain.forEach((field, i) => {
      const weight = sample(field, x, z);
      if (weight > most) [best, most] = [i, weight];
    });
    // Safe: `best` is an index of TERRAINS.
    return TERRAINS[best] as Terrain;
  }

  /** Metres inland from the coast; negative at sea. */
  shoreAt(x: number, z: number): number {
    return sample(this.#shore, x, z);
  }

  /** The nearest road within about 15 metres, if any. */
  roadAt(x: number, z: number): RoadHit | undefined {
    return this.#roadIndex.nearest(x, z);
  }

  /** The settlement whose streets a spot is in, if any. */
  townAt(x: number, z: number): (typeof this.towns)[number] | undefined {
    return this.towns.find((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < t.radius ** 2);
  }

  /** The layout of a settlement. Worked out when first asked for. */
  planOf(settlementId: string): TownPlan {
    let plan = this.#plans.get(settlementId);
    if (!plan) {
      const settlement = settlementById(this.world, settlementId);
      plan = planTown(
        this.#seed,
        settlement,
        this.roads,
        (x, z) => this.heightAt(x, z),
        settlementId === this.world.startId,
      );
      this.#plans.set(settlementId, plan);
    }
    return plan;
  }

  /** Whether someone can stand at a spot: inside the world, not in deep water or a wall. */
  canStand(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x > LAND_WIDTH || z > LAND_HEIGHT) return false;
    if (this.heightAt(x, z) < -WADING_DEPTH) return false;
    for (const town of this.towns) {
      const reach = town.radius * 1.6;
      if (Math.abs(town.x - x) < reach && Math.abs(town.z - z) < reach) {
        if (this.planOf(town.settlement.id).blocks(x, z)) return false;
      }
    }
    return true;
  }

  /** Whether someone can walk a straight line, checking every half metre. */
  canWalk(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    const length = Math.sqrt((toX - fromX) ** 2 + (toZ - fromZ) ** 2);
    const steps = Math.max(1, Math.ceil(length / 0.5));
    let height = this.heightAt(fromX, fromZ);
    for (let i = 1; i <= steps; i++) {
      const x = fromX + ((toX - fromX) * i) / steps;
      const z = fromZ + ((toZ - fromZ) * i) / steps;
      if (!this.canStand(x, z)) return false;
      const next = this.heightAt(x, z);
      // Only climbing is limited: anyone can scramble down.
      if (next - height > (MAX_SLOPE * length) / steps) return false;
      height = next;
    }
    return true;
  }

  /** The land before anyone built on it. */
  #rawHeight(x: number, z: number): number {
    // The fine raggedness of the coast is too small for the coarse grid.
    const shore = sample(this.#shore, x, z) + layered(this.#detail, x / 90, z / 90, 2) * 26;
    const inland = smoothstep(-10, 260, shore);
    const base = sample(this.#base, x, z);
    const beach = shore > 0 ? Math.min(1.1, shore * 0.045) : Math.max(SEA_FLOOR, shore * 0.09);
    const hills = layered(this.#hills, x / HILL_SIZE, z / HILL_SIZE, 4);
    const ridgeSize = sample(this.#ridgeSize, x, z);
    const ridges =
      ridgeSize > 0.5 ? ridged(this.#ridges, x / RIDGE_SIZE, z / RIDGE_SIZE, 4) * ridgeSize : 0;
    const bumps = layered(this.#detail, x / 19, z / 19, 2) * 0.55;
    const height = beach + inland * (base + hills * sample(this.#hillSize, x, z) + ridges + bumps);

    // Rivers cut down to just below the sea's level, so their water is level.
    const lowland = smoothstep(RIVER_MAX_BASE, 7, base + ridges) * smoothstep(-30, 40, shore);
    if (lowland <= 0) return height;
    const course = Math.abs(
      this.#river(x / RIVER_SIZE, z / RIVER_SIZE) + this.#river(x / 170, z / 170) * 0.035,
    );
    const valley = smoothstep(0.1, 0.012, course) * lowland;
    const bed = smoothstep(0.02, 0.006, course) * lowland;
    const shallow = height + (Math.min(height, 0.9) - height) * valley;
    return shallow + (-RIVER_DEPTH - shallow) * bed;
  }

  /** The land with the ground under settlements levelled, but not quite flat. */
  #townHeight(x: number, z: number): number {
    return this.#levelled(x, z)[0];
  }

  /** The height of the ground, and how far it is levelled for a settlement, from 0 to 1. */
  #levelled(x: number, z: number): readonly [height: number, levelled: number] {
    const raw = this.#rawHeight(x, z);
    let most = 0;
    let weights = 0;
    let grounds = 0;
    for (const town of this.towns ?? []) {
      const reach = town.radius * 1.75;
      const dx = town.x - x;
      const dz = town.z - z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const weight = smoothstep(reach, town.radius * 1.02, Math.sqrt(dx * dx + dz * dz));
      // A little of the old shape remains, but never enough to flood a street.
      const ground = town.level + Math.max(-0.7, Math.min(0.9, (raw - town.level) * 0.07));
      // Where the outskirts of two settlements meet, they share the ground.
      weights += weight * weight;
      grounds += ground * weight * weight;
      most = Math.max(most, weight);
    }
    if (weights === 0) return [raw, 0];
    return [raw + (grounds / weights - raw) * most, most];
  }

  /** The height of the ground, blended into a road beside it. In a settlement it is level already. */
  #withRoad(x: number, z: number, hit: RoadHit | undefined): number {
    const [height, levelled] = this.#levelled(x, z);
    if (!hit) return height;
    // A bridge has edges: beside it is the water, not a bank.
    if (hit.bridge) {
      const onDeck = hit.distance <= ROAD_HALF_WIDTH[hit.kind] + 0.3;
      return onDeck ? Math.max(height, hit.height) : height;
    }
    const onRoad = smoothstep(ROAD_BANK, ROAD_HALF_WIDTH[hit.kind], hit.distance) * (1 - levelled);
    return height + (hit.height - height) * onRoad;
  }

  /** Fills the coarse grid: coast distance, and the blended shape of each region. */
  #shapeLand(): void {
    const { world } = this;
    const warp = createNoise(`warp:${this.#seed}`);
    const regionShape = world.regions.map((r) => TERRAINS.indexOf(r.terrain));
    const continentOf = new Map(world.countries.map((c) => [c.id, c.continentId]));
    const regionContinent = world.regions.map((r) => continentOf.get(r.countryId));

    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const i = row * COLUMNS + column;
        const x = (column * CELL - MARGIN) / METRES;
        const y = (row * CELL - MARGIN) / METRES;
        // Bending the map before reading it makes ragged coasts and borders.
        const p: Point = {
          x: x + layered(warp, x / 34, y / 34, 4) * 13,
          y: y + layered(warp, x / 34 + 50, y / 34 + 50, 4) * 13,
        };
        let shore = -Infinity;
        let continentId = '';
        for (const continent of world.continents) {
          const edge = distanceToEdge(p, continent.coast) * METRES;
          const inland = isInside(p, continent.coast) ? edge : -edge;
          if (inland > shore) [shore, continentId] = [inland, continent.id];
        }
        this.#shore[i] = shore;

        let nearest = 0;
        let best = Infinity;
        world.regions.forEach((region, r) => {
          if (regionContinent[r] !== continentId) return;
          const d = distanceSquared(region.site, p);
          if (d < best) [best, nearest] = [d, r];
        });
        const field = this.#terrain[regionShape[nearest] ?? 0];
        if (field) field[i] = 1;
      }
    }
    for (const field of this.#terrain) {
      blur(field);
      blur(field);
    }
    TERRAINS.forEach((terrain, t) => {
      const shape = SHAPES[terrain];
      // Safe: every terrain has a field of the same size as the others.
      const weights = this.#terrain[t] as Float32Array;
      weights.forEach((weight, i) => {
        this.#base[i] = (this.#base[i] as number) + weight * shape.base;
        this.#hillSize[i] = (this.#hillSize[i] as number) + weight * shape.hills;
        this.#ridgeSize[i] = (this.#ridgeSize[i] as number) + weight * shape.ridges;
      });
    });
  }
}

/** Reads a coarse grid at a spot, blending the four cells around it. */
function sample(field: Float32Array, x: number, z: number): number {
  const u = Math.max(0, Math.min(COLUMNS - 1.001, (x + MARGIN) / CELL));
  const v = Math.max(0, Math.min(ROWS - 1.001, (z + MARGIN) / CELL));
  const column = Math.floor(u);
  const row = Math.floor(v);
  const fu = u - column;
  const fv = v - row;
  const i = row * COLUMNS + column;
  // Safe: the clamps above keep all four cells inside the grid.
  const a = field[i] as number;
  const b = field[i + 1] as number;
  const c = field[i + COLUMNS] as number;
  const d = field[i + COLUMNS + 1] as number;
  return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
}

/** Averages each cell with its neighbours, along rows and then along columns. */
function blur(field: Float32Array): void {
  const along = (count: number, lines: number, step: number, lineStep: number): void => {
    const line = new Float32Array(count);
    for (let l = 0; l < lines; l++) {
      for (let i = 0; i < count; i++) line[i] = field[l * lineStep + i * step] as number;
      const at = (i: number): number => line[Math.max(0, Math.min(count - 1, i))] as number;
      let sum = 0;
      for (let i = -BLUR; i <= BLUR; i++) sum += at(i);
      for (let i = 0; i < count; i++) {
        field[l * lineStep + i * step] = sum / (2 * BLUR + 1);
        sum += at(i + BLUR + 1) - at(i - BLUR);
      }
    }
  };
  along(COLUMNS, ROWS, 1, COLUMNS);
  along(ROWS, COLUMNS, COLUMNS, 1);
}

/** The lands already worked out, forgotten when their world is no longer used. */
const lands = new WeakMap<World, Land>();

/** The land of a game. Takes a moment the first time for each world. */
export function landOf(game: { readonly seed: string; readonly world: World }): Land {
  let land = lands.get(game.world);
  if (!land) {
    land = new Land(game.seed, game.world);
    lands.set(game.world, land);
  }
  return land;
}
