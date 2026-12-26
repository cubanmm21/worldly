/**
 * The planter: decides what stands at every spot of the land. The world is
 * cut into small squares; each holds at most one thing, worked out from the
 * square's numbers and the land alone. So any spot can be asked about at any
 * time, loaded or not, and the answer is always the same.
 *
 * What was put in its place by hand (`TownPlan.plants`) comes on top of that,
 * and nothing grows by chance where the ground was cleared (`cleared`).
 *
 * Depends on: core/land.ts, core/noise.ts, core/culture.ts, core/townPlan.ts
 * (types), places.ts, habitats.ts, species.ts, random.ts.
 */
import { TERRAINS } from '../../../core/culture';
import type { Ground, Land } from '../../../core/land';
import { createNoise, layered, smoothstep } from '../../../core/noise';
import type { Box, Field, HandPlant, TownPlan } from '../../../core/townPlan';
import { placesOf, type Place } from '../places';
import { hash } from '../random';
import { HABITATS, HOME_TREES, TREE_LINE, TREE_SLOPE, type Mix } from './habitats';
import { SPECIES, type ModelSet, type Species, type SpeciesId } from './species';

/** The side of a square that may hold a tree or a big rock, in metres. */
export const TREE_CELL = 6;
/** The side of a square that may hold a bush, a log, or stones. */
export const SCRUB_CELL = 3;
/** How far from its middle a thing may stand, as a share of the square's side. */
const JITTER = 0.84;

/** Nothing grows below this height, in metres above the sea. */
const WATER_EDGE = 0.4;
/** How far trees and bushes keep from the edge of a road. */
const TREE_ROAD_MARGIN = 2.9;
const SCRUB_ROAD_MARGIN = 2.5;
/** Woods keep this far from the sea. */
const SHORE_MARGIN = 14;

/** Hedges run along the borders of fields about this wide. */
const HEDGE_FIELD = 92;
/** How near a hedge a square must be to be part of it: trees, then bushes. */
const HEDGE_TREE_REACH = 3;
const HEDGE_BUSH_REACH = 1.7;
/** The furthest a tree can stand from the middle of its square, in metres. */
const FURTHEST = TREE_CELL * 0.6 + HEDGE_TREE_REACH;
/** The share of squares inside a settlement that may hold a tree. */
const TOWN_TREES = 0.13;
/** Whoever asks with a margin no wider than this is planting grass. */
const GRASS_MARGIN = 0.5;
/** Metres around the rooms of a cave where the rock above them stays bare of trees, and of grass. */
const BARE_ROCK = { trees: 13, grass: 10 } as const;
/** The side of the squares by which settlements are looked up. */
const TOWN_CELL = 256;
/** The side of the squares that share the same two shapes of each species. */
const SHAPE_REGION = 96;
/** How many answers `trunkNear` remembers. */
const REMEMBERED = 4000;
/** The highest variety there is, and how near two colours are when nobody can tell them apart. */
const VARIETIES = 999;
const SAME_TINT = 0.02;
/** What is put down by hand among the undergrowth. All other species count as trees. */
const UNDERGROWTH: ReadonlySet<string> = new Set<SpeciesId>(['bush', 'bramble', 'stones', 'log']);

/** One thing planted in the land. */
export interface Planted {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Its number in the model set. */
  readonly model: number;
  readonly size: number;
  readonly turn: number;
  readonly tint: readonly [number, number, number];
  /** Radius that cannot be walked through, in metres. */
  readonly solid: number;
}

/** Something planted by hand, and whether it belongs to the undergrowth. */
interface HandPlanted {
  readonly planted: Planted;
  readonly isScrub: boolean;
}

/** A spot of the world, in metres. */
type Spot = Pick<Planted, 'x' | 'z'>;

/** What is near each small square of a settlement, so that a big one is not gone through each time. */
interface Filed {
  readonly fields: Map<number, Field[]>;
  readonly yards: Map<number, Box[]>;
  readonly ways: Map<number, (readonly [Spot, Spot])[]>;
}
/** The side of those squares, and the widest margin anyone asks with, in metres. */
const FILE_CELL = 16;
const FILE_ROOM = 4;
const cellOf = (x: number, z: number): number =>
  Math.floor(z / FILE_CELL) * 8192 + Math.floor(x / FILE_CELL);

