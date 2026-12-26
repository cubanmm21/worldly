/**
 * Tests for the goats of a fight: those penned stay, those freed run their way and are gone.
 *
 * Depends on: vitest, three.js, goats.ts.
 */
import { InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createLook } from '../look';
import { GoatRun } from './goats';

/** How many goats are drawn: every goat is one instance of the near or the far shape. */
const drawn = (run: GoatRun): number => {
  let most = 0;
  run.group.traverse((one) => {
    if (one instanceof InstancedMesh && one.visible) most = Math.max(most, one.count);
  });
  return most;
};

describe('the goats of a fight', () => {
  it('wait in their pen, all four', () => {
    const run = GoatRun.penned({ x: 0, z: 0 }, createLook(), () => 0);
    for (let i = 0; i < 100; i++) expect(run.update(0.1)).toBe(true);
    expect(drawn(run)).toBe(4);
    run.dispose();
  });

  it('run out along both ways, two by two, and are gone at the end', () => {
    const ways = [
      [
        { x: 0, z: 0 },
        { x: 12, z: 0 },
      ],
      [
        { x: 0, z: 0 },
        { x: 0, z: 12 },
      ],
    ];
    const run = GoatRun.freed(ways, 6, createLook(), () => 0);
    expect(run.update(1)).toBe(true);
    expect(drawn(run)).toBe(4);
    let seconds = 1;
    while (run.update(0.1) && seconds < 20) seconds += 0.1;
    expect(seconds).toBeGreaterThan(1.9);
    expect(seconds).toBeLessThan(3);
    run.dispose();
  });
});
