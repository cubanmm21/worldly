/**
 * Tests that loose things stay neat: the same at any number of frames a
 * second, never beyond their limits, never inside a body, and never torn.
 *
 * Depends on: vitest, three.js, springs.ts.
 */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { capsule, Strand, trunk, type Collider, type Feel } from './springs';

const HAIR: Feel = { drag: 5, pull: 60, gravity: 0.7, air: 1, limits: [0.35, 0.5, 0.6] };
const LINKS = [0.14, 0.14, 0.14].map((long) => new Vector3(0, -long, 0));
const LEVEL = new Quaternion();

/** Swings a strand about by its root for some seconds, and calls `each` every frame. */
function swing(
  rate: number,
  seconds: number,
  colliders: readonly Collider[],
  each: (strand: Strand, root: Vector3) => void = () => undefined,
): Strand {
  const strand = new Strand(LINKS, HAIR);
  const root = new Vector3();
  const force = new Vector3();
  for (let i = 0; i <= Math.round(seconds * rate); i++) {
    const t = i / rate;
    root.set(Math.sin(t * 5) * 0.06, 1.6 + Math.sin(t * 9) * 0.03, 0);
    force.set(0, 0, -5 - Math.sin(t * 3) * 3);
    strand.move(i === 0 ? 0 : 1 / rate, root, LEVEL, { force }, colliders);
    each(strand, root);
  }
  return strand;
}

describe('Strand', () => {
  it('moves the same at 30, 60, and 144 frames a second', () => {
    const [slow, usual, fast] = [30, 60, 144].map((rate) => swing(rate, 2, []).tips[2] as Vector3);
    expect((slow as Vector3).distanceTo(usual as Vector3)).toBeLessThan(0.01);
    expect((fast as Vector3).distanceTo(usual as Vector3)).toBeLessThan(0.01);
  });

  it('keeps its length and its limits', () => {
    swing(60, 4, [], (strand, root) => {
      let above = root;
      let along = new Vector3(0, -1, 0);
      strand.tips.forEach((tip, i) => {
        const way = tip.clone().sub(above);
        expect(way.length()).toBeCloseTo(0.14, 6);
        // The root has moved since the last step at most once, so allow a hair's breadth.
        expect(way.normalize().angleTo(along)).toBeLessThan((HAIR.limits[i] ?? 0) + 0.02);
        [above, along] = [tip, way];
      });
    });
  });

  it('stays out of what it hits', () => {
    const arm = [new Vector3(-0.3, 1.3, -0.03), new Vector3(0.3, 1.3, -0.03)] as const;
    let least = Infinity;
    let frames = 0;
    swing(60, 4, [capsule(arm[0], arm[1], 0.05)], (strand) => {
      // It starts inside, and has to get out at once.
      if (frames++ < 2) return;
      for (const { y, z } of strand.tips) least = Math.min(least, Math.hypot(y - 1.3, z + 0.03));
    });
    expect(least).toBeGreaterThan(0.045);
  });

  it('starts at rest after a long gap, and after being told to', () => {
    const strand = swing(60, 1, []);
    const far = new Vector3(40, 0, 9);
    const still = { force: new Vector3() };
    strand.move(1, far, LEVEL, still, []);
    expect((strand.tips[2] as Vector3).distanceTo(far)).toBeCloseTo(0.42, 2);
    strand.settle();
    strand.move(0, new Vector3(), LEVEL, still, []);
    expect((strand.tips[2] as Vector3).y).toBeCloseTo(-0.42, 6);
  });
});

describe('trunk', () => {
  it('pushes things to the side they are on', () => {
    const size = { x: 0.16, front: 0.12, back: 0.1, top: 0.2 };
    const out = trunk(new Vector3(0, 1, 0), LEVEL, size);
    const front = new Vector3(0, 1, 0.02);
    const back = new Vector3(0, 1, -0.02);
    expect([out(front, front), out(back, back)]).toEqual([true, true]);
    expect([front.z, back.z]).toEqual([0.12, -0.1]);
    expect(out(new Vector3(0.2, 1, 0), front)).toBe(false);
    expect(out(new Vector3(0, 1.3, 0), front)).toBe(false);
  });
});
