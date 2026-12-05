/**
 * Chooses the platform implementation at startup: the desktop (Tauri)
 * version when running inside the desktop app, the browser version
 * otherwise. The rest of the app uses `getSaveStore()` and never needs to
 * know which one it got.
 *
 * Depends on: browserSaveStore.ts, tauriSaveStore.ts, saveStore.ts, and
 * @tauri-apps/api (`isTauri`).
 */
import { isTauri } from '@tauri-apps/api/core';
import { createBrowserSaveStore } from './browserSaveStore';
import type { SaveStore } from './saveStore';
import { createTauriSaveStore } from './tauriSaveStore';

export type { SaveStore } from './saveStore';
export { isValidSaveId } from './saveStore';

/** The save store, created on first use. */
let saveStore: SaveStore | undefined;

/** Returns the save store for the platform the game is running on. */
export function getSaveStore(): SaveStore {
  saveStore ??= isTauri() ? createTauriSaveStore() : createBrowserSaveStore();
  return saveStore;
}
