# Core layer

All game rules, as plain TypeScript functions over one serializable game
state. See the [design overview](../../docs/design/overview.md#architecture).

Rules (enforced by `eslint.config.js` where possible):

- Depends on nothing else in `src/`. Never imports from `ui/` or `platform/`.
- Never touches the DOM, storage, network, or Tauri.
- Never uses `Math.random()` or the system clock. All randomness comes from
  the seeded RNG, so the same seed always gives the same world.
- Tests sit next to the code they test, named `*.test.ts`.
