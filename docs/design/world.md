# World, travel, and time

Systems 2 and 3 in the [design overview](overview.md#systems).

## What is generated

Everything is generated **up front** from the seed when a game starts, in
well under a second, and stored in the save. Storing it means a game update
that changes the generator never changes a world already being played.

| Part | How many | Notes |
|---|---|---|
| Continents | 2 | A coastline polygon each |
| Countries | 6 | One per culture (see [characters](characters.md)) |
| Regions | 3 or 4 per country | Each has a terrain: plains, forest, hills, mountains, marsh, or steppe |
| Settlements | About 90 | Each region has one city or town, and villages around it |
| Roads | Enough that every place can be reached | Roads between towns, tracks to villages, sea routes between ports |

One country is **the Realm**: the nation that will fall into rebellion (M7).
Every game begins there, whatever homeland the player chose. The Realm is
always on the larger continent, and any culture may be the Realm.

### Generation steps

1. Two rough, rounded coastlines.
2. Country sites spread inside the coasts; land belongs to the nearest site.
3. Region sites spread inside each country, each with a terrain.
4. Settlements spread inside each region, the first being its town or city.
   The city nearest the middle of a country is its capital.
5. Roads: two places are joined when no third place lies in the circle
   between them (a Gabriel graph, which always connects everything), with
   some of the longer links removed where that isolates nobody.
6. Sea routes join ports on different continents.

**Determinism.** The same seed must give the same world on every machine.
Browsers may round `Math.sin`, `Math.pow`, and similar functions differently,
so core uses only `+ − × ÷` and `Math.sqrt`, which are exact everywhere. ESLint
enforces this.

## Time

- The clock counts **hours**. The game starts at dusk, 17:00 on day 1.
- A year has four seasons of 30 days. The game starts in spring.
- Night is 21:00 to 05:00.
- Choices in a scene take no time unless they say so. Exploring takes 2 hours.

## Travel

- Travel goes along roads, from one settlement to a neighbour. Neighbours are
  typically 4 to 12 hours apart on foot; terrain and tracks slow the pace.
- A journey moves in stretches of up to 4 hours. After each stretch something
  may happen: the chance depends on the danger of the area.
- At nightfall the journey pauses. The player can camp or press on.
- The player can turn back at any time.
- Sea routes go between ports and cost a fare.

## Exploration: one seamless map

> **Being redesigned.** The owner wants a 3D diorama world in the spirit of
> Octopath Traveler, with fog of war, walked with WASD; clicking an object
> walks the character over to it and interacts. The ink map described here is
> the first step. The full design is task M1-05.

There is **one gigantic map**. Zoomed all the way in, it shows the streets of
the place the party is in and the wilds around it. Scrolling out, the streets
shrink into a settlement, the settlement into its region, the region into its
country, until the whole world is in view. There are no separate screens and
no switch between a local map and a world map: one set of coordinates holds
everything, and detail fades in and out with distance.

| Zoom | What can be made out |
|---|---|
| Closest | **Sites**: streets, the tavern, the market, and the ruins, caves, and shrines out in the wilds, with the paths between them |
| Near | Settlements by name, roads and tracks, the lie of the land |
| Far | Regions, towns and cities, harbours and sea routes |
| Farthest | Coasts, countries, capitals |

The player scrolls or pinches to zoom, drags to move, and can click a place to
go there. Buttons and keys do the same, and one returns to the party. Lines
and lettering keep a readable size at every zoom.

### Exploring both near and far

| | **Across the world** | **Close by** |
|---|---|---|
| Moving between | Settlements, by road and sea | Sites, in and around a settlement |
| A step takes | Hours to days | Nothing inside the walls; 1 to 3 hours in the wilds |
| What is hidden | Places and roads you have not been near | Sites in the wilds, and a few in the back streets |
| How it is found | Travelling, and hearing of it | Searching, and hearing of it |

The map starts nearly empty and fills with what the player has seen. Cities are
known by name; everything else is blank until they go there or hear of it.
Places explored before stay on the map in full detail, so scrolling back over
them is a record of the journey.

### Sites

Every settlement has 7 to 17 sites, generated from the seed on the first visit,
at real positions on the world map, and kept in the save.

- **Inside** are the places that do something: the square, the market, the
  tavern, the healer, the shrine, the training yard. Each later system gives
  its services a site to live at, so a shop is somewhere you go, not a menu.
- **The wilds** beyond the gate hold ruins, caves, standing stones, old
  battlefields, hermitages, whatever fits the land. Most are hidden at first,
  and one may lead to another farther out.

| Action | Time | What happens |
|---|---|---|
| Go to a site | 0 inside, 1 to 3 hours outside | Reaching a wild site for the first time gives experience |
| Look around | 2 hours | Draws a scene that fits the site |
| Search | 2 hours | A Survival test to find something hidden next to here. Each failure makes the next search easier |

Site types are data (`src/content/data/sites.json`). Adding a kind of place
needs no code. Scenes can ask for one with the `site` condition.
