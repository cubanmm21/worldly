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
 * The first village has a fixed layout (layout.ts). The template world, where
 * the game is played (handwork.ts), also has settlements and sites (sites.ts)
 * made by hand. All of that is data, so whoever loads the game data hands it
 * over once with `useHandmade`.
 *
 * Depends on: noise.ts, geometry.ts, world.ts, culture.ts, roadPaths.ts,
 * townPlan.ts, layout.ts, region.ts (types), sites.ts, stretches.ts, caves.ts, handwork.ts (the seed),
 * worldgen.ts.
 */
import { ceilingOf, isRoofed } from './caves';
import { TERRAINS, type Culture, type Terrain } from './culture';
import { distanceSquared, distanceToEdge, isInside, type Point } from './geometry';
import { TEMPLATE_SEED } from './handwork';
import { frameToward, offMap, onMap, placeLayout, wayOut, type Frame, type Layout } from './layout';
import type { Region } from './region';
import { createNoise, layered, ridged, smoothstep } from './noise';
import {
  findRoadPaths,
  layWay,
  RoadIndex,
  type RoadHit,
  type RoadPath,
  type Way,
} from './roadPaths';
import { Sites, type PlacedSite, type Site } from './sites';
import { Stretches, type Share } from './stretches';
import { planTown, TOWN_RADIUS, type Spot, type TownPlan } from './townPlan';
import { MAP_HEIGHT, MAP_WIDTH, settlementById, type Settlement, type World } from './world';
import { generateWorld } from './worldgen';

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
/** How far the levelled ground under an ordinary settlement reaches, and where it ends, in radii. */
const TOWN_LEVELLED = [1.02, 1.75] as const;
/** Metres past a fixed layout over which its levelled ground melts into the land. */
const LAYOUT_BANK = 54;
/** Metres past a fixed layout that other roads keep clear of it. */
const LAYOUT_CLEARANCE = 6;
/** Fields around an ordinary settlement lie within this many of its radii. */
const TOWN_EXTENT = 2.2;
/** How far a hidden camp keeps from roads, from other settlements, and how level its ground must be. */
const HIDDEN = { fromRoad: 60, fromTown: 60, level: 1.6, size: 14 } as const;
/** The last stretch of a road into a settlement, and the room it keeps from others there, in metres. */
export const WAY_IN = 236;
const WAY_IN_ROOM = 30;
/** Settlements keep at least this far above the water. */
const TOWN_MIN_LEVEL = 2.4;

/** Half the width of the levelled strip under each kind of road, and where its banks end. */
export const ROAD_HALF_WIDTH = { road: 2.6, track: 1.7, path: 0.5 } as const;
/** How high the side of a bridge can be for someone to step up onto it, in metres. */
const BRIDGE_STEP = 0.9;
/** How far from its middle a bridge carries someone. */
const DECK = {
  road: ROAD_HALF_WIDTH.road + 0.3,
  track: ROAD_HALF_WIDTH.track + 0.3,
  path: 1,
} as const;
const ROAD_BANK = 13;

/** How high someone's eyes are, in metres, and how many spots on the way are checked for hills. */
const EYES = 2;
const SIGHT_STEPS = 24;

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
  /** What was chosen to grow here by hand instead, and how much of the spot it has. Mostly empty. */
  wild: readonly Share[];
}

/** What was made by hand in the template world, besides the first village. */
export interface Handmade {
  /** Layouts of settlements, by ID. That of the first village may be among them. */
  readonly layouts: Readonly<Record<string, Layout>>;
  readonly sites: Readonly<Record<string, Site>>;
  /** For the ways and stretches in them. */
  readonly region: Readonly<Record<string, Region>>;
}

/** Something that stands in the way for now, such as a shut door (devices.ts): a box, turned. */
export interface Barrier {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** The way its front looks, as a unit vector. */
  readonly faceX: number;
  readonly faceZ: number;
  /** Half its width and depth in metres, with room for a body. */
  readonly halfWide: number;
  readonly halfDeep: number;
}
/** Side of a square of the index of barriers, in metres. */
const BARRIER_SQUARE = 16;

