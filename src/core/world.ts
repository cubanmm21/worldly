/**
 * The world: continents, countries, regions, settlements, and the roads
 * between them. This file holds its shape and simple lookups; worldgen.ts
 * makes it. See docs/design/world.md.
 *
 * The world is generated once when a game starts and saved with it. It holds
 * only geography, which never changes; what changes in a place over time is
 * kept elsewhere in the game state.
 *
 * Depends on: schema.ts (Zod), ids.ts, culture.ts (terrains).
 */
import { terrainSchema, type Terrain } from './culture';
import { idSchema, nameSchema } from './ids';
import { z } from './schema';

/** The world map's size. Positions run from (0, 0) at the top left. */
export const MAP_WIDTH = 1000;
/** See `MAP_WIDTH`. */
export const MAP_HEIGHT = 640;

const coordinate = z.number().min(-50).max(1050);
const pointSchema = z.strictObject({ x: coordinate, y: coordinate });

const continentSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  coast: z.array(pointSchema).min(3).max(200).describe('Corners of the coastline, in order.'),
});

const countrySchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  cultureId: idSchema,
  continentId: idSchema,
  capitalId: idSchema.describe('The settlement the country is ruled from.'),
  ruler: nameSchema.describe('Title and name of the ruler, e.g. "King Osric Vane".'),
  site: pointSchema.describe('Land on the continent belongs to the country with the nearest site.'),
});

const regionSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  countryId: idSchema,
  terrain: terrainSchema,
  site: pointSchema.describe('Land in the country belongs to the region with the nearest site.'),
});

/** The sizes of settlement, smallest first. */
export const SETTLEMENT_KINDS = ['village', 'town', 'city'] as const;

const settlementSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  kind: z.enum(SETTLEMENT_KINDS),
  regionId: idSchema,
  port: z.boolean().describe('True if ships sail from here.'),
  x: coordinate,
  y: coordinate,
});

const roadSchema = z.strictObject({
  from: idSchema,
  to: idSchema,
  kind: z.enum(['road', 'track', 'sea']),
  hours: z.int().min(1).max(200).describe('Hours it takes on foot, or by ship.'),
});

/** Schema for the generated world, as stored in a save. */
export const worldSchema = z
  .strictObject({
    continents: z.array(continentSchema).max(10),
    countries: z.array(countrySchema).max(50),
    regions: z.array(regionSchema).max(300),
    settlements: z.array(settlementSchema).max(2000),
    roads: z.array(roadSchema).max(10000).describe('Each can be travelled both ways.'),
    realmId: idSchema.describe('The country that will fall into rebellion.'),
    startId: idSchema.describe('The settlement nearest to where the story begins.'),
  })
  .describe('The geography of the world. Never changes during a game.');

/** The geography of the world. */
export type World = z.infer<typeof worldSchema>;
/** A landmass. */
export type Continent = World['continents'][number];
/** A country, home to one culture. */
export type Country = World['countries'][number];
/** Part of a country, with one kind of land. */
export type Region = World['regions'][number];
/** A village, town, or city. */
export type Settlement = World['settlements'][number];
/** The size of a settlement. */
export type SettlementKind = Settlement['kind'];
/** A link between two settlements. */
export type Road = World['roads'][number];

/** Schema for the words that describe one kind of settlement. */
export const placeTextSchema = z
  .strictObject({
    id: idSchema.describe('The size and the land, joined by "-", e.g. "village-marsh".'),
    kind: z.enum(SETTLEMENT_KINDS),
    terrain: terrainSchema,
    text: z.string().min(1).max(500).describe('What the player sees, in the present tense.'),
  })
  .describe('How a settlement of one size, in one kind of land, looks.');
/** How a settlement of one size, in one kind of land, looks. */
export type PlaceText = z.infer<typeof placeTextSchema>;

/** Finds an item by ID. Throws if it is missing, which means damaged data. */
function byId<T extends { id: string }>(items: readonly T[], id: string, what: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown ${what} "${id}".`);
  return found;
}

/** The settlement with this ID. */
export function settlementById(world: World, id: string): Settlement {
  return byId(world.settlements, id, 'settlement');
}

/** The region a settlement is in. */
export function regionOf(world: World, settlement: Settlement): Region {
  return byId(world.regions, settlement.regionId, 'region');
}

/** The country a settlement is in. */
export function countryOf(world: World, settlement: Settlement): Country {
  return byId(world.countries, regionOf(world, settlement).countryId, 'country');
}

/** The Realm: the country that will fall into rebellion. */
export function realm(world: World): Country {
  return byId(world.countries, world.realmId, 'country');
}

/** One way out of a settlement. */
export interface Exit {
  /** Where it leads. */
  readonly to: Settlement;
  readonly road: Road;
}

/** Every way out of a settlement, quickest first. */
export function exitsFrom(world: World, settlementId: string): Exit[] {
  return world.roads
    .filter((road) => road.from === settlementId || road.to === settlementId)
    .map((road) => ({
      to: settlementById(world, road.from === settlementId ? road.to : road.from),
      road,
    }))
    .sort((a, b) => a.road.hours - b.road.hours || a.to.id.localeCompare(b.to.id, 'en'));
}

/** How much longer the same distance takes in each kind of land. */
export const TERRAIN_PACE: Readonly<Record<Terrain, number>> = {
  plains: 1,
  steppe: 1,
  forest: 1.2,
  hills: 1.25,
  marsh: 1.45,
  mountains: 1.6,
};
