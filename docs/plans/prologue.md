# The Prologue, playable from start to end

**The owner's word (2026-12-26):** build as much as can be built up to the end of the Prologue, and
nothing past it. The player can explore Ashfield, a few kilometres of wilderness, one or two small
neighbouring towns, points of interest, and the main cave, which comes as a main quest and sets off
the events that end with Ashfield burnt. Focus: the system of points of interest, dialogue, the
main story and its hook, the military in the area, and handcrafted towns. Party members can be
found, all handcrafted. No Company can be founded, and **the hero is not yet accepted into the
Adventurers' Company**. Walking out of the area is stopped by an invisible wall, with words like
"I should turn back before I miss my chance". **A full review with the owner follows.**

**The story is the owner's** [story bible](../design/story-bible.md), and
[story.md](../design/story.md) says how it becomes the game: chapters, places, companions, and
what was joined. The bible wins over everything else, this plan included.

Everything found in the design docs still applies: [Ashfield](../design/ashfield.md),
[open world](../design/open-world.md#places-of-interest), [narrative](../design/narrative.md),
[people](../design/people.md), [co-op](../design/coop.md#what-it-asks-of-everything-built-from-now-on),
[performance](../design/performance.md).

## Decision: one world for everyone (to be reviewed)

Every new campaign is played in the **template world** (`TEMPLATE_SEED`), so that everything made by
hand is in it exactly where it was put. Chance (dice, people's looks, what turns up) still differs
in each campaign. Later, regions beyond may be generated again; that is one constant. Old saves
keep their worlds.

## The land

`worldly-template-3838`, chosen among some 7,000 worlds. Places are `[east, north]` in metres from
Ashfield's square; the main road in comes from the south.

- **Ashfield** (`place-52`, level 15 m) on a **headland**: sea from about 450 m east and 550 m north.
- **Hills** west and north-west, up to 65 m; **farmland** south and east, sloping to the shore.
- **Hartton** (`place-42`, village, 0, -490): plains, on the main road in. Handmade.
- **Oakton** (`place-51`, small town, -480, 145): in the hills. Handmade.
- **Crowford** (`place-55`, village, -337, 441): on the heights near the north shore, reached by Oakton.
  By the generator at first, handmade if there is time.
- **Beyond the edge:** Fenbridge (-1143, 140), Ravenstead (-1098, 415), Langton (361, -701), and the
  south road to them. The edge runs about 150 m outside the outermost places: along the shore in the
  north and east, near east -900 in the west, and near north -640 in the south.
- **The cave** belongs in the western hills, between Oakton and Crowford or south-west of Oakton,
  far enough that Ashfield cannot be seen from its mouth, with a rise on the way back from which
  it can.

## Groundwork 1: the region (core)

- `NewGameOptions` gets `luck`, a seed for the dice alone. The session uses the template world and
  random luck.
- **Several fixed settlements.** `Land` takes the layouts of any settlements, not only the first.
  `layouts.json`: `home` becomes `start`, or a settlement of the template world by ID, with its own
  name. The army's parts (`checkpoint`, `hidden`) become optional.
- **Sites** (`src/content/data/sites.json`, `core/sites.ts`): points of interest, in metres from
  Ashfield's square, `[east, north]` in its frame. A site has a name, a kind, `at`, `faces`, the
  reach of its levelled or shaped ground, what stands in it (buildings, things, plants, cleared
  ground, as layouts have), how far off it is seen, what the hero says on seeing it, whether
  the map marks it from the start, once heard of, or once seen, and **points** of interest (below).
  It is part of the land: walls block, ground is shaped, roads and random plants keep off it, and
  hand edits of the editor can apply to it by the same layer.
- **Shape of the ground:** a site can raise or sink it (mound, hollow, ledge, cutting), so that
  hills and ravines can be made by hand.
- **Roofed ground, for the cave.** A cave is a site cut into a hillside: rooms and passages open to
  the sky in the height field, with walls of rock that block, and a roof on top that the stage draws
  and takes away around the hero, as it does with houses. So going in is seamless, and fights,
  paths, and light work in it. `landOf(...).roofAt(x, z)` says whether a spot is roofed and how
  dark it is.
- **The edge** (`region.json`): a ring of points around the area. Steps across it are refused, the
  hero turns, and says one of several lines (data). It is lifted by a flag.
- **State:** `found` (sites seen or heard of, with the hour).

## Groundwork 2: people, quests, and memory (core and screens)

- **Conversations** (M1-20): `scene` gets `speakerId`. Conditions, effects, tests, and placeholders
  ask the speaker, not the player. A choice can be `once`; it is then remembered in `said`
  (scene/passage/choice, who, and when), offered to nobody again, and a condition can ask for it.
  Every scene also knows whom one talks to (`with`), for the camera and names.
- **Quests** (`quests.json`, `core/quests.ts`): title, giver, stages with a line for the journal and
  where to go (a settlement, site, person, or point), optional tasks, main or side. Effects start,
  advance, and end one; conditions ask for its stage. State keeps stages and hours. Screens: the
  current task at the edge of the screen, a journal (J), marks on the map and above people.
- **Points:** something in the world to look at, open, take, or pull: in a site, settlement, or
  camp; with `when`, a word for the action, and a scene or effects. Walk up and press E or click.
- **People anywhere:** residents live in any settlement, site, or camp, at a named spot, building,
  or thing, by time of day, and only `when` conditions hold (so that people can leave, arrive, or
  march). They may patrol between spots. Several scenes, the first whose `when` holds.
- **Story clock:** a flag-driven `chapter` that data can ask for. Effects: set the hour, move the
  party, start a fight, change what a place looks like (a **state** of a settlement or site, such as
  `burning` or `burnt`), show words in the cinematic bars, end the Prologue.
- **Guards of a place:** bands that belong to a site, stand where the data says, stay dead when
  beaten, set a flag, and need not be met by chance. Scenes can begin a fight and go on after it.
- **Companions** (first part of M4): handcrafted people who join and leave by effects, walk with
  the hero (the stage has them follow, sensibly spaced, through doors and past walls), fight under
  the player's control, say remarks, can be talked to, and can fall in battle. A small party strip
  on the screen. The most at once: 4 with the hero. Nothing assumes that the hero is the speaker.
- **Things to have:** supplies there are, silver, and gear given by an effect and worn by whoever
  the player picks. No shops or packs yet (M2).

## Then, side by side

Each package has its own files, so that helpers do not meet in one. Contracts (schemas, the names
of places, spots, and flags) are written first, by the main session, in `story.md` and in the data
as empty entries.

| | Package | Holds |
|---|---|---|
| A | **Ashfield** | The big farming town: homes, fields, stores, square, trades, elder's hall with a room to stand in, tithe barn, shrine, checkpoint, chalk marks; the camps measured anew; its states `burning` and `burnt` are H's |
| B | **Neighbours** | A village to the south and a town with the lodge: layouts, their people, one side quest each |
| C | **The wild land** | North road, crest, first camp and cairn, the North Wood with its four signs, 10 to 14 places of interest, side quests in them, the edge |
| D | **The Rooks' Hollow** | The camp and the cave: ground, shelters, platforms, loot, pen, light, drums; the goblins' ranks (warrior, archer, pyro, commando, Skreel, Nib) with their looks and what they do |
| E | **Combat for the story** | Allies who fight by themselves; stages in one place without leaving the fight; fires that spread and things that burn; a band that breaks and runs; deaths at set points |
| F | **The military** | The officers' half-plate, gorget, pauldrons, tassets, one-shouldered cloak and brooch, scale, cord, baton, helmet under the arm; the faces of Vane, Hest, Rhys, Mast, Calt, and the six; the Few; soldiers in the camps with their rounds and drill; the marching column |
| G | **The story** | All scenes, quests, documents, companions, villagers, and remarks, act by act; the journal's ledger; the pace clock |
| H | **The fire** | The crest shot, burning and burnt Ashfield, smoke seen from afar, the figures, the ash, the ending |

The order: E and F need nothing that is not there already. A, B, C, and D wait for the region
(Groundwork 1). G waits for the systems (Groundwork 2) and for names, not for places. H waits for A.

## Proof

Tests for every rule and all data; the robot walks each quest from start to end; every site and
person can be reached; frames stay within budget; played through in the real game, seen by day and
night. Then the list for the owner's review in `docs/review/prologue.md`.
