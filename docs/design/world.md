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

- The clock counts **hours**. Day 1 starts at 08:00.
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

## Places

Arriving somewhere shows the settlement: a short description made from its
size, terrain, culture, and state, and what can be done there. What a place
offers depends on its size: villages have little, cities have everything.
**Look around** spends 2 hours and draws a scene that fits the place.