/** Decides what grows where. */
export class Planter {
  readonly #land: Land;
  readonly #cultureAt: (x: number, z: number) => string;
  readonly #set: ModelSet;
  readonly #woods = createNoise('nature:woods');
  readonly #kinds = createNoise('nature:kinds');
  readonly #farms = createNoise('nature:farms');
  readonly #towns = new Map<string, Place[]>();
  readonly #known = new Map<string, Planted | undefined>();
  /** The fields, yards, and streets of each plan, by small squares. */
  readonly #files = new WeakMap<TownPlan, Filed>();
  /** What was planted by hand in each plan that has any. */
  readonly #byHand = new WeakMap<TownPlan, readonly HandPlanted[]>();

  constructor(land: Land, cultureAt: (x: number, z: number) => string, set: ModelSet) {
    this.#land = land;
    this.#cultureAt = cultureAt;
    this.#set = set;
    for (const town of placesOf(land)) {
      const reach = town.extent;
      for (let i = Math.floor((town.x - reach) / TOWN_CELL); i * TOWN_CELL <= town.x + reach; i++) {
        for (
          let j = Math.floor((town.z - reach) / TOWN_CELL);
          j * TOWN_CELL <= town.z + reach;
          j++
        ) {
          const key = `${i}:${j}`;
          this.#towns.set(key, [...(this.#towns.get(key) ?? []), town]);
        }
      }
    }
  }

  /** Where nothing taller than grass may grow, if anywhere. */
  clearing: ((x: number, z: number) => boolean) | undefined;

  /** Settlements and sites whose streets or fields may reach a spot. */
  townsNear(x: number, z: number): readonly Place[] {
    return this.#towns.get(`${Math.floor(x / TOWN_CELL)}:${Math.floor(z / TOWN_CELL)}`) ?? [];
  }

  /**
   * How a settlement leaves a spot: `wild` if none is near, `used` if
   * something is built or tilled within `margin` metres, else `free`.
   */
  townUse(x: number, z: number, margin: number): 'wild' | 'free' | 'used' {
    let result: 'wild' | 'free' = 'wild';
    const rock = this.#land.sites.caveAt(x, z)?.hollow.roofed ?? Infinity;
    if (rock < (margin > GRASS_MARGIN ? BARE_ROCK.trees : BARE_ROCK.grass)) return 'used';
    for (const town of this.townsNear(x, z)) {
      const away = Math.hypot(town.x - x, town.z - z);
      if (away > town.extent) continue;
      const plan = town.plan();
      // Grass still grows on cleared ground; whatever is taller does not.
      if (margin > GRASS_MARGIN) {
        for (const c of plan.cleared) {
          if ((c.x - x) ** 2 + (c.z - z) ** 2 < c.radius ** 2) return 'used';
        }
      }
      const filed = this.#filed(plan);
      const cell = cellOf(x, z);
      for (const f of filed.fields.get(cell) ?? []) {
        // Animals graze on a pasture, so nothing but grass grows there.
        if (f.crop === 'pasture' && margin <= GRASS_MARGIN) continue;
        const dx = x - f.x;
        const dz = z - f.z;
        const deep = Math.abs(dx * f.faceX + dz * f.faceZ);
        const wide = Math.abs(dx * f.faceZ - dz * f.faceX);
        if (deep < f.depth / 2 + margin && wide < f.width / 2 + margin) return 'used';
      }
      for (const camp of plan.camps) {
        const dx = x - camp.x;
        const dz = z - camp.z;
        const deep = Math.abs(dx * camp.faceX + dz * camp.faceZ);
        const wide = Math.abs(dx * camp.faceZ - dz * camp.faceX);
        if (deep > camp.depth / 2 + margin || wide > camp.width / 2 + margin) continue;
        // Grass is left between the tents, but whatever is taller was cleared away. A yard by
        // itself, as sites have, is bare.
        if (margin > GRASS_MARGIN || town.radius === 0) return 'used';
        if (plan.blocks(x, z)) return 'used';
        for (const lane of camp.lanes) if (nearLine(x, z, lane, 2)) return 'used';
        result = 'free';
      }
      if (away > Math.max(town.radius * 1.12, town.reach)) continue;
      if (away < town.radius * 1.12) result = 'free';
      if (away < plan.squareRadius + margin || plan.covers(x, z)) return 'used';
      for (const y of filed.yards.get(cell) ?? []) {
        const dx = x - y.x;
        const dz = z - y.z;
        const deep = Math.abs(dx * y.faceX + dz * y.faceZ);
        const wide = Math.abs(dx * y.faceZ - dz * y.faceX);
        if (deep < y.depth / 2 + margin && wide < y.width / 2 + margin) return 'used';
      }
      for (let k = 0; k < 9; k++) {
        const r = k === 0 ? 0 : margin;
        const a = (k / 8) * Math.PI * 2;
        if (plan.blocks(x + Math.cos(a) * r, z + Math.sin(a) * r)) return 'used';
      }
      for (const [a, b] of filed.ways.get(cell) ?? []) {
        if (distanceToLine(x, z, a, b) < 2.4 + margin * 0.5) return 'used';
      }
    }
    return result;
  }

