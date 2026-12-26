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
| `attributes.ts` | The attributes and skills: IDs, names, and what they cover. |
| `race.ts` | Races, and which of them live where. |
| `state.ts` | `GameState` and its schema, `SAVE_FORMAT_VERSION`, `createGame`, and the reference check for loaded games. |
| `turn.ts` | `playTurn`: runs one action's rules on a private copy of the state. |
| `actions.ts`, `reducer.ts` | Every player action, and `applyAction`, the only way the state changes. |
| `scene.ts` | The narrative engine: scenes, choices, tests, and drawing events. |
| `conditions.ts`, `effects.ts`, `text.ts` | The building blocks of scenes: what must hold, what changes, and `{placeholders}`. |
| `remarks.ts` | Short words in bubbles: who says what, and when. Greetings are among them. |
| `party.ts` | Who travels together, and who is best at what. |
| `time.ts`, `passTime.ts` | Reading the clock, and the one place that moves it. |
| `travel.ts` | Journeys, camping, and looking around. |
| `fight/` | Fights: the battlefield, turns, odds, shoving, wounds, and what enemies decide; and battles of a story in stages (`battle.ts`, with its data in `battleData.ts`). Use only `fight/index.ts`. |
| `schema.ts` | The project's Zod import, set to its CSP-safe mode. Import `z` from here. |
| `save.ts` | Save files: `serializeSave` and `parseSave` (validation and upgrades). |
| `testFixtures.ts`, `robot.testing.ts` | For tests: a small scene, `newTestGame`, and a robot that plays at random. |
