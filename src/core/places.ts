/**
 * Naming places in data: "beside the inn of Ashfield", "the spot by the pool in
 * the old quarry". People, points, guards, quests, and effects all say where
 * something is with the same few words (`placeSchema`), and `findPlace` turns
 * them into a spot in the world.
 *
 * A world that does not have the settlement or site is no error: whoever belongs
 * there is simply not in it.
 *
 * Depends on: schema.ts (Zod), ids.ts, land.ts, layout.ts, townPlan.ts, sites.ts
 * (through the land);
 * content.ts and state.ts (types).
 */
import type { GameContent } from './content';
import { idSchema } from './ids';
import { landOf, type Land } from './land';
import { atSchema, facesSchema, onMap, type Frame, type Layout } from './layout';
import { z } from './schema';
import type { GameState } from './state';
import { doorOf, FIXTURE_KINDS, type Building, type Fixture, type NamedSpot } from './townPlan';

/** What a settlement or site can become as the story goes on. */
export const PLACE_STATES = ['whole', 'burning', 'burnt'] as const;
/** What a settlement or site can become. */
export type PlaceState = (typeof PLACE_STATES)[number];

/** How a settlement (by the ID of its layout) or a site is now. */
export function placeState(state: Pick<GameState, 'places'>, id: string): PlaceState {
  return (Object.hasOwn(state.places, id) ? state.places[id] : undefined) ?? 'whole';
}

/** A spot where someone can stand, and the way they face there, as a unit vector. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
}

/** Everything in a settlement or site that a place can be named by. */
export interface Grounds extends Frame {
  /** How far it reaches from its middle, in metres. */
  readonly radius: number;
  readonly buildings: readonly Building[];
  readonly fixtures: readonly Fixture[];
  readonly spots: readonly NamedSpot[];
}

/** The fields that name a place. */
export const placeFields = {
  settlement: idSchema
    .optional()
    .describe('The settlement it is in, by the ID of its layout, e.g. "ashfield".'),
  site: idSchema.optional().describe('Or the site it is in, by its ID.'),
  spot: idSchema
    .optional()
    .describe('A named spot of the settlement, of one of its camps, or of the site.'),
  building: idSchema
    .optional()
    .describe('Beside the door of a building: its ID, or its use, such as "inn".'),
  thing: z
    .enum(FIXTURE_KINDS)
    .optional()
    .describe('In front of the first thing of this kind, such as "well".'),
  aside: z
    .number()
    .min(-8)
    .max(8)
    .optional()
    .describe('For a building or thing: how far to the side of its front, in metres.'),
  at: atSchema
    .optional()
    .describe(
      'A spot by measure: [east, north] in metres from the middle of the settlement or site.',
    ),
  faces: facesSchema.optional().describe('For "at": the way they look there, as [east, north].'),
};

type PlaceFields = z.infer<z.ZodObject<typeof placeFields>>;

const given = (values: readonly unknown[]): number => values.filter((v) => v !== undefined).length;

/** What is wrong with how a place is named, or undefined. `middle` allows a whole settlement or site. */
export function placeProblem(place: PlaceFields, middle = false): string | undefined {
  const { settlement, site, spot, building, thing, at, aside, faces } = place;
  if (given([settlement, site]) !== 1) return 'Name either a "settlement" or a "site".';
  const ways = given([spot, building, thing, at]);
  if (ways > 1 || (ways === 0 && !middle)) {
    return 'Say where in it with one of "spot", "building", "thing", or "at".';
  }
  if (aside !== undefined && building === undefined && thing === undefined) {
    return '"aside" only goes with "building" or "thing".';
  }
  if (faces !== undefined && at === undefined) return '"faces" only goes with "at".';
  return undefined;
}

/** Adds the rules of `placeProblem` to a schema with the fields of a place. */
export function placed<T extends z.ZodType<PlaceFields>>(schema: T, middle = false): T {
  return schema.superRefine((place, context) => {
    const message = placeProblem(place, middle);
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  });
}

/** Schema for a spot to stand on. */
export const placeSchema = placed(z.strictObject(placeFields)).describe(
  'A place: a settlement or site, and where in it.',
);
/** Schema for a place that can also be a whole settlement or site. */
export const areaSchema = placed(z.strictObject(placeFields), true).describe(
  'A place, or a whole settlement or site if nothing more is said.',
);
/** A place as data names it. */
export type Place = z.infer<typeof placeSchema>;

