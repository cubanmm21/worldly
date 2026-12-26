# Core layer

All game rules, as plain TypeScript functions over one serializable game
state. See the [design overview](../../docs/design/overview.md#architecture).

Rules (enforced by `eslint.config.js` where possible):

- Depends on nothing else in `src/`. Never imports from `ui/` or `platform/`.
  The only package it uses is Zod, for schemas.
- Never touches the DOM, storage, network, or Tauri.
- Never uses `Math.random()` or the system clock. All randomness comes from
  the seeded RNG, so the same seed always gives the same world.
- Schemas for saved state and game data live beside the rules that use them,
  and types are inferred from the schemas, so each shape is written once.
- Tests sit next to the code they test, named `*.test.ts`.

Files:

| File | Contents |
|---|---|
| `rng.ts` | Seeded random number generator (sfc32). Its state is stored in the game state. |
| `dice.ts` | `Dice`: threads the RNG state through code that draws many numbers. |
| `ids.ts` | The shared ID format. |
| `geometry.ts` | Exact plane geometry for the world generator. |
| `culture.ts` | Cultures and terrains; makes names of people and places. |
| `world.ts` | The shape of the world, and lookups in it. |
| `worldgen.ts` | `generateWorld`: seed in, world out. |
| `character.ts` | Characters: creation, skill tests, growth; class, background, and trait schemas. |
| `content.ts` | `GameContent`: all game data the rules are given. |
| `state.ts` | `GameState`, `SAVE_FORMAT_VERSION`, and `createGame`. |
| `scene.ts` | Scene types (passages and choices), `currentPassage`, and `resolveChoice`, which picks where a choice leads. |
| `actions.ts` | `Action`: every action the player can take, as plain data. |
| `reducer.ts` | `applyAction(state, action, scenes)`: the only way the game state changes. Scenes are passed in, because core never imports content. |
| `schema.ts` | The project's Zod import, set to its CSP-safe mode. Import `z` from here. |
| `save.ts` | Save files: `serializeSave`, `parseSave` (validation and upgrades), and the save schema. |
| `testFixtures.ts` | A small test scene and `newTestGame`, shared by tests. |
