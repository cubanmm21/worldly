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
| `App.svelte` | The desk and the open book; switches screens and holds page-wide styles and the palette. |
| `game.svelte.ts` | `GameSession`: the current screen, the character list, the game being played, and autosaving. |
| `TitleScreen.svelte` | New game and the saved characters (Continue, Delete with confirmation). |
| `creation/` | Character creation: `NewGame.svelte` holds the picture and the way between the steps, `draft.svelte.ts` the hero being made, and each `*Step.svelte` one screen. |
| `music.svelte.ts` | Plays the music, fading between tracks. |
| `stage/vista.ts` | The living view of a homeland behind character creation. |
| `PlayScreen.svelte` | The game: the story page beside the companion pages (tabs). |
| `SceneView.svelte`, `JourneyView.svelte`, `PlaceView.svelte` | The story page in each mode. |
| `Notices.svelte` | What the last action changed. |
| `MapView.svelte`, `camera.svelte.ts` | The one seamless map, and the camera that zooms and moves over it. |
| `CharacterSheet.svelte` | The player's attributes, skills, and progress. |
| `seed.ts` | Readable random seeds and save IDs. |
