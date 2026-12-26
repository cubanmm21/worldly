/**
 * Tests that the camera finds its way out from behind houses, calmly, and never against the player.
 *
 * Depends on: vitest, hemmedIn.ts.
 */
import { describe, expect, it } from 'vitest';
import { HemmedIn, hiddenFrom, isHidden, type Moment, type Standing } from './hemmedIn';

const FRAME = 1 / 60;
const house = (x: number, z: number, wide = 20): Standing => ({
  ...{ x, z, faceX: 0, faceZ: 1, wide, deep: 3, base: 0, top: 4.3 },
});
/** A lane five metres wide that runs from west to east. */
const LANE = [house(0, 5.5), house(0, -5.5)];
const AT: Moment = {
  ...{ seconds: FRAME, x: 0, y: 0, z: 0, facing: Math.PI / 2, walks: true },
  ...{ yaw: 0, tilt: 0.63, distance: 27, untouched: 99 },
};

/** Runs some seconds, and gives where the camera looks from in the end and how fast it ever turned. */
function live(hemmed: HemmedIn, seconds: number, at: Partial<Moment> = {}, standing = LANE) {
  let { yaw } = { ...AT, ...at };
  let [fastest, jerk, before, nearer] = [0, 0, 0, 0];
  for (let t = 0; t < seconds; t += FRAME) {
    const now = hemmed.update({ ...AT, ...at, yaw }, standing);
    yaw += now.turn;
    ({ nearer } = now);
    fastest = Math.max(fastest, Math.abs(now.turn) / FRAME);
    jerk = Math.max(jerk, Math.abs(now.turn - before) / FRAME);
    before = now.turn;
  }
  return { yaw, fastest, jerk, nearer };
}

describe('what is hidden', () => {
  it('knows a wall in the way from one beside it, and from one that is lower than the view', () => {
    expect(isHidden([0, 1, 0], [0, 10, 20], house(0, 5.5))).toBe(true);
    expect(isHidden([0, 1, 0], [20, 10, 0], house(0, 5.5))).toBe(false);
    expect(isHidden([0, 1, 0], [0, 40, 10], house(0, 5.5))).toBe(false);
  });
});

describe('the camera in a lane', () => {
  it('turns to look along it while the hero walks, from behind them, without a jerk', () => {
    const { yaw, fastest, jerk } = live(new HemmedIn(), 8);
    expect(hiddenFrom({ ...AT }, 0, 0, LANE)).toBeGreaterThan(0.7);
    expect(hiddenFrom({ ...AT }, yaw, 0.5, LANE)).toBeLessThan(0.3);
    // The hero goes east, so it looks from the west.
    expect(yaw).toBeLessThan(-0.7);
    expect(fastest).toBeLessThan(0.65);
    expect(jerk).toBeLessThan(0.05);
  });

  it('only comes nearer while the hero stands, or after the player has moved it', () => {
    for (const at of [{ walks: false }, { untouched: 2 }]) {
      const { yaw, nearer } = live(new HemmedIn(), 5, at);
      expect(yaw).toBe(0);
      expect(nearer).toBeGreaterThan(0.4);
    }
  });

  it('leaves an open square alone, and goes back out when the lane ends', () => {
    const hemmed = new HemmedIn();
    expect(live(hemmed, 5, {}, [house(0, -9)])).toMatchObject({ yaw: 0, nearer: 0 });
    live(hemmed, 5, { walks: false });
    expect(live(hemmed, 9, { walks: false }, []).nearer).toBeLessThan(0.02);
  });

  it('lets whoever holds a key go on straight while it turns', () => {
    const hemmed = new HemmedIn();
    expect(hemmed.heading(0, { right: 1, up: 0 })).toBe(0);
    const { yaw } = live(hemmed, 4);
    expect(yaw).not.toBe(0);
    expect(hemmed.heading(yaw, { right: 1, up: 0 })).toBeCloseTo(0);
    expect(hemmed.heading(yaw, { right: 0, up: 1 })).toBeCloseTo(yaw);
  });
});
