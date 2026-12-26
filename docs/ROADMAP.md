# Roadmap

Milestones are worked in order. Each one ends in something playable. Only the
current milestone is broken into tasks; the next milestone is broken down when
the current one finishes, with the owner.

**Task status:** `next` (ready to start) · `todo` · `in progress` · `blocked`
· `done`. Plans for tasks live in `docs/plans/<task-id>.md` while the task is
in progress. See [CLAUDE.md](../CLAUDE.md) for the workflow.

## Milestones

| ID | Name | Playable result | Status |
|---|---|---|---|
| M0 | Foundation | Title screen, new game, one scene, save and load, installers on Releases | done |
| M1 | A walk in the world | Create a character and walk a seamless 3D world of generated settlements, with fog of war, people, and encounters | in progress |
| M2 | Survive | Food, water, sleep, mood; items, money, and shops; living as a [fugitive](design/ashfield.md#the-fugitive), with [masks, and hair and beard to change](design/ashfield.md#hiding-from-the-bounty) | todo |
| M3 | Fight | Turn-based tactical combat in the world itself: cover, height, shoving, breakables, fire; injuries and medicine; then a pass over fighting movements, such as hit reactions | in progress |
| M4 | Companions | Generated recruits with stories, party, relationships, [remarks](design/narrative.md#remarks-short-words-above-a-head) on the road, permanent death | todo |
| M5 | Work | Context-aware quests offered by settlements, and the secret questlines of Jake and Christian ([people.md](design/people.md)) | todo |
| M6 | The Company | Founding a company, hero roster, paid missions, resurrection | todo |
| M7 | Rebellion | Main story, from [Ashfield](design/ashfield.md) on, and the decay of civil order | todo |
| M8 | [Co-op](design/coop.md) | Friends invited at the start of a campaign or later, a party designed together, every player with full agency. A key factor of the game: its foundation is M1-20 and M1-21, and a small trial over a network comes long before the rest | todo |
| M9 | Release polish | Art pass, settings, accessibility, Steam readiness | todo |

Systems covered by each milestone are described in the
[design overview](design/overview.md#systems).

## M0: Foundation tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| M0-01 | Toolchain: Vite, TypeScript (strict), Svelte, ESLint, Prettier, Vitest, `.gitignore`, `.gitattributes` (LF line endings), the four `src/` layer folders, build instructions in README | none | done |
| M0-02 | Tauri desktop shell: minimal `src-tauri/`, capabilities limited to the app save folder, strict CSP | M0-01 | done |
| M0-03 | CI on every PR: typecheck, lint, tests, build; Dependabot; CodeQL | M0-01 | done |
| M0-04 | Core skeleton: `GameState` type with a save-format version counter (separate from the game version), seeded RNG, action and reducer pattern, determinism tests | M0-01 | done |
| M0-05 | Save and load: platform interface, browser and Tauri implementations, schema validation on load | M0-02, M0-04 | done |
| M0-06 | Asset manifest: schema, load-by-ID helper, CI check (no unlisted or missing files), generated README and credits disclosure | M0-03 | done |
| M0-07 | Art direction: agree on the visual style with the owner; write the style guide and prompt conventions in `assets/` | none | done |
| M0-08 | Playable shell: title screen, new game, one scene with choices, save and load from the UI | M0-05, M0-06 | done |
| M0-09 | Releases: tagged builds for Windows, macOS, and Linux attached to GitHub Releases; browser build on GitHub Pages. The first release is `0.1.0` (see [versioning](../CHANGELOG.md#versioning)) | M0-02, M0-03 | done |

## Continuous run (from 2026-12-25)

The owner asked for M1 to M7 to be built without stopping. For this run only:

- The assistant makes design and plan decisions itself and records them in the
  design docs and the [decision log](design/overview.md#decision-log), instead
  of waiting for approval of each plan. The owner can change any of them later.
- The assistant merges its own pull requests once every check passes.
- Publishing releases stays with the owner. Until the next release is
  published, the save format stays at version 2 while the state grows.

Everything else in [CLAUDE.md](../CLAUDE.md) still applies.

## M1: A walk in the world

| ID | Task | Depends on | Status |
|---|---|---|---|
| M1-01 | Design docs for characters, world and travel, and the narrative engine | none | done |
| M1-02 | Characters and world generation: attributes, skills, classes, cultures, and the seeded world, as core rules and content | M1-01 | done |
| M1-03 | Narrative engine, time, and travel: conditions, effects, tests, events, journeys, and the first set of scenes | M1-02 | done |
| M1-04 | Screens: character creation, settlements, journeys, the world map, and the character sheet, on a two-page book | M1-03 | done |
| M1-05 | The land: heights, water, roads, and town layouts from the seed; walking, fog of war, and encounters as core rules (see [open world](design/open-world.md)) | M1-04 | in progress |
| M1-06 | The stage: the 3D world drawn with three.js, with a walking 3D character on a shared skeleton (see [figures](design/figures.md)), one camera from street to world map, lighting, plants, and buildings | M1-05 | in progress |
| M1-07 | Life in the world: townsfolk, encounters, dialogue over the world, wild sites, and travel by map. The book screens are removed | M1-06 | in progress |
| M1-08 | Starting the game: the menu over a living scene, campaigns, making a hero in 3D, the opening descent, and settings (see [starting](design/starting.md)). Go through the four friends' looks with the owner first (see [people](design/people.md)). The opening over the map, the road, and the first hints are in; the way into Ashfield is next (`docs/plans/m1-08.md`) | M1-07 | in progress |
| M1-09 | Physics and performance: research, measurements, and budgets (`docs/design/performance.md`); optimization and graphics settings; movement of hair, cloth, gear, grass, and small stones | M1-08 | todo |
| M1-10 | Detail pass over every existing system, one at a time, by the standard in [CLAUDE.md](../CLAUDE.md#quality-bar): land and water, sky and light, plants, towns, figures and animation, animals, crowds, camera and controls, dialogue and scenes, clock and travel, saves, interface, and audio | M1-09 | todo |
| M1-12 | The way up: clouds, the parchment world map, and looking at far places as bare grey land (see [open world](design/open-world.md#the-way-up-from-the-street-to-the-map)). Goes right after M1-09 | M1-09 | done |
| M1-11 | Ashfield, stage 1: the first village's fixed layout, the Royal Army's camps, uniforms, and soldiers, and the five officers to be seen in it (see [Ashfield](design/ashfield.md)). Goes before M1-10, so that the detail pass covers it. The village and camps are in; uniforms, soldiers, and officers are left | M1-09 | in progress |
| M1-14 | The gear round: fine textures with relief, and modelled detail, on all armour, weapons, clothes, and accessories, for every class and background, near enough to admire (see [figures](design/figures.md#detail)). Goes before M1-11, whose uniforms are built from it. Armour, weapons, and shields are done; clothes, cloaks, jewellery, holders, and the body pass are left | M1-09 | in progress |
| M1-15 | Movement and bearing: weapons drawn and put away, stances by class and gear, small idle movements, living eyes, and looking at what matters (see [figures](design/figures.md#carried-drawn-and-at-rest)); short remarks in bubbles for townsfolk, landmarks, and the lone hero (see [narrative](design/narrative.md#remarks-short-words-above-a-head)). The dogs go first, now (part 1 of the plan); people right after M1-14, and their remarks are in. | M1-14 | in progress |
| M1-13 | The night Ashfield burns, the end of every campaign's introduction: the stranger, the shot from the hill, the burning village and what can be saved from it, the survivors' town, and the warrant (see [Ashfield](design/ashfield.md#the-night-ashfield-burns)). Goes before M1-10 | M1-08, M1-11 | todo |
| M1-16 | Ashfield's region, handcrafted for many kilometres around: the farming town of wood and stone, far bigger than today, with homes, trades, a real square, huge silos and barns, massive fields on every side, and hills with few trees (see [Ashfield](design/ashfield.md#far-bigger-than-today)). Planned with the owner first | M3-10 | done |
| M1-17 | Places of interest: ruins, camps, shrines, lairs, caves, and more in the lands between, built from handmade pieces and laid out by the seed, each with a small story told by what is there; seen from afar, and marked on the map once seen or heard of (see [open world](design/open-world.md#places-of-interest)). Planned with the owner first | M3-10 | todo |
| M1-18 | Lineage instead of homeland: the hero has lived in Ashfield all their life. New words for the step in creation and for every background, and an opening that fits someone who is at home there (see [starting](design/starting.md#lineage-not-homeland)). The words are written with the Prologue's first half and wait for the owner's reading | M1-16 | in progress |
| M1-19 | The dialogue camera: over the shoulder or wherever both speakers are seen best, worked out for each spot, with changes between the speakers; and mouths that move while people talk. Asked for by the owner, 2026-12-26 | M1-15 | done |
| M1-20 | Conversations know who speaks and what was said: a speaker for each conversation, one-time choices as a mark in the data, and a memory of who made which. The foundation of [co-op](design/coop.md), and useful alone: nobody repeats themselves | M1-19 | done |
| M1-21 | Reputation: people, places, and factions remember each character they dealt with, and the Company as a whole; word travels; it shows in what people say and do. Bounties on a character or the Company, each with a story to clear it. Needed by the time the Prologue ends (M1-13), whose warrant is the first of them. Starts with its design doc, from the outline in [co-op](design/coop.md#reputation-whom-the-world-remembers) | M1-20 | todo |
| M1-22 | The Prologue, playable from the road home to the ash, from the owner's story bible: Ashfield, two neighbours, the wild land, the Rooks' Hollow, the army, companions, story fights, and the fire (see [the story](design/story.md)). The review with the owner is still to come: [list](review/prologue.md) | M1-16, M1-20 | done |
| M1-23 | A land full of things to do in the Prologue: fights, traps, puzzles, locks, and finds at its places, and smaller quests in its three towns, all optional. Asked for by the owner, 2026-12-26 (see [the plan](plans/m1-23.md)) | M1-22 | in progress |

## M3: Fight

Begun before M2 at the owner's wish (2026-12-26). See [combat](design/combat.md).
**When M3-01 to M3-06 are in, the run stops**: the owner and the assistant go through the
whole game together and decide what needs review and polish before anything new is begun.

| ID | Task | Depends on | Status |
|---|---|---|---|
| M3-01 | The rules of a fight: turns, movement, sight, cover, height, shoving, damage, minds for the enemies | M1-05 | done |
| M3-02 | Fights in the world: bands of enemies on the road and in the wild, beginning, aiming, playing out, and ending a fight | M3-01 | done |
| M3-03 | The controls of a fight: order of turns, actions, odds at the pointer, how it ended | M3-01 | done |
| M3-04 | Fighting movements for people: blows by weapon, being hit, blocking, falling, dying | M3-01 | done |
| M3-05 | Enemies: wolves, goblins, bandits | M3-01 | done |
| M3-06 | Injuries that weaken and heal, binding them, and the death of the hero | M3-02 | done |
| M3-07 | Things that break, fire, and other surfaces; throwing (fire, and things that burn or open, are done with M1-22) | M3-02 | todo |
| M3-08 | Abilities for the Scholar, the Ranger, and the Wanderer: today only the Fighter has one of their own, so the Scholar and the Wanderer are weak alone | M3-02 | done |
| M3-09 | Tuning with the robot, and the detail pass | M3-07, M3-08 | todo |
| M3-10 | The world editor (asked for by the owner, 2026-12-26), in two steps. **See:** every asset of the game in one place, in a test world: characters, gear, creatures, buildings, plants, effects, sounds, icons. Its lists come from the game's own data, so nothing is added by hand. Each asset gets a mark, good or needs rework, and a note, kept in the repo. Time of day, gear, and movements can be changed. **Place:** the assistant generates and builds the first full version of a place; then the owner polishes and finishes it here. Their edits are a layer of their own on top, so that improving what lies beneath never undoes them. The owner puts down, moves, and turns buildings, trees, fields, and props in an editable world, and saves it as a layout file (`layouts.json` is the start of that), which the assistant reads, reviews, and builds on. Builds on the gallery page and the layouts. Best made before M1-16. Details are settled at the pause after combat | M3-06 | todo |

## Later (unscheduled)

- Local image generation (for example ComfyUI or Stable Diffusion) connected
  to the asset manifest, so placeholders can be regenerated from stored
  prompts.
- Steam integration (achievements, cloud saves) through a Tauri plugin.
- Code signing for installers, to remove operating-system warnings.