/** The roof over a spot. */
export interface Roof {
  readonly site: PlacedSite;
  /** From 0, as light as outside, to 1, pitch black. */
  readonly dark: number;
  /** Their heights above the sea, in metres. */
  readonly floor: number;
  readonly ceiling: number;
}

/** A settlement laid out by hand, and how its map lies in the world. */
interface Fixed {
  readonly layout: Layout;
  readonly frame: Frame;
  /** Where the main road into the first village comes from. */
  readonly fromId: string | undefined;
  hidden?: Frame | undefined;
}

/** The land of one world. */
export class Land {
  readonly world: World;
  /** The way every land road takes. */
  readonly roads: readonly RoadPath[];
  /** Ways drawn by hand, which lead to no settlement. */
  readonly ways: readonly (Way & { readonly id: string })[];
  /** Settlements in metres, with the level each is built on. */
  readonly towns: readonly {
    settlement: Settlement;
    x: number;
    z: number;
    level: number;
    /** How far its houses reach. */
    radius: number;
    /** How far it counts as the same place, with any camps around it. */
    reach: number;
    /** How far anything that belongs to it can lie, fields and hidden camps too. */
    extent: number;
    /** Whether it was laid out by hand. */
    isFixed: boolean;
  }[];
  /** The map of the region: it lies on the first village, with the main road in as south. */
  readonly home: Frame;
  /** Everything about the places made by hand outside the settlements. */
  readonly sites: Sites;
  /** The parts of the land whose growth was chosen by hand. */
  readonly #stretches: Stretches;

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
  /** The settlements laid out by hand, by ID. */
  readonly #fixed = new Map<string, Fixed>();
  /** Settlements whose camps are gone, and the state that this was read from. */
  readonly #struck = new Set<string>();
  #noted: Readonly<Record<string, string>> | undefined;

