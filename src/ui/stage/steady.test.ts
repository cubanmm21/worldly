/**
 * Tests that the picture loses sharpness only when that helps, and gets it
 * back without going back and forth.
 *
 * Depends on: vitest, steady.ts.
 */
import { describe, expect, it } from 'vitest';
import { Steady } from './steady';

const WANTED = 1000 / 60;

/** Runs some seconds in which a frame takes `cost` milliseconds at full sharpness. Returns the changes. */
function run(steady: Steady, seconds: number, cost: number, work = 3, least = 0.5): number {
  let changes = 0;
  for (let time = 0; time < seconds * 1000;) {
    const frame = Math.max(WANTED, cost * steady.share ** 2, work);
    if (steady.note(frame, work, WANTED, least)) changes += 1;
    time += frame;
  }
  return changes;
}

describe('steady', () => {
  it('leaves a fast computer alone', () => {
    const steady = new Steady();
    expect(run(steady, 60, 10)).toBe(0);
    expect(steady.share).toBe(1);
  });

  it('gives up sharpness until frames are on time, but no more than allowed', () => {
    const steady = new Steady();
    run(steady, 20, 32);
    expect(steady.share).toBeLessThan(0.85);
    expect(steady.share).toBeGreaterThan(0.6);
    run(steady, 30, 200);
    expect(steady.share).toBeCloseTo(0.5);
  });

  it('does not blur the picture when the main thread is what is slow', () => {
    const steady = new Steady();
    expect(run(steady, 20, 10, 30)).toBe(0);
  });

  it('sharpens again once there is room, and tries less and less often if there is not', () => {
    const steady = new Steady();
    run(steady, 20, 32);
    const early = run(steady, 60, 32);
    run(steady, 300, 32);
    expect(run(steady, 60, 32)).toBeLessThan(Math.max(3, early));
    run(steady, 900, 8);
    expect(steady.share).toBe(1);
  });

  it('forgets single hiccups', () => {
    const steady = new Steady();
    for (let i = 0; i < 300; i++) {
      steady.note(i % 20 === 0 ? 400 : WANTED, 3, WANTED, 0.5);
    }
    expect(steady.share).toBe(1);
  });
});
