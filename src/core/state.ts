/**
 * The game state: one plain, serializable object holding everything about a
 * game in progress. Saving a game writes this object; loading reads it back
 * (after validation, in the platform layer).
 *
 * Fields are added as systems are built. From the first release on,
 * whenever the shape of the state changes in a way that affects saved games,
 * `SAVE_FORMAT_VERSION` goes up (see docs/design/saves.md).
 *
 * Depends on: rng.ts (the seeded RNG whose state is stored here) and
 * scene.ts (the scene a new game starts in).
 */
import { seedRng, type RngState } from './rng';
import type { Scene } from './scene';

/**
 * Version of the saved-game format. A counter that goes up by one whenever
 * the shape of `GameState` changes. It is separate from the game's release
 * version (see CHANGELOG.md, "Versioning").
 */
export const SAVE_FORMAT_VERSION = 1;

/**
 * The longest seed text allowed, in characters. Seeds are meant to be short
 * and shareable; the limit also keeps save files from holding huge strings.
 */
export const MAX_SEED_LENGTH = 100;

/** The longest character name allowed, in characters. */
export const MAX_NAME_LENGTH = 40;

/** Everything about one game in progress. Never changed in place. */
export interface GameState {
  /**
   * The save format this state follows. A state in memory is always in the
   * current format; older saves are upgraded when loaded (save.ts).
   */
  readonly saveFormatVersion: typeof SAVE_FORMAT_VERSION;
  /** The seed text the world was generated from, kept so players can share it. */
  readonly seed: string;
  /** The player character's name. */
  readonly characterName: string;
  /** The scene the player is in. */
  readonly sceneId: string;
  /** The passage of that scene the player is reading. */
  readonly passageId: string;
  /** Current state of the seeded RNG. Every random draw replaces it with the next state. */
  readonly rng: RngState;
  /** How many turns have passed since the game began. Starts at 0. */
  readonly turn: number;
}

/** What a new game needs. */
export interface NewGameOptions {
  /** The world seed. The same seed always gives the same game. */
  readonly seed: string;
  /** The character's name. Leading and trailing spaces are removed. */
  readonly characterName: string;
  /** The scene the game begins in, at its start passage. */
  readonly startScene: Scene;
}

/**
 * Creates a new game. Throws a RangeError if the seed is longer than
 * `MAX_SEED_LENGTH`, or if the name is empty or longer than `MAX_NAME_LENGTH`.
 */
export function createGame({ seed, characterName, startScene }: NewGameOptions): GameState {
  if (seed.length > MAX_SEED_LENGTH) {
    throw new RangeError(`Seeds may be at most ${MAX_SEED_LENGTH} characters long.`);
  }
  const name = characterName.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    throw new RangeError(`Names must be 1 to ${MAX_NAME_LENGTH} characters long.`);
  }
  return {
    saveFormatVersion: SAVE_FORMAT_VERSION,
    seed,
    characterName: name,
    sceneId: startScene.id,
    passageId: startScene.start,
    rng: seedRng(seed),
    turn: 0,
  };
}
