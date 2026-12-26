/** Tests for where dogs put their feet: they never slide, jump, or stay behind. */
import { describe, expect, it } from 'vitest';
import { Footing, GAITS, gaitFor, type Footfall } from './dogGait';

const SHOULDER = 0.42;
const DOG = {
  shoulder: SHOULDER,
  homes: [
    [0.09, 0.26],
    [-0.09, 0.26],
    [0.09, -0.26],
    [-0.09, -0.26],
  ],
} as const;
const FRAME = 1 / 60;
const hilly = (x: number, z: number): number => Math.sin(x * 0.7) * 0.3 + z * 0.15;

/** Walks a dog through a course of `[seconds, speed, turning]`, and looks at every frame. */
function run(
  course: readonly (readonly [number, number, number])[],
  each: (feet: Footing, at: Footfall) => void,
): { feet: Footing; at: Footfall } {
  const feet = new Footing(DOG);
  let [x, z, facing, speed] = [0, 0, 0, 0];
  let at: Footfall = { seconds: FRAME, x, z, facing, speed: 0, heightAt: hilly };
  feet.place(at);
  for (const [seconds, goal, turning] of course) {
    for (let t = 0; t < seconds; t += FRAME) {
      // No dog reaches its speed at once.
      speed += Math.max(-9 * FRAME, Math.min(9 * FRAME, goal - speed));
      facing += turning * FRAME;
      x += Math.sin(facing) * speed * FRAME;
      z += Math.cos(facing) * speed * FRAME;
      at = { ...at, x, z, facing, speed };
      feet.update(at);
      each(feet, at);
    }
  }
  return { feet, at };
}

const COURSE = [
  [1, 0, 0],
  [3, 0.9, 0.6],
  [2, 2.6, -0.8],
  [3, 5, 0.5],
  [1, 0.9, 0],
  [2, 0, 2.5],
  [2, 0, 0],
] as const;

describe('the feet of dogs', () => {
  it('stay on their spot, on the ground, while they are down', () => {
    let before: { x: number; z: number; lifted: boolean }[] = [];
    run(COURSE, ({ feet }) => {
      feet.forEach((foot, i) => {
        if (foot.lifted) return;
        expect(foot.y).toBeCloseTo(hilly(foot.x, foot.z), 6);
        const was = before[i];
        if (was && !was.lifted) expect([foot.x, foot.z]).toEqual([was.x, was.z]);
      });
      before = feet.map((foot) => ({ ...foot }));
    });
  });

  it('never jump, whatever the dog does', () => {
    let before: { x: number; y: number; z: number }[] = [];
    let farthest = 0;
    run(COURSE, ({ feet }, { speed }) => {
      feet.forEach((foot, i) => {
        const was = before[i];
        if (!was) return;
        const moved = Math.hypot(foot.x - was.x, foot.y - was.y, foot.z - was.z);
        // A swinging foot overtakes the body, by up to a few times its speed.
        farthest = Math.max(farthest, moved / FRAME / (speed * 3.2 + 3.5));
      });
      before = feet.map((foot) => ({ ...foot }));
    });
    expect(farthest).toBeLessThan(1);
  });

  it('stay within reach of the legs', () => {
    let farthest = 0;
    run(COURSE, ({ feet }, { x, z, facing }) => {
      feet.forEach((foot, i) => {
        const [side, ahead] = DOG.homes[i] ?? [0, 0];
        const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
        const home = [x + sin * ahead + cos * side, z + cos * ahead - sin * side] as const;
        farthest = Math.max(farthest, Math.hypot(foot.x - home[0], foot.z - home[1]));
      });
    });
    expect(farthest).toBeLessThan(SHOULDER * 1.15);
  });

  it('come to rest under a dog that has stopped', () => {
    const { feet, at } = run(COURSE, () => undefined);
    feet.feet.forEach((foot, i) => {
      const [side, ahead] = DOG.homes[i] ?? [0, 0];
      const [sin, cos] = [Math.sin(at.facing), Math.cos(at.facing)];
      expect(foot.lifted).toBe(false);
      expect(
        Math.hypot(
          foot.x - (at.x + sin * ahead + cos * side),
          foot.z - (at.z + cos * ahead - sin * side),
        ),
      ).toBeLessThan(SHOULDER * 0.11);
    });
  });

  it('carry a walking dog on two or more, and leave the ground in a gallop', () => {
    let fewest = 4;
    run([[3, 0.9, 0]], ({ feet }) => {
      fewest = Math.min(fewest, feet.filter((foot) => !foot.lifted).length);
    });
    expect(fewest).toBeGreaterThanOrEqual(2);
    let flying = false;
    run([[3, 6, 0]], ({ feet }) => {
      flying ||= feet.every((foot) => foot.lifted);
    });
    expect(flying).toBe(true);
  });

  it('go through walk, trot, and gallop, without flickering at a border', () => {
    expect([0.8, 2.5, 5].map((speed) => gaitFor(speed, SHOULDER))).toEqual(Object.keys(GAITS));
    const border = 0.75 * Math.sqrt(9.81 * SHOULDER);
    expect(gaitFor(border, SHOULDER, 'walk')).toBe('walk');
    expect(gaitFor(border, SHOULDER, 'trot')).toBe('trot');
  });
});
