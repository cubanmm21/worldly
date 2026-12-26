# The open world

How Worldly is played: a character walking a living 3D world. This is the
core of the game; every other system plugs into it. What the world contains
is in [world](world.md); how it looks is in [STYLE.md](../../assets/STYLE.md).

## What the player does

- **Walks** with WASD or the arrow keys. Shift runs.
- **Clicks** the ground to walk there. Clicking a person, door, or object
  walks over to it and uses it. **E** uses whatever is nearest.
- **Scrolls** to move the camera, from over the character's shoulder up about
  100 feet, through clouds, and out onto a parchment world map. Scrolling in
  goes down through the clouds again, onto any land that is explored. See
  [the way up](#the-way-up-from-the-street-to-the-map).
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

## The way up: from the street to the map

The owner's design (2026-12-26). It keeps the best part of the zoom that came
before it: **one unbroken movement of the scroll wheel**, both ways,
that can be stopped or turned around at any point. No cut, no loading screen,
and no separate screen to open. Only what is seen from high up changes, from a
far 3D view into the map.

1. **The land in 3D.** Scrolling out lifts the camera, and stops at the highest view of
   the land, however fast the wheel turns. The hero can be walked from up there.
2. **Clouds.** Whoever keeps scrolling there for about a second sees them roll in from the
   edges, and then rises on through them. Whoever stops sees them draw back, and is left at
   the highest view. (The owner's design, 2026-12-26: before, a quick scroll went straight
   past the highest view.)
3. **The world map.** The cloud opens onto a **flat parchment map**: a drawing,
   not a 3D view. It can be dragged and zoomed.

**The map** looks like an old chart. What the party does not know is bare
parchment, and the **edges always** carry sea creatures, strange beasts, and
half-guessed drawings of things nobody has seen.

**What is known.** A new campaign knows the first town and the land around it.
Settlements that a visited place's roads or ships lead to are **heard of**:
their names are on the map, in italics, but without a sign. What else is known
at the start (coasts, countries) is decided later, with the owner.

**How far the view goes.** It stops about **2 km past what is explored**, both
when dragging and when zooming out, and grows with exploring. Nobody scrolls
over endless empty parchment, and the size of the world is not given away.

**Down again, onto explored land only.** Scrolling in goes through the clouds
and into the 3D land under the pointer, and stops at the highest view of it first.
The M key goes back to the view there was before. The clouds do not wait for plants
at the edges if the hero's surroundings were there all along. Blank parchment cannot be entered: the
map comes nearer, then stops above the clouds. (The owner's decision; it
replaces "down again, anywhere".)

| Where | What is seen |
|---|---|
| Around the hero | Everything, in full colour and life |
| Explored land elsewhere | Only the bare shape of the land, in grey, as in the fog of war of older games: no towns, roads, plants, people, or names |
| Unexplored land beyond it | Darkness. The view cannot be dragged there |

While looking elsewhere the hero stays put, the clock runs, and a key or button
goes back to them; so does walking. Being attacked or spoken to does too.

### Staying fast in a world that is all uncovered

The cost must follow **what is on the screen**, never how much is known.

| Question | Answer |
|---|---|
| How is a place remembered? | It is not stored. The seed gives the same land every time (`core/land.ts`), so only what cannot be worked out again is saved |
| What is saved, then? | One bit for each explored square (`core/fog.ts`), the hour each settlement was last seen, and later only what has *changed* somewhere |
| What does the map draw from? | A **survey**: one picture of 1000 x 640 dots, a dot for every 10 m. The land is looked up from the seed only for explored squares and those that touch them, nearest first, a little each frame. Nothing of it is saved |
| What does drawing the map cost? | The same however much is explored: each point of the screen reads the survey, and signs for woods and hills are worked out there too |
| When is land made in 3D? | Only once the view comes down through the clouds, around the spot looked at, nearest first, within the frame's building allowance (`stage.ts`) |
| When is it let go? | As the view leaves, as `ground.ts` already does with squares left behind. Above the clouds no 3D is drawn at all |
| What does a far place skip? | Towns, plants, people, and lamps are never made there; it is bare ground in grey |

| Part | Where (`src/ui/stage/`) |
|---|---|
| The one line of heights, and what is in sight | `cameraRig.ts` |
| The clouds | `clouds.ts` |
| The size of the sheet, and how far the view goes | `chart/sheet.ts` |
| The survey | `chart/survey.ts` |
| Parchment, ink, washes, beasts, signs, and roads | `chart/paper.ts`, put together by `chart/chart.ts` |
| Making the map's art, in development only | `chart/studio/` (see [PROMPTS.md](../../assets/PROMPTS.md#engraved-map-art)) |

The far 3D map view that came before (map colours in the ground's shader, road
ribbons over the land) is removed.

**Proof:** a trial in `trials.ts` on a world that is wholly uncovered: map,
zooming in far away, and coming back stay within the budgets of
[performance.md](performance.md), and memory is the same after ten such trips
as after one.

### How others do it, and what was chosen

The owner asked for Europa Universalis V and games like it as the reference.

- **Crusader Kings 3 and Europa Universalis** let a paper map take over from
  the terrain when zoomed far out, and shift the sea toward the colour of
  paper. They use a few large monsters instead of clutter.
- **Old charts** (Ortelius, the Carta Marina) show their beasts as engraved
  specimens, with light colouring by hand.

| | Why |
|---|---|
| **Chosen:** engraved art under thin washes of colour, a sea near the colour of paper, few and large beasts | Looks like a real old chart, and stays readable |
| **Not chosen:** hand-drawn SVG | Looked childish |
| **Not chosen:** a map on a table in 3D | The owner wants it flat |

## Fog of war

Each part of the world is in one of three states:

| State | Seen as |
|---|---|
| Unknown | On the map, blank parchment, which cannot be zoomed into. Beyond explored land seen from afar, darkness |
| Remembered | On the map, drawn as it was when last seen. Zoomed in on, bare grey land. On foot, muted and still at the edge of sight |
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
- Coming up to one opens its [scene](narrative.md) as dialogue. Some call out, and begin
  by themselves when the player is near (`hails`). Whoever is talked to stays there.

## Travel by map

On the map, clicking a settlement the player has been to, or one a road leads
to from here, offers to travel there. The party goes by road, hours pass, and
night stops them. Nothing on a journey opens a page of text; what can happen on the way
will be met in the world itself. Ships sail between harbours.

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

- **Handcrafted regions** (the owner's word, 2026-12-26): Ashfield and the land for many
  kilometres around it are made by hand, not only the village. The generator makes the
  first draft of the world, and the stretches between and beyond that carry no part of
  the main story. Where a story region lies, its own map takes over, and the edges are
  joined.
- The assistant generates and builds the first full version of such a region. Then the
  owner polishes and finishes it in a **world editor** (M3-10), in the running game. Their
  edits are saved in the repository as a layer of their own on top of what was built, so
  that improving what lies beneath never undoes them.

### Looking at what matters

When someone speaks of something, the player must be able to see it (the owner, 2026-12-26).
From the usual height the camera sees under 20 m ahead, so it turns to it. The numbers are
in `cameraRig.ts`.

- **A settlement seen for the first time** is shown as in a film: black bars, the camera low
  behind the hero with the place on the horizon, its name, and the words in the lower bar.
- **Anything else pointed out** gets a glance, only if it is not plain to see already: the
  camera leans that way while the bubble shows, with no bars.
- **Nothing is taken from the player.** They can walk on, and forward is always the way the
  camera looks. It keeps facing that way afterwards, so that nobody has to correct their
  course. Scrolling, turning the camera, or clicking ends it at once.
- Cinematic Camera in the settings turns both off.

Chosen over two other ways: a camera always lower and farther back, which would lose the view
from above that the game is built around; and a marker at the edge of the screen, which says
that there is something, not what. Places of interest (M1-17) are to use the same view.

### Showing a conversation

The owner's direction (2026-12-26): the camera comes down to the two who talk, wherever they
stand, near enough to see their faces and no nearer, and moves between them. It is in
`stage/talk/`: `conversation.ts` decides and knows nothing of the stage, `surroundings.ts` says
what stands around, `voice.ts` moves mouths, and `talkStage.ts` joins them.

- **Where it stands.** It tries places behind the hero's shoulder on both sides, around to the
  side, higher, and farther off, and takes the best. Walls, trunks, rocks, tents, and carts may
  not come between it and the face, nor touch it. People in the way, leaves, a low sun in the
  lens, and a face lit from behind count against a place. By night the nearest lamp is the light.
- **The words are left out.** The panel tells how much of the window it covers, and both heads
  stay in what is left, on wide and narrow windows.
- **When it changes.** It is on whoever speaks. When they have finished it turns to the hero, who
  chooses, if there is a good place for that; with their back to a house there often is none, and
  it stays. A view lasts at least 4 seconds. The camera never crosses the line between the two, so
  that nobody seems to change sides. It glides if the way is free, and cuts if not.
- **No good place at all** (a pit, a narrow yard): the view from above, as it was before.
- **The player comes first.** Scrolling or turning gives them the camera for the rest of the
  conversation. With Cinematic Camera off it holds one good view.
- **Walls stay whole** from down there. Only leaves and signs right before a face open up.
- **Either of the two may be anyone**, so that co-op can show a conversation to those who watch.

Chosen over views set by hand for every scene, which is how films work and what The Witcher 3
adds on top of generated ones: conversations here can occur anywhere in a land that is made from a
seed. The rules are the usual ones of film: over the shoulder, its reverse, and one side of the
line. Not chosen: asking the finished models what is in the way, which costs far more than
asking the plans they were built from. Finding a place takes about 0.5 ms, once for each view.

**Mouths** have three shapes, shut, a little open, and wide, which follow the letters of what is
said, and rest at commas and stops. Only words in quotation marks are spoken. They are part of the
head's own model and texture, so they cost no draw call. Whoever listens looks at the other's
face and nods now and then. Dogs say nothing. Behind a closed helm only gestures show.

Not known to the camera yet: bushes, signs, and things inside buildings, once there are any.

## Places of interest

The owner's direction (2026-12-26): exploring should feel like The Witcher 3, not like a
board of set encounters. The world is full of places worth a detour, there is a story to
follow, and there are companies to meet in deadly combat. The player goes either way, at
any time:

- **Build a company and go exploring.** Its people may be lost for good, or not.
- **Follow the story:** clear one's name, and find who is behind the warrant.

The story is the owner's own homebrew campaign, told by hand; the seed fills the land around
it. The owner's notes on it decide which regions and story places are made by hand.

What that asks of the world:

| | Main story and its regions | Lands between |
|---|---|---|
| Made by | Hand: Ashfield's region and every story place | The seed |
| Places | Each one of a kind | Ruins, camps, shrines, lairs, caves, wrecks, watchtowers: built from handmade pieces, laid out by the seed |
| Story | Written | A small one each, told by what is there: who lived here, what happened, who holds it now |

- **Seen before it is marked.** A place shows itself from afar: a tower, smoke, crows, a
  light at night. The map marks it once it has been seen or heard of.
- **No two alike in a row.** Neighbouring places differ in kind, holder, and reward, and a
  place that was cleared stays cleared or is taken over by somebody else.
- **A company of enemies has a home.** Bands met on the road come from a camp or lair that
  can be found.
- **After the Prologue** Ashfield's region is another place: burned fields, ruins, refugees,
  patrols, and new holders of old places. It is the same land with a **second version** of
  its layer, so that what the player knew can be recognised, and it is as full of things to
  find as before.

Beside the places made by hand (below), plain wild sites stand in the land (`core/land.ts`), and
most have nothing in them. The work is roadmap M1-17, planned with the owner first.

## The region

Everything made by hand belongs to the **template world** (`TEMPLATE_SEED` in `handwork.ts`), which
every new campaign plays in. In any other world, such as that of an old save, sites, ways, the
edge, and the layouts of other settlements are simply absent. A campaign's own `luck` seeds its
dice, so that the same land plays differently.

All of it is measured in metres `[east, north]` from the first village's square, where the main
road in is south. `npm run region` prints that land as numbers: settlements with their IDs, sites,
roads, and heights (`AT=20,890 STEP=10` for a closer look). `sites.test.ts` says what is wrong with
the data, whoever changes it.

| Data | Holds |
|---|---|
| `layouts.json` | A settlement each: `home` is `start`, or its ID in the template world. `name` replaces the generated one. Its map has its own square in the middle, and the same north |
| `sites.json` | Sites: shaped ground, lanes, yards, buildings, things, plants, cleared circles, named `spots` for people and points, and a cave |
| `region.json` | The edge, ways drawn by hand, stretches of growth, and haunts |
| `dressings.json` | Things that stand at a site only while the story says so |

**Shaping the ground.** A site's `ground` is a list of shapes, laid one after another: circles,
boxes, and bands along a line. Each levels, cuts, fills, or adds, up to a height above the site's
level, or above the sea for water, since all water lies level with the sea. A band can have a
height for every point of its line. Outside its outline a shape runs out over its `bank`. Drawn
ways lie on top, so a road goes over a hill that was raised, and wades through a creek up to half a
metre deep.

**Caves.** A cave is rooms and passages cut into the ground, with rock heaped over it, too steep to
climb. The land is a field of heights, so a cave has one storey and nobody walks over its roof.
`heightAt` is always the floor; `coverAt` is the land with the roof on; `roofAt` says how dark a
spot is.

- The stage draws the ground open, a quarter as coarse by a cave, and puts the roof on as a shape of
  its own. Once the hero is under it, it dissolves around them, and rock is cut off two metres
  above the floor. Its cut face is black. Chosen over a camera inside the cave, which would change
  how the game is played, and over hiding the whole hill, which would show everything at once.
- Every material asks one small picture of the nearest cave how dark it is where it stands. Sun
  and sky are dimmed by it; lamps burn there by day. A faint glimmer is left everywhere.

- The ground's squares are too coarse to stand upright, and made teeth of the walls. So the rooms
  also get a rock face of their own (`caveView.ts`), which follows their edge at half a metre.

**Dressings.** A site itself never changes, since the land is built once and everybody walks on it.
What the story changes (fires that burn high or low, a roof that has come down, graves) is a
dressing: a site, conditions, and things. The stage raises those whose conditions hold and removes
the others. Nothing in a dressing may block the way, and the schema refuses it: the poles of a
shelter belong to the site, and the hides on them to a dressing. Chosen over conditions on the
things of a site, which would have made the land depend on the state of the story.

**The edge.** A ring of points. Core refuses a step across it, and a journey by map to beyond it;
the hero says one of its lines, at most once in twelve minutes of the game's clock, turns, and
walks a few steps back. Whoever is outside may come back in. Its flag lifts it for good.

**Found.** `found` in the state holds the hour at which each site was heard of and first seen. A
site is seen from `seenFrom` metres, if no hill is in between. It is on the map from the start,
once heard of, or once seen, as its `marked` says. The first sight of one with `view: "film"` is
shown like that of a settlement; others get a glance.

**Cost.** Sites are found by squares of 32 metres. Where none is near, a height costs what it did
(1.4 to 1.8 microseconds); on the crest 1.8, in a cave 3.0. The fine ground of the Hollow's cave
takes 0.7 seconds to build and its roof 0.2, spread over frames as one comes near.

### Stowbridge and Kingstead

The two neighbours of Ashfield are laid out by hand from the same wood and stone, and each shows in
its plan what its people do not say. The words are in [the story](story.md).

- **Stowbridge** lived from Ashfield's grain and now sees little of it. Its square has as many bare
  stalls as full ones, the great scales are level and empty, the granary's door is nailed up, and three houses are shut.
  The town wall is whole at the north gate and falls to a line of field stones on both sides. Fields
  lie fallow or in stubble. North of the gate the **Old Bridge** (a site, on the road) stands over a
  bed with no river in it. All water lies level with the sea, so a real one was not to be had there;
  a pond is what is left of it.
- **Its gate** (`town/oldGate.ts`) is that of a town that lost its money: two stumps of towers that lean
  apart, one under a cap of shingles and one open to the sky, a sagging beam with the town's flaking
  arms, one door leaf that still hangs and one that leans on the wall. No battlements, no royal banner.
  Any wall or tower in a layout can be `worn`, from 0 to 1, and comes down by degrees.
- **Kingstead** is small, even, and far too neat: houses at equal distances with equal gardens, ricks
  in a row, and nowhere anything burnt. What is wrong has to be looked for: turf laid new and square
  where a fourth rick stood, forty pegs in the goat pen and thirty-one goats, and boards over the
  windows toward the hills, and only those.
- **The lodge** in Stowbridge can be walked into, like the elder's hall. Any dwelling of Aldermark
  can now be given an `inside`.
- **Goats** (`stage/animal/goat*.ts`) have bones, nine coats, horns, beards, and kids, and minds that let
  them graze, chew, look up at whoever comes near, lie down, and take a step or two within their rope.
  They share the way the dogs are made, but not their bodies: 31 dogs would be 31 skeletons and as many
  draws, while a herd is three instanced meshes (near, far, and ropes), its bones in a texture.
- What only these two have is drawn in `src/ui/stage/town/neighbours.ts`.
- `neighbours.test.ts` asks of both what `layout.test.ts` asks of Ashfield (the questions are in
  `plans.testing.ts`), and walks the roads between the three. The number of goats is a test too.

### The wild land

Everything between Ashfield, its neighbours, and the Rooks' Hollow (2026-12-26). It is data; the
code only knows the four means below.

**Stretches** (`core/stretches.ts`) say what grows where: pasture along the south road, dry golden
grass on the crest, and a wood that changes from a light one to a dark one in four steps as one
goes north. Each is an outline with a soft edge, laid one over another, so a place between two has
a share of both. Each growth has its own trees and spacing (`nature/habitats.ts`), grass
(`nature/grass.ts`), and ground (`groundColour.ts`).

- *Chosen* over painting the land into a picture, which cannot be read in a change or tested, and
  over new kinds of terrain in core, which would touch the map, bands, and towns of every world.
- **Gloom**, from 0 to 1, is a number of each stretch. The stage eases toward that of the spot the
  hero stands on: less sun and sky, haze between the trunks. It fades as the camera rises, and
  hardly counts by night, when the path must still be seen.
- Paths and sites keep trunks away, so the way on is always the lightest strip of ground.

**Dressings** change a site with the story: tents by the old cairn during the march, raked ashes
and one road of boots after it.

**Haunts** (`core/haunts.ts`): while the edge holds, a band met by chance is one of the place it is
met in: wolves in the wood, one or two bandits by the south road, goblins on the north fields by
night. Nowhere else, never at a site, and while the `quiet` conditions hold (the chapters in which
the story itself walks there) nothing and nobody turns up at all.

**Barred lanes** stand where a road crosses the edge, with hedge on both sides. Elsewhere marsh,
water, or thick wood lies before it.

Places to find, besides those of the story. Each is seen from a way or a hill, has one short
thing to look at, and explains nothing more:

| Site | Where | What is there |
|---|---|---|
| `south-halt` | `[3, -272]` | A wayside shrine, and the halt of the column until the march |
| `south-rise` | `[0, -231]` | The first sight of Ashfield |
| `empty-farm` | `[296, -66]` | A family that went south. Silver under a stone |
| `tithe-stone` | `[303, 152]` | A milestone where the tithe carts were counted |
| `burnt-break` | `[-152, 214]` | A windbreak, burnt black |
| `drowned-lane` | `[-212, 472]` | A lane under water, planks to an island. Bandages and silver |
| `old-watch` | `[172, 300]` | A broken tower on a hill, seen from the crest |
| `nine-stones` | `[-112, 336]` | Nine stones that count as eight |
| `hermits-garden` | `[128, 452]` | Herbs, bees, a warm kettle. A bandage and a draught |
| `turnip-barrow` | `[-86, 436]` | A burial mound with turnip lanterns, lit by night |
| `burners-clearing` | `[-52, 494]` | A charcoal stack, smoking, with nobody by it |
| `fallen-giant` | `[98, 668]` | A great tree that fell, and a den under it. Silver |
| `coin-well` | `[-128, -262]` | A well one drops a coin into |
| `quiet-landing` | `[414, -138]` | Two boats and goods without a stamp. Silver |
| `wood-edge` | `[71, 268]` | Thorns to hide in, and a hunter's brace |
| `goat-stake` | `[-48, 262]` | A stake with cut ropes, and prints that lead under the trees |

### Keeping the world large

- The far map must not give the world away. Beyond what the party has seen or
  heard of there is only blank parchment and the mapmaker's monsters.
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
