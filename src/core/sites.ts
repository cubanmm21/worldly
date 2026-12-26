/**
 * Sites: places made by hand between the settlements of the template world
 * (src/content/data/sites.json): a shrine, a mill, a camp, a cave. A site has
 * things standing on it as a settlement has, and may shape the ground under
 * it: mounds, hollows, ledges, cuttings, and rooms under rock. It is part of
 * the land (land.ts): its walls block the way and roads go around it.
 * See docs/design/open-world.md, "Sites".
 *
 * Everything of a site is written on one map, that of the region: [east,
 * north] in metres from the square of the first village, with its main road
 * in as south. Heights are measured from the site's level: the height the
 * land has by itself at the site's middle.
 *
 * Depends on: schema.ts (Zod), ids.ts, noise.ts, outlines.ts, caves.ts,
 * layout.ts, townPlan.ts; state.ts and content.ts (types).
 */
import { Cave, caveSchema, inCave, isRock, onCave, type Hollow } from './caves';
import type { GameContent } from './content';
import { idSchema, nameSchema } from './ids';
import {
  buildingSchema,
  clearedSchema,
  drawLine,
  fieldSchema,
  offMap,
  onMap,
  placeParts,
  placeYard,
  plantSchema,
  spotSchema,
  thingSchema,
  wayOnMap,
  yardSchema,
  type Frame,
} from './layout';
import { createNoise, smoothstep, type Noise } from './noise';
import {
  around,
  bandFields,
  boxFields,
  circleFields,
  mapSpotSchema,
  nearOutline,
  stray,
  valueAlong,
} from './outlines';
import { z } from './schema';
import type { GameState } from './state';
import { finished, type Spot, type TownPlan } from './townPlan';

/** What a site can be. The map shows an emblem for each. */
export const SITE_KINDS = [
  'shrine',
  'ruin',
  'farm',
  'mill',
  'camp',
  'cave',
  'landmark',
  'crossing',
  'grave',
  'workings',
  'watch',
] as const;

/** Side of a square of the index, in metres. */
const SQUARE = 32;
/** Other roads keep this far from a site, in metres. */
const CLEARANCE = 8;
/** No spot is within this many metres of the middle: a site has no square. */
const NO_SQUARE = -100;
/** A site within this part of the distance it is seen from is noticed behind one's back too. */
const CLOSE = 0.3;

const relative = z.number().min(-60).max(60);
const shapeFields = {
  do: z
    .enum(['level', 'cut', 'fill', 'add'])
    .describe(
      '"level": the ground is this high. "cut": the same, but only where the land is higher, for a hollow or a ledge. "fill": only where it is lower, for a mound or a dam. "add": this much is added to the land as it is.',
    ),
  height: z
    .union([relative, z.array(relative).min(2).max(60)])
    .describe(
      'In metres above the level of the site, or for "add" above the land. Along a line it may be a list, one for each point.',
    ),
  from: z
    .enum(['site', 'sea'])
    .optional()
    .describe(
      'What `height` is measured from: the level of the site, or the sea. All water lies level with the sea, so a creek is a cut from the "sea" to below 0; up to 0.5 metres deep it can be waded. "site" if left out.',
    ),
  bank: z
    .number()
    .min(0.2)
    .max(120)
    .describe(
      'Metres outside the outline over which it melts into the land. A bank rising more than 0.75 metres per metre of this is too steep to climb.',
    ),
  rough: z
    .number()
    .min(0)
    .max(8)
    .optional()
    .describe('How far the edge strays from the outline, in metres. 0 if left out.'),
};

/** Schema for one change to the shape of the ground. */
export const shapeSchema = z
  .union([
    z.strictObject({ ...shapeFields, ...circleFields }),
    z.strictObject({ ...shapeFields, ...boxFields }),
    z.strictObject({ ...shapeFields, ...bandFields }),
  ])
  .describe('A change to the ground: round (`radius`), with corners (`size`), or along a `line`.');
