/**
 * The real land as a battlefield: its hills, rivers, bridges, houses, and the
 * things standing in a settlement.
 *
 * Core does not know the trees, since the stage plants them, so whoever begins
 * a fight passes them in as `more`. The same must be passed again when a saved
 * fight is loaded.
 *
 * Depends on: field.ts, land.ts, townPlan.ts (types).
 */
import type { Land } from '../land';
import type { Building, Fixture, FixtureKind } from '../townPlan';
import type { Battlefield, Spot, Standing } from './field';

/** How far a battlefield reaches from its middle, in metres. */
export const FIELD_RADIUS = 30;
/** Spacing of the remembered heights, in metres. Between them the ground is blended. */
const CELL = 0.5;
/** Cells kept past the edge, so that blending never runs out of them. */
const SPARE = 2;
/** How far a street lamp shines, in metres. */
const LAMP_LIGHT = 6;
/** How far a building or a fixture may reach from its middle, in metres. */
const LARGEST = { building: 18, fixture: 4 } as const;

/** The things that stand in settlements: what they are called, and how tall they are. */
const FIXTURES: Readonly<Partial<Record<FixtureKind, Standing>>> = {
  well: { kind: 'well', name: 'the well', top: 1, solid: true },
  stall: { kind: 'stall', name: 'a stall', top: 1.05, solid: true },
  cart: { kind: 'cart', name: 'a cart', top: 1.15, solid: true },
  woodpile: { kind: 'woodpile', name: 'a woodpile', top: 1.1, solid: true },
  board: { kind: 'board', name: 'a notice board', top: 1.9, solid: true },
  trough: { kind: 'trough', name: 'a trough', top: 0.7, solid: true },
  barrels: { kind: 'barrels', name: 'barrels', top: 1, solid: true },
  hedge: { kind: 'hedge', name: 'a hedge', top: 1.2, solid: true },
  haystack: { kind: 'haystack', name: 'a haystack', top: 2.4, solid: true },
  coop: { kind: 'coop', name: 'a hen coop', top: 1.2, solid: true },
  sty: { kind: 'sty', name: 'a sty', top: 0.9, solid: true },
  beehives: { kind: 'beehives', name: 'beehives', top: 1, solid: true },
  bench: { kind: 'bench', name: 'a bench', top: 0.5, solid: true },
  signpost: { kind: 'signpost', name: 'a signpost', top: 2.2, solid: true },
  hides: { kind: 'hides', name: 'a frame of hides', top: 1.9, solid: true },
  sawhorse: { kind: 'sawhorse', name: 'a sawhorse', top: 0.9, solid: true },
  vats: { kind: 'vats', name: 'vats', top: 1.1, solid: true },
  'bare-stall': { kind: 'stall', name: 'an empty stall', top: 0.85, solid: true },
  'grain-scales': { kind: 'scales', name: 'the great scales', top: 0.9, solid: true },
  'fish-rack': { kind: 'rack', name: 'a rack of fish', top: 1.9, solid: true },
  boat: { kind: 'boat', name: 'a boat', top: 0.8, solid: true },
  pond: { kind: 'pond', name: 'a pond', top: 0.2, solid: true },
};
/** Anything with four walls. */
const HOUSE: Standing = { kind: 'house', name: 'a house', top: Infinity, solid: true };
const WALL: Standing = { kind: 'wall', name: 'a wall', top: Infinity, solid: true };

