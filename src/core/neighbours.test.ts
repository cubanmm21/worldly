/**
 * Tests for the two neighbours of Ashfield in the template world: nothing in
 * them stands in anything else, everything can be walked to, and so can they
 * from each other, by the roads between the three places.
 *
 * Depends on: vitest, land.ts, plans.testing.ts, points.ts, residents.ts, and
 * the real game data (testFixtures.ts).
 */
import { describe, expect, it } from 'vitest';
import { drawnLayouts } from '../content/gameData';
import { TEMPLATE_SEED } from './handwork';
import { landOf } from './land';
import { apart, clashes, flood } from './plans.testing';
import { findPlace } from './places';
import { createGame } from './state';
import { testCharacter, testContent } from './testFixtures';
import { corners, doorOf, type Spot } from './townPlan';

const game = createGame({ seed: TEMPLATE_SEED, luck: 'a', character: testCharacter }, testContent);
const land = landOf(game);

/** The roads that begin or end in a settlement. */
const roadsOf = (id: string) => land.roads.filter((r) => r.from === id || r.to === id);
/** The road between two settlements, from the first to the second. */
function roadBetween(from: string, to: string): readonly Spot[] {
  const road = land.roads.find((r) => [r.from, r.to].sort().join() === [from, to].sort().join());
  if (!road) throw new Error(`No road joins ${from} and ${to}.`);
  return road.from === from ? road.points : [...road.points].reverse();
}

describe.each(['stowbridge', 'kingstead'])('%s', (id) => {
  const layout = drawnLayouts[id] ?? expect.fail(`There is no layout "${id}".`);
  const plan = land.planOf(layout.home);
  const roads = roadsOf(layout.home).map((r) => r.points);

  it('has nothing standing in anything else, or in a way', () => {
    expect(clashes(plan, roads)).toEqual([]);
  });

  it('keeps its houses within its radius, and every name unique', () => {
    const outside = plan.buildings.filter((b) =>
      corners(b, 0).some((c) => apart(c, plan) > layout.radius),
    );
    expect(outside.map((b) => b.id)).toEqual([]);
    const ids = [...plan.buildings, ...plan.spots].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('can be walked all over from the road in', () => {
    const [road] = roads;
    const from = road?.find((p) => apart(p, plan) < layout.radius) ?? expect.fail('No road.');
    const canReach = flood(land, from, layout.reach + 25, plan);
    const near = [...plan.buildings.filter((b) => !['wall', 'tower'].includes(b.use))].map((b) => ({
      id: b.id,
      ...doorOf(b),
    }));
    const lost = [...near, ...plan.spots].filter((p) => !canReach(p));
    expect(lost.map((p) => p.id)).toEqual([]);
  });

  it('has room for everyone who lives there and everything to look at', () => {
    const places = [
      ...Object.values(testContent.residents).flatMap((r) =>
        r.stays.flatMap(({ day, evening, night }) =>
          [day, evening, night].flatMap((stay) =>
            stay ? (stay.patrol ?? [stay]).map((place) => ({ id: r.id, place })) : [],
          ),
        ),
      ),
      ...Object.values(testContent.points).map((p) => ({ id: p.id, place: p.place })),
    ].filter(({ place }) => place.settlement === id);
    expect(places.length).toBeGreaterThan(0);
    const stuck = places.filter(({ place }) => {
      const spot = findPlace(game, testContent, place);
      return !spot || !land.canStand(spot.x, spot.z);
    });
    expect(stuck.map((p) => p.id)).toEqual([]);
  });
});

describe('the goat pen of Kingstead', () => {
  it('has forty pegs, and nine of them without a goat', () => {
    const { fixtures } = land.planOf('place-67');
    const count = (kind: string): number => fixtures.filter((f) => f.kind === kind).length;
    expect([count('goat'), count('empty-peg')]).toEqual([31, 9]);
  });
});

describe('the roads between the three places', () => {
  const home = game.world.startId;
  it.each([
    ['Stowbridge', 'place-65'],
    ['Kingstead', 'place-67'],
  ])('can be walked from %s to Ashfield and back', (_, id) => {
    const road = roadBetween(id, home);
    const steps = road.slice(1).map((to, i) => ({ from: road[i] ?? to, to }));
    const stuck = steps.filter(
      ({ from, to }) =>
        !land.canWalk(from.x, from.z, to.x, to.z) || !land.canWalk(to.x, to.z, from.x, from.z),
    );
    expect(stuck.map(({ to }) => land.offMap(to).map(Math.round))).toEqual([]);
  });

  it('go over the old bridge, and nobody falls off it', () => {
    const at = (east: number, north: number): Spot => land.onMap([east, north]);
    const height = (east: number, north: number): number => {
      const spot = at(east, north);
      return land.heightAt(spot.x, spot.z);
    };
    expect(height(0, -316) - height(9, -316)).toBeGreaterThan(2);
    for (const side of [-1, 1]) {
      const [on, off] = [at(side * 1.6, -316), at(side * 4, -316)];
      expect(land.canWalk(on.x, on.z, off.x, off.z)).toBe(false);
    }
  });
});
