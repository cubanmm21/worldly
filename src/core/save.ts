/**
 * Save files: turning a game state into save text and back.
 *
 * Save files are untrusted input. Players may edit or share them, and they
 * can be damaged. `parseSave` checks everything before the game uses it:
 * size, JSON syntax, format version, and every field against the schema.
 * Saves from older format versions are upgraded step by step. Saves from a
 * newer version of the game are refused, never guessed at.
 *
 * The save file is the `GameState` object written as JSON. Its format is
 * described in docs/design/saves.md. Storage is not done here: the platform
 * layer stores and retrieves the text.
 *
 * Depends on: schema.ts (Zod), state.ts (GameState and its limits), and
 * scene.ts (the ID format).
 */
import { z } from './schema';
import { STORY_ID_PATTERN } from './scene';
import { MAX_NAME_LENGTH, MAX_SEED_LENGTH, SAVE_FORMAT_VERSION, type GameState } from './state';

/**
 * The largest save text accepted, in characters (10 million, about 10 MB).
 * Real saves are far smaller; the limit stops a damaged or hostile file from
 * using up memory. The desktop app's Rust code enforces the same limit.
 */
export const MAX_SAVE_LENGTH = 10_000_000;

/** An unsigned 32-bit integer, the unit of RNG state. */
const uint32 = z.int().min(0).max(0xffff_ffff);

/** A scene or passage ID. */
const storyId = z.string().regex(STORY_ID_PATTERN);

/**
 * Schema for a game state in the current save format. Unknown fields are
 * rejected, so a save cannot smuggle in data the game does not expect.
 */
export const gameStateSchema = z
  .strictObject({
    saveFormatVersion: z
      .literal(SAVE_FORMAT_VERSION)
      .describe('Version of the save format. Goes up when the shape of the game state changes.'),
    seed: z.string().max(MAX_SEED_LENGTH).describe('The seed text the world was generated from.'),
    characterName: z.string().min(1).max(MAX_NAME_LENGTH).describe("The player character's name."),
    sceneId: storyId.describe('The scene the player is in.'),
    passageId: storyId.describe('The passage of that scene the player is reading.'),
    rng: z
      .tuple([uint32, uint32, uint32, uint32])
      .readonly()
      .describe(
        'State of the seeded random number generator (sfc32): four unsigned 32-bit integers.',
      ),
    turn: z.int().min(0).describe('How many turns have passed since the game began.'),
  })
  .readonly()
  .describe('A Worldly save file: the complete state of one game.');

// Compile-time check that the schema and the GameState type describe the same
// thing. If either changes without the other, one of these lines fails to
// compile.
type SchemaState = z.infer<typeof gameStateSchema>;
const schemaMatchesType: (state: SchemaState) => GameState = (state) => state;
const typeMatchesSchema: (state: GameState) => SchemaState = (state) => state;
void schemaMatchesType;
void typeMatchesSchema;

/**
 * Upgrades from older save formats. The entry at index `n` turns a version
 * `n` save into a version `n + 1` save. Each upgrade receives unvalidated
 * data and returns unvalidated data; the result is checked against the
 * current schema afterwards. Empty while only version 1 exists.
 */
const upgrades: readonly ((save: Record<string, unknown>) => Record<string, unknown>)[] = [];

/** Why a save could not be loaded. */
export type SaveErrorKind =
  /** The text is longer than `MAX_SAVE_LENGTH`. */
  | 'too-large'
  /** The text is not valid JSON. */
  | 'not-json'
  /** The JSON does not describe a valid game. */
  | 'invalid'
  /** The save was made by a newer version of the game. */
  | 'newer-version';

/** A save that could not be loaded, with a message a player can read. */
export interface SaveError {
  readonly kind: SaveErrorKind;
  readonly message: string;
}

/** The result of `parseSave`: the loaded game, or why it failed. */
export type ParseSaveResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: SaveError };

/**
 * Turns a game state into save text. Validates the state first, so the game
 * can never write a save it would refuse to load.
 */
export function serializeSave(state: GameState): string {
  return JSON.stringify(gameStateSchema.parse(state));
}

/** Checks save text and turns it into a game state, upgrading old formats. */
export function parseSave(text: string): ParseSaveResult {
  if (text.length > MAX_SAVE_LENGTH) {
    return fail('too-large', 'This save file is too large to be a Worldly save.');
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail('not-json', 'This save file is damaged: it is not valid JSON.');
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return fail('invalid', 'This file is not a Worldly save.');
  }
  // Safe: checked above that `data` is a plain (non-array) object.
  let save = data as Record<string, unknown>;

  const version = save['saveFormatVersion'];
  if (!Number.isSafeInteger(version) || (version as number) < 1) {
    return fail('invalid', 'This file is not a Worldly save: it has no valid format version.');
  }
  if ((version as number) > SAVE_FORMAT_VERSION) {
    return fail(
      'newer-version',
      'This save was made by a newer version of Worldly. Update the game to load it.',
    );
  }

  for (let from = version as number; from < SAVE_FORMAT_VERSION; from++) {
    const upgrade = upgrades[from];
    if (!upgrade) {
      return fail('invalid', `This save's format (version ${from}) can no longer be upgraded.`);
    }
    save = upgrade(save);
  }

  const result = gameStateSchema.safeParse(save);
  if (!result.success) {
    return fail('invalid', `This save file is damaged:\n${z.prettifyError(result.error)}`);
  }
  return { ok: true, state: result.data };
}

/** Builds a failed `ParseSaveResult`. */
function fail(kind: SaveErrorKind, message: string): ParseSaveResult {
  return { ok: false, error: { kind, message } };
}