/** The land around a spot as a battlefield. `more` adds what core does not know, such as trunks. */
export function fieldOnLand(
  land: Land,
  centre: Spot,
  more: (x: number, z: number) => Standing | undefined = () => undefined,
  radius = FIELD_RADIUS,
): Battlefield {
  const cells = Math.ceil(radius / CELL) + SPARE;
  const across = 2 * cells + 1;
  // Read once and remembered: a fight asks for the same ground thousands of times.
  const heights = new Float32Array(across * across).fill(NaN);
  const things = new Map<number, Standing | undefined>();
  const towns = land.towns
    .filter(
      (t) =>
        Math.abs(t.x - centre.x) < t.radius * 1.6 + radius &&
        Math.abs(t.z - centre.z) < t.radius * 1.6 + radius,
    )
    .map((t) => {
      const plan = land.planOf(t.settlement.id);
      const near = <T extends Building | Fixture>(list: readonly T[], reach: number): T[] =>
        list.filter(
          (b) =>
            Math.abs(b.x - centre.x) < radius + reach && Math.abs(b.z - centre.z) < radius + reach,
        );
      return {
        plan,
        buildings: near(plan.buildings, LARGEST.building),
        fixtures: near(plan.fixtures, LARGEST.fixture).filter((f) => FIXTURES[f.kind]),
        lamps: near(plan.fixtures, LAMP_LIGHT).filter((f) => f.kind === 'lamp'),
      };
    });

  const heightOf = (column: number, row: number): number => {
    const i = row * across + column;
    // Safe: callers keep the cell inside the grid.
    let height = heights[i] as number;
    if (Number.isNaN(height)) {
      height = land.heightAt(centre.x + (column - cells) * CELL, centre.z + (row - cells) * CELL);
      heights[i] = height;
    }
    return height;
  };

  const heightAt = (x: number, z: number): number => {
    const u = Math.max(0, Math.min(across - 1.001, (x - centre.x) / CELL + cells));
    const v = Math.max(0, Math.min(across - 1.001, (z - centre.z) / CELL + cells));
    const column = Math.floor(u);
    const row = Math.floor(v);
    const fu = u - column;
    const fv = v - row;
    const top = heightOf(column, row) * (1 - fu) + heightOf(column + 1, row) * fu;
    const bottom = heightOf(column, row + 1) * (1 - fu) + heightOf(column + 1, row + 1) * fu;
    return top * (1 - fv) + bottom * fv;
  };

  /** What a settlement has standing at a spot. */
  const builtAt = (x: number, z: number): Standing | undefined => {
    for (const { plan, buildings, fixtures } of towns) {
      if (!plan.blocks(x, z)) continue;
      // The plan only says that something is there. What it is: the building
      // around the spot, or else the nearest fixture.
      const building = buildings.find((b) => {
        const forward = (x - b.x) * b.faceX + (z - b.z) * b.faceZ;
        const sideways = (x - b.x) * -b.faceZ + (z - b.z) * b.faceX;
        return Math.abs(forward) <= b.depth / 2 + 0.3 && Math.abs(sideways) <= b.width / 2 + 0.3;
      });
      if (building) return building.use === 'wall' || building.use === 'tower' ? WALL : HOUSE;
      let nearest: Fixture | undefined;
      let least = Infinity;
      for (const f of fixtures) {
        const distance = (f.x - x) ** 2 + (f.z - z) ** 2;
        if (distance < least) [least, nearest] = [distance, f];
      }
      return (nearest && FIXTURES[nearest.kind]) ?? HOUSE;
    }
    return undefined;
  };

  return {
    heightAt,
    // The sea and the rivers are level at 0; bridges are above it.
    waterAt: (x, z) => Math.max(0, -heightAt(x, z)),
    standsAt: (x, z) => {
      const column = Math.round((x - centre.x) / (CELL / 2));
      const row = Math.round((z - centre.z) / (CELL / 2));
      const key = (row + 4096) * 8192 + column + 4096;
      if (things.has(key)) return things.get(key);
      const [atX, atZ] = [centre.x + (column * CELL) / 2, centre.z + (row * CELL) / 2];
      const thing = builtAt(atX, atZ) ?? more(atX, atZ);
      things.set(key, thing);
      return thing;
    },
    isRough: () => false,
    isLit: (x, z) =>
      towns.some(({ lamps }) =>
        lamps.some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < LAMP_LIGHT ** 2),
      ),
    holds: (x, z) => (x - centre.x) ** 2 + (z - centre.z) ** 2 <= radius ** 2,
  };
}
