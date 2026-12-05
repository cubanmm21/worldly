# Saves

System 12 in the [design overview](overview.md#systems). It covers how games
are saved and loaded. Settings and menus (also system 12) are designed in M8.

## Save model: one save per character

Each character has exactly one save, which the game writes automatically
after every choice. There is no manual save
and no save slot to fall back on, so **reloading cannot undo a death**. This
keeps permanent death meaningful (design pillar 3). Several characters can
exist side by side, each with its own save.

A save is identified by a **save ID**: 1 to 64 characters, each a lowercase
letter, a digit, or `-`. The UI makes it when a character is created, from
the character's name and a random suffix (for example `ada-the-bold-k3f9`),
so two characters with the same name never clash.

The title screen lists every save. A save that fails to load is listed with
the reason and can only be deleted. Deleting asks for confirmation first.

## Save file format

A save file is the game's entire `GameState` object written as JSON (see
`src/core/state.ts` and `src/core/save.ts`):

```json
{"saveFormatVersion":1,"seed":"ashen-crown","characterName":"Ada","sceneId":"crossroads","passageId":"shrine","rng":[2935555292,1770851508,655604796,1117165013],"turn":0}
```

| Field | Meaning |
|---|---|
| `saveFormatVersion` | Version of the save format. A counter, separate from the game's release version (see [CHANGELOG.md](../../CHANGELOG.md#versioning)). |
| `seed` | The seed text the world was generated from, at most 100 characters. |
| `characterName` | The character's name, 1 to 40 characters. |
| `sceneId`, `passageId` | Where the character is in the story: a scene (`src/content/scenes/`) and a passage in it. A save at a passage the game no longer has is refused. |
| `rng` | The state of the seeded random number generator, so a loaded game continues the exact same random sequence. |
| `turn` | How many turns have passed. |

Fields are added as the game grows. The authoritative definition, with a
description of every field, is the Zod schema `gameStateSchema` in
`src/core/save.ts`.

## Versions and upgrades

From the first release (`0.1.0`) on, when the shape of `GameState` changes,
`SAVE_FORMAT_VERSION` goes up by one
and an **upgrade** is added to `src/core/save.ts` that turns a save of the
previous version into the new one. Loading an old save runs each upgrade in
turn (1 → 2 → 3 …), and then checks the result. A save from a **newer**
version of the game is refused with a message to update, never guessed at.

Before the first release no saves exist in players' hands, so the format
stays at version 1 while the game state grows.

## Loading: saves are untrusted

Players may edit or share save files, and files can be damaged, so
`parseSave` checks every save before the game uses it:

1. The text is at most 10 million characters.
2. The text is valid JSON describing an object.
3. The format version is known: upgraded if older, refused if newer.
4. Every field matches the schema; unknown fields are refused.

A failed load returns a readable message for the player.

## Where saves are stored

The platform layer stores save text by save ID behind one interface,
`SaveStore` (`src/platform/saveStore.ts`), and knows nothing about the
format. The UI passes the text to core to check.

| Platform | Location |
|---|---|
| Desktop | One file per save: `<app data folder>/saves/<save id>.json`. On Windows that is `%APPDATA%\io.github.cubanmm21.worldly\saves\`. |
| Browser | IndexedDB database `worldly`, object store `saves`. |

On the desktop, the game window can call exactly four Rust commands
(`list_saves`, `read_save`, `write_save`, `delete_save` in
`src-tauri/src/saves.rs`), granted in `src-tauri/capabilities/main.json`.
They are the app's only access to the disk. They check the save ID again, so
it can never become a path outside the save folder, and they limit saves to
10 MB. A save is written to a temporary file and then swapped in, so a crash
during saving leaves the previous save intact.
