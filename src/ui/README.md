# UI layer

Svelte 5 screens. They read the game state and send actions; they contain no
game rules. See the [design overview](../../docs/design/overview.md#architecture)
and the look in [assets/STYLE.md](../../assets/STYLE.md).

Rules:

- Game rules live in core. A screen asks core what a choice does, and never
  decides it itself.
- Randomness outside the game (new seeds, save IDs) comes from
  `crypto.getRandomValues` in `seed.ts`. In-game chance always uses core's
  seeded RNG.
- Images are referred to by asset ID (`assetUrl`), never by file path.
- Every control is reachable by keyboard.

Files:

| File | Contents |
|---|---|
| `App.svelte` | The desk and the open book; switches screens and holds page-wide styles. |
| `game.svelte.ts` | `GameSession`: the current screen, the character list, the game being played, and autosaving. |
| `TitleScreen.svelte` | New game and the saved characters (Continue, Delete with confirmation). |
| `NewGame.svelte` | The name and optional seed form. |
| `SceneView.svelte` | The story page: passage text and choices. |
| `seed.ts` | Readable random seeds and save IDs. |
