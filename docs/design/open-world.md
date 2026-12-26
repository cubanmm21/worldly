# The open world

How Worldly is played: a character walking a living 3D world. This is the
core of the game; every other system plugs into it. What the world contains
is in [world](world.md); how it looks is in [STYLE.md](../../assets/STYLE.md).

## What the player does

- **Walks** with WASD or the arrow keys. Shift runs.
- **Clicks** the ground to walk there. Clicking a person, door, or object
  walks over to it and uses it. **E** uses whatever is nearest.
- **Scrolls** to move the camera, from over the character's shoulder out to
  the whole world, in one unbroken movement. The far view is the world map.
- **Talks** in a dialogue box over the living world. Choices are made in
  dialogue and cutscenes, and in where the player goes and what they do. There
  is no separate book or text mode.

## One land, one scale

One unit of the world map is **10 metres**, so the world is 10 by 6.4 km, with
neighbouring settlements one to two minutes' run apart. There are no loading
screens or separate local maps.

`src/core/land.ts` answers questions about any spot, from the seed alone:
height, water, kind of ground, roads, and whether it can be walked on.

- **Terrain** follows each region: plains roll, marshes hold pools, mountains
  rise past a hundred metres. Regions melt into each other.
- **Roads** find their own way around steep ground and water, and the land is
  levelled under them.
- **Settlements** are laid out from the seed (`townPlan.ts`): a square, streets
  toward each road, houses along them, and the buildings that offer services.
- **Wild sites** (ruins, standing stones, caves, shrines) are set into the
  terrain that suits them. Dungeons open from cave mouths and ruins (M3).

The land is worked out again from the seed on loading, not saved. Until 1.0 an
update may reshape it; a party left somewhere impassable is moved to its last
settlement.

## Time never stops

The clock runs in real time, whatever the player is doing: **one hour every 40
seconds**, so a day and night last 16 minutes. The sun, the sky, and the lamps
in windows move with it.

| Situation | The clock |
|---|---|
| Walking, standing, menus open | Runs |
| Dialogue and cutscenes | Stops, unless the story skips ahead |
| Fast travel, sleep | Jumps ahead by whole hours |
| Combat (M3) | Stops |

The stage measures real time and sends core a `pass-time` action about once a
second. Core never reads a clock itself, so games stay reproducible. Walking
to a neighbouring settlement takes about as many hours as travelling there by
map.

## Fog of war

Each part of the world is in one of three states:

| State | Seen as |
|---|---|
| Unknown | Blank parchment under drifting mist |
| Remembered | Muted and still, as it was when last seen. No people |
| In sight | Full colour and life |

The world goes on under the fog. The game keeps the hour each settlement was
last seen; systems use it to work out what has changed since (prices in M2,
people in M4, the state of order in M7), and the player finds out by going
back.

## People and encounters

- **Townsfolk** stand and walk in settlements by day, drawn from the local
  culture. Those with work to offer are found where they work.
- **Encounters** are scenes that wait in the world: a traveller by the road, a
  cart, a grave. They appear ahead of the player as they walk, marked when
  close. The player can walk over to them or walk on by.
- Coming up to one opens its [scene](narrative.md) as dialogue.

## Travel by map

Zoomed out, clicking a settlement the player has been to, or one a road leads
to from here, offers to travel there. The party goes by road, hours pass, and
encounters can stop them on the way. Ships sail between harbours.

## Handcrafted places

The world is generated, but the main story is written. The two meet in
**story places**: handcrafted towns, dungeons, characters, and set pieces that
every world must contain.

- A story place is data in `src/content/`: its layout, its people, its scenes,
  and **what kind of spot it needs** (terrain, distance from the start, near a
  coast, in the capital's country). World generation finds the best spot for
  each and builds the land around it. A world that cannot hold them all is
  generated again.
- Scenes and quests name places by **role** ("the capital", "the old
  monastery"), and the text gets the name that world gave it.
- A test generates many worlds and checks that every story place is present
  and can be reached.
- Story places are built with M5 (quests) and M7 (the main story).

### Keeping the world large

- The far map must not give the world away. Beyond what the party has seen or
  heard of there is only blank parchment, and the camera zooms out only as far
  as the known world reaches.
- The opening starts from the hero's own country, not from the whole world.
- Landmarks that can be seen from afar and are worth the walk matter more than
  size. Every hour of walking should bring something into view.

## How it is built

| Part | Where | Job |
|---|---|---|
| Land | `core/land.ts` and helpers | What is where. Pure and seeded |
| Walking | `core/walking.ts` | Checks each step, clears fog, meets encounters |
| Stage | `ui/stage/` | Draws the land and everything on it with three.js. No rules |
| Overlays | `ui/*.svelte` | Dialogue, prompts, character sheet, menus |

The stage moves the character smoothly every frame and sends core a `walk`
action every few metres. Core checks it and has the last word. Each kind of
thing drawn (ground, water, plants, buildings, people, sky) is its own file
with one small interface, so any can be redrawn without touching the rest.