type Shape = z.infer<typeof shapeSchema>;

/** Schema for one site. */
export const siteSchema = z
  .strictObject({
    id: idSchema.describe('Unique site ID.'),
    name: nameSchema.describe('Its name on the map, such as "the Old Mill".'),
    kind: z.enum(SITE_KINDS),
    at: mapSpotSchema.describe(
      'Its middle: [east, north] of the first village, in metres. The land here gives its level.',
    ),
    faces: mapSpotSchema.describe('The way its front looks, as [east, north]. Any length.'),
    reach: z
      .number()
      .min(3)
      .max(150)
      .describe(
        'How far it reaches from its middle, in metres. Roads keep off, and nothing turns up by chance.',
      ),
    onRoad: z
      .literal(true)
      .optional()
      .describe('Roads may run through it, as at a bridge or a roadside shrine.'),
    culture: idSchema
      .optional()
      .describe('Whose way of building it has. That of the land around it if left out.'),
    ground: z.array(shapeSchema).max(60).describe('Changes to the ground, one after another.'),
    lanes: z.array(bandFields.line).max(40).describe('Trodden ways, as lines of points.'),
    yards: z.array(yardSchema).max(40).describe('Ground trodden bare.'),
    buildings: z.array(buildingSchema).max(40),
    fields: z.array(fieldSchema).max(20),
    things: z.array(thingSchema).max(200),
    spots: z
      .array(spotSchema)
      .max(60)
      .describe('Named spots, for people, points, and guards to refer to.'),
    plants: z.array(plantSchema).max(600),
    cleared: z.array(clearedSchema).max(40),
    cave: caveSchema.optional(),
    seenFrom: z
      .number()
      .min(5)
      .max(400)
      .describe('How far off someone notices it, in metres, if no hill is in the way.'),
    says: z
      .array(z.string().min(1).max(90))
      .max(4)
      .describe('What the hero may say on first seeing it: about ten words each.'),
    view: z
      .enum(['film', 'glance'])
      .optional()
      .describe('What the camera does on first seeing it. "glance" if left out.'),
    marked: z
      .enum(['start', 'heard', 'seen'])
      .describe('When the map shows it: from the start, once heard of or seen, or only once seen.'),
  })
  .describe('A place made by hand outside the settlements of the template world.');
/** A place made by hand outside the settlements. */
export type Site = z.infer<typeof siteSchema>;

/** A site in its place in the world. */
export interface PlacedSite extends Spot {
  readonly site: Site;
  /** The way its front looks, as a unit vector. */
  readonly faceX: number;
  readonly faceZ: number;
  /** The height that its own heights are measured from, in metres above the sea. */
  readonly level: number;
  readonly reach: number;
  /** What stands on it, as a settlement has it. Its lanes are streets, and each yard is an empty camp. */
  readonly plan: TownPlan;
  readonly cave: Cave | undefined;
}

/** A shape made ready to be asked quickly. */
interface Ready {
  readonly shape: Shape;
  readonly at: readonly [number, number];
  /** Beyond this distance from `at` it changes nothing. */
  readonly radius: number;
}

/** A site with what the land asks of it. */
class Ground implements PlacedSite {
  readonly site: Site;
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
  readonly level: number;
  readonly reach: number;
  readonly plan: TownPlan;
  readonly cave: Cave | undefined;
  /** How far from its middle anything of it lies or changes the ground. */
  readonly extent: number;
  readonly #shapes: readonly Ready[];
  readonly #noise: Noise;

