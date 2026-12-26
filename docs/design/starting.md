# Starting the game: launch, menu, campaigns, and the opening

From opening the program to taking the first step. Requested by the owner on
2026-12-25. How files are stored is in [saves](saves.md).

## Launch

1. The window opens straight onto a **living scene** of the 3D world: the
   place the latest campaign was left, or a scenic spot if there is none. The
   camera drifts slowly. There are no splash videos.
2. The title fades in over it, then the menu. While the land is being worked
   out (about a second) a painted map with the title is shown instead.

## Main menu

| Entry | Does |
|---|---|
| **Continue** | Resumes the latest campaign. Shows the hero's name, place, and day. Hidden if there is none |
| **New campaign** | Starts character creation. Later alone or with friends, who make their party together (see [co-op](coop.md#starting-together)) |
| **Campaigns** | Every campaign, latest first, to resume or delete |
| **Settings** | Graphics quality, sound, text size, controls |
| **Credits** | Including the AI disclosure |
| **Quit** | Desktop only |

Choosing a campaign moves the camera to its hero standing where they were left,
wearing what they wear. Continuing glides down into play without a cut.

## Campaigns and saves

- A **campaign** is one world and the story of one hero in it. There can be
  any number, each with its own world.
- Each has **one save, written automatically**: on reaching a settlement, after
  every conversation and fight, after sleeping, every minute of play, and on
  leaving. There are no manual saves and no reloading, so choices and deaths
  stand.
- Leaving is always safe. Resuming puts the hero exactly where they were.
- **When the hero dies**, someone from their party or Company may take up the
  story in the same world (M4, M6). If there is nobody, the campaign ends. It
  stays in the list as fallen, with how and where they died, and cannot be
  played.
- Deleting asks for the hero's name to be confirmed.

## New campaign: making a hero

Seven full screens, one choice each (the owner's design, 2026-12-26). Behind
them is the **real land of the world about to be played**: the edge of a town
in the hero's homeland, in low sunlight, with the hero standing in it and
townsfolk going about behind. Words are on the left; on a narrow window they
are below the picture.

1. **Homeland.** Changing it moves the picture to that land. Three of its
   people stand there, and a map of the world shows where it lies.
2. **Race.** Everyone the homeland offers, side by side; the chosen one steps
   forward.
3. **Looks.** The hero up close or whole, turned by dragging. Hair, face, and
   body choices are refined with the owner later.
4. **Background.** The life led for years, not what happened yesterday.
5. **Wanderer.** What a Wanderer is and begins with; attribute points; and the
   recommended class, which changes as points are spent.
6. **Two words.** The traits, in pairs of opposites. Someone from home says what
   they think of the last one chosen.
7. **Name.** First name and Family Name, in the order of the homeland.

The world is chosen for the player when a campaign is made, and the save keeps its
seed for good. It cannot be typed in or changed (the owner's word, 2026-12-26): people
should set out into a world, not pick one. The settings show it in small letters while
playing, so that a report of a fault can name it.

Steps open in order, and any earlier one can be revisited. **Leave the rest to
fate** fills in whatever has not been chosen, so a campaign can start in a few
clicks.

### Lineage, not homeland

Decided by the owner (2026-12-26), **not built yet** (roadmap M1-18). Every hero has lived in
Ashfield all their life. What is now called Homeland becomes **Lineage**: where the family came
from. It still gives the name, the looks, the race, and whose masters teach gladly. It no
longer says where the hero is from, so that nobody expects to begin there, and the map can
begin with only Ashfield and the land around it.

What has to change with it:

- **The step in creation** is about a family that settled in Ashfield, not a land one lives in.
- **Every background** must be a life led in Ashfield. Farmer, artisan, acolyte, hunter, novice,
  scribe, miner, and guard need new words. Sailor, soldier, noble, merchant, urchin, and
  performer speak of ports, wars, cities, and roads, and need another reason or another life.
- **The opening:** the hero comes to Ashfield by the road, and a courier has to find them. Someone who
  lives there needs another first evening. To be written with the owner.
- **Reasons to be on the road, hints, and remarks** that treat the town as new to the hero.

## The opening

1. The camera hangs over the painted map of the hero's own country at dusk,
   with blank parchment beyond it. A few lines of
   narration name the ruler, the land, and the unease in it.
2. It descends, in one unbroken move, from the map to the road outside
   the first village, and settles behind the hero.
3. The player has control. Small prompts teach walking, running, the camera,
   and talking, each shown only until it has been done once.
4. The first encounter waits at the crossroads, in the hero's path. The
   conversation gives them a **personal reason to be at the tavern tonight**
   (the owner's request: the opening must pull the player there).
5. The village lights are in sight and night is falling. The tavern is marked,
   and someone there is waiting.

### What the owner found when playing it (2026-12-26)

The game still opens with the old text scene, `crossroads.json`: the hero wakes at a
shrine that is not there, on an empty road, with nothing to say who they are, why they
are there, or that a town is near. It was taken out the same day, and
the courier's conversation is in its place; the rest of the opening above follows.
Three rules follow, for every scene and not only the first:

- **What the words describe stands there to be seen.** A scene in the world brings its
  own things and people, or it is not shown.
- **The hero knows who they are and where they are going** from the first moment.
- **The way on can be seen in the world itself:** lights, smoke, a road, people on it.

### Seeing who speaks

In every conversation the camera comes down beside the hero and whoever they talk to, so
that both stand in the upper half of the picture and the words are below them. Then it goes
back to where it was. Someone who calls out walks up to the hero to talk, and whoever has been
talked to stays where they are (`converse` in `cameraRig.ts`, `hails` in `encounters.ts`).

### The hook

A tired courier with a lame horse stops the hero **by name**. They have been
looking for them for three days, with a sealed letter that must reach the
tavern before the morning bell. The courier cannot go in: someone in the
village must not see them. The hero can ask who, haggle, refuse, or break the
seal, and each is remembered.

- The hero's **past** decides what the letter means to them: the sender knows
  something from it (a debt, a name, a grave).
- The tavern is also where the **Adventurers' Company** keeps its chapter, so the
  same evening leads the Wanderer to their first calling.
- At the tavern the person waiting is not who the letter said, but a hooded
  stranger. What they ask takes the hero out of the village on **the night it
  burns**, which ends the introduction of every campaign
  ([ashfield.md](ashfield.md#the-night-ashfield-burns)).
- The village is **Ashfield**, on the evening before a royal battle group
  marches ([ashfield.md](ashfield.md)). Soldiers check everyone at the bridge
  and nobody leaves without a pass, which is why the courier dares not go in.
  The chapter has a house of its own beside the tavern, and its people are
  hired as the army's expeditioners.
- Refusing is allowed. Then the matter finds the hero later, in a worse way.

The opening can be skipped with any key.

## While playing

Settings carry the names players know from other games (Depth of Field, Bloom, Shadow
Quality), with no explanations beside them (the owner's word, 2026-12-26).

**Esc** opens a menu: resume, character, settings, and leave to the main menu
(which saves). By the owner's choice the clock keeps running while menus are
open; this may change once there are dangers in the world.
