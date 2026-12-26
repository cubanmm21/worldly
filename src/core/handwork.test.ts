/**
 * Tests for handwork.ts: what is changed by hand in a layout holds, leaves
 * everything else as it was, and is reported when the layout below no longer
 * has it. Also that the handwork kept in the repository fits its layout.
 *
 * Depends on: vitest, handwork.ts, layout.ts, land.ts, and the real game data.
 */
import { describe, expect, it } from 'vitest';
import { drawnLayouts, handworks } from '../content/gameData';
import { applyHandwork, noHandwork, TEMPLATE_SEED, type Handwork } from './handwork';
import { firstLayout, Land } from './land';
import { frameToward, offMap, onMap } from './layout';
import { testContent } from './testFixtures';
import type { TownPlan } from './townPlan';
import { generateWorld } from './worldgen';

const layout = firstLayout(drawnLayouts);
const world = generateWorld(TEMPLATE_SEED, Object.values(testContent.cultures), layout.name);
const planWith = (changes: Partial<Handwork>): TownPlan => {
  const { layout: next } = applyHandwork(layout, { ...noHandwork(layout.id), ...changes });
  return new Land(TEMPLATE_SEED, world, next).planOf(world.startId);
};
const before = planWith({});
/** What a plan shows of its buildings and things, in no order. */
const looks = (plan: TownPlan): string[] =>
  [...plan.buildings, ...plan.fixtures, ...plan.fields, ...plan.camps.flatMap((c) => c.fixtures)]
    .map((t) => [t.x, t.z, t.faceX, t.variety].map((n) => n.toFixed(3)).join(' '))
    .sort();

describe('applying handwork', () => {
  it('changes nothing if there is none', () => {
    const plain = new Land(TEMPLATE_SEED, world, layout).planOf(world.startId);
    expect(looks(before)).toEqual(looks(plain));
  });

  it('moves one thing and leaves the looks and places of all others alone', () => {
    const [house] = layout.buildings.filter((b) => b.use === 'house');
    const well = layout.things.find((t) => t.kind === 'well');
    if (!house || !well) throw new Error('Ashfield needs a house and a well.');
    const after = planWith({
      moved: [
        { target: { building: house.id }, at: [40, 70], faces: [0, 1] },
        { target: { thing: 'well', was: well.at }, at: [3, 3], faces: [1, 0] },
      ],
    });
    const moved = after.buildings.find((b) => b.id === house.id);
    const was = before.buildings.find((b) => b.id === house.id);
    expect(moved?.variety).toBe(was?.variety);
    expect(moved?.x).not.toBeCloseTo(was?.x ?? 0, 0);
    const kept = new Set(looks(after));
    // The house, the well, and at most what lay beside the house, before and now.
    expect(looks(before).filter((l) => !kept.has(l)).length).toBeLessThanOrEqual(4);
  });

  it('takes away one of a row, and what lies beside a house', () => {
    const row = layout.things.find((t) => (t.count ?? 1) > 2);
    const beside = before.fixtures.find((f) => f.beside !== undefined)?.beside;
    if (!row || beside === undefined) throw new Error('Ashfield needs a row and some clutter.');
    const second = [row.at[0] + (row.step?.[0] ?? 0), row.at[1] + (row.step?.[1] ?? 0)] as [
      number,
      number,
    ];
    const after = planWith({ removed: [{ thing: row.kind, was: second }, { beside }] });
    expect(after.fixtures.length).toBeLessThanOrEqual(before.fixtures.length - 2);
    expect(after.fixtures.some((f) => f.beside === beside)).toBe(false);
  });

  it('adds what is new, where it was put', () => {
    const after = planWith({
      plants: [{ species: 'oak', at: [30, 40], turn: 90, size: 1.5 }],
      cleared: [{ at: [30, 40], radius: 8 }],
      things: [{ kind: 'cart', at: [31, 45], faces: [0, 1] }],
    });
    expect(after.plants).toHaveLength(before.plants.length + 1);
    expect(after.cleared.at(-1)).toMatchObject({ x: after.plants.at(-1)?.x, radius: 8 });
    expect(after.fixtures.length).toBeGreaterThan(before.fixtures.length);
  });

  it('says what the layout no longer has', () => {
    const gone = { building: 'castle' };
    const { lost } = applyHandwork(layout, { ...noHandwork(layout.id), removed: [gone] });
    expect(lost).toEqual([gone]);
  });
});

describe('the handwork kept in the repository', () => {
  it('belongs to a layout, and finds everything it changes there', () => {
    for (const work of Object.values(handworks)) {
      const below = drawnLayouts[work.id] ?? expect.fail(`There is no layout "${work.id}".`);
      expect(applyHandwork(below, work).lost).toEqual([]);
    }
  });
});

describe('a map laid on the world', () => {
  it('leads back from a spot to its place on the map', () => {
    const frame = frameToward({ x: 100, z: 200 }, { x: 140, z: 170 });
    const [east, north] = offMap(frame, onMap(frame, [12, -7]));
    expect(east).toBeCloseTo(12, 9);
    expect(north).toBeCloseTo(-7, 9);
  });
});