  constructor(site: Site, frame: Frame, landAt: (x: number, z: number) => number) {
    this.site = site;
    const { x, z } = onMap(frame, site.at);
    [this.x, this.z, this.reach] = [x, z, site.reach];
    const way = wayOnMap(frame, site.faces);
    [this.faceX, this.faceZ] = [way.faceX, way.faceZ];
    this.level = landAt(x, z);
    this.#noise = createNoise(`site:${site.id}`);
    this.#shapes = site.ground.map((shape) => {
      const { at, radius } = around(shape);
      return { shape, at, radius: radius + shape.bank + 1.5 * (shape.rough ?? 0) };
    });
    this.cave = site.cave && new Cave(site.id, site.cave, this.level);
    this.plan = finished({
      x,
      z,
      radius: site.reach,
      squareRadius: NO_SQUARE,
      yards: [],
      streets: site.lanes.map((lane) => drawLine(frame, lane)),
      isFixed: true,
      camps: site.yards.map((yard) => placeYard(yard, frame)),
      ...placeParts(site, frame),
    });
    const holds = [...this.#shapes, ...(this.cave ? [this.cave] : [])].map(
      ({ at, radius }) => Math.sqrt((at[0] - site.at[0]) ** 2 + (at[1] - site.at[1]) ** 2) + radius,
    );
    this.extent = Math.max(site.reach, ...holds);
  }

  /** The height of the ground with the shapes of this site, but not its cave. */
  shaped(east: number, north: number, land: number): number {
    let height = land;
    for (const { shape, at, radius } of this.#shapes) {
      const [dx, dy] = [east - at[0], north - at[1]];
      if (dx * dx + dy * dy > radius * radius) continue;
      const wobble = stray(this.#noise, shape.rough ?? 0, east, north);
      const { away, along } = nearOutline(shape, east, north, wobble);
      if (away >= shape.bank) continue;
      const weight = smoothstep(shape.bank, 0, away);
      const own = valueAlong(shape.height, along);
      if (shape.do === 'add') {
        height += own * weight;
        continue;
      }
      const next = height + ((shape.from === 'sea' ? own : this.level + own) - height) * weight;
      if (shape.do === 'cut') height = Math.min(height, next);
      else if (shape.do === 'fill') height = Math.max(height, next);
      else height = next;
    }
    return height;
  }
}

/** Every site of a world, found by where they are. */
export class Sites {
  readonly all: readonly PlacedSite[];
  readonly #frame: Frame;
  readonly #squares = new Map<number, Ground[]>();
  /** A rectangle around all of them, so that spots far from any cost nothing. */
  #left = Infinity;
  #right = -Infinity;
  #top = Infinity;
  #bottom = -Infinity;

  /** `landAt` gives the height of the land before any site shaped it. */
  constructor(sites: readonly Site[], frame: Frame, landAt: (x: number, z: number) => number) {
    this.#frame = frame;
    const all = sites.map((site) => new Ground(site, frame, landAt));
    this.all = all;
    for (const ground of all) {
      const { x, z, extent } = ground;
      this.#left = Math.min(this.#left, x - extent);
      this.#right = Math.max(this.#right, x + extent);
      this.#top = Math.min(this.#top, z - extent);
      this.#bottom = Math.max(this.#bottom, z + extent);
      const from = [Math.floor((x - extent) / SQUARE), Math.floor((z - extent) / SQUARE)] as const;
      const to = [Math.floor((x + extent) / SQUARE), Math.floor((z + extent) / SQUARE)] as const;
      for (let sz = from[1]; sz <= to[1]; sz++) {
        for (let sx = from[0]; sx <= to[0]; sx++) {
          const key = sz * 4096 + sx;
          const here = this.#squares.get(key);
          if (here) here.push(ground);
          else this.#squares.set(key, [ground]);
        }
      }
    }
  }

  /** The sites that could change the ground at a spot. Undefined for almost every spot. */
  near(x: number, z: number): readonly PlacedSite[] | undefined {
    return this.#near(x, z);
  }

  #near(x: number, z: number): readonly Ground[] | undefined {
    if (x < this.#left || x > this.#right || z < this.#top || z > this.#bottom) return undefined;
    return this.#squares.get(Math.floor(z / SQUARE) * 4096 + Math.floor(x / SQUARE));
  }

