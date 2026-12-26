/**
 * Tests for the battlefield: what strides cost, what can be seen, and the real
 * land seen through the adapter.
 *
 * Depends on: vitest, field.ts, landField.ts, sketch.testing.ts, land.ts,
 * testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { landOf } from '../land';
import { newTestGame } from '../testFixtures';
import { apart, footing, strideCost, toward, viewBetween } from './field';
import { FIELD_RADIUS, fieldOnLand } from './landField';
import { sketch } from './sketch.testing';

const at = (x: number, z: number) => ({ x, z });

describe('strides', () => {
  const field = sketch(['...~~...', '...==...', '...:....', '..#..3..', '........']);

  it('cost their length on open ground, and twice that in a ford or on rubble', () => {
    expect(strideCost(field, at(0.5, 0.5), at(2.5, 0.5))).toBeCloseTo(2);
    expect(strideCost(field, at(3.1, 0.5), at(4.9, 0.5))).toBeCloseTo(3.6);
    expect(strideCost(field, at(3.1, 2.5), at(3.9, 2.5))).toBeCloseTo(1.6);
  });

  it('stop at walls, ledges, deep water, and the edge of the field', () => {
    expect(strideCost(field, at(1.5, 3.5), at(3.5, 3.5))).toBe(Infinity);
    expect(strideCost(field, at(4.5, 3.5), at(5.5, 3.5))).toBe(Infinity);
    expect(strideCost(field, at(5.5, 3.5), at(6.5, 3.5))).toBe(Infinity);
    expect(strideCost(field, at(2.5, 1.5), at(3.5, 1.5))).toBe(Infinity);
    expect(strideCost(sketch(['.'], 3), at(0, 0), at(9, 0))).toBe(Infinity);
  });

  it('let whoever is in deep water swim out, slowly', () => {
    const cost = strideCost(field, at(3.5, 1.5), at(2.5, 1.5));
    expect(cost).toBeGreaterThan(1.5);
    expect(cost).toBeLessThan(4);
  });
});

describe('lines of sight', () => {
  it('are hidden by houses, half hidden by barrels, and open otherwise', () => {
    const field = sketch(['..........', '.....#....', '.....o....']);
    const view = (z: number) => viewBetween(field, at(1, z), 1.75, at(9, z), 1.75);
    expect(view(0.5)).toEqual({ cover: 'none', behind: undefined });
    expect(view(1.5)).toMatchObject({ cover: 'full', behind: { kind: 'house' } });
    // A barrel halfway hides the legs only; right in front of them, no more than that.
    expect(view(2.5)).toMatchObject({ cover: 'half', behind: { kind: 'barrels' } });
  });

  it('hide someone small behind what only half hides a person', () => {
    const field = sketch(['........o.']);
    expect(viewBetween(field, at(1, 0.5), 1.75, at(9.5, 0.5), 1.75).cover).toBe('half');
    expect(viewBetween(field, at(1, 0.5), 1.75, at(9.5, 0.5), 0.8).cover).toBe('full');
  });

  it('are the same from a height, where the ground itself hides what lies below its edge', () => {
    const field = sketch(['4444......']);
    expect(viewBetween(field, at(0.5, 0.5), 1.75, at(4.5, 0.5), 1.75).cover).toBe('full');
    expect(viewBetween(field, at(3.8, 0.5), 1.75, at(9.5, 0.5), 1.75).cover).toBe('none');
  });
});

describe('the real land', () => {
  const game = newTestGame('ashen-crown');
  const land = landOf(game);
  // Safe: every world has a first village.
  const home = land.towns.find((t) => t.settlement.id === game.world.startId)!;
  const plan = land.planOf(home.settlement.id);
  const field = fieldOnLand(land, home);

  it('has the heights, walls, and water that walking knows', () => {
    let walls = 0;
    for (let dx = -28; dx <= 28; dx += 1.3) {
      for (let dz = -28; dz <= 28; dz += 1.3) {
        const [x, z] = [home.x + dx, home.z + dz];
        if (!field.holds(x, z)) continue;
        const height = land.heightAt(x, z);
        expect(Math.abs(field.heightAt(x, z) - height)).toBeLessThan(0.25);
        expect(field.waterAt(x, z)).toBeCloseTo(Math.max(0, -field.heightAt(x, z)));
        if (field.standsAt(x, z)?.solid) walls += 1;
      }
    }
    expect(walls).toBeGreaterThan(20);
  });

  it('knows houses from the small things standing about', () => {
    const near = <T extends { x: number; z: number }>(list: readonly T[]): T[] =>
      list.filter((b) => apart(b, home) < FIELD_RADIUS - 1);
    for (const b of near(plan.buildings).filter((b) => !b.inside)) {
      expect(field.standsAt(b.x, b.z)).toMatchObject({ solid: true, top: Infinity });
    }
    const wells = near(plan.fixtures).filter((f) => f.kind === 'well');
    for (const f of wells) expect(field.standsAt(f.x, f.z)?.kind).toBe('well');
    expect(near(plan.buildings).length + wells.length).toBeGreaterThan(3);
  });

  it('takes what the stage knows, such as trunks', () => {
    // Out on the open ground, clear of every house.
    const spot = Array.from({ length: 40 }, (_, i) => 40 + i * 3)
      .map((away) => ({ x: home.x + away, z: home.z }))
      .find((p) => plan.buildings.every((b) => apart(b, p) > 12) && !plan.blocks(p.x, p.z));
    if (!spot) throw new Error('There must be open ground near the square.');
    const trunk = { kind: 'trunk', name: 'an oak', top: 8, solid: true };
    const wood = fieldOnLand(land, spot, (x, z) =>
      apart({ x, z }, spot) < 0.6 ? trunk : undefined,
    );
    expect(wood.standsAt(spot.x, spot.z)).toBe(trunk);
    expect(strideCost(wood, { x: spot.x - 2, z: spot.z }, { x: spot.x + 2, z: spot.z })).toBe(
      Infinity,
    );
  });

  it('keeps people on bridges, above the water', () => {
    const bridge = land.roads.flatMap((r) => r.points).find((p) => p.bridge);
    if (!bridge) return;
    const river = fieldOnLand(land, bridge);
    expect(river.waterAt(bridge.x, bridge.z)).toBe(0);
    expect(footing(river, bridge.x, bridge.z)).toBeGreaterThan(0);
  });
});

it('points from one spot to another', () => {
  expect(toward(at(0, 0), at(3, 4))).toEqual({ x: 0.6, z: 0.8 });
  expect(toward(at(1, 1), at(1, 1))).toEqual({ x: 0, z: -1 });
});
