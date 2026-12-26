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
`src/core/state.ts` and `src/core/save.ts`).

The authoritative definition, with a description of every field, is the Zod
schema `gameStateSchema` in `src/core/state.ts`. Each system owns its own part
of it. In outline:

| Part | Holds |
|---|---|
| `saveFormatVersion`, `seed`, `rng`, `hour` | The format, the world seed, the random number generator's state, and the clock |
| `world` | The generated geography, so game updates never change a world already being played |
| `characters`, `party`, `silver` | People, who travels together, and money |
| `placeId`, `visited`, `journey` | Where the party is and has been |
| `scene`, `sceneHistory`, `flags` | The scene being read, and what the story remembers |
| `notices` | What the last action changed |

## Versions and upgrades

From the first release (`0.1.0`) on, when the shape of `GameState` changes,
`SAVE_FORMAT_VERSION` goes up by one
and an **upgrade** is added to `src/core/save.ts` that turns a save of the
previous version into the new one. Loading an old save runs each upgrade in
turn (1 → 2 → 3 …), and then checks the result. A save from a **newer**
version of the game is refused with a message to update, never guessed at.

Version 1 was only used by the unpublished `0.1.0` draft and held no character
or world, so it is refused rather than upgraded.

## Loading: saves are untrusted

Players may edit or share save files, and files can be damaged, so
`parseSave` checks every save before the game uses it:

1. The text is at most 10 million characters.
2. The text is valid JSON describing an object.
3. The format version is known: upgraded if older, refused if newer.
4. Every field matches the schema; unknown fields are refused.
5. Everything it names (places, classes, traits) exists. A scene that is gone is only
   left, so that a story taken out of the game never costs anyone a campaign.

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