  /** The height of the ground with everything the sites did to it, but for their caves. */
  shaped(x: number, z: number, land: number): number {
    const near = this.#near(x, z);
    if (!near) return land;
    const [east, north] = offMap(this.#frame, { x, z });
    let height = land;
    for (const ground of near) height = ground.shaped(east, north, height);
    return height;
  }

  /** The height with the caves in it too: open to the sky, or with their roofs on. */
  hollowed(x: number, z: number, land: number, hasRoof: boolean): number {
    const found = this.caveAt(x, z);
    if (!found) return land;
    return hasRoof ? onCave(found.hollow, land) : inCave(found.hollow, land);
  }

  /** The cave that a spot is in or by, and what it is like there. */
  caveAt(x: number, z: number): { placed: PlacedSite; hollow: Hollow } | undefined {
    const near = this.#near(x, z);
    if (!near) return undefined;
    for (const placed of near) {
      if (!placed.cave) continue;
      const hollow = placed.cave.near(...offMap(this.#frame, { x, z }));
      if (hollow) return { placed, hollow };
    }
    return undefined;
  }

  /** The site that a spot is in, if any: the one whose middle is nearest. */
  at(x: number, z: number): PlacedSite | undefined {
    let found: PlacedSite | undefined;
    let best = Infinity;
    for (const placed of this.#near(x, z) ?? []) {
      const away = (placed.x - x) ** 2 + (placed.z - z) ** 2;
      if (away < placed.reach ** 2 && away < best) [found, best] = [placed, away];
    }
    return found;
  }

  /** Whether a wall, a solid thing, or the rock of a cave is in the way. */
  blocks(x: number, z: number): boolean {
    const near = this.#near(x, z);
    if (!near) return false;
    if (near.some((g) => g.plan.blocks(x, z))) return true;
    const cave = this.caveAt(x, z);
    return cave !== undefined && isRock(cave.hollow);
  }

  /** Whether roads go around a spot. */
  covers(x: number, z: number): boolean {
    return this.all.some(
      (s) => !s.site.onRoad && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.reach + CLEARANCE) ** 2,
    );
  }
}

/** The ID of the remark made of one of a site's lines. */
export const siteLineId = (siteId: string, line: number): string => `site-${siteId}-${line + 1}`;

/** Whether the map shows a site. */
export function isOnMap(state: Pick<GameState, 'found'>, site: Site): boolean {
  const found = state.found[site.id];
  if (site.marked === 'start' || found?.seen !== undefined) return true;
  return site.marked === 'heard' && found?.heard !== undefined;
}

/** Remembers that the hero has heard of a site, so that the map may show it. */
export function hearOf(state: GameState, content: GameContent, siteId: string): void {
  if (!Object.hasOwn(content.sites, siteId)) throw new Error(`There is no site "${siteId}".`);
  const found = state.found[siteId];
  if (found?.heard === undefined) state.found[siteId] = { ...found, heard: state.hour };
}

/** Whether a site is near enough to be noticed by someone who looks a way. */
export function isNoticeable(placed: PlacedSite, from: Spot, facing: Spot): boolean {
  const [dx, dz] = [placed.x - from.x, placed.z - from.z];
  const away = Math.sqrt(dx * dx + dz * dz);
  if (away > placed.site.seenFrom) return false;
  return away < placed.site.seenFrom * CLOSE || dx * facing.x + dz * facing.z >= 0.35 * away;
}

/** Schema for what the hero knows of the sites. */
export const foundSchema = z
  .record(
    idSchema,
    z.strictObject({
      seen: z.int().min(0).optional().describe('The hour it was first seen.'),
      heard: z.int().min(0).optional().describe('The hour someone first told of it.'),
    }),
  )
  .describe('Sites the player has seen or heard of.');