/** Steps outward from a front, and around a spot, until someone can stand there, in metres. */
const STEP = 0.5;
const FARTHEST = 6;
/** How far in front of a thing people stand, in metres. */
const BEFORE_THING = 1.9;
/** The eight ways around a spot. */
const AROUND = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [0.7, 0.7],
  [0.7, -0.7],
  [-0.7, 0.7],
  [-0.7, -0.7],
] as const;

/** The ID in the world of the settlement that a layout is for. */
export function settlementOf(
  state: Pick<GameState, 'world'>,
  content: Pick<GameContent, 'layouts'>,
  layoutId: string,
): string | undefined {
  const layout = Object.hasOwn(content.layouts, layoutId) ? content.layouts[layoutId] : undefined;
  if (!layout) return undefined;
  const home: string = layout.home;
  const id = home === 'start' ? state.world.startId : home;
  return state.world.settlements.some((s) => s.id === id) ? id : undefined;
}

/** What was worked out for each land. Nothing about places changes while a land is used. */
const grounds = new WeakMap<Land, Map<string, Grounds>>();
const spots = new WeakMap<Land, WeakMap<object, { readonly spot: Spot | undefined }>>();

/** The settlement or site that a place is in. */
export function groundsOf(
  state: Pick<GameState, 'seed' | 'world'>,
  content: Pick<GameContent, 'layouts'>,
  { settlement, site }: Pick<Place, 'settlement' | 'site'>,
): Grounds | undefined {
  const land = landOf(state);
  const known = grounds.get(land) ?? new Map<string, Grounds>();
  grounds.set(land, known);
  const key = settlement === undefined ? `site:${site ?? ''}` : `settlement:${settlement}`;
  if (!known.has(key)) {
    const found =
      settlement === undefined
        ? siteGrounds(land, site ?? '')
        : settlementGrounds(state, content, settlement);
    if (!found) return undefined;
    known.set(key, found);
  }
  return known.get(key);
}

/** A site as it lies in a land. Its map has the same north as that of the first village. */
function siteGrounds(land: Land, siteId: string): Grounds | undefined {
  const placed = land.sites.all.find((s) => s.site.id === siteId);
  if (!placed) return undefined;
  const { x, z, reach, plan } = placed;
  const { northX, northZ } = land.home;
  const { buildings, fixtures, spots } = plan;
  return { x, z, northX, northZ, radius: reach, buildings, fixtures, spots };
}

function settlementGrounds(
  state: Pick<GameState, 'seed' | 'world'>,
  content: Pick<GameContent, 'layouts'>,
  layoutId: string,
): Grounds | undefined {
  const id = settlementOf(state, content, layoutId);
  const layout = content.layouts[layoutId];
  if (id === undefined || !layout) return undefined;
  const plan = landOf(state).planOf(id);
  return {
    ...frameOf(layout, plan),
    radius: plan.radius,
    buildings: plan.buildings,
    fixtures: [...plan.fixtures, ...plan.camps.flatMap((c) => c.fixtures)],
    spots: [...plan.spots, ...plan.camps.flatMap((c) => c.spots)],
  };
}

/**
 * How the map of a layout lies in the world, read off a building away from its
 * middle: where the layout puts it, and where it came to stand.
 */
function frameOf(
  layout: Layout,
  plan: { readonly x: number; readonly z: number; readonly buildings: readonly Building[] },
): Frame {
  const { x, z } = plan;
  for (const { id, at } of layout.buildings) {
    const built = plan.buildings.find((b) => b.id === id);
    const [east, north] = at;
    const far = east * east + north * north;
    if (!built || far < 25) continue;
    const [dx, dz] = [built.x - x, built.z - z];
    return {
      x,
      z,
      northX: (north * dx + east * dz) / far,
      northZ: (north * dz - east * dx) / far,
    };
  }
  return { x, z, northX: 0, northZ: -1 };
}

