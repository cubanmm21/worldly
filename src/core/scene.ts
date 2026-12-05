/**
 * Scenes: the story the player reads and the choices they make.
 *
 * A scene is a set of passages. Each passage has text and choices; each
 * choice leads to another passage, either a fixed one or one picked at random
 * with weights, and can pass time. Scenes are data, loaded and checked by the
 * content layer (src/content/scenes.ts) and handed to core.
 *
 * This is a minimal stand-in for the narrative engine. The full engine
 * (conditions, effects, scenes generated from the world) is designed in
 * milestone M1 and replaces or extends it.
 *
 * Depends on: rng.ts (random outcomes) and state.ts (where the player is).
 */
import { nextInt, type RngState } from './rng';
import type { GameState } from './state';

/** One possible result of a random outcome. */
export interface WeightedPassage {
  /** The passage to go to. */
  readonly passage: string;
  /** Relative chance: a weight of 2 is twice as likely as a weight of 1. */
  readonly weight: number;
}

/** A choice the player can make in a passage. */
export interface Choice {
  /** Identifies the choice within its passage. */
  readonly id: string;
  /** What the player reads, e.g. "Search the shrine". */
  readonly text: string;
  /** The passage this choice leads to, if fixed. Exactly one of `goto` and `random` is set. */
  readonly goto?: string | undefined;
  /** Passages to pick from at random, by weight. */
  readonly random?: readonly WeightedPassage[] | undefined;
  /** Turns that pass when making this choice. Defaults to 1. */
  readonly turns?: number | undefined;
}

/** One page of a scene: text and the choices that follow it. */
export interface Passage {
  /** The story text. Paragraphs are separated by a blank line. */
  readonly text: string;
  /** The choices offered. Every passage has at least one. */
  readonly choices: readonly Choice[];
}

/** A scene: passages linked by choices. */
export interface Scene {
  /** Unique scene ID, e.g. "crossroads". */
  readonly id: string;
  /** Title shown above the text. */
  readonly title: string;
  /** The passage a new visit starts at. */
  readonly start: string;
  /** Every passage in the scene, by passage ID. */
  readonly passages: Readonly<Record<string, Passage>>;
}

/** All scenes the game knows, by scene ID. */
export type SceneLibrary = Readonly<Record<string, Scene>>;

/**
 * What scene, passage, and choice IDs look like: lowercase words joined by
 * `-`, at most 64 characters (e.g. "crossroads", "search-the-shrine").
 */
export const STORY_ID_PATTERN = /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Turns a choice passes when it does not say. */
export const DEFAULT_CHOICE_TURNS = 1;

/**
 * The passage the player is currently reading, or undefined if the state
 * points to a scene or passage that does not exist (for example, a save from
 * before the story was changed).
 */
export function currentPassage(state: GameState, scenes: SceneLibrary): Passage | undefined {
  return scenes[state.sceneId]?.passages[state.passageId];
}

/**
 * Decides where a choice leads. Random outcomes draw from the seeded RNG, so
 * the same game state always gives the same result. Returns the passage ID and
 * the RNG state to keep.
 */
export function resolveChoice(choice: Choice, rng: RngState): [passage: string, rng: RngState] {
  if (choice.goto !== undefined) {
    return [choice.goto, rng];
  }
  const options = choice.random ?? [];
  const total = options.reduce((sum, option) => sum + option.weight, 0);
  if (options.length === 0 || total <= 0) {
    throw new Error(`Choice "${choice.id}" has nowhere to go.`);
  }
  // Pick a number from 0 to total - 1, then walk the options until the
  // running total passes it: each option is chosen in proportion to its weight.
  const [roll, nextRng] = nextInt(rng, 0, total - 1);
  let remaining = roll;
  for (const option of options) {
    if (remaining < option.weight) {
      return [option.passage, nextRng];
    }
    remaining -= option.weight;
  }
  // Unreachable: `roll` is always less than the sum of the weights.
  throw new Error(`Choice "${choice.id}" could not pick an outcome.`);
}
