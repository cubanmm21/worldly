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
| `App.svelte` | Switches screens and holds page-wide styles and the palette. |
| `game.svelte.ts` | `GameSession`: the current screen, the character list, the game being played, and autosaving. |
| `TitleScreen.svelte` | New game and the saved characters (Continue, Delete with confirmation). |
| `creation/` | Character creation: `NewGame.svelte` holds the picture and the way between the steps, `draft.svelte.ts` the hero being made, and each `*Step.svelte` one screen. |
| `music.svelte.ts` | Plays the music, fading between tracks. |
| `stage/vista.ts` | The living view of a homeland behind character creation. |
| `PlayScreen.svelte` | The game: the 3D world, with dialogue, panels, and menus over it. |
| `WorldView.svelte` | Puts the 3D stage on the screen, with the clock, names, and prompts. |
| `Dialogue.svelte`, `JourneyPanel.svelte`, `PlacePanel.svelte`, `News.svelte` | Talking, travelling, a settlement picked on the map, and what the last action changed. |
| `Opening.svelte`, `Hints.svelte` | The lines told over the map as a campaign begins, and what a new player is taught once. Their words are in `content/data/`. |
| `Settings.svelte`, `graphics.svelte.ts` | The settings, and what they mean for drawing. |
| `remarks.svelte.ts` | The settings for remarks: how often, and how large. |
| `stage/speech.ts`, `stage/labels.ts` | Bubbles above whoever speaks, and names and marks over the world. |
| `playExhibit.ts` | The real game in the gallery, stopped at one moment, for pictures. |
| `stage/cameraRig.ts` | The camera: one movement of the wheel from the street, through clouds, to the map. |
| `stage/clouds.ts` | The clouds between the world and its map. |
| `stage/chart/` | The parchment world map: its sheet, the survey of explored land, and how it is painted. `studio/` engraves its art, in development only. |
| `stage/fight/` | Fights in the 3D world: `staging.ts` plays what core decided as movement, `actor.ts` says what a fighter can be told to do, and people, wolves, and goblins each do it their own way. `battleground.ts` shows what burns, opens, or is dragged away. |
| `stage/ragdoll.ts` | How the dead and the downed fall limp. |
| `fight/` | The controls of a fight: whose turn it is, actions, and the odds at the pointer. |
| `CharacterSheet.svelte` | The player's attributes, skills, and progress. |
| `seed.ts` | Readable random seeds and save IDs. |
