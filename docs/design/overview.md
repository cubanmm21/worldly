# Worldly: design overview

This is the top-level design. Each game system gets its own detailed design
doc (`docs/design/<system>.md`) when its milestone starts. Milestones and
tasks are in the [roadmap](../ROADMAP.md).

## Vision

A 3D role-playing game in the spirit of Octopath Traveler: people like
painted miniatures in a deep, softly lit diorama world. The player creates a character and walks
across one seamless, procedurally generated world of continents,
countries, cities, towns, and villages. Choices are made by what the player
does in that world, and in dialogue and cutscenes; it is not a text game. Underneath it all, a nation is falling into
rebellion: the civil order that once kept people safe erodes, and the world
grows more dangerous as the story moves forward.

### Pillars

1. **Choice over obligation.** The player chooses what to pursue. Founding a
   company, following the main story, and taking quests are all optional.
2. **A world that reacts.** Places, prices, danger, and quests change with
   the state of civil order and the player's actions.
3. **Lives that matter.** Food, water, sleep, mood, and relationships are
   real concerns. Death is permanent. Resurrection exists but is rare,
   incredibly expensive, and regarded much like necromancy.
4. **Every character has a story.** Recruits are generated from an endless
   pool, each with a backstory that can surface in play.

## Systems

| # | System | Covers | Milestone |
|---|---|---|---|
| 1 | Narrative engine | Dialogue and cutscenes as data: text, choices, conditions for each choice, and effects. Quests, encounters, and the main story all run on it. | M1 |
| 2 | World generation | From a seed: continents, countries, regions, cities, towns, villages, roads, cultures, factions. | M1 |
| 3 | Open world | Walking a seamless 3D world with fog of war, from a street to the whole map; time, encounters, and travel. See [open world](open-world.md). | M1 |
| 4 | Characters | Stats, skills, traits; player character creation; generated characters with backstories. | M1, M4 |
| 5 | Survival and wellbeing | Food, water, sleep, mood, fatigue. | M2 |
| 6 | Items and economy | Inventory, money, prices, and trade, affected by local order and scarcity. | M2 |
| 7 | Combat | Turn-based and gridless fights in the world itself, like Divinity and Baldur's Gate: cover, height, shoving, breakable things, fire. See [combat.md](combat.md). | M3 |
| 8 | Party and relationships | Recruiting, morale, how party members regard each other and the player, permanent death. | M4 |
| 9 | Quests | Context-aware quests offered by settlements when their conditions are met. | M5 |
| 10 | Company | Optional founding, a roster of heroes to draw party members from, paid missions that risk heroes' lives, resurrection. | M6 |
| 11 | Main story and world order | The rebellion arc. Civil order decays over time and with events, changing danger, prices, quests, and settlements. | M7 |
| 12 | Saves, settings, menus | Launch, main menu, campaigns, the opening, options, accessibility. See [starting](starting.md). | M0, M1, M8 |

## Architecture

Four layers, each with one job. Game logic never touches the screen or the
disk, which keeps it readable, testable, and secure.

| Layer | Folder | Responsibility | Depends on |
|---|---|---|---|
| Core | `src/core/` | All game rules as plain TypeScript functions. Seeded randomness only, so the same seed always produces the same world. No UI, storage, network, or clock access. | Zod only (schemas) |
| Content | `src/content/` | Game data as JSON (names, cultures, items, enemies, quest templates, story beats), validated against a schema on load. | Core types and schemas |
| UI | `src/ui/` | The 3D stage (three.js) and the Svelte screens over it: dialogue, combat, party, company. Reads state, sends actions, contains no game rules. Connects core to the save store. | Core, Content, Platform |
| Platform | `src/platform/`, `src-tauri/` | Saving and loading, and Steam later. One interface with a browser implementation and a desktop (Tauri) implementation. | nothing |

### Data flow

