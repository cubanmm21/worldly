# Platform layer

Saving and loading (and Steam, later) behind one interface, with a browser
implementation and a desktop (Tauri) implementation. See the
[design overview](../../docs/design/overview.md#architecture).

Rules:

- Contains no game rules.
- Stores save text without interpreting it. Save files are untrusted: the UI
  passes the text to core's `parseSave`, which validates it before the game
  uses it (see [saves](../../docs/design/saves.md)).
- The desktop implementation may only access the app's own save folder.

Files:

| File | Contents |
|---|---|
| `saveStore.ts` | The `SaveStore` interface and the save ID rule. |
| `browserSaveStore.ts` | Saves in IndexedDB, for the browser version. |
| `tauriSaveStore.ts` | Saves through the desktop app's Rust commands (`src-tauri/src/saves.rs`). |
| `index.ts` | `getSaveStore()`: picks the implementation for the current platform. |
