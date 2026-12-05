/**
 * Tests for the seeded RNG (rng.ts).
 *
 * The known-answer tests pin the exact output for fixed seeds. If they fail,
 * the algorithm has changed, which would change every generated world and
 * break existing saves. Only update the expected values on purpose, together
 * with a save format version bump.
 *
 * Depends on: vitest, rng.ts.
 */
import { describe, expect, it } from 'vitest';
import { nextFloat, nextInt, nextUint32, seedRng, type RngState } from './rng';

/** Draws `count` values with `draw`, threading the state through each call. */
function drawMany(
  state: RngState,
  count: number,
  draw: (s: RngState) => [number, RngState],
): number[] {
  const values: number[] = [];
  let current = state;
  for (let i = 0; i < count; i++) {
    const [value, next] = draw(current);
    values.push(value);
    current = next;
  }
  return values;
}

describe('seedRng', () => {
  it('gives the known starting state for fixed seeds', () => {
    expect(seedRng('ashen-crown')).toEqual([2935555292, 1770851508, 655604796, 1117165013]);
    expect(seedRng('')).toEqual([2095822801, 1717264318, 2684293897, 1262568328]);
  });

  it('gives the same state for the same seed', () => {
    expect(seedRng('Worldly')).toEqual(seedRng('Worldly'));
  });

  it('gives different states for different seeds, including case changes', () => {
    expect(seedRng('worldly')).not.toEqual(seedRng('Worldly'));
    expect(seedRng('worldly')).not.toEqual(seedRng('worldly '));
  });
});

describe('nextUint32', () => {
  it('produces the known sequence for fixed seeds', () => {
    expect(drawMany(seedRng('ashen-crown'), 5, nextUint32)).toEqual([
      1528604517, 201457188, 2581771622, 3204286757, 3495048472,
    ]);
    expect(drawMany(seedRng('Worldly'), 5, nextUint32)).toEqual([
      3372423124, 2592524160, 2295769002, 2892789590, 147175487,
    ]);
  });

  it('does not change the state it is given', () => {
    const state = Object.freeze(seedRng('frozen'));
    const copy = [...state];
    nextUint32(state);
    expect([...state]).toEqual(copy);
  });

  it('continues the same sequence after a JSON round trip, as in a save file', () => {
    const [, midway] = nextUint32(seedRng('save-me'));
    const restored = JSON.parse(JSON.stringify(midway)) as RngState;
    expect(drawMany(restored, 20, nextUint32)).toEqual(drawMany(midway, 20, nextUint32));
  });
});

describe('nextFloat', () => {
  it('stays within 0 (inclusive) and 1 (exclusive)', () => {
    for (const value of drawMany(seedRng('floats'), 10_000, nextFloat)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('nextInt', () => {
  it('stays within the range and reaches both ends', () => {
    const values = drawMany(seedRng('dice'), 10_000, (s) => nextInt(s, 1, 6));
    expect(new Set(values)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });

  it('handles negative ranges and a single-value range', () => {
    const values = drawMany(seedRng('neg'), 1_000, (s) => nextInt(s, -3, -1));
    expect(new Set(values)).toEqual(new Set([-3, -2, -1]));
    expect(nextInt(seedRng('one'), 7, 7)[0]).toBe(7);
  });

  it('accepts the largest allowed range of 2^32 values', () => {
    const [value] = nextInt(seedRng('wide'), 0, 0xffff_ffff);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(0xffff_ffff);
  });

  it('rejects invalid ranges', () => {
    const state = seedRng('bad');
    expect(() => nextInt(state, 5, 1)).toThrow(RangeError);
    expect(() => nextInt(state, 0, 1.5)).toThrow(RangeError);
    expect(() => nextInt(state, 0, Number.NaN)).toThrow(RangeError);
    expect(() => nextInt(state, 0, 0x1_0000_0000)).toThrow(RangeError);
  });

  it('is roughly uniform', () => {
    const counts = [0, 0, 0];
    for (const value of drawMany(seedRng('fair'), 30_000, (s) => nextInt(s, 0, 2))) {
      counts[value] = (counts[value] ?? 0) + 1;
    }
    // Each value should appear close to 10,000 times; 9,500 to 10,500 is a
    // loose bound that a fair generator meets with near certainty.
    for (const count of counts) {
      expect(count).toBeGreaterThan(9_500);
      expect(count).toBeLessThan(10_500);
    }
  });
});
