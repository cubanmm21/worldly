# Saves

System 12 in the [design overview](overview.md#systems). It covers how games
are saved and loaded. Settings and menus (also system 12) are designed in M8.

## Save model: one save per character

Each character has exactly one save, which the game writes automatically,
for example after every choice (decided in M0-08). There is no manual save
and no save slot to fall back on, so **reloading cannot undo a death**. This
keeps permanent death meaningful (design pillar 3). Several characters can
exist side by side, each with its own save.

A save is identified by a **save ID**: 1 to 64 characters, each a lowercase
letter, a digit, or `-`. The UI chooses IDs when a character is created.

## Save file format

A save file is the game's entire `GameState` object written as JSON (see
`src/core/state.ts` and `src/core/save.ts`):

```json
{"saveFormatVersion":1,"seed":"ashen-crown","rng":[2935555292,1770851508,655604796,1117165013],"turn":0}
```

| Field | Meaning |
|---|---|
| `saveFormatVersion` | Version of the save format. A counter, separate from the game's release version (see [CHANGELOG.md](../../CHANGELOG.md#versioning)). |
| `seed` | The seed text the world was generated from, at most 100 characters. |
| `rng` | The state of the seeded random number generator, so a loaded game continues the exact same random sequence. |
| `turn` | How many turns have passed. |

Fields are added as the game grows. The authoritative definition, with a
description of every field, is the Zod schema `gameStateSchema` in
`src/core/save.ts`.

## Versions and upgrades

When the shape of `GameState` changes, `SAVE_FORMAT_VERSION` goes up by one
and an **upgrade** is added to `src/core/save.ts` that turns a save of the
previous version into the new one. Loading an old save runs each upgrade in
turn (1 → 2 → 3 …), and then checks the result. A save from a **newer**
version of the game is refused with a message to update, never guessed at.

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
