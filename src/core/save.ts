/**
 * Save files: turning a game state into save text and back.
 *
 * Save files are untrusted input. Players may edit or share them, and they
 * can be damaged. `parseSave` checks everything before the game uses it:
 * size, JSON syntax, format version, every field against the schema, and that
 * everything it names (places, classes) exists. A scene that is gone is left.
 * Saves from older format versions are upgraded step by step. Saves from a
 * newer version of the game are refused, never guessed at.
 *
 * The save file is the `GameState` object written as JSON. Its format is
 * described in docs/design/saves.md. Storage is not done here: the platform
 * layer stores and retrieves the text.
 *
 * Depends on: schema.ts (Zod) and state.ts (GameState, its schema, and the
 * reference check).
 */
import type { GameContent } from './content';
import { z } from './schema';
import {
  brokenReference,
  gameStateSchema,
  SAVE_FORMAT_VERSION,
  withoutLostScenes,
  type GameState,
} from './state';

/**
 * The largest save text accepted, in characters (10 million, about 10 MB).
 * Real saves are far smaller; the limit stops a damaged or hostile file from
 * using up memory. The desktop app's Rust code enforces the same limit.
 */
export const MAX_SAVE_LENGTH = 10_000_000;

/**
 * Upgrades from older save formats. The entry at index `n` turns a version
 * `n` save into a version `n + 1` save. Each upgrade receives unvalidated
 * data and returns unvalidated data; the result is checked against the
 * current schema afterwards. Version 1 has none: it was never published, and
 * it held no character or world to carry over.
 */
const upgrades: readonly ((save: Record<string, unknown>) => Record<string, unknown>)[] = [];

/** Things whose IDs changed without a change of format: what they began with, and begin with now. */
const RENAMED = [[/^scrattling(?=$|-)/, 'goblin']] as const;

/** Gives everything in a part of a save its present ID. Unvalidated data in and out. */
function renamed(part: unknown): unknown {
  if (typeof part === 'string') {
    return RENAMED.reduce((id, [before, now]) => id.replace(before, now), part);
  }
  if (Array.isArray(part)) return part.map(renamed);
  if (typeof part !== 'object' || part === null) return part;
  return Object.fromEntries(Object.entries(part).map(([key, value]) => [key, renamed(value)]));
}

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
export function parseSave(text: string, content: GameContent): ParseSaveResult {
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
      return fail(
        'invalid',
        `This save was made by an early test version of Worldly and cannot be continued.`,
      );
    }
    save = upgrade(save);
  }

  save = { ...save };
  for (const part of ['bands', 'fight']) if (part in save) save[part] = renamed(save[part]);

  const result = gameStateSchema.safeParse(save);
  if (!result.success) {
    return fail('invalid', `This save file is damaged:\n${z.prettifyError(result.error)}`);
  }
  const missing = brokenReference(result.data, content);
  if (missing !== undefined) {
    return fail('invalid', `This save uses ${missing} that does not exist in this version.`);
  }
  return { ok: true, state: withoutLostScenes(result.data, content) };
}

/** Builds a failed `ParseSaveResult`. */
function fail(kind: SaveErrorKind, message: string): ParseSaveResult {
  return { ok: false, error: { kind, message } };
}
