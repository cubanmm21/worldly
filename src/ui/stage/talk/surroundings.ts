/**
 * What stands around two people who talk, as the simple shapes that the
 * camera of a conversation keeps clear of: walls and roofs, stalls, carts, and
 * tents, trunks, crowns, and rocks. It reads them from the plans they were
 * built from, which is far quicker than asking the finished models.
 *
 * Bushes, signs, and flower boxes are not known here. Should one of them hide a
 * face all the same, it opens up (`reveal` in look.ts).
 *
 * Depends on: core (fights.ts for the type, land.ts, townPlan.ts), town/site.ts
 * (height of a floor), conversation.ts (type).
 */
import type { Thing as Obstacle } from '../../../core/fights';
import type { Land } from '../../../core/land';
import { SOLID_SIZES, type Building, type Fixture, type FixtureKind } from '../../../core/townPlan';
import { FLOOR } from '../town/site';
import type { Thing } from './conversation';

/** How far around the two it looks, in metres. The camera never goes farther. */
const REACH = 13;
/** How far timber, steps, and sills stand out from a wall, and a roof past it. */
const STANDS_OUT = 0.25;
const EAVES = 0.7;
/** How high a roof is, for each metre of the house's depth. */
const ROOF = 0.6;
/** How high fixtures are, in metres. What is lower than a table hides nobody. */
const HIGH: Readonly<Partial<Record<FixtureKind, number>>> = {
  well: 2.8,
  stall: 2.7,
  lamp: 3,
  barrels: 1.1,
  cart: 1.5,
  woodpile: 1.3,
  board: 2.5,
  trough: 0.8,
  fence: 1.2,
  tent: 2.2,
  'bell-tent': 3.4,
  pavilion: 4.6,
  fly: 2.6,
  standard: 4.5,
  'horse-line': 1.7,
  'cook-fire': 1.4,
  brazier: 1.2,
  stores: 1.6,
  rack: 1.8,
  pell: 1.9,
  table: 0.9,
  'map-table': 1,
  barrier: 1.2,
  stakes: 1.4,
  drystone: 1.1,
  'lean-to': 2,
  'shelter-frame': 2.1,
  'shelter-hides': 2.1,
  'shelter-canvas': 2.1,
  'chief-shelter': 3.1,
  'store-frame': 2.4,
  'store-roof': 2.4,
  'marked-sacks': 1.1,
  'loot-heap': 1.5,
  'spit-fire': 1.6,
  'goat-pen': 1.2,
  'weapon-heap': 1.2,
  'barred-way': 1.4,
  'broken-tower': 6,
  'barrow-door': 2.6,
  'standing-stone': 2.4,
  hedge: 1.8,
};
/** The ground under roofs that reach far beyond what stops a walker. */
const ROOFED: Readonly<Partial<Record<FixtureKind, readonly [number, number]>>> = {
  'chief-shelter': [9.2, 4.5],
  'shelter-hides': [4.4, 3.6],
  'shelter-canvas': [4.4, 3.6],
};
/** The ground that some fixtures cover which can be walked through. */
const LOOSE: Readonly<Partial<Record<FixtureKind, readonly [number, number]>>> = {
  lamp: [0.3, 0.3],
  fence: [2.6, 0.2],
  fly: [3.4, 3],
};
/** Rocks and trees, for each metre of their radius: how high rocks are, and how wide a crown is. */
const ROCK_HIGH = { boulder: 1.1, crag: 2.4 } as const;
const CROWN_WIDE = 7;
/** From where to where trunks and crowns reach, in metres. */
const TRUNK_HIGH = 6;
const CROWN = { low: 2, high: 9 } as const;

type Heights = (x: number, z: number) => number;

/** A house: its walls, and the roof over them. */
function house(b: Building, heightAt: Heights): Thing[] {
  const { x, z, faceX, faceZ, width, depth, floors, use } = b;
  const low = heightAt(x, z);
  const top = low + floors * FLOOR;
  const around = (more: number): NonNullable<Thing['box']> => ({
    faceX,
    faceZ,
    width: width + more * 2,
    depth: depth + more * 2,
  });
  const walls: Thing = { x, z, low: low - 3, high: top, kind: 'hard', box: around(STANDS_OUT) };
  if (use === 'wall' || use === 'tower') return [walls];
  const roof = { low: top - 0.5, high: top + depth * ROOF, box: around(EAVES) };
  return [walls, { x, z, kind: 'hard', ...roof }];
}

/** A stall, a cart, a tent, or the like. */
function fixture({ kind, x, z, faceX, faceZ }: Fixture, heightAt: Heights): Thing[] {
  const size = ROOFED[kind] ?? SOLID_SIZES[kind] ?? LOOSE[kind];
  const high = HIGH[kind];
  if (!size || !high) return [];
  const low = heightAt(x, z);
  const [width, depth] = size;
  return [{ x, z, low, high: low + high, kind: 'hard', box: { faceX, faceZ, width, depth } }];
}

/** A tree, with leaves around the upper part of its trunk, or a rock. */
function grown({ kind, x, z, radius }: Obstacle, heightAt: Heights): Thing[] {
  const low = heightAt(x, z);
  if (kind === 'boulder' || kind === 'crag') {
    return [{ x, z, low, high: low + radius * ROCK_HIGH[kind], kind: 'hard', radius }];
  }
  const crown = { low: low + CROWN.low, high: low + CROWN.high, radius: radius * CROWN_WIDE };
  return [
    { x, z, low, high: low + TRUNK_HIGH, kind: 'hard', radius },
    { x, z, ...crown, kind: 'leaves' },
  ];
}

/** Everything near a spot that stays where it is. */
export function thingsAround(
  land: Land,
  x: number,
  z: number,
  heightAt: Heights,
  grownNear: (x: number, z: number, reach: number) => readonly Obstacle[],
): Thing[] {
  const isNear = (thing: { x: number; z: number }, size: number): boolean =>
    Math.hypot(thing.x - x, thing.z - z) < REACH + size;
  const towns = land.towns.filter((t) => land.metresTo(t, x, z) < REACH * 2);
  const sites = land.sites.all.filter((s) => isNear(s, s.reach));
  const plans = [...towns.map((t) => land.planOf(t.settlement.id)), ...sites.map((s) => s.plan)];
  return [
    ...plans.flatMap((plan) => {
      return [
        ...plan.buildings
          .filter((b) => isNear(b, (b.width + b.depth) / 2))
          .flatMap((b) => house(b, heightAt)),
        ...[...plan.fixtures, ...plan.camps.flatMap((c) => c.fixtures)]
          .filter((f) => isNear(f, 4))
          .flatMap((f) => fixture(f, heightAt)),
      ];
    }),
    ...grownNear(x, z, REACH).flatMap((t) => grown(t, heightAt)),
  ];
}
