/** Tests for land.ts, roadPaths.ts, townPlan.ts, and noise.ts: the walkable world. */
import { describe, expect, it } from 'vitest';
import { Land, METRES, WADING_DEPTH } from './land';
import { testContent } from './testFixtures';
import { doorOf } from './townPlan';
import { findWay } from './wayfinding';
import { generateWorld } from './worldgen';

const cultures = Object.values(testContent.cultures);
const world = generateWorld('land-test', cultures, 'Ashfield');
const land = new Land('land-test', world);

describe('the land', () => {
  it('is the same for the same seed, and differs for another', () => {
    const again = new Land('land-test', world);
    const other = new Land('other', world);
    const spots = Array.from({ length: 200 }, (_, i) => [2000 + i * 13.7, 3000 + i * 7.3] as const);
    const heights = (l: Land): number[] => spots.map(([x, z]) => l.heightAt(x, z));
    expect(heights(again)).toEqual(heights(land));
    expect(heights(other)).not.toEqual(heights(land));
  });

  it('has no cliffs between neighbouring spots, and no missing numbers', () => {
    for (let i = 0; i < 4000; i++) {
      const x = (i * 97.31) % 10000;
      const z = (i * 61.7) % 6400;
      const step = land.heightAt(x + 0.1, z) - land.heightAt(x, z);
      expect(Math.abs(step)).toBeLessThan(0.6);
    }
  });

  it('keeps every settlement dry and gently level', () => {
    for (const town of land.towns) {
      for (let i = 0; i < 40; i++) {
        const x = town.x + ((i % 7) / 3 - 1) * town.radius * 0.65;
        const z = town.z + ((i % 5) / 2 - 1) * town.radius * 0.65;
        const height = land.heightAt(x, z);
        expect(height).toBeGreaterThan(1);
        expect(Math.abs(height - town.level)).toBeLessThan(2.5);
      }
    }
  });
});

describe('roads', () => {
  it('can be walked from one end to the other', () => {
    const problems: string[] = [];
    for (const road of land.roads) {
      road.points.forEach((p, i) => {
        const next = road.points[i + 1];
        if (
          next &&
          !land.canWalk(p.x, p.z, next.x, next.z) &&
          !land.canWalk(next.x, next.z, p.x, p.z)
        ) {
          problems.push(
            `${road.from} to ${road.to} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}, height ${land.heightAt(p.x, p.z).toFixed(2)} to ${land.heightAt(next.x, next.z).toFixed(2)}`,
          );
        }
        expect(land.heightAt(p.x, p.z)).toBeGreaterThan(-WADING_DEPTH);
      });
    }
    expect(problems).toEqual([]);
  });
});

describe('town plans', () => {
  it('give every settlement an inn, a shrine, and houses, with doors that can be reached', () => {
    for (const { settlement, x, z } of land.towns) {
      const plan = land.planOf(settlement.id);
      const uses = plan.buildings.map((b) => b.use);
      expect(uses, settlement.id).toContain('inn');
      expect(uses, settlement.id).toContain('shrine');
      expect(uses.filter((u) => u === 'house').length, settlement.id).toBeGreaterThan(4);
      expect(land.canStand(x, z), settlement.id).toBe(true);
      for (const b of plan.buildings) {
        if (b.use === 'wall' || b.use === 'tower') continue;
        const door = doorOf(b);
        expect(
          land.canStand(door.x, door.z),
          `${settlement.id} ${b.id} ${land.heightAt(door.x, door.z)}`,
        ).toBe(true);
        expect(land.canStand(b.x, b.z)).toBe(false);
      }
    }
  });

  it('are the same every time', () => {
    const again = new Land('land-test', world);
    const { settlement } = land.towns[0] ?? expect.fail('no towns');
    expect(again.planOf(settlement.id).buildings).toEqual(land.planOf(settlement.id).buildings);
  });
});

it('finds a way around a building', () => {
  const town = land.towns.find((t) => t.settlement.kind === 'town') ?? expect.fail('no town');
  const plan = land.planOf(town.settlement.id);
  const inn = plan.buildings.find((b) => b.use === 'inn') ?? expect.fail('no inn');
  const from = doorOf(inn);
  const way = findWay(land, from, { x: town.x, z: town.z });
  const end = way[way.length - 1];
  expect(end).toEqual({ x: town.x, z: town.z });
  let at = from;
  for (const step of way) {
    expect(land.canWalk(at.x, at.z, step.x, step.z)).toBe(true);
    at = step;
  }
  // Toward the middle of the building it stops at the wall.
  const toWall = findWay(land, { x: town.x, z: town.z }, inn);
  expect(toWall.length).toBeGreaterThan(0);
});

it('refuses the open sea and the edge of the world', () => {
  expect(land.canStand(5, 5)).toBe(false);
  expect(land.canStand(-1, 3000)).toBe(false);
  expect(METRES).toBe(10);
});
