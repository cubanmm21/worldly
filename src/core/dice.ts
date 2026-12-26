/**
 * Dice: a small wrapper around the seeded RNG for code that draws many random
 * numbers in a row, such as the world generator.
 *
 * The functions in rng.ts are pure and return the next state with every draw,
 * which gets noisy quickly. A `Dice` keeps the state inside itself instead.
 * It lives only inside one core function: create it from the game's RNG
 * state, draw, then store `dice.state` back in the game. The function as a
 * whole stays pure.
 *
 * Depends on: rng.ts.
 */
import { nextInt, type RngState } from './rng';

/** A running sequence of random draws. */
export class Dice {
  /** The RNG state after the last draw. Store it back in the game when done. */
  state: RngState;

  constructor(state: RngState) {
    this.state = state;
  }

  /** An integer from `min` to `max`, both inclusive. */
  int(min: number, max: number): number {
    const [value, next] = nextInt(this.state, min, max);
    this.state = next;
    return value;
  }

  /** True `percent` times out of 100. */
  chance(percent: number): boolean {
    return this.int(1, 100) <= percent;
  }

  /** One item of a list, every item equally likely. Throws if the list is empty. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Cannot pick from an empty list.');
    // Safe: the index is always inside the list.
    return items[this.int(0, items.length - 1)] as T;
  }

  /**
   * One item of a list, in proportion to its weight: a weight of 2 is twice
   * as likely as 1. Weights are whole numbers; 0 is never picked. Throws if
   * nothing can be picked.
   */
  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    const total = items.reduce((sum, item) => sum + weightOf(item), 0);
    if (total <= 0) throw new Error('Cannot pick: every weight is zero.');
    // Walk the items until the running total passes the roll.
    let remaining = this.int(0, total - 1);
    for (const item of items) {
      const weight = weightOf(item);
      if (remaining < weight) return item;
      remaining -= weight;
    }
    throw new Error('Unreachable: the roll is always below the total weight.');
  }

  /** A new list with the items in random order (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      // Safe: both indexes are inside the list.
      [result[i], result[j]] = [result[j] as T, result[i] as T];
    }
    return result;
  }
}
