# Changelog

All notable changes to Worldly are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
New entries go under **Unreleased** in the same pull request as the change.
When a version is released, the Unreleased entries move under a new version
heading with the release date.

## Versioning

Versions have the form `X.Y.Z`, based on
[Semantic Versioning](https://semver.org/). The version changes only when a
release is published (a tagged build on GitHub Releases). Merging a pull
request never changes it.

**Before 1.0 (milestones M0 to M9): `0.Y.Z`**

- **Y** is the number of completed milestones. Each milestone ends in a
  playable release: the end of M0 is `0.1.0`, the end of M1 is `0.2.0`, and so
  on up to the end of M7, which is `0.8.0`.
- **Z** counts fix releases published between milestones. It resets to 0 when
  Y goes up.
- The end of M9 (release polish) is the public launch, `1.0.0`.

**From 1.0: `X.Y.Z`**

- **X**: major releases, such as an expansion or a change that breaks old
  saves.
- **Y**: feature and content updates.
- **Z**: fixes.

Rules:

- Versions are numbers only, with no labels such as `-beta`. Windows installers
  accept only numeric versions, with X and Y at most 255.
- The version is set in `package.json` as part of the release.
- The save-file format has its own version number, separate from this one. It
  is a counter that goes up only when the shape of the saved game state
  changes. This applies from the first release (`0.1.0`) on: before then no
  saves exist in players' hands, so the format stays at version 1.

## [Unreleased]

### Removed
- The scenes of the old text game: the opening at the shrine, and 31 encounters on roads, in
  settlements, in camp, and at sea that described things nobody could see. Pages no longer open
  by themselves on a journey. Saves that stand in one of them still load (M1-08).

- The box for typing a world's seed. Every campaign gets a world of its own, and keeps it (M1-04).

### Fixed
- Talks at handmade places are seen past their walls and roofs; the raid map showed only darkness (M1-22).
- Words after a film no longer stay nearly blank until a key is pressed (M1-22).
- What lies on the ground is offered before the companion who stands beside it (M1-22).
- Side tasks no longer stay on screen after it is too late for them (M1-22).
- The North Wood can be read by night, and the order of turns keeps clear of the menu (M1-22).
- The hill over a cave no longer stands in the picture while the hero is inside (M1-22).
- By night, lamps no longer burn the wall behind them white, and the bloom no longer washes over
  what is next to a light. Lamps, fires, and windows keep a small, soft halo.
- The picture was stretched for moments while the camera moved to or from a conversation (M1-19).
- Scrolling out quickly no longer shoots past the highest view of the land into the clouds. It
  stops there, and only scrolling on for about a second leads up to the map, with the clouds
  rolling in from the edges. Scrolling back in arrives at the highest view, and the clouds
  part sooner (M1-15).
- The hero no longer speaks of Ashfield as if they had never seen it, and has more than one thing
  to say about other settlements and bridges (M1-15).
- Bridges where two roads run side by side had gaps in them, and one could not step onto a bridge
  from beside it (M1-05).
- Ashfield was built in the style of a different land in every world. It and its country are now
  always a farming land of timber and stone (M1-11).
- Whoever the player talked to on the road vanished as soon as they spoke (M1-08).
- Conversations hid the hero behind the text. The camera now comes down beside the two who
  talk, and shows them above the words (M1-08).
- The whole 3D world was built anew whenever anything in the game changed:
  every tick of the clock and every few steps. It is now built once (M1-06).
- Stutters when nearing a town, when many people set out at once, and when new
  land came into view: that work is now spread over many frames (M1-09).
- The edge of the world no longer shows beside the map (M1-09).

### Changed
- Between houses the camera comes nearer and looks down more steeply, and turns along the lane while the
  hero walks, unless the player moves it. Only a small hole is cut where a house still hides the hero (M1-22).
- The elder's great room is furnished as the heart of the village (M1-22).
- Stowbridge has the old, leaning gate and crumbling wall of a town that lost its money (M1-22).
- Ashfield is a real farming town now, many times larger: lanes of homes with yards and gardens,
  a square with the elder's hall, tradespeople's houses, huge barns, granaries and silos, a
  windmill and a watchtower, and fields on every side, some of them scorched. The camps around
  it have moved out to match (M1-16).
- One can walk into the elder's hall. The roof opens, and shows the great room, the kitchen, and
  the records (M1-16).
- Large fields are planted blade by blade near the hero, and stay full to the horizon (M1-16).
- Settings have their usual names and are grouped into Audio, Interface, Display, and Graphics (M1-06).
- People's faces have real relief, finer eyes, and proper beards; hands have
  fingers; bodies, necks, and joints are better shaped (M1-08).
- The view from high up is now a flat parchment map instead of a far 3D view.
  Scrolling out rises through clouds to it, and scrolling in goes down again,
  onto any explored land. Away from the hero that land is bare and grey (M1-12).
- The map's view stops about 2 km past what is explored, and grows with
  exploring (M1-12).
- A new campaign knows the first town and the land around it. Places that roads
  or ships lead to from where the hero has been are known by name only (M1-12).

### Added

- The goblin camp lives before the battle: twenty-five goblins cook, quarrel, drum, sleep, and keep watch,
  and their warchief walks out while you look. Mara stops you from walking in (M1-22).
- The great fire of Ashfield (M1-22): smoke over the trees on the way home, the burning village
  from behind the grass of the crest, lanes one can walk while it burns, and the ash of the morning
  after, all by the story's state and the same after loading. Films can say where they are seen from.
- The people of the story are in the picture as its words say: Calt and his six walk with you, talk on
  the way, and sit at their fires; the company follows; the officers stand around the table in the hall;
  the fallen lie where they fell; eight figures walk off into the dark; and in the ash, those who are
  left sit, carry water, and look after each other (M1-22).
- Words can be slanted in dialogue, papers, and films (M1-22).
- Goats that graze, chew, look up, lie down, and wander on their ropes, with horns, beards, nine coats, and
  kids, in Kingstead, the Hollow, and its battle (M1-22).
- The second half of the Prologue's story, as data: ten chapters from the briefing in the elder's hall to
  the well in the ash, with 103 scenes, the squad of seven, what the companions say on every night, the
  evidence and the papers of the Hollow, and bare sites from the north road to the dark fields. A test
  walks it to its end alone, with companions, down to the village, into the dark, and both (M1-22).
- Two neighbours of Ashfield, laid out by hand: Stowbridge, a market town with half its stalls bare
  and an old bridge over no river, and Kingstead, a village by the sea where everything is a little
  too neat. The lodge of the Adventurers' Company can be walked into. Fifteen people live there with words of their own, and
  seven things are worth a closer look (M1-22).
- Quests, with the task at hand on screen, a journal (J), and a mark that shows the way in the
  world, at the edge of the picture, and on the map (M1-20).
- People and things to use anywhere, in settlements and at sites, that change as the story goes on.
  Conversations remember who said what (M1-20).
- Companions who walk with the hero, talk, fight, and can die for good; a strip that shows the
  party; and gear to give and wear (M1-20).
- Guards of a place, scenes that lead to a fight and go on after it, and allies who fight by
  themselves (M1-20).
- Chapters, films between black bars, papers to read, a ledger of evidence, marks that count, and
  the end of the Prologue (M1-20).
- The battle for the Rooks' Hollow, in stages: begun at dawn from two sides, by taking the lookouts, by
  luring a patrol out, or with no surprise left. The squad fights beside the party by itself, sacks can
  be dragged from the flames, the goats let out, and the drum silenced. Not everyone comes back (M1-22).
- Goblins of the Rooks in ranks, each with its own look, gear, and way of fighting: warriors, crossbows,
  fire-throwers, commandos, the Warchief Skreel, and Nib the Drum (M1-22).
- Fire on battlefields: it spreads, burns out, and frightens beasts (M1-22).
- The Rooks' Hollow is a camp that has been lived in: shelters of hides and stolen canvas, a floor in
  a tree, goats in a pen, a command platform with its map, and goods marked ASHFIELD. Behind it a
  cave of three rooms, lit by the goblins' lamps. Fires, roofs, and graves change with the story, and
  caves have proper walls of rock (M1-22).
- The wild land around Ashfield: the rise on the south road from which home is first seen, the long
  golden hill to the north, and a North Wood that grows heavier, darker, and mistier toward the
  Hollow, with every place of the march as the story tells it. Sixteen places to find off the
  roads, some with a small thing to take, and barred lanes where the land ends for now. Bands met
  by chance keep to their own parts of it, and out of the story's way (M1-22).
- The land around Ashfield can be made by hand: settlements with layouts of their own, sites with
  shaped ground, caves whose roof opens around the hero, drawn roads and paths, and an edge at which
  the hero turns back. First in it, roughly: the crest north of Ashfield with the north road over
  it, a creek with a ford, and the Rooks' Hollow with its cave (M1-16).
- Every new campaign plays in the same land, with luck of its own (M1-16).

- The Royal Army is in Ashfield. Sentries keep watch, pairs walk their rounds, a row drills under a
  sergeant, cooks tend their fires, and others sit by them; at night most are in their tents. They
  greet the hero and talk among themselves. Captain Vane, his officers, the squad, the clerk, and the
  scouts have their looks, with half-plate, scale, cloaks, cords, and the rest (M1-22).
- A marching column with banners and carts, which the story can put on the road, halt, and send to its
  tents (M1-22).
- The world editor, for development only (`npm run editor`). **Assets** shows every asset of the game
  in one list, 529 so far, to turn, light, and mark as good or in need of rework, with a note.
  **World** opens the template world to move, turn, add, and remove buildings, things, and plants by
  hand. What is saved there is in every campaign (M3-10).
- In a conversation the camera comes down behind the hero's shoulder, or wherever both faces can be
  seen best, and turns to the hero when it is their turn. Mouths move with what is said, and the
  two look at each other, blink, and nod. Scrolling or turning takes the camera back (M1-19).
- Abilities for the Ranger, the Scholar, and the Wanderer, who now hold their own when fighting
  alone: careful and pinning shots, weak spots, bandages, flash powder, and frost, dirt in the eyes,
  and more. Everything one can do in a fight has a small picture. Shooting after a long walk is
  less sure, for enemies too (M3-08).
- The camera turns to what people speak of. A settlement that comes into view for the first time
  is shown as in a film, with its name, and is then on the map; anything else out of sight gets a
  glance. Walking goes the way the camera looks. Cinematic Camera in the settings turns it off
  (M1-15).
- Combat, in the world itself. Wolves, goblins, and bandits wait along the roads and in the
  wild; they notice the hero, or the hero walks up to them, and the fight is played in turns on
  the very ground they stand on. Height, cover, walls, and darkness count (M3-01, M3-02).
- The controls of a fight: whose turn comes when, what can be done, and the chance to hit with
  every reason for it, shown at the pointer (M3-03).
- Fighting movements: blows by weapon, blocks, dodges, blows taken, falls, and death (M3-04).
- The dead and the downed fall limp, pushed by the last blow, and drop what they hold (M3-05).
- Music of their own for fights, while the game has only placeholder music (M3-02).
- Injuries from going down in a fight. They weaken skills until they heal, and heal three times
  as fast when bound. Health comes back slowly with time (M3-06).
- Death is for good: a hero who dies has their story closed, and the title screen remembers
  where they fell (M3-06).
- Bodies for every enemy: wolves that stalk, lunge, and slash; goblins that run on all fours
  and spit the stones they sling; and bandits, each with a face, a people, and worn clothes of
  their own (M3-05).
- A new campaign opens over the painted map, with a few lines about the land and whoever rules it,
  and then comes down through the clouds to your character. Any key goes on. New players are shown
  how to walk, look around, run, and open the map, once each (M1-08).
- The first half of the Prologue: the road home from Stowbridge behind the battle group, Captain
  Vane at the halt, and Ashfield under occupation, with its people, the officers, and Sergeant
  Calt's squad to get to know for as long as you like before the march (M1-22).
- Four companions, Idony, Nell, Garrick, and Sela, each of whom can be asked along, sent home,
  and asked again; and nine side quests, each with more than one way through (M1-22).
- Everybody has lived in Ashfield all their life. Homeland is now the family's lineage, and every
  background is a life led in the village, with its own reason to fetch help (M1-18).
- Ashfield, the first village, is laid out by hand and is the same in every world, with the Royal
  Army around it: a checkpoint, a staging field, three company camps, a tithe barn, and a cold
  camp to find in the woods (M1-11).
- The hero and townsfolk say short things in bubbles over their heads, about where they are, the
  hour, the dogs, and each other. Settings turn them down or off, and set their size (M1-15).
- Every class's armour and weapons are finely made: samurai, northern, and steppe armour, leather
  and padding, and every weapon and shield (M1-14).
- Finely made kettle helm, mace, and arming sword (M1-14).
- A finely made great helm and heater shield, and finer mail hoods (M1-14).
- A full suit of plate for the knight, finely made in Blender and laid around every
  build, over a padded coat and mail (M1-14).
- Hands close around what they hold, and both stay on a two-handed weapon through a
  whole swing; arms keep clear of what is worn (M1-14).
- Whatever armour covers completely is neither shaped nor painted (M1-14).
- One system for hair and fur. Every hairstyle grows out of a parting, a whorl, or
  the hairline and falls in fine strands; braids are plaited; Toqui has a long coat
  with a ruff and a bushy tail; and collars and hats are trimmed with thick fur.
- `npm run pictures` and `npm run cost`, to judge how figures look and what they
  cost, and [docs/methods.md](docs/methods.md), what we learned about working well.
- Relief and shine for each pixel of a figure: light falls on mail links, plates,
  and wound leather, and polished metal mirrors the sky. The longsword is now the
  finely made one from Blender (M1-14).
- Dogs move like dogs: paws stay where they land and follow the slope, in a
  walk, a trot, and a gallop; the back bends, shoulders slide, ears and tail
  lag behind, and they gather speed and slow down. Sitting and lying are put
  right (M1-15).
- Noxus is sculpted finely, with a face, joints, toes, a mottled coat, and a
  stub of a tail with a little bend in it.
- Engraved sea beasts, a wyrm, a ship, a compass, and signs for land and
  settlements on the world map (M1-12).
- Grass bends under everyone's feet and springs back, and loose stones on the
  roads roll away when walked into (M1-09).
- Hair, braids, long beards, cloaks, necklaces, packs, and things on the belt
  move by themselves, stay clear of the body, and settle (M1-09).
- Settings, from the main menu and while playing: four graphics presets, a
  level for each part of the picture, a frame limit, music, and full screen.
  The first start picks a preset that suits the machine, and F3 shows how fast
  the game runs (M1-09).
- The design of Ashfield, the first village, held by the Royal Army on the
  evening the game begins (docs only; M1-11).
- Three dogs in the first village of every world: Noxus, Nezuko, and Toqui,
  each with their own looks and habits. They can be petted (M1-08).
- Clothes and armour in layers that follow the shape of every body (M1-08).
- Character creation in seven full screens over the living 3D land of the
  hero's homeland, eight races, life-long backgrounds, a recommended class,
  and the Adventurers' Company chapter, where a Wanderer takes up their first
  class (M1-08).
- Screens on a two-page book: character creation, settlements, journeys, a
  character sheet, and an ink map that zooms from villages to the whole
  world, with 11 place illustrations (M1-04).
- Narrative engine, time, and travel: scenes with conditions, effects, and
  skill tests; journeys by road and sea; and 39 scenes that find the player
  on the road, in towns, and in camp (M1-03).
- Characters and world generation, as rules and data the screens will use
  next. Characters have attributes, skills that grow with use, traits, a
  background, and a class; six cultures each have a regional class (Knight,
  Huskarl, Samurai, Duellist, Faris, Keshik). A seed generates two
  continents, six countries, about 90 named settlements, and the roads and
  sea routes between them (M1-02).
- Design docs for characters, the world and travel, and the narrative engine
  (M1-01).

## [0.1.0] - 2026-12-05

The first playable release: the end of milestone M0 (Foundation).

### Added
- Releases (M0-09): pushing a version tag builds a Windows installer, a
  universal macOS disk image, and a Linux AppImage, each with a SHA-256
  checksum, and attaches them to a draft GitHub release whose notes come
  from this file. Publishing the release deploys the browser version to
  GitHub Pages. The README explains how to download and open the unsigned
  installers; `docs/releasing.md` describes the release steps.
- Versioning scheme in this file: `0.Y.Z` before launch, one minor version
  per completed milestone, `1.0.0` at launch.
- Continuous integration (M0-03): every pull request and push to `main` runs
  the typecheck, lint, formatting check, tests, and build on GitHub Actions.
  CodeQL scans the code and workflows on every pull request and weekly.
  Dependabot opens weekly update pull requests for npm packages and GitHub
  Actions. Actions are pinned to commit SHAs.
- Desktop app shell (M0-02): Tauri 2 opens the game in a native window
  (`npm run tauri:dev`, `npm run tauri:build`), with the permanent identifier
  `io.github.cubanmm21.worldly`. The window is granted no system access, and a
  strict content security policy blocks anything loaded from the internet,
  `eval`, and inline scripts and styles. The Vite dev server sends a matching
  policy. A placeholder globe icon (`assets/icon.svg`). CI checks the Rust code
  with rustfmt and Clippy; CodeQL scans it and Dependabot updates its crates.
  The README lists the desktop build prerequisites.
- Save and load (M0-05): one automatic save per character, so reloading
  cannot undo a death (design in `docs/design/saves.md`). Save files are
  validated with a Zod schema before use; unknown fields, damaged files, and
  saves from newer versions are refused with a readable message, and older
  formats can be upgraded. The browser version saves in IndexedDB; the desktop
  app saves through four Rust commands that only reach its own save folder,
  the only permissions its window has. Seeds are limited to 100 characters.
- Asset manifest (M0-06): `assets/manifest.json` lists every image with its
  ID, file, description, and source (`ai`, `original`, or `licensed`, each
  with its required details), with a generated JSON Schema for editors. Code
  finds images with `assetUrl(id)`. A test run in CI fails if a file is
  unlisted or missing or if generated files are stale; `npm run assets:update`
  (now `npm run generate`) regenerates them. The README's AI art disclosure is now generated from the
  manifest, and `aiArtCredits()` provides it for the in-game credits. The app
  icon is listed as AI art.
- Playable shell (M0-08): a title screen with New game and the list of saved
  characters (Continue, and Delete with a confirmation; damaged saves are
  listed with the reason). A new game asks for a name and an optional world
  seed, picking a readable random seed if it is left blank. The first scene,
  "The Crossroads at Dusk", is a set of passages linked by choices, one with
  a seeded random outcome and some that pass time. The game autosaves after
  every choice. The look follows the open-book art direction, with an SVG
  page divider (AI art). Scene files are validated on load and in CI: schema,
  links to missing passages, unreachable passages, and duplicate choices. A
  generated JSON Schema helps edit them. Game state gains the character name,
  scene, and passage; the save format stays at version 1 until the first
  release. `npm run assets:update` is renamed `npm run generate`.
- Art direction (M0-07): `assets/STYLE.md` sets the look (ink and watercolour
  book illustration, late medieval and low magic, an earthy palette that
  darkens through four order stages, and an open-book interface), and
  `assets/PROMPTS.md` sets ComfyUI and SDXL prompt conventions, the licensing
  rule for models, and what to record in the manifest.
- Project foundation documents: README, LICENSE (all rights reserved, personal
  play permitted), CLAUDE.md (working rules and session workflow), roadmap with
  milestones M0 to M8 and the M0 task queue, game design overview with recorded
  decisions, and a pull request template.
- `docs/tools.md`: a plain-language guide to each language and tool, with its
  history and its role in Worldly.
- Toolchain (M0-01): Vite, Svelte, TypeScript in strict mode, ESLint,
  Prettier, and Vitest, with npm scripts for each and build instructions in
  the README. ESLint enforces the layer rules: `src/core/` may not use
  `Math.random`, the clock, the DOM, storage, or network, or import the UI or
  platform layers. A placeholder page shows the game's title.
- `.gitattributes` keeps LF line endings for all text files; `.gitignore`.
- Core skeleton (M0-04): `GameState` with a save format version counter
  (separate from the game version), a seeded random number generator (sfc32,
  seeded from shareable text such as `ashen-crown`) whose state is stored in
  the game state, and actions applied by one pure reducer. Tests pin the
  generator's exact output and check that the same seed and actions always
  give the same state.

### Changed
- Dependabot skips TypeScript 7 updates until svelte-check and
  typescript-eslint support it.
