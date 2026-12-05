/**
 * Seeded random number generator for all game randomness.
 *
 * Core may never use `Math.random()` (see CLAUDE.md). Everything random draws
 * from this generator instead, so the same seed always gives the same world.
 *
 * The algorithm is sfc32 ("Small Fast Counting", 32-bit, by Chris Doty-Humphrey,
 * from the PractRand suite): small, fast, and statistically strong for games.
 * Its whole state is four unsigned 32-bit numbers. That state is a plain array
 * stored inside `GameState`, so saving and loading a game continues the exact
 * same random sequence.
 *
 * Every function here is pure: it takes a state and returns the value together
 * with the next state, and never changes its input.
 *
 * Changing anything in this file changes every generated world. The
 * known-answer tests in rng.test.ts exist to catch that.
 *
 * Depends on: nothing.
 */

/** The generator's full state: four unsigned 32-bit integers (a, b, c, counter). */
export type RngState = readonly [number, number, number, number];

/** 2^32, the number of distinct values `nextUint32` can return. */
const UINT32_RANGE = 0x1_0000_0000;

/**
 * How many outputs `seedRng` throws away after hashing the seed. The first
 * few sfc32 outputs still resemble the starting state; discarding them mixes
 * it thoroughly.
 */
const WARM_UP_ROUNDS = 12;

/**
 * Hashes text into four 32-bit numbers (the cyrb128 hash, by bryc). Used only
 * to turn a seed string into a starting state. The text is read as UTF-16
 * code units, exactly as JavaScript stores it.
 */
function hashText(text: string): RngState {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/**
 * Creates the starting RNG state for a seed. The seed is any text, such as
 * `"ashen-crown"`; the same text always gives the same state.
 */
export function seedRng(seed: string): RngState {
  let state = hashText(seed);
  for (let i = 0; i < WARM_UP_ROUNDS; i++) {
    state = nextUint32(state)[1];
  }
  return state;
}

/**
 * Draws a random unsigned 32-bit integer (0 to 2^32 - 1).
 * Returns the value and the state to use for the next draw.
 */
export function nextUint32(state: RngState): [value: number, next: RngState] {
  const [a, b, c, d] = state;
  // `| 0` and `>>> 0` keep every intermediate result a 32-bit integer, as the
  // algorithm requires; plain JavaScript numbers would otherwise grow.
  const t = (((a + b) | 0) + d) | 0;
  const nextD = (d + 1) | 0;
  const nextA = b ^ (b >>> 9);
  const nextB = (c + (c << 3)) | 0;
  const rotatedC = (c << 21) | (c >>> 11);
  const nextC = (rotatedC + t) | 0;
  return [t >>> 0, [nextA >>> 0, nextB >>> 0, nextC >>> 0, nextD >>> 0]];
}

/**
 * Draws a random number from 0 (inclusive) to 1 (exclusive).
 * Returns the value and the state to use for the next draw.
 */
export function nextFloat(state: RngState): [value: number, next: RngState] {
  const [value, next] = nextUint32(state);
  return [value / UINT32_RANGE, next];
}

/**
 * Draws a random integer from `min` to `max`, both inclusive, with every
 * value equally likely. Returns the value and the state to use for the next
 * draw.
 *
 * Throws a RangeError if `min` or `max` is not a safe integer, if `min` is
 * greater than `max`, or if the range holds more than 2^32 values.
 */
export function nextInt(
  state: RngState,
  min: number,
  max: number,
): [value: number, next: RngState] {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError(`nextInt needs integers with min <= max, got ${min} and ${max}`);
  }
  const range = max - min + 1;
  if (range > UINT32_RANGE) {
    throw new RangeError(`nextInt range is too large: ${range} values (at most 2^32)`);
  }
  // Rejection sampling avoids modulo bias: `value % range` would favour small
  // results whenever 2^32 is not a multiple of `range`. Draws at or above
  // `limit` (the largest multiple of `range` that fits) are thrown away and
  // redrawn. At most half of all draws can be rejected, so this ends quickly.
  const limit = UINT32_RANGE - (UINT32_RANGE % range);
  let current = state;
  for (;;) {
    const [value, next] = nextUint32(current);
    current = next;
    if (value < limit) {
      return [min + (value % range), current];
    }
  }
}
