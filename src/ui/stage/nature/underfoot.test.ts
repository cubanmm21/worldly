/**
 * Tests what happens underfoot: grass is pressed down and springs back, and
 * loose stones roll away and come to rest.
 *
 * Depends on: vitest, core (land, worldgen), look.ts, trail.ts, pebbles.ts.
 */
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Land } from '../../../core/land';
import { createLook } from '../look';
import { Pebbles } from './pebbles';
import { Trail } from './trail';

describe('Trail', () => {
  it('presses grass down, keeps it there, and lets it spring back', () => {
    const trail = new Trail();
    const hero = { x: 100.4, z: -20.2, size: 1 };
    for (let i = 0; i < 60; i++) trail.update(1 / 60, hero.x, hero.z, [hero]);
    expect(trail.pushedAt(100.8, -20.2)).toBeGreaterThan(0.3);
    expect(trail.pushedAt(104, -20.2)).toBe(0);
    for (let i = 0; i < 120; i++) trail.update(1 / 60, hero.x, hero.z, []);
    expect(trail.pushedAt(100.8, -20.2)).toBeLessThan(0.02);
  });

  it('works out nothing once all is still', () => {
    const trail = new Trail();
    const hero = { x: 0, z: 0, size: 1 };
    trail.update(1 / 60, 0, 0, [hero]);
    for (let i = 0; i < 60 * 30; i++) trail.update(1 / 60, 0, 0, []);
    const { version } = trail.texture;
    trail.update(1 / 60, 0, 0, []);
    expect(trail.texture.version).toBe(version);
  });
});

describe('Pebbles', () => {
  // A flat land that is the edge of a road everywhere.
  const land = { groundAt: () => ({ height: 5, road: 0 }) } as unknown as Land;
  const make = (most = 500): Pebbles =>
    new Pebbles(
      land,
      createLook(),
      () => 5,
      () => true,
      most,
    );
  const spots = (pebbles: Pebbles): Vector3[] =>
    Array.from({ length: pebbles.count }, (_, i) => {
      const matrix = new Matrix4();
      pebbles.mesh.getMatrixAt(i, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    });

  it('kicks a stone ahead of the walker, and it comes to rest on the ground', () => {
    const pebbles = make();
    pebbles.update(0, 0, 0, []);
    const before = spots(pebbles);
    const stone = before[0] as Vector3;
    const walker = { x: stone.x - 0.2, z: stone.z, vx: 3, vz: 0, size: 1 };
    pebbles.update(1 / 60, 0, 0, [walker]);
    for (let i = 0; i < 60 * 4; i++) pebbles.update(1 / 60, 0, 0, []);
    const after = spots(pebbles);
    expect((after[0] as Vector3).x).toBeGreaterThan(stone.x + 0.3);
    expect((after[0] as Vector3).x).toBeLessThan(stone.x + 3);
    expect((after[0] as Vector3).y).toBeCloseTo(stone.y, 5);
    expect(after.filter((spot, i) => spot.distanceTo(before[i] as Vector3) > 0.001)).toHaveLength(
      1,
    );
  });

  it('draws no more than it may', () => {
    const pebbles = make(10);
    pebbles.update(0, 0, 0, []);
    expect(pebbles.count).toBe(10);
  });
});
