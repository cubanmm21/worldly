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
| `assets.test.ts` | The manifest check run in CI. |
| `data/*.json` | Game data: one list per file. Each has a JSON Schema generated from core's schemas. |
| `gameData.ts` | Loads and checks every data file at startup; `gameData`. |
| `scenes/*.json` | Scenes: passages of story text linked by choices. The file name is the scene ID. |
| `sceneSchema.ts` | Schema for scene files and `checkScene`, which also finds broken links and unreachable passages. |
| `scene.schema.json` | JSON Schema for scene files, generated from `sceneSchema.ts` (for editors). |
| `scenes.ts` | Loads and checks every scene at startup; `scenes` and `startingScene`. |
| `scenes.test.ts` | Scene checks run in CI: the real scenes are valid and every choice works. |
| `generated.test.ts` | Fails if a generated file is out of date; `npm run generate` rewrites them. |