  /** What could keep things from growing in each small square of a plan. */
  #filed(plan: TownPlan): Filed {
    let found = this.#files.get(plan);
    if (found) return found;
    found = { fields: new Map(), yards: new Map(), ways: new Map() };
    const file = <T>(into: Map<number, T[]>, what: T, box: readonly number[]): void => {
      const [x0 = 0, z0 = 0, x1 = 0, z1 = 0] = box.map((v) => Math.floor(v / FILE_CELL));
      for (let i = x0; i <= x1; i++) {
        for (let j = z0; j <= z1; j++) {
          const key = j * 8192 + i;
          const list = into.get(key);
          if (list) list.push(what);
          else into.set(key, [what]);
        }
      }
    };
    const around = (b: Box): number[] => {
      const reach = (b.width + b.depth) / 2 + FILE_ROOM;
      return [b.x - reach, b.z - reach, b.x + reach, b.z + reach];
    };
    for (const f of plan.fields) file(found.fields, f, around(f));
    for (const y of plan.yards) file(found.yards, y, around(y));
    for (const street of plan.streets) {
      street.forEach((b, i) => {
        const a = street[i - 1];
        if (!a) return;
        file(found.ways, [a, b] as const, [
          Math.min(a.x, b.x) - FILE_ROOM,
          Math.min(a.z, b.z) - FILE_ROOM,
          Math.max(a.x, b.x) + FILE_ROOM,
          Math.max(a.z, b.z) + FILE_ROOM,
        ]);
      });
    }
    this.#files.set(plan, found);
    return found;
  }

  /** How wooded a spot is, from 0 (open) to 1 (deep in a wood). */
  woodedAt(x: number, z: number, { terrain }: Ground): number {
    const value =
      layered(this.#woods, x / 110, z / 110, 2) * 0.9 + this.#woods(x / 31, z / 31) * 0.1;
    let wooded = 0;
    terrain.forEach((weight, t) => {
      if (weight < 0.02) return;
      // Safe: there is one weight for each terrain.
      const share = HABITATS[TERRAINS[t] as keyof typeof HABITATS].wooded;
      // The noise lies between about -0.5 and 0.5, mostly near 0.
      const level = (0.5 - share) * 0.72;
      wooded += weight * smoothstep(level - 0.05, level + 0.07, value);
    });
    return wooded;
  }

  /** The tree or big rock in a square, if any. */
  tree(i: number, j: number): Planted | undefined {
    let [x, z] = spotIn(i, j, TREE_CELL, 11);
    if (this.clearing?.(x, z)) return undefined;
    const land = this.#land;
    let ground = land.groundAt(x, z);
    if (ground.height < WATER_EDGE || ground.road < TREE_ROAD_MARGIN) return undefined;

    const roll = hash(i, j, 21);
    const terrain = pickTerrain(ground.terrain, hash(i, j, 22));
    const habitat = HABITATS[terrain];
    const wooded = this.woodedAt(x, z, ground);
    let chance = habitat.open + (habitat.wood - habitat.open) * wooded;
    let species: SpeciesId | undefined;
    let size: number;

    // Trees stand along the hedges between fields.
    if (terrain === 'plains' && wooded < 0.4) {
      const hedge = this.#hedgeNear(x, z, HEDGE_TREE_REACH);
      if (hedge) {
        chance = 0.3;
        [x, z] = hedge;
        ground = land.groundAt(x, z);
        if (ground.height < WATER_EDGE || ground.road < TREE_ROAD_MARGIN) return undefined;
      }
    }
    const use = this.townUse(x, z, 2.6);
    if (use === 'used') return undefined;
    if (use === 'free') chance = TOWN_TREES;
    else if (this.townsNear(x, z).some((t) => Math.hypot(t.x - x, t.z - z) < t.radius * 1.5)) {
      // Townsfolk have cut most of the wood around their homes.
      chance *= 0.35;
    }

    const isRock = use === 'wild' && roll > 1 - habitat.rocks;
    if (isRock) {
      species = pick(habitat.rockKinds, hash(i, j, 23));
      const slope = this.#slopeAt(x, z, ground.height);
      if (species === 'crag' && slope < 0.25 && hash(i, j, 24) < 0.6) species = 'boulder';
      // Rocks grow with the mountain.
      size = 1 + smoothstep(20, 70, ground.height) * 0.4;
    } else {
      if (roll > chance) return undefined;
      if (land.shoreAt(x, z) < SHORE_MARGIN + hash(i, j, 25) * 20) return undefined;
      const slope = this.#slopeAt(x, z, ground.height);
      const thin =
        smoothstep(TREE_LINE[1], TREE_LINE[0], ground.height) *
        smoothstep(TREE_SLOPE[1], TREE_SLOPE[0], slope);
      if (roll > chance * thin) return undefined;
      const home = HOME_TREES[this.#cultureAt(x, z)];
      const own = home?.lands.includes(terrain) && hash(i, j, 26) < home.share;
      const mix =
        terrain === 'marsh' && ground.height < 1.5
          ? habitat.trees.filter(([id]) => id !== 'birch')
          : habitat.trees;
      species = this.#chooseTree(own && home ? home.trees : mix, x, z, hash(i, j, 27));
      // Trees at the edge of their range, and lone ones, differ in size.
      size = 0.72 + 0.28 * thin + (1 - wooded) * 0.06;
    }
    return this.#plant(species, i, j, x, ground.height, z, size, 30);
  }

  /** The bush, log, or stones in a small square, if any. */
  scrub(i: number, j: number): Planted | undefined {
    const [x, z] = spotIn(i, j, SCRUB_CELL, 51);
    if (this.clearing?.(x, z)) return undefined;
    const land = this.#land;
    const ground = land.groundAt(x, z);
    if (ground.height < WATER_EDGE || ground.road < SCRUB_ROAD_MARGIN) return undefined;
    const roll = hash(i, j, 61);
    const terrain = pickTerrain(ground.terrain, hash(i, j, 62));
    const habitat = HABITATS[terrain];

    if (terrain === 'plains') {
      const hedge = this.#hedgeNear(x, z, HEDGE_BUSH_REACH);
      if (hedge && roll < 0.93 && this.woodedAt(x, z, ground) < 0.4) {
        const [hx, hz] = hedge;
        const at = land.groundAt(hx, hz);
        if (at.height < WATER_EDGE || at.road < SCRUB_ROAD_MARGIN) return undefined;
        if (this.townUse(hx, hz, 1.2) !== 'wild') return undefined;
        return this.#plant('bush', i, j, hx, at.height, hz, 0.95, 70);
      }
    }
    // Bushes gather in patches, thickest at the edges of woods.
    const patch = 0.35 + 1.5 * smoothstep(-0.12, 0.3, this.#kinds(x / 17 + 90, z / 17));
    if (roll > habitat.scrub * patch) return undefined;
    if (land.shoreAt(x, z) < SHORE_MARGIN) return undefined;
    if (this.townUse(x, z, 1.1) === 'used') return undefined;
    let species = pick(habitat.scrubKinds, hash(i, j, 63));
    const bare = ground.height > TREE_LINE[1] || this.#slopeAt(x, z, ground.height) > TREE_SLOPE[1];
    if (bare) species = 'stones';
    return this.#plant(species, i, j, x, ground.height, z, 1, 70);
  }

  /** Whether a spot is inside a tree trunk or a big rock, give or take `margin` metres. */
  trunkNear(x: number, z: number, margin = 0): boolean {
    const reach = FURTHEST + 4;
    for (let i = Math.floor((x - reach) / TREE_CELL); i <= (x + reach) / TREE_CELL; i++) {
      for (let j = Math.floor((z - reach) / TREE_CELL); j <= (z + reach) / TREE_CELL; j++) {
        const [sx, sz] = spotIn(i, j, TREE_CELL, 11);
        if (Math.hypot(sx - x, sz - z) > HEDGE_TREE_REACH + 4) continue;
        const tree = this.#remember(i, j);
        if (tree && Math.hypot(tree.x - x, tree.z - z) < tree.solid + margin) return true;
      }
    }
    for (const { planted: p } of this.#handPlants(x, z, 0)) {
      if (p.solid > 0 && Math.hypot(p.x - x, p.z - z) < p.solid + margin) return true;
    }
    return false;
  }

  /** Every trunk and big rock within some metres of a spot. */
  solidsNear(x: number, z: number, reach: number): Planted[] {
    const found: Planted[] = [];
    const wide = reach + FURTHEST + 4;
    for (let i = Math.floor((x - wide) / TREE_CELL); i <= (x + wide) / TREE_CELL; i++) {
      for (let j = Math.floor((z - wide) / TREE_CELL); j <= (z + wide) / TREE_CELL; j++) {
        const tree = this.#remember(i, j);
        if (tree && tree.solid > 0 && Math.hypot(tree.x - x, tree.z - z) <= reach) found.push(tree);
      }
    }
    for (const { planted: p } of this.#handPlants(x, z, reach)) {
      if (p.solid > 0 && Math.hypot(p.x - x, p.z - z) <= reach) found.push(p);
    }
    return found;
  }

  /** What was planted by hand in a square of land: trees and big rocks, or the undergrowth. */
  handPlantsIn(x: number, z: number, side: number, layer: 'tree' | 'scrub'): Planted[] {
    const half = side / 2;
    const found: Planted[] = [];
    for (const { planted: p, isScrub } of this.#handPlants(x + half, z + half, side)) {
      if (isScrub !== (layer === 'scrub')) continue;
      if (p.x >= x && p.x < x + side && p.z >= z && p.z < z + side) found.push(p);
    }
    return found;
  }

  /** Everything that grew by chance within some metres of a spot. For the world editor. */
  grownNear(x: number, z: number, reach: number): Planted[] {
    const found: Planted[] = [];
    for (const [cell, wide, grow] of [
      [TREE_CELL, reach + FURTHEST, (i: number, j: number) => this.tree(i, j)],
      [SCRUB_CELL, reach + SCRUB_CELL * 2, (i: number, j: number) => this.scrub(i, j)],
    ] as const) {
      for (let i = Math.floor((x - wide) / cell); i <= (x + wide) / cell; i++) {
        for (let j = Math.floor((z - wide) / cell); j <= (z + wide) / cell; j++) {
          const plant = grow(i, j);
          if (plant && Math.hypot(plant.x - x, plant.z - z) <= reach) found.push(plant);
        }
      }
    }
    return found;
  }

  /**
   * The species of something planted, and the variety that gives a plant put
   * by hand the same shape and nearly the same colour. For the world editor.
   */
  kindOf({ model, tint }: Planted): { readonly species: SpeciesId; readonly variety: number } {
    const all = Object.entries(this.#set.of) as [SpeciesId, { first: number; count: number }][];
    const own = all.find(([, { first, count }]) => model >= first && model < first + count);
    if (!own) throw new Error(`No species has the model ${model}.`);
    const [species, { first, count }] = own;
    let [variety, least] = [model - first, Infinity];
    for (let one = variety; one <= VARIETIES && least > SAME_TINT; one += count) {
      const other = tintOf(species, one, first);
      const off = tint.reduce((sum, part, i) => sum + Math.abs(part - (other[i] ?? 0)), 0);
      if (off < least) [variety, least] = [one, off];
    }
    return { species, variety };
  }

  /** Forgets what stood where, after a plan was changed. For the world editor. */
  forget(): void {
    this.#known.clear();
  }

  /** What a plant of a plan is like where it stands. Nothing if there is no such species. */
  plantByHand(plant: HandPlant): Planted | undefined {
    if (!Object.hasOwn(SPECIES, plant.species)) return undefined;
    // Safe: the line above asked whether there is one.
    const species = plant.species as SpeciesId;
    const { size, solid } = SPECIES[species];
    const { first, count } = this.#set.of[species];
    const { x, z, variety } = plant;
    const grown = ((size[0] + size[1]) / 2) * plant.size;
    return {
      x,
      y: this.#land.heightAt(x, z) - 0.05,
      z,
      model: first + (variety % count),
      size: grown,
      turn: Math.atan2(plant.faceX, plant.faceZ) - (plant.turn * Math.PI) / 180,
      tint: tintOf(species, variety, first),
      solid: solid * grown,
    };
  }

  /** What was planted by hand in the settlements that reach a spot. Mostly none, at next to no cost. */
  *#handPlants(x: number, z: number, reach: number): Iterable<HandPlanted> {
    for (const town of this.townsNear(x, z)) {
      if (Math.hypot(town.x - x, town.z - z) > town.extent + reach) continue;
      const plan = town.plan();
      if (plan.plants.length === 0) continue;
      let own = this.#byHand.get(plan);
      if (!own) {
        own = plan.plants.flatMap((plant) => {
          const planted = this.plantByHand(plant);
          return planted ? [{ planted, isScrub: UNDERGROWTH.has(plant.species) }] : [];
        });
        this.#byHand.set(plan, own);
      }
      yield* own;
    }
  }

  /** Whether a planted thing is a big rock or a cliff, which is not a tree. */
  rockAmong({ model }: Planted): 'boulder' | 'crag' | undefined {
    return (['boulder', 'crag'] as const).find((id) => {
      const { first, count } = this.#set.of[id];
      return model >= first && model < first + count;
    });
  }

  #remember(i: number, j: number): Planted | undefined {
    const key = `${i}:${j}`;
    if (this.#known.has(key)) return this.#known.get(key);
    const tree = this.tree(i, j);
    if (this.#known.size >= REMEMBERED) this.#known.clear();
    this.#known.set(key, tree);
    return tree;
  }

  #plant(
    species: SpeciesId,
    i: number,
    j: number,
    x: number,
    y: number,
    z: number,
    scale: number,
    salt: number,
  ): Planted {
    const { size, tones, solid } = SPECIES[species];
    const { first, count } = this.#set.of[species];
    const grown = (size[0] + (size[1] - size[0]) * hash(i, j, salt)) * scale;
    const tone = toneOf(tones, hash(i, j, salt + 1));
    // Near each other only two shapes of a species grow, so fewer drawings are needed.
    const usual = Math.floor(
      hash(Math.floor(x / SHAPE_REGION), Math.floor(z / SHAPE_REGION), first) * count,
    );
    const light = 0.88 + hash(i, j, salt + 2) * 0.24;
    return {
      x,
      y: y - 0.05,
      z,
      model: first + ((usual + (hash(i, j, salt + 3) < 0.5 ? 0 : 1)) % count),
      size: grown,
      turn: hash(i, j, salt + 4) * Math.PI * 2,
      tint: [tone[0] * light, tone[1] * light, tone[2] * light],
      solid: solid * grown,
    };
  }

  /** Picks a tree. Each species has its own patches where it is common. */
  #chooseTree(mix: Mix, x: number, z: number, roll: number): SpeciesId {
    const shares = mix.map(([species, share], k) => {
      const patch = this.#kinds(x / 120 + k * 37.7, z / 120 - k * 21.3);
      return [species, share * (0.08 + smoothstep(-0.3, 0.45, patch) ** 2)] as const;
    });
    return pick(shares, roll);
  }

  #slopeAt(x: number, z: number, height: number): number {
    const land = this.#land;
    return Math.hypot(land.heightAt(x + 1.5, z) - height, land.heightAt(x, z + 1.5) - height) / 1.5;
  }

  /**
   * The nearest spot on a hedge within `reach` metres. Hedges follow the
   * borders between irregular fields, with gaps for gates.
   */
  #hedgeNear(x: number, z: number, reach: number): readonly [number, number] | undefined {
    if (this.#farms(x / 420, z / 420) < -0.12) return undefined;
    const wx = x / HEDGE_FIELD;
    const wz = z / HEDGE_FIELD;
    let near = Infinity;
    let second = Infinity;
    let ax = 0;
    let az = 0;
    let bx = 0;
    let bz = 0;
    for (let i = Math.floor(wx) - 1; i <= Math.floor(wx) + 1; i++) {
      for (let j = Math.floor(wz) - 1; j <= Math.floor(wz) + 1; j++) {
        const sx = i + 0.15 + hash(i, j, 81) * 0.7;
        const sz = j + 0.15 + hash(i, j, 82) * 0.7;
        const d = (sx - wx) ** 2 + (sz - wz) ** 2;
        if (d < near) {
          [second, bx, bz] = [near, ax, az];
          [near, ax, az] = [d, sx, sz];
        } else if (d < second) {
          [second, bx, bz] = [d, sx, sz];
        }
      }
    }
    const apart = Math.hypot(bx - ax, bz - az);
    // The hedge wanders a little to either side of the exact border.
    const off = ((second - near) / (2 * apart)) * HEDGE_FIELD + this.#farms(x / 23, z / 23) * 2.2;
    if (Math.abs(off) > reach) return undefined;
    if (this.#farms(x / 19 + 50, z / 19) > 0.34) return undefined;
    return [x + ((bx - ax) / apart) * off, z + ((bz - az) / apart) * off];
  }
}

/** The spot in a square where its one thing would stand. */
function spotIn(i: number, j: number, cell: number, salt: number): [number, number] {
  return [
    (i + 0.5 + (hash(i, j, salt) - 0.5) * JITTER) * cell,
    // Every second column is shifted, which hides the squares.
    (j + 0.5 + (i & 1) * 0.5 + (hash(i, j, salt + 1) - 0.5) * JITTER) * cell,
  ];
}

/** Picks a kind of land by how much each shapes the spot. */
function pickTerrain(weights: readonly number[], roll: number): keyof typeof HABITATS {
  let left = roll;
  const found = TERRAINS.find((_, t) => (left -= weights[t] ?? 0) <= 0);
  return found ?? 'plains';
}

/** Picks one of a species' colours by a number from 0 to 1. */
function toneOf(tones: Species['tones'], roll: number): Species['tones'][number] {
  let left = roll * tones.reduce((sum, t) => sum + t[3], 0);
  // Safe: every species has at least one colour.
  return tones.find((t) => (left -= t[3]) <= 0) ?? (tones[0] as Species['tones'][number]);
}

/** The colour of a plant put by hand. `first` is the first model of its species. */
function tintOf(species: SpeciesId, variety: number, first: number): Planted['tint'] {
  const [r, g, b] = toneOf(SPECIES[species].tones, hash(variety, first, 31));
  const light = 0.88 + hash(variety, first, 32) * 0.24;
  return [r * light, g * light, b * light];
}

/** Picks from a mix by a number from 0 to 1. */
function pick(mix: Mix, roll: number): SpeciesId {
  let left = roll * mix.reduce((sum, [, share]) => sum + share, 0);
  for (const [species, share] of mix) {
    left -= share;
    if (left <= 0) return species;
  }
  return mix[0]?.[0] ?? 'oak';
}

/** Whether a spot is nearer than a distance to a line of points. */
function nearLine(
  x: number,
  z: number,
  line: readonly { readonly x: number; readonly z: number }[],
  within: number,
): boolean {
  return line.some((b, i) => {
    const a = line[i - 1];
    return a !== undefined && distanceToLine(x, z, a, b) < within;
  });
}

/** How far a spot is from a line between two points. */
function distanceToLine(
  x: number,
  z: number,
  a: { readonly x: number; readonly z: number },
  b: { readonly x: number; readonly z: number },
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = ((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz);
  const s = Math.max(0, Math.min(1, t));
  return Math.hypot(a.x + dx * s - x, a.z + dz * s - z);
}