  /**
   * `layout` is that of the first village; without one it is laid out by
   * chance. `made` is what else was made by hand, for the template world.
   */
  constructor(seed: string, world: World, layout?: Layout, made?: Handmade) {
    this.world = world;
    this.#seed = seed;
    this.#hills = createNoise(`hills:${seed}`);
    this.#ridges = createNoise(`ridges:${seed}`);
    this.#detail = createNoise(`detail:${seed}`);
    this.#river = createNoise(`river:${seed}`);
    this.#shapeLand();
    const from = roadInFrom(world, world.startId);
    const inMetres = ({ x, y }: Settlement): Spot => ({ x: x * METRES, z: y * METRES });
    this.home = frameToward(inMetres(settlementById(world, world.startId)), inMetres(from));
    if (layout) this.#fixed.set(world.startId, { layout, frame: this.home, fromId: from.id });
    for (const own of Object.values(made?.layouts ?? {})) {
      const settlement = world.settlements.find((s) => s.id === own.home);
      // A layout for a settlement that is not there is left out; a test says so.
      if (!settlement || settlement.id === world.startId) continue;
      const frame = { ...this.home, ...inMetres(settlement) };
      this.#fixed.set(settlement.id, { layout: own, frame, fromId: undefined });
    }
    this.towns = world.settlements.map((settlement) => {
      const { x, z } = inMetres(settlement);
      const fixed = this.#fixed.get(settlement.id)?.layout;
      const radius = fixed?.radius ?? TOWN_RADIUS[settlement.kind];
      const raw = fixed ? this.#meanHeight(x, z, fixed.reach) : this.#rawHeight(x, z);
      return {
        settlement,
        x,
        z,
        level: Math.max(TOWN_MIN_LEVEL, raw),
        radius,
        reach: fixed?.reach ?? radius,
        extent: fixed ? (fixed.hidden?.distance[1] ?? fixed.reach) + 40 : radius * TOWN_EXTENT,
        isFixed: fixed !== undefined,
      };
    });
    this.sites = new Sites(
      Object.values(made?.sites ?? {}),
      this.home,
      (x, z) => this.#levelled(x, z)[0],
    );
    // Roads are laid over the land as it is with only the settlements and sites on it.
    this.roads = findRoadPaths(world, (x, z) => this.sites.shaped(x, z, this.#levelled(x, z)[0]), {
      wayOut: (fromId, toId) => this.#wayOut(fromId, toId),
      covers: (x, z) => this.#covers(x, z),
    });
    this.#stretches = new Stretches(
      Object.values(made?.region ?? {}).flatMap((r) => r.stretches),
      this.home,
    );
    const drawn = Object.values(made?.region ?? {}).flatMap((r) => r.ways);
    this.ways = drawn.map(({ id, kind, line }) => {
      const spots = line.map((at) => this.onMap(at));
      const heightAt = (x: number, z: number): number =>
        this.sites.shaped(x, z, this.#levelled(x, z)[0]);
      return { id, ...layWay(spots, kind, heightAt) };
    });
    this.#roadIndex = new RoadIndex(
      [...this.roads, ...this.ways],
      ROAD_BANK + ROAD_HALF_WIDTH.road,
      DECK,
    );
    const start = this.#fixed.get(world.startId);
    if (start) start.hidden = this.#hiddenPlace(start);
  }

  /** The height of the ground, in metres above the sea. Below 0 it is under water. */
  heightAt(x: number, z: number): number {
    return this.#withCave(x, z, this.#withRoad(x, z, this.#roadIndex.nearest(x, z)));
  }

  /** Like `heightAt`, but with the roofs of caves on: how the land looks from outside. */
  coverAt(x: number, z: number): number {
    const height = this.#withRoad(x, z, this.#roadIndex.nearest(x, z));
    return this.sites.hollowed(x, z, height, true);
  }

  /** The roof over a spot, if there is one: how dark it is under it, and how high it is. */
  roofAt(x: number, z: number): Roof | undefined {
    const found = this.sites.caveAt(x, z);
    if (!found || !isRoofed(found.hollow)) return undefined;
    const { placed, hollow } = found;
    return {
      site: placed,
      dark: hollow.dark,
      floor: hollow.floor,
      ceiling: ceilingOf(hollow),
    };
  }

  /** The site a spot is in, if any. */
  siteAt(x: number, z: number): PlacedSite | undefined {
    return this.sites.at(x, z);
  }

  /** Where a place on the map of the region lies in the world, in metres. */
  onMap(at: readonly [east: number, north: number]): Spot {
    return onMap(this.home, at);
  }

  /** Where a spot of the world lies on the map of the region: the way back from `onMap`. */
  offMap(spot: Spot): [east: number, north: number] {
    return offMap(this.home, spot);
  }

  /** Whether something `rise` metres tall at one spot can be seen from another, over the hills. */
  sees(from: Spot, to: Spot, rise: number): boolean {
    const eye = this.heightAt(from.x, from.z) + EYES;
    const top = this.coverAt(to.x, to.z) + rise;
    for (let i = 1; i < SIGHT_STEPS; i++) {
      const t = i / SIGHT_STEPS;
      const ground = this.coverAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t);
      if (ground > eye + (top - eye) * t) return false;
    }
    return true;
  }

  /** The height of the earth itself: like `heightAt`, but under bridges instead of on them. */
  bedAt(x: number, z: number): number {
    const hit = this.#roadIndex.nearest(x, z);
    return this.#withCave(x, z, this.#withRoad(x, z, hit?.bridge ? undefined : hit));
  }

  /** Everything about the ground at a spot. */
  groundAt(x: number, z: number): Ground {
    const hit = this.#roadIndex.nearest(x, z);
    return {
      height: this.#withCave(x, z, this.#withRoad(x, z, hit)),
      road: hit ? hit.distance - ROAD_HALF_WIDTH[hit.kind] : Infinity,
      terrain: this.#terrain.map((field) => sample(field, x, z)),
      wild: this.#stretches.at(x, z),
    };
  }

  /** How dim and misty it is under the trees at a spot, from 0, as in the open, to 1. */
  gloomAt(x: number, z: number): number {
    return this.#stretches.gloomAt(x, z);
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

  /** The settlement whose streets or camps a spot is in, if any. */
  townAt(x: number, z: number): (typeof this.towns)[number] | undefined {
    return this.towns.find((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < t.reach ** 2);
  }

  /** Metres to the nearest part of a settlement: its streets, or a camp far off. */
  metresTo(town: (typeof this.towns)[number], x: number, z: number): number {
    const away = Math.sqrt((town.x - x) ** 2 + (town.z - z) ** 2) - town.reach;
    const hidden = town.isFixed ? this.#fixed.get(town.settlement.id)?.hidden : undefined;
    if (!hidden) return away;
    return Math.min(away, Math.sqrt((hidden.x - x) ** 2 + (hidden.z - z) ** 2) - HIDDEN.size);
  }

  /** The layout of a settlement. Worked out when first asked for. */
  planOf(settlementId: string): TownPlan {
    let plan = this.#plans.get(settlementId);
    if (!plan) {
      const settlement = settlementById(this.world, settlementId);
      const fixed = this.#fixed.get(settlementId);
      plan = planTown(
        this.#seed,
        settlement,
        this.roads,
        (x, z) => this.heightAt(x, z),
        fixed &&
          placeLayout(
            fixed.layout,
            fixed.frame,
            outwardFrom(roadInto(this, settlementId), settlementId),
            fixed.hidden,
          ),
      );
      this.#plans.set(settlementId, plan);
    }
    return plan;
  }

  /**
   * Takes the camps of settlements that burn, or have burnt, off the land: the army left
   * with everything it had. Called by `landOf`, so that a land is always that of the game
   * asked about.
   */
  noteFires(places: Readonly<Record<string, string>>): void {
    if (places === this.#noted) return;
    this.#noted = places;
    this.#struck.clear();
    for (const [id, { layout }] of this.#fixed) {
      if ((places[layout.id] ?? 'whole') !== 'whole') this.#struck.add(id);
    }
  }

  /** Barriers by the squares they touch, and what they were made from. */
  #barriers = new Map<number, Barrier[]>();
  #barred = '';

  /**
   * Has these barriers stand in the way from now on, and no others. As with fires, whoever
   * works on a game says so first, since games in the same world share its land.
   */
  noteBarriers(barriers: readonly Barrier[]): void {
    const key = barriers.map((b) => `${b.id}:${b.x}:${b.z}:${b.halfWide}`).join();
    if (key === this.#barred) return;
    this.#barred = key;
    this.#barriers = new Map();
    for (const barrier of barriers) {
      const { x, z, halfWide, halfDeep } = barrier;
      const reach = halfWide + halfDeep;
      const square = (metres: number): number => Math.floor(metres / BARRIER_SQUARE);
      for (let sz = square(z - reach); sz <= square(z + reach); sz++) {
        for (let sx = square(x - reach); sx <= square(x + reach); sx++) {
          const squareKey = sz * 4096 + sx;
          this.#barriers.set(squareKey, [...(this.#barriers.get(squareKey) ?? []), barrier]);
        }
      }
    }
  }

  /** What bars the way at a spot for now: a shut door, for example. */
  barrierAt(x: number, z: number): Barrier | undefined {
    if (this.#barriers.size === 0) return undefined;
    return this.#barriers
      .get(Math.floor(z / BARRIER_SQUARE) * 4096 + Math.floor(x / BARRIER_SQUARE))
      ?.find((b) => {
        const [dx, dz] = [x - b.x, z - b.z];
        return (
          Math.abs(dx * b.faceX + dz * b.faceZ) < b.halfDeep &&
          Math.abs(dz * b.faceX - dx * b.faceZ) < b.halfWide
        );
      });
  }

  /** Whether someone can stand at a spot: inside the world, not in deep water, a wall, or a shut door. */
  canStand(x: number, z: number): boolean {
    return this.isOpen(x, z) && !this.barrierAt(x, z);
  }

  /** The same, whatever is shut there for now. Places are worked out with it, once for good. */
  isOpen(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x > LAND_WIDTH || z > LAND_HEIGHT) return false;
    if (this.heightAt(x, z) < -WADING_DEPTH) return false;
    for (const town of this.towns) {
      if (Math.abs(town.x - x) < town.extent && Math.abs(town.z - z) < town.extent) {
        const plan = this.planOf(town.settlement.id);
        const isStruck = plan.blocksOnceStruck && this.#struck.has(town.settlement.id);
        if (isStruck ? plan.blocksOnceStruck(x, z) : plan.blocks(x, z)) return false;
      }
    }
    return !this.sites.blocks(x, z);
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
      const climb = next - height;
      if (climb > (MAX_SLOPE * length) / steps) {
        // One can step up onto a bridge from beside it.
        if (climb > BRIDGE_STEP || !this.#roadIndex.nearest(x, z)?.bridge) return false;
      }
      height = next;
    }
    return true;
  }

  /** The way a road leaves a settlement laid out by hand toward another. */
  #wayOut(fromId: string, toId: string): Spot[] {
    const fixed = this.#fixed.get(fromId);
    if (!fixed) return [];
    const to = settlementById(this.world, toId);
    const toward = { x: to.x * METRES, z: to.y * METRES };
    return wayOut(fixed.layout, fixed.frame, toward, toId === fixed.fromId);
  }

  /** Whether a spot belongs to something laid out by hand, so that roads go around it. */
  #covers(x: number, z: number): boolean {
    for (const { layout, frame } of this.#fixed.values()) {
      const reach = layout.reach + LAYOUT_CLEARANCE;
      if ((frame.x - x) ** 2 + (frame.z - z) ** 2 < reach * reach) return true;
    }
    return this.sites.covers(x, z);
  }

  /**
   * Where a hidden camp lies: dry, level ground far from roads and other
   * settlements, that can be walked to straight from the first village's
   * outskirts. In a dip or a wood if there is one.
   */
  #hiddenPlace(home: Fixed): Frame | undefined {
    if (!home.layout.hidden) return undefined;
    const { at, distance } = home.layout.hidden;
    if (at) {
      // Where the story has it, if this world has room for it there.
      const spot = onMap(home.frame, at);
      const [dx, dz] = [spot.x - home.frame.x, spot.z - home.frame.z];
      const away = Math.sqrt(dx * dx + dz * dz);
      const way = { x: dx / away, z: dz / away };
      if (this.#hides(spot.x, spot.z, way, away, home.layout.reach) > -Infinity) {
        return frameToward(spot, home.frame);
      }
    }
    const [near, far] = distance;
    let best: Frame | undefined;
    let most = -Infinity;
    for (let i = 0; i < 48; i++) {
      // Around a square, pushed out to a circle: not quite even, but exact.
      const side = Math.floor(i / 12);
      const t = ((i % 12) / 12) * 2 - 1;
      const [a, b] = (
        [
          [1, t],
          [-t, 1],
          [-1, -t],
          [t, -1],
        ] as const
      )[side as 0 | 1 | 2 | 3];
      const long = Math.sqrt(a * a + b * b);
      for (let step = 0; step <= 4; step++) {
        const away = near + ((far - near) * step) / 4;
        const x = home.frame.x + (a / long) * away;
        const z = home.frame.z + (b / long) * away;
        const score = this.#hides(x, z, { x: a / long, z: b / long }, away, home.layout.reach);
        if (score > most) {
          most = score;
          best = frameToward({ x, z }, home.frame);
        }
      }
    }
    // Its back is to the village, and its way in on the far side.
    return best;
  }

  /** How well a camp is hidden at a spot `away` metres from the village, in a direction. */
  #hides(x: number, z: number, way: Spot, away: number, reach: number): number {
    if (x < 200 || z < 200 || x > LAND_WIDTH - 200 || z > LAND_HEIGHT - 200) return -Infinity;
    if (this.#roadIndex.nearest(x, z)) return -Infinity;
    const isNearTown = this.towns.some(
      (t) =>
        t.settlement.id !== this.world.startId &&
        (t.x - x) ** 2 + (t.z - z) ** 2 <
          (Math.max(t.reach, t.radius * TOWN_EXTENT) + HIDDEN.fromTown) ** 2,
    );
    const isNearSite = this.sites.all.some(
      (s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.reach + HIDDEN.fromTown) ** 2,
    );
    if (isNearTown || isNearSite) return -Infinity;
    const height = this.heightAt(x, z);
    let [uneven, around] = [0, 0];
    for (const [a, b] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const close = this.heightAt(x + a * HIDDEN.size * 0.7, z + b * HIDDEN.size * 0.7);
      uneven = Math.max(uneven, Math.abs(close - height));
      // No steps in the middle of it either.
      let step = height;
      for (let out = 1; out <= HIDDEN.size * 0.7; out++) {
        const next = this.heightAt(x + a * out, z + b * out);
        if (Math.abs(next - step) > MAX_SLOPE * 0.8) return -Infinity;
        step = next;
      }
      // Dry on every side, and in the corners between them.
      const corner = this.heightAt(
        x + (a - b) * HIDDEN.size * 0.75,
        z + (a + b) * HIDDEN.size * 0.75,
      );
      if (Math.min(close, corner) < 0.6) return -Infinity;
      around += this.heightAt(x + a * 45, z + b * 45) / 4;
      if (this.#roadIndex.nearest(x + a * HIDDEN.fromRoad, z + b * HIDDEN.fromRoad))
        return -Infinity;
    }
    // Someone who looks for it must be able to get there, and back.
    let last = height;
    for (let back = 2; away - back > reach; back += 2) {
      const next = this.heightAt(x - way.x * back, z - way.z * back);
      if (next < -WADING_DEPTH || Math.abs(next - last) > MAX_SLOPE * 1.6) return -Infinity;
      last = next;
    }
    const wood = sample(this.#terrain[TERRAINS.indexOf('forest')] as Float32Array, x, z);
    const level = uneven > HIDDEN.level ? (uneven - HIDDEN.level) * 6 : uneven;
    return Math.min(6, around - height) + wood * 5 - level;
  }

  /** The mean height of the land before anyone built on it, within a distance. */
  #meanHeight(x: number, z: number, reach: number): number {
    let sum = 0;
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        sum += Math.max(0, this.#rawHeight(x + (i * reach) / 3, z + (j * reach) / 3));
      }
    }
    return sum / 25;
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

  /** The height of the ground, and how far it is levelled for a settlement, from 0 to 1. */
  #levelled(x: number, z: number): readonly [height: number, levelled: number] {
    const raw = this.#rawHeight(x, z);
    let most = 0;
    let weights = 0;
    let grounds = 0;
    for (const town of this.towns ?? []) {
      // Under a fixed layout, everything stands on level ground: its camps too.
      const { isFixed } = town;
      const full = isFixed ? town.reach : town.radius * TOWN_LEVELLED[0];
      const reach = isFixed ? town.reach + LAYOUT_BANK : town.radius * TOWN_LEVELLED[1];
      const dx = town.x - x;
      const dz = town.z - z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const away = Math.sqrt(dx * dx + dz * dz);
      const weight = smoothstep(reach, full, away);
      // A little of the old shape remains, but never enough to flood a street.
      // Outside the houses of a fixed layout, more of it does.
      const loose = isFixed ? smoothstep(town.radius, town.reach, away) : 0;
      const ground =
        town.level +
        Math.max(
          -0.7 - 0.4 * loose,
          Math.min(0.9 + 1.6 * loose, (raw - town.level) * (0.07 + 0.11 * loose)),
        );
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
    const [level, levelled] = this.#levelled(x, z);
    const height = this.sites.shaped(x, z, level);
    if (!hit) return height;
    // A bridge has edges: beside it is the water, not a bank.
    if (hit.bridge) {
      const onDeck = hit.distance <= DECK[hit.kind];
      return onDeck ? Math.max(height, hit.height) : height;
    }
    const onRoad = smoothstep(ROAD_BANK, ROAD_HALF_WIDTH[hit.kind], hit.distance) * (1 - levelled);
    return height + (hit.height - height) * onRoad;
  }

  #withCave(x: number, z: number, height: number): number {
    return this.sites.hollowed(x, z, height, false);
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

/**
 * The road a stranger comes into a settlement by: the first that keeps clear
 * of other settlements on its last stretch, or else simply the first. A fixed
 * layout has its south on this side, and the story begins on it.
 */
export function roadInto(land: Land, settlementId: string): RoadPath {
  const fromId = roadInFrom(land.world, settlementId).id;
  const road = land.roads.find(
    (r) =>
      (r.from === settlementId && r.to === fromId) || (r.to === settlementId && r.from === fromId),
  );
  if (!road) throw new Error(`No road leads to "${settlementId}".`);
  return road;
}

/** The points of a road from one of its ends outward. */
export function outwardFrom(road: RoadPath, settlementId: string): RoadPath['points'] {
  return road.from === settlementId ? road.points : [...road.points].reverse();
}

/**
 * Where the road of `roadInto` comes from. It is judged by the straight way
 * there, because a layout has to be turned before any road can be laid.
 */
function roadInFrom(world: World, settlementId: string): Settlement {
  const home = settlementById(world, settlementId);
  const ends = world.roads
    .filter((r) => r.kind !== 'sea' && (r.from === settlementId || r.to === settlementId))
    .map((r) => settlementById(world, r.from === settlementId ? r.to : r.from));
  const isClear = (end: Settlement): boolean => {
    const [dx, dz] = [(end.x - home.x) * METRES, (end.y - home.y) * METRES];
    const length = Math.sqrt(dx * dx + dz * dz);
    return world.settlements.every((other) => {
      if (other === home) return true;
      const [x, z] = [(other.x - home.x) * METRES, (other.y - home.y) * METRES];
      const along = (x * dx + z * dz) / length;
      const near = Math.max(0, Math.min(WAY_IN, along));
      const [offX, offZ] = [x - (dx / length) * near, z - (dz / length) * near];
      return Math.sqrt(offX * offX + offZ * offZ) >= TOWN_RADIUS[other.kind] + WAY_IN_ROOM;
    });
  };
  const from = ends.find(isClear) ?? ends[0];
  if (!from) throw new Error(`No road leads to "${settlementId}".`);
  return from;
}

/** What was made by hand, handed over when the game data is loaded. */
let handmade: Handmade | undefined;

/** Hands over what was made by hand, once, before the first land is worked out. */
export function useHandmade(all: Handmade): void {
  handmade = all;
}

/** The layout of the first village of every world. */
export function firstLayout(all: Readonly<Record<string, Layout>>): Layout {
  const layout = Object.values(all).find((l) => l.home === 'start');
  if (!layout) throw new Error('No layout is for the first village.');
  return layout;
}

/**
 * The world of a seed, as the game uses it: the settlements with a layout of
 * their own bear its name.
 */
export function worldFor(
  seed: string,
  content: {
    readonly cultures: Readonly<Record<string, Culture>>;
    readonly layouts: Readonly<Record<string, Layout>>;
  },
): World {
  const { layouts } = content;
  const world = generateWorld(seed, Object.values(content.cultures), firstLayout(layouts).name);
  if (seed !== TEMPLATE_SEED) return world;
  const names = new Map(Object.values(layouts).map((l) => [l.home, l.name]));
  const settlements = world.settlements.map((s) => ({ ...s, name: names.get(s.id) ?? s.name }));
  return { ...world, settlements };
}

/** The lands already worked out, forgotten when their world is no longer used. */
const lands = new WeakMap<World, Land>();

/** The land of a game. Takes a moment the first time for each world. */
export function landOf(game: {
  readonly seed: string;
  readonly world: World;
  readonly places?: Readonly<Record<string, string>>;
}): Land {
  let land = lands.get(game.world);
  if (!land) {
    // Without this check, a forgotten layout would quietly give another village.
    if (!handmade) throw new Error('Load the game data before working out a land.');
    const made = game.seed === TEMPLATE_SEED ? handmade : undefined;
    land = new Land(game.seed, game.world, firstLayout(handmade.layouts), made);
    lands.set(game.world, land);
  }
  if (game.places) land.noteFires(game.places);
  return land;
}