/** The spot in the world that a place names, or undefined if this world does not have it. */
export function findPlace(
  state: Pick<GameState, 'seed' | 'world'>,
  content: Pick<GameContent, 'layouts'>,
  place: Place,
): Spot | undefined {
  const land = landOf(state);
  const known = spots.get(land) ?? new WeakMap<object, { readonly spot: Spot | undefined }>();
  spots.set(land, known);
  let found = known.get(place);
  if (!found) {
    const on = groundsOf(state, content, place);
    found = { spot: on && spotOn(land, on, place) };
    known.set(place, found);
  }
  return found.spot;
}

function spotOn(land: Land, on: Grounds, place: Place): Spot | undefined {
  const { spot, building, thing, at, faces, aside = 0 } = place;
  if (spot !== undefined) {
    const named = on.spots.find((s) => s.id === spot);
    return named && nearby(land, named);
  }
  if (building !== undefined) {
    const found =
      on.buildings.find((b) => b.id === building) ?? on.buildings.find((b) => b.use === building);
    return found && beside(land, found, aside);
  }
  if (thing !== undefined) {
    const found = on.fixtures.find((f) => f.kind === thing);
    return found && beside(land, found, aside);
  }
  return nearby(land, measured(on, at, faces));
}

/**
 * The very spot that a place names by measure, whether or not anybody could walk
 * there: on a log, in a bed, on a floor in a tree. For those who are only to be seen.
 */
export function findExactly(
  state: Pick<GameState, 'seed' | 'world'>,
  content: Pick<GameContent, 'layouts'>,
  place: Place,
): Spot | undefined {
  if (place.at === undefined) return findPlace(state, content, place);
  const on = groundsOf(state, content, place);
  return on && measured(on, place.at, place.faces);
}

/** A spot by measure, and the way one looks there. */
function measured(on: Grounds, at: Place['at'], faces: Place['faces']): Spot {
  const { x, z } = at ? onMap(on, at) : on;
  // Without a word about it, one looks toward the middle, and from the middle to the south.
  const ahead = faces ? onMap(on, faces) : { x: 2 * on.x - x, z: 2 * on.z - z };
  const [dx, dz] = faces ? [ahead.x - on.x, ahead.z - on.z] : [ahead.x - x, ahead.z - z];
  const long = Math.sqrt(dx * dx + dz * dz);
  const way =
    long < 0.01 ? { faceX: -on.northX, faceZ: -on.northZ } : { faceX: dx / long, faceZ: dz / long };
  return { x, z, ...way };
}

/** A spot itself if someone can stand there, or else the nearest where they can. */
function nearby(land: Land, { x, z, faceX, faceZ }: Spot): Spot {
  if (land.canStand(x, z)) return { x, z, faceX, faceZ };
  for (let far = STEP; far <= FARTHEST; far += STEP) {
    for (const [dx, dz] of AROUND) {
      const [atX, atZ] = [x + dx * far, z + dz * far];
      if (land.canStand(atX, atZ)) return { x: atX, z: atZ, faceX, faceZ };
    }
  }
  return { x, z, faceX, faceZ };
}

/** The spot before the door of a building or the front of a thing, some way to the side of it. */
export function beside(land: Land, thing: Building | Fixture, aside: number): Spot {
  const { faceX, faceZ } = thing;
  const front =
    'depth' in thing
      ? doorOf(thing)
      : { x: thing.x + faceX * BEFORE_THING, z: thing.z + faceZ * BEFORE_THING };
  // Step farther from the wall until nothing is in the way.
  for (let out = STEP; out < FARTHEST; out += STEP) {
    for (const side of [aside, aside * 0.5, 0, -aside]) {
      const x = front.x + faceX * out - faceZ * side;
      const z = front.z + faceZ * out + faceX * side;
      if (land.canStand(x, z)) return { x, z, faceX, faceZ };
    }
  }
  return { ...front, faceX, faceZ };
}

/** Whether the party is at a place: within some metres of it, or anywhere in a whole one. */
export function isAt(
  state: GameState,
  content: GameContent,
  place: Place,
  within: number | undefined,
): boolean {
  const spot = findPlace(state, content, place);
  if (!spot) return false;
  const whole = given([place.spot, place.building, place.thing, place.at]) === 0;
  const far = within ?? (whole ? (groundsOf(state, content, place)?.radius ?? 0) : NEAR);
  const { x, z } = state.position;
  return (spot.x - x) ** 2 + (spot.z - z) ** 2 <= far * far;
}

/** How near a spot counts as being there, unless the data says otherwise, in metres. */
const NEAR = 10;
