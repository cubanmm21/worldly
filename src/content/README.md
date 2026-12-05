# Content layer

Game data as JSON (names, cultures, items, enemies, quest templates, story
beats), plus the schemas and loaders that validate it on load. See the
[design overview](../../docs/design/overview.md#architecture).

Rules:

- May use core types. Never imports from `ui/` or `platform/`.
- Every JSON file is documented by its schema, with a description on each
  field.
- Data is validated against its schema before the game uses it.

Files:

| File | Contents |
|---|---|
| `assetManifest.ts` | Schema for `assets/manifest.json` and `checkManifest`, which compares it with the files in `assets/`. |
| `assets.ts` | Loads and checks the manifest at startup; `assetUrl(id)` and `aiArtCredits()`. |
| `disclosure.ts` | Generates the README's AI art disclosure from the manifest. |
| `assets.test.ts` | The manifest check run in CI, and the up-to-date check for generated files. |
