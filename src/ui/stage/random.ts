/**
 * Randomness for looks only: which way a tree leans, where a speck of paint
 * goes. It is not part of the game's rules, so it does not use the game's
 * dice, but the same place always looks the same.
 *
 * Depends on: nothing.
 */

/** A number from 0 up to 1 that depends only on the whole numbers given. */
export function hash(a: number, b = 0, c = 0): number {
  let h =
    Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** A running sequence of numbers from 0 up to 1, the same for the same seed. */
export function sequence(seed: number): () => number {
  let i = 0;
  return () => hash(seed, i++, 0x5bd1);
}
