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

Decided by the owner (2026-12-26), built with the Prologue (M1-18, M1-22). Every hero has lived in
Ashfield all their life. What was called Homeland is **Lineage**: where the family came from. It
gives the name, the looks, the race, and whose masters teach gladly. It does not say where the hero
is from, so nobody expects to begin there.

Every background is a life led in Ashfield, and each has its own reason (`errand`) for having walked
to the lodge in Stowbridge to ask for help. It is told as the game begins, and stands on the
character sheet.

## The opening

1. The camera hangs over the painted map of the hero's own country at dusk,
   with blank parchment beyond it. A few lines of
   narration name the ruler, the land, and the unease in it.
2. It descends, in one unbroken move, from the map to the road outside
   the first village, and settles behind the hero.
3. The player has control. Small prompts teach walking, running, the camera,
   and talking, each shown only until it has been done once.
4. Idony Marsh, who is on trial with the lodge as the hero is, falls into step beside them and
   says in passing who they both are and where the road goes.
5. The column has halted ahead; beyond it, from the rise, lies home.

### What the owner found when playing it (2026-12-26)

The game still opens with the old text scene, `crossroads.json`: the hero wakes at a
shrine that is not there, on an empty road, with nothing to say who they are, why they
are there, or that a town is near. It was taken out the same day, and
the road from Stowbridge is in its place ([story.md](story.md)).
Three rules follow, for every scene and not only the first:

- **What the words describe stands there to be seen.** A scene in the world brings its
  own things and people, or it is not shown.
- **The hero knows who they are and where they are going** from the first moment.
- **The way on can be seen in the world itself:** lights, smoke, a road, people on it.

### Seeing who speaks

In every conversation the camera comes down to the hero and whoever they talk to, so that
both faces are above the words ([how](open-world.md#showing-a-conversation)). Then it goes
back to where it was. Someone who calls out walks up to the hero to talk, and whoever has been
talked to stays where they are (`converse` in `cameraRig.ts`, `hails` in `encounters.ts`).

### The hook

The hero comes home. Ashfield has been raided for ten months; they went to Stowbridge to ask the
Adventurers' Company for help, were taken on trial, and now walk back behind a royal battle group.
On the way: a dispatch rider going the other way, soldiers at a cart, the Captain at the halt, and
the first sight of the village at golden hour. Everyone but Idony can be passed by. Chapter `road`
begins the main quest at once, so there is always a next step to see.

This took the place of a courier with a sealed letter (until 2026-12-26). Saves that stand in that
conversation still load; it is simply over.

The opening can be skipped with any key.

## While playing

Settings carry the names players know from other games (Depth of Field, Bloom, Shadow
Quality), with no explanations beside them (the owner's word, 2026-12-26).

**Esc** opens a menu: resume, character, settings, and leave to the main menu
(which saves). By the owner's choice the clock keeps running while menus are
open; this may change once there are dangers in the world.
