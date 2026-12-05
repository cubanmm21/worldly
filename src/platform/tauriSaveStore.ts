/**
 * Save storage for the desktop version. Each method calls one Rust command
 * (src-tauri/src/saves.rs), which reads or writes a file in the app's save
 * folder. These four commands are the only system access the app's window
 * has (src-tauri/capabilities/main.json).
 *
 * The ID is checked here and again in Rust; the Rust check is the one that
 * protects the file system.
 *
 * Depends on: saveStore.ts (the interface and ID rule); @tauri-apps/api
 * (`invoke`, which calls Rust commands).
 */
import { invoke } from '@tauri-apps/api/core';
import { assertValidSaveId, type SaveStore } from './saveStore';

/** Creates a save store that uses the desktop app's save folder. */
export function createTauriSaveStore(): SaveStore {
  return {
    list() {
      return invoke<string[]>('list_saves');
    },

    read(id) {
      assertValidSaveId(id);
      return invoke<string | null>('read_save', { id });
    },

    write(id, text) {
      assertValidSaveId(id);
      return invoke<void>('write_save', { id, text });
    },

    delete(id) {
      assertValidSaveId(id);
      return invoke<void>('delete_save', { id });
    },
  };
}
