/**
 * Tests for the world generator: the same seed gives the same world, and
 * worlds from many seeds all follow docs/design/world.md.
 *
 * Uses the real cultures, because the generator needs six of them.
 *
 * Depends on: vitest, worldgen.ts, world.ts, content/gameData.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { isInside } from './geometry';
import { countryOf, exitsFrom, settlementById, worldSchema, type World } from './world';
import { generateWorld } from './worldgen';

const cultures = Object.values(gameData.cultures);
const worlds = Array.from({ length: 30 }, (_, i) =>
  generateWorld(`seed-${i}`, cultures, 'Ashfield'),
);

/** Every settlement that can be reached from `startId`. */
function reachable(world: World): Set<string> {
  const reached = new Set<string>();
  const toVisit = [world.startId];
  for (let id = toVisit.pop(); id !== undefined; id = toVisit.pop()) {
    if (reached.has(id)) continue;
    reached.add(id);
    toVisit.push(...exitsFrom(world, id).map((exit) => exit.to.id));
  }
  return reached;
}

describe('generateWorld', () => {
  it('gives the same world for the same seed, and others for other seeds', () => {
    expect(generateWorld('seed-0', cultures, 'Ashfield')).toEqual(worlds[0]);
    expect(worlds[1]).not.toEqual(worlds[0]);
  });

  it('matches the world schema, with the planned amounts', () => {
    for (const world of worlds) {
      worldSchema.parse(world);
      expect(world.countries).toHaveLength(6);
      expect(new Set(world.countries.map((c) => c.cultureId)).size).toBe(6);
      expect(world.settlements.length).toBeGreaterThanOrEqual(72);
      expect(world.settlements.length).toBeLessThanOrEqual(120);
    }
  });

  it('lets the player reach every settlement', () => {
    for (const world of worlds) {
      expect(reachable(world).size).toBe(world.settlements.length);
    }
  });

  it('gives every place its own name and a spot on land', () => {
    for (const world of worlds) {
      const names = world.settlements.map((s) => s.name);
      expect(new Set(names).size).toBe(names.length);
      for (const s of world.settlements) {
        expect(world.continents.some((c) => isInside(s, c.coast))).toBe(true);
      }
    }
  });

  it('starts in a village of the Realm, and gives each country a city as capital', () => {
    for (const world of worlds) {
      const start = settlementById(world, world.startId);
      expect(start.kind).toBe('village');
      expect(countryOf(world, start).id).toBe(world.realmId);
      // Ashfield looks the same in every world.
      expect(countryOf(world, start).cultureId).toBe('aldermark');
      for (const country of world.countries) {
        const capital = settlementById(world, country.capitalId);
        expect(capital.kind).toBe('city');
        expect(countryOf(world, capital).id).toBe(country.id);
      }
    }
  });

  it('keeps most neighbours within a day on foot', () => {
    const hours = worlds
      .flatMap((w) => w.roads.filter((r) => r.kind !== 'sea'))
      .map((r) => r.hours);
    hours.sort((a, b) => a - b);
    const median = hours[Math.floor(hours.length / 2)] ?? 0;
    expect(median).toBeGreaterThanOrEqual(4);
    expect(median).toBeLessThanOrEqual(10);
    expect(hours[Math.floor(hours.length * 0.95)]).toBeLessThanOrEqual(20);
  });
});
