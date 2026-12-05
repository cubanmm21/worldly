/**
 * The save storage interface, shared by the browser and desktop versions.
 *
 * A save store keeps save text under a save ID. It does not know what the
 * text means: checking and parsing it is core's job (src/core/save.ts), and
 * the UI connects the two. One save exists per character (see
 * docs/design/saves.md).
 *
 * Depends on: nothing.
 */

/** Stores save text by save ID. Every method rejects an invalid ID. */
export interface SaveStore {
  /** The IDs of all stored saves, sorted alphabetically. */
  list(): Promise<string[]>;
  /** The text of a save, or `null` if no save has this ID. */
  read(id: string): Promise<string | null>;
  /** Stores save text, replacing any save with the same ID. */
  write(id: string, text: string): Promise<void>;
  /** Deletes a save. Deleting a save that does not exist does nothing. */
  delete(id: string): Promise<void>;
}

/**
 * What a save ID may look like: 1 to 64 characters, each a lowercase letter,
 * a digit, or `-`. On the desktop the ID becomes a file name, so the rule
 * keeps out anything that could reach another folder (such as `../`). The
 * Rust side (src-tauri/src/saves.rs) checks the same rule.
 */
const SAVE_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/** True if `id` is a valid save ID. */
export function isValidSaveId(id: string): boolean {
  return SAVE_ID_PATTERN.test(id);
}

/** Throws a RangeError unless `id` is a valid save ID. */
export function assertValidSaveId(id: string): void {
  if (!isValidSaveId(id)) {
    throw new RangeError(
      `Invalid save ID ${JSON.stringify(id)}: use 1 to 64 lowercase letters, digits, or "-".`,
    );
  }
}
