/**
 * The game state: one plain, serializable object holding everything about a
 * game in progress. Saving a game writes this object; loading reads it back
 * (after validation, in the platform layer).
 *
 * Fields are added as systems are built. Whenever the shape of the state
 * changes in a way that affects saved games, `SAVE_FORMAT_VERSION` goes up.
 *
 * Depends on: rng.ts (the seeded RNG whose state is stored here).
 */
import { seedRng, type RngState } from './rng';

/**
 * Version of the saved-game format. A counter that goes up by one whenever
 * the shape of `GameState` changes. It is separate from the game's release
 * version (see CHANGELOG.md, "Versioning").
 */
export const SAVE_FORMAT_VERSION = 1;

/** Everything about one game in progress. Never changed in place. */
export interface GameState {
  /** The save format this state follows. New games use `SAVE_FORMAT_VERSION`. */
  readonly saveFormatVersion: number;
  /** The seed text the world was generated from, kept so players can share it. */
  readonly seed: string;
  /** Current state of the seeded RNG. Every random draw replaces it with the next state. */
  readonly rng: RngState;
  /** How many turns have passed since the game began. Starts at 0. */
  readonly turn: number;
}

/** Creates a new game from a seed. The same seed always gives the same game. */
export function createGame(seed: string): GameState {
  return {
    saveFormatVersion: SAVE_FORMAT_VERSION,
    seed,
    rng: seedRng(seed),
    turn: 0,
  };
}