1. The player makes a choice. The UI sends an action (for example "travel to
   a settlement").
2. Core applies the action to the current game state and returns the new
   state.
3. The UI redraws from the new state.

The entire game is one serializable state object. Saving writes that object
with a format version number; loading validates it against the schema before
use. See [saves](saves.md).

### Technology

- **TypeScript** in strict mode, built with **Vite**.
- **Svelte** for the UI, chosen because its components read close to plain
  HTML.
- **three.js** draws the 3D world. It is the most widely used and documented
  WebGL library, needs no `eval`, and loads nothing from the internet.
- **Tauri** packages the desktop app. Its backend is small, Rust-based, and
  denies all system access unless explicitly allowed.
- **Zod** defines schemas: save files and game data are validated with it, and
  the JSON Schema files that document data are generated from it. It is pure,
  so core may use it.
- **Vitest** for tests. ESLint and Prettier for consistency.
- The same code also runs in a web browser, used for fast testing and an
  optional play-in-browser build.

### Security

- The desktop app may only read and write its own save folder.
- Strict content security policy: no remote scripts, no `eval`, no content
  loaded from the internet.
- Save files are untrusted input (players may share or edit them) and are
  validated before loading.
- Dependencies are pinned, the lockfile is committed, and the number of
  dependencies is kept low. Dependabot and CodeQL scan the repository.

### Testing and CI

Every pull request runs type checking, linting, unit tests (including
same-seed, same-world determinism tests for Core), a build, and the asset
manifest check. Tagged versions build Windows, macOS, and Linux installers
into GitHub Releases.

## Art and AI disclosure

- **Placeholders first.** All art starts as AI-generated placeholders, made
  by the owner and the AI assistant together, and can be replaced by original
  or purchased art at any time.
- **One manifest.** `assets/manifest.json` lists every image: an ID, the file
  path, its `source` (`ai`, `original`, or `licensed`), and for AI art the
  tool and prompt. Code refers to images by ID only, so replacing art means
  swapping a file and editing one entry.
- **Generated disclosure.** The README art section and the in-game credits are
  generated from manifest entries whose source is `ai`. When none remain, the
  disclosure disappears automatically. If the game is sold on Steam, the
  manifest also tells the owner exactly what to declare in Steam's AI
  disclosure form.
- **How art is made.** Simple art (icons, UI frames, emblems) is drawn as SVG
  by the AI assistant. The world map's art is sculpted and engraved by code. Rich art (portraits, scene illustrations)
  is generated by the owner in ComfyUI with an SDXL model, following the
  [style guide](../../assets/STYLE.md) and the
  [prompt conventions](../../assets/PROMPTS.md).
- **Large files.** Git LFS will be set up when real raster art arrives, to
  keep the repository fast to clone.

## Distribution and licensing

- The repository is public. All work in it may be public.
- License: all rights reserved, with permission to download, build, and play
  for personal, non-commercial use (see [LICENSE](../../LICENSE)).
- Friends download builds from GitHub Releases. The game runs entirely
  offline with no account.
- Steam is the eventual target if the game is ever sold. At that point the
  repository may be made private. Nothing in the design depends on Steam.

## Decision log

| Date | Decision |
|---|---|
| 2026-12-04 | Target platform: desktop, Steam-ready, fully playable offline; free distribution through GitHub Releases for now. |
| 2026-12-04 | Tech stack: TypeScript + Svelte + Vite, packaged with Tauri; browser build supported. |
| 2026-12-04 | License: all rights reserved, personal play permitted. |
| 2026-12-04 | Art: AI-generated placeholders tracked in a manifest with a generated, removable disclosure. SVG by the assistant, prompts run by the owner. Local image generation considered later. |
| 2026-12-04 | Process: the repo holds all context; CLAUDE.md defines the workflow; system design docs are written when their milestone starts. |
| 2026-12-04 | Attribution: the owner is the author; AI assistance is disclosed only in the README and PR template; no AI co-author trailers. |
| 2026-12-05 | Versioning: `0.Y.Z` before launch, where Y counts completed milestones and Z counts fix releases; launch is `1.0.0`. The version changes only when a release is published. The save format has its own version counter. Rules are in [CHANGELOG.md](../../CHANGELOG.md#versioning). |
| 2026-12-05 | Schemas: Zod 4 validates save files and game data, with its `eval`-based speed-up off (the CSP forbids `eval`). |
| 2026-12-05 | Art direction: ink and watercolour book illustration; late medieval, low magic; an earthy, muted palette that turns greyer and colder through four order stages as civil order decays; the interface is an open book on a dark desk. See [STYLE.md](../../assets/STYLE.md). |
| 2026-12-05 | Rich art is generated locally in ComfyUI with SDXL base 1.0 (or other models whose licence allows commercial use), with full settings recorded in the manifest. See [PROMPTS.md](../../assets/PROMPTS.md). |
| 2026-12-05 | Assets: SVG drawn by the AI assistant is AI art (`source: "ai"`) and appears in the disclosure. |
| 2026-12-05 | Saves: one automatic save per character, no manual saves, so reloading cannot undo a death. Browser saves in IndexedDB; desktop saves through four Rust commands limited to the save folder. See [saves](saves.md). |
| 2026-12-25 | Characters mix attributes, skills that grow with use, traits, and classes. Common classes exist everywhere; each culture has its own regional class, such as the samurai of Kaihara. Decided with the owner. See [characters](characters.md). |
| 2026-12-25 | Combat lethality: at zero health a character is downed and can be saved for a few turns; left too long, or if the party loses, they die for good. Surviving leaves injuries, which are treated through a medical system. Decided with the owner; details in M3. |
| 2026-12-25 | World: about 90 settlements in six countries on two continents, generated up front and stored in the save. The clock counts hours. Every game begins in the Realm, the country that will fall into rebellion. See [world](world.md). |
| 2026-12-25 | One gigantic, seamless map: scrolling out from a settlement's streets and wilds turns it into the world map, with no switch between screens (how was changed on 2026-12-26). Exploration matters both locally and across the world. Decided by the owner. See [world](open-world.md#one-land-one-scale). |
| 2026-12-25 | **Worldly is a full 3D RPG, not a text game.** The text-based adventure book is scrapped. The world is an HD-2D style 3D diorama in the spirit of Octopath Traveler, fluid and gridless. Choices matter in play, dialogue, and cutscenes. Decided by the owner. See [open world](open-world.md). |
| 2026-12-25 | Controls: WASD to walk freely; clicking an object walks over to it and uses it. Decided by the owner. |
| 2026-12-25 | The clock runs constantly in real time, also in menus. It stops in dialogue and cutscenes, and jumps for fast travel and sleep. Decided by the owner. |
| 2026-12-25 | Fog of war: places left behind go under fog and change until the player returns. Mountains, ruins, and dungeons are built into the terrain. Decided by the owner. |
| 2026-12-25 | Characters are 3D, not sprites, on one shared skeleton with sockets, so armour, weapons, amulets, belt charms, and rings show on the body as they are equipped. Raised by the owner. See [figures](figures.md). |
| 2026-12-25 | three.js for drawing; one map unit is 10 metres. |
| 2026-12-26 | World and main story: a hybrid. The land, roads, and ordinary towns are generated; the main story runs through handcrafted towns, dungeons, characters, and set pieces that the generator must place in every world. The story refers to roles ("the capital"), never to fixed spots. See [open-world.md](open-world.md#handcrafted-places). |
| 2026-12-26 | The opening must give the hero a personal reason to go to the tavern that night. See [starting.md](starting.md#the-hook). |
| 2026-12-26 | Combat takes place in the world where the party stands, like Divinity and Baldur's Gate 3, instead of on a separate battle screen in the style of Final Fantasy. Scenery takes part: cover, high ground, breakables, shoving, surfaces. See [combat.md](combat.md). |
| 2026-12-26 | Starter classes: Fighter (shoving and knockback), Ranger (tracking and exploration), and Scholar (inspection and small magic) are built first. Fighter and Ranger replace Soldier and Hunter. See [characters.md](characters.md#the-starters). |
| 2026-12-26 | Classes work like the Final Fantasy job system, in three tiers: base classes to start with, advanced ones that grow from them, and regional ones (Samurai, Faris, ...) learned from a master in that land. Nobody starts as a regional class any more. |
| 2026-12-26 | Miguel, Angelle, Christian, and Jake are handcrafted people in the first village of every world, without exception. See [people.md](people.md). |
| 2026-12-26 | Everyone starts as a Wanderer and gets their first class from the Adventurers' Company in the first village. Replaces choosing a class at creation. See [characters.md](characters.md#the-wanderer-and-the-first-calling). |
| 2026-12-26 | Races: humans and Elfin everywhere, and one race of our own design in each homeland. All humanoid, on one shared frame. See [characters.md](characters.md#races). |
| 2026-12-26 | Character creation is seven full screens over the real land of the world to be played. See [starting.md](starting.md#new-campaign-making-a-hero). |
| 2026-12-26 | Armour is worn in layers and shaped from the wearer's body. See [figures.md](figures.md#bodies-and-layered-armour). |
| 2026-12-26 | Music is made with Suno in the style of the main theme's first draft. Placeholder tracks stay out of the repository, and builds fail while they are present. See [audio.md](audio.md). |
| 2026-12-26 | Three dogs, Noxus, Nezuko, and Toqui, live in the first village of every world. See [people.md](people.md#the-dogs). |
| 2026-12-26 | The first village of every world is Ashfield, held by the Royal Army on the evening the game begins, with five officers to be seen from the start. From the owner's campaign guide. See [ashfield.md](ashfield.md). |
| 2026-12-26 | The Adventurers' Company chapter gets a house of its own beside the inn, since the inn is the officers' mess. |
| 2026-12-26 | Graphics settings: four presets and a level for each part of the picture; only sharpness ever changes by itself. See [performance.md](performance.md). |
| 2026-12-26 | Zooming out rises about 100 feet, passes through clouds, and opens onto a flat parchment map with sea creatures at its edges. The view stops about 2 km past what is explored, and only explored land can be zoomed into; away from the hero it is bare and grey. A new campaign knows the first town and the land around it. Decided by the owner. See [open-world.md](open-world.md#the-way-up-from-the-street-to-the-map). |
| 2026-12-26 | Ashfield burns in every campaign and cannot be saved. It is the introduction to the main story and leaves the hero a fugitive, blamed as a rebel because they were never found. The Crown tells the world that rebels burnt it, and uses that to tighten its rule; in truth it was punished for unpaid levies, tributes, and taxes, which monsters the Crown ignored had made impossible; Captain Vane, who did it, then forgets them. Trying to save it changes a great deal and is rewarded. Decided by the owner. How it plays out was designed by the assistant. See [ashfield.md](ashfield.md#the-night-ashfield-burns). |
| 2026-12-26 | The look is PlayStation 1 charm with modern detail: sharp pixels and chunky shapes, but fine textures with relief, real layers, and modelled detail on gear, buildings, and objects. Decided by the owner. See [STYLE.md](../../assets/STYLE.md#both-worlds-playstation-1-charm-modern-detail). |
| 2026-12-26 | Weapons are sheathed and shields stowed unless needed, each class has its own bearing, and people have small idle movements and look at what matters. Asked for by the owner. See [figures.md](figures.md#carried-drawn-and-at-rest). |
| 2026-12-26 | Eyes move by themselves, and short remarks appear in bubbles above people: companions, townsfolk, and the hero at landmarks. Asked for by the owner. Nothing that matters is said only there. See [narrative.md](narrative.md#remarks-short-words-above-a-head). |
| 2026-12-26 | Weapons are stowed and drawn as they really could be: nothing floats on a back or appears in a hand. Great swords sit in a harness with an open U-shaped socket. Hiding gear is a setting, off by default. Decided by the owner. See [figures.md](figures.md#the-back-harness). |
| 2026-12-26 | Blender makes rigid gear and small details, from scripts kept in the repository; clothes, armour on the body, bodies, and animals stay in code because they fit themselves to every build. Decided after making one sword both ways. See [the plan](../plans/m1-14.md#blender). |
| 2026-12-26 | Ashfield and the Realm look the same in every world: a wood and stone medieval farming country with huge granaries, wide fields, and hills with few trees. The whole region around Ashfield is handcrafted for many kilometres; generation is for first drafts and for land without main story. Decided by the owner. See [ashfield.md](ashfield.md#how-it-should-look). |
| 2026-12-26 | The game gets a visual world editor: look at every asset, mark what needs rework, and place things by hand in a world that is saved as a layout file. Asked for by the owner; roadmap M3-10. |
| 2026-12-26 | The dead fall limp instead of playing a movement (`ui/stage/ragdoll.ts`). Asked for by the owner. See [combat.md](combat.md#the-dead). |
| 2026-12-26 | The world is explored like The Witcher 3's: full of places of interest worth a detour, each with a story of its own, between a handcrafted main story and generated lands. Decided by the owner. See [open-world.md](open-world.md#places-of-interest). |
| 2026-12-26 | Players cannot see a box for, type in, or change the world's seed. It is made with the campaign and kept in its save. Decided by the owner. See [starting.md](starting.md). |
| 2026-12-26 | The main story is the owner's own homebrew campaign, made by hand with its places, people, and set pieces. What the seed makes is the filler around it. Which regions are handcrafted follows from the owner's notes on that campaign, which are still to come: ask for them before planning M5 and M7. |
| 2026-12-26 | The hero has lived in Ashfield all their life. The homeland chosen in creation becomes their **Lineage**, the family's origin. A game begins knowing only Ashfield and the land around it. Decided by the owner; roadmap M1-18. See [starting.md](starting.md#lineage-not-homeland). |
| 2026-12-26 | Ashfield becomes far bigger: homes, massive fields on every side, huge silos and barns, a solid square, and a lively quarter of trades. Decided by the owner; roadmap M1-16. See [ashfield.md](ashfield.md#far-bigger-than-today). |
| 2026-12-26 | Co-op is wanted, after the single-player game is solid: a host, and friends as members of the party or the Company, who can start conversations and make choices like the main player. It is to be what is unique about the game, so conversations are built for it now (M1-20). See [co-op](coop.md). |
| 2026-12-26 | One template world, always from the same seed, is where handcrafted land is made. The owner's edits are a layer over the layouts, so they reach every campaign. See [editor](editor.md). |

## Open questions

These are settled with the owner when the relevant milestone starts.

