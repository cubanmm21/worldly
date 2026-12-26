/**
 * Fixed layouts: settlements that are the same in every world, described as
 * data (src/content/data/layouts.json) instead of being laid out by chance.
 * The first is Ashfield, with the army's camps around it. See
 * docs/design/ashfield.md, "How it is described and built".
 *
 * A layout is written as a map with north up: `[east, north]` in metres from
 * the middle of the square. South is the side of the main road in, and the
 * whole of it is turned so that this road leaves toward the town it comes from.
 * This file holds the shape of that data and turns it into places in the
 * world; townPlan.ts makes a plan of them like that of any other settlement.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts, rng.ts, townPlan.ts,
 * interior.ts; roadPaths.ts (types).
 */
import { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import { PARTITION, type Inside } from './interior';
import { seedRng } from './rng';
import type { RoadPath } from './roadPaths';
import { z } from './schema';
import {
  BUILDING_USES,
  FIELD_CROPS,
  FIXTURE_KINDS,
  type Box,
  type Building,
  type Camp,
  type Field,
  type FixedPlan,
  type Fixture,
  type NamedSpot,
  type Spot,
} from './townPlan';

/** Metres between the points that streets and lanes are cut into. */
const STREET_STEP = 3;

const metres = z.number().min(-800).max(800);
/** A place on a map: [right, forward], in metres. */
export const atSchema = z.tuple([metres, metres]);
/** A way on a map: [right, forward]. */
export const facesSchema = z.tuple([metres, metres]);
const lineSchema = z.array(atSchema).min(2).max(20);
const sizeSchema = z.tuple([z.number().min(1).max(120), z.number().min(1).max(120)]);

/** Chooses among the small differences between things of a kind. */
export const varietySchema = z
  .int()
  .min(0)
  .max(999)
  .describe('Which of its looks it has. Worked out from its name or place if left out.');

const place = {
  at: atSchema.describe('Its middle: [right, forward] on the map it belongs to, in metres.'),
  faces: facesSchema.describe('The way its front looks, as [right, forward]. Any length.'),
};

const thingSchema = z
  .strictObject({
    kind: z.enum(FIXTURE_KINDS).describe('What it is.'),
    ...place,
    count: z.int().min(2).max(60).optional().describe('How many stand in a row. One if left out.'),
    step: atSchema.optional().describe('From one in the row to the next. Needed with `count`.'),
    variety: varietySchema.optional(),
  })
  .refine((t) => (t.count === undefined) === (t.step === undefined), {
    message: '`count` and `step` go together.',
  })
  .describe('A small thing, or a row of them.');

const spotSchema = z
  .strictObject({
    id: idSchema.describe('Unique in the whole layout.'),
    ...place,
    note: z.string().min(1).max(200).describe('Who or what it is meant for. Never shown.'),
  })
  .describe('A free spot kept for someone who stands there.');

/** Schema for what is within a building one can walk into. */
const insideSchema = z
  .strictObject({
    door: z
      .number()
      .min(1.4)
      .max(4)
      .describe('How wide the way in is, in the middle of its front.'),
    walls: z
      .array(z.tuple([atSchema, atSchema]))
      .describe('Walls between rooms, from one end to the other. A gap between two is a doorway.'),
    rooms: z.array(
      z.strictObject({
        id: idSchema.describe('Unique in the building.'),
        at: atSchema,
        size: sizeSchema.describe('Width and depth, in metres.'),
      }),
    ),
    things: z.array(thingSchema),
    spots: z.array(spotSchema),
  })
  .describe('Its rooms. Everything is measured from its own middle, with its front as north.');

const yardSchema = z.strictObject({
  ...place,
  size: sizeSchema.describe('Width and depth.'),
});

const campSchema = z
  .strictObject({
    id: idSchema.describe('Unique in the layout.'),
    ...place,
    size: sizeSchema.describe('Width across its front, and depth, in metres.'),
    lanes: z.array(lineSchema).describe('Trodden ways, as lines of points.'),
    yards: z
      .array(yardSchema)
      .describe('Ground trodden bare: drill grounds, and the ground before large tents.'),
    things: z.array(thingSchema),
    spots: z.array(spotSchema),
  })
  .describe('A camp. Everything in it is measured from its own middle, with its front as north.');

/** Something growing, or a rock, put in its place by hand. */
export const plantSchema = z
  .strictObject({
    species: idSchema.describe('A species of `SPECIES` in src/ui/stage/nature/species.ts.'),
    at: atSchema,
    turn: z
      .number()
      .min(0)
      .max(360)
      .describe('How far it is turned from north, clockwise, in degrees.'),
    size: z.number().min(0.3).max(3).describe('1 is the usual size of its kind.'),
    variety: varietySchema.optional(),
  })
  .describe('A tree, bush, or rock put in its place by hand.');

/** Ground where nothing taller than grass grows by itself. */
export const clearedSchema = z
  .strictObject({ at: atSchema, radius: z.number().min(0.5).max(200) })
  .describe('A circle of ground where nothing taller than grass grows by itself.');

/** Schema for one fixed layout. */
export const layoutSchema = z
  .strictObject({
    id: idSchema.describe('Unique layout ID.'),
    name: nameSchema.describe('Name of the settlement, shown to the player.'),
    home: z.enum(['start']).describe('Which settlement: "start" is the first village.'),
    radius: z.number().min(30).max(150).describe('How far its houses reach from the middle.'),
    reach: z
      .number()
      .min(30)
      .max(220)
      .describe(
        'How far its levelled ground reaches, with all camps but the hidden one. Fields and things may lie farther out; there they are left out where the land does not suit them.',
      ),
    squareRadius: z.number().min(5).max(30).describe('Radius of the open square in the middle.'),
    culture: idSchema
      .optional()
      .describe('Whose houses stand here in every world. Those of the country if left out.'),
    lanes: z
      .array(lineSchema)
      .optional()
      .describe('Lanes between houses and out to the fields, besides the ways out.'),
    yards: z.array(yardSchema).optional().describe('Ground trodden bare, besides that of camps.'),
    streets: z
      .array(
        z.strictObject({
          id: z.enum(['south', 'north', 'east', 'west']),
          points: lineSchema.describe('From the middle outward.'),
          onward: lineSchema.describe('Where a road that leaves by it goes on, past the camps.'),
        }),
      )
      .length(4)
      .describe('The four ways out. The main road in uses "south"; others the nearest one.'),
    buildings: z
      .array(
        z.strictObject({
          id: idSchema.describe('Unique in the layout.'),
          use: z.enum(BUILDING_USES),
          ...place,
          size: sizeSchema.describe('Width along its front, and depth, in metres.'),
          floors: z.int().min(1).max(3),
          variety: varietySchema.optional(),
          bare: z
            .boolean()
            .optional()
            .describe('Whether nothing is left lying beside it by chance.'),
          chalk: z
            .int()
            .min(1)
            .max(99)
            .optional()
            .describe('The number chalked on its door, once somebody has been round with chalk.'),
          inside: insideSchema.optional(),
        }),
      )
      .min(1)
      .describe('The first with the use "house" is the home of the friends who share one.'),
    fields: z.array(
      z.strictObject({
        ...place,
        size: sizeSchema.describe('Width and depth, in metres.'),
        scorched: z
          .array(z.tuple([metres, metres, z.number().min(1).max(12)]))
          .optional()
          .describe('Burnt patches: [right, forward, radius] from the middle of the field.'),
        crop: z
          .enum(FIELD_CROPS)
          .optional()
          .describe('What stands on it. Left to chance if left out.'),
        open: z.boolean().optional().describe('Whether it has no fence of its own.'),
        variety: varietySchema.optional(),
      }),
    ),
    things: z.array(thingSchema),
    spots: z.array(spotSchema),
    camps: z.array(campSchema),
    plants: z.array(plantSchema).optional(),
    cleared: z.array(clearedSchema).optional(),
    checkpoint: z
      .strictObject({
        along: z
          .number()
          .min(20)
          .max(400)
          .describe('How far along the road in it stands, in metres from the middle.'),
        camp: campSchema.omit({ at: true, faces: true }).describe('Its front is the village.'),
      })
      .describe('Where everyone on the main road in is stopped.'),
    hidden: z
      .strictObject({
        distance: z
          .tuple([z.number().min(200).max(1500), z.number().min(200).max(1500)])
          .describe('The nearest and farthest it may lie from the square, in metres.'),
        at: atSchema
          .optional()
          .describe('Where it lies in every world that has a hidden spot there. Tried first.'),
        camp: campSchema.omit({ at: true, faces: true }),
      })
      .describe('A camp away from every road. Where it lies differs from world to world.'),
  })
  .describe('A settlement that is laid out the same in every world.');
/** A settlement that is laid out the same in every world. */
export type Layout = z.infer<typeof layoutSchema>;

/** A map laid on the world: where its middle is, and which way its north points. */
export interface Frame extends Spot {
  /** A unit vector. */
  readonly northX: number;
  readonly northZ: number;
}

type At = readonly [number, number];

/** The place on a map of a spot in the world: the way back from `onMap`. */
export function offMap(frame: Frame, { x, z }: Spot): [east: number, north: number] {
  const [dx, dz] = [x - frame.x, z - frame.z];
  return [-dx * frame.northZ + dz * frame.northX, dx * frame.northX + dz * frame.northZ];
}

/**
 * Which look something has if nobody chose one. It hangs on its own name or
 * place alone, so changing one thing never changes how another looks.
 */
export function varietyOf(layoutId: string, name: string): number {
  return new Dice(seedRng(`layout:${layoutId}:${name}`)).int(0, 999);
}

/** The name of a thing that has no ID, from where the layout puts it. */
export const nameAt = (kind: string, [east, north]: At): string =>
  `${kind}@${east.toFixed(2)},${north.toFixed(2)}`;

/** A vector of length 1. */
function unit(x: number, z: number): Spot {
  const length = Math.sqrt(x * x + z * z) || 1;
  return { x: x / length, z: z / length };
}

/** A frame whose south points toward a spot. */
export function frameToward(middle: Spot, toward: Spot): Frame {
  const south = unit(toward.x - middle.x, toward.z - middle.z);
  return { x: middle.x, z: middle.z, northX: -south.x, northZ: -south.z };
}

/** Where a point of a map lies in the world. */
export function onMap(frame: Frame, [east, north]: At): Spot {
  return {
    x: frame.x - frame.northZ * east + frame.northX * north,
    z: frame.z + frame.northX * east + frame.northZ * north,
  };
}

/** A way on a map as a unit vector in the world. */
function facing(frame: Frame, [east, north]: At): { faceX: number; faceZ: number } {
  const way = unit(
    -frame.northZ * east + frame.northX * north,
    frame.northX * east + frame.northZ * north,
  );
  return { faceX: way.x, faceZ: way.z };
}

/** A line of a map in the world, with points close together. */
function drawLine(frame: Frame, line: readonly At[]): Spot[] {
  const corners = line.map((at) => onMap(frame, at));
  return corners.flatMap((a, i) => {
    const b = corners[i + 1];
    if (!b) return [a];
    const steps = Math.max(1, Math.round(length(a, b) / STREET_STEP));
    return Array.from({ length: steps }, (_, s) => ({
      x: a.x + ((b.x - a.x) * s) / steps,
      z: a.z + ((b.z - a.z) * s) / steps,
    }));
  });
}

function length(a: Spot, b: Spot): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/**
 * The way a road takes after the middle of a layout, until it is clear of it:
 * by the south if it is the main road in, else by the exit nearest its way.
 */
export function wayOut(layout: Layout, frame: Frame, toward: Spot, isMain: boolean): Spot[] {
  const way = unit(toward.x - frame.x, toward.z - frame.z);
  const along = (street: Layout['streets'][number]): number => {
    // Safe: the schema asks for at least two points.
    const end = onMap(frame, street.onward[street.onward.length - 1] as At);
    const out = unit(end.x - frame.x, end.z - frame.z);
    return out.x * way.x + out.z * way.z;
  };
  const street = isMain
    ? layout.streets.find((s) => s.id === 'south')
    : layout.streets.reduce((a, b) => (along(b) > along(a) ? b : a));
  if (!street) throw new Error(`The layout "${layout.id}" has no street to the south.`);
  return [...street.points.slice(1), ...street.onward].map((at) => onMap(frame, at));
}

/** Where the checkpoint of a layout stands: on the road in, with its front to the village. */
function checkpointFrame({ checkpoint }: Layout, outward: RoadPath['points']): Frame | undefined {
  let gone = 0;
  for (const [i, at] of outward.entries()) {
    const before = outward[i - 1];
    if (!before) continue;
    const step = length(at, before);
    if (gone + step >= checkpoint.along) {
      const t = (checkpoint.along - gone) / step;
      return {
        ...frameToward(before, outward[i + 1] ?? at),
        x: before.x + (at.x - before.x) * t,
        z: before.z + (at.z - before.z) * t,
      };
    }
    gone += step;
  }
  return undefined;
}

/** Puts everything a layout describes in its place in the world. */
export function placeLayout(
  layout: Layout,
  frame: Frame,
  /** The points of the main road in, from the square outward. */
  roadIn: RoadPath['points'],
  hidden: Frame | undefined,
): FixedPlan {
  const box = (on: Frame, b: { at: At; faces: At; size: At }): Box => ({
    ...onMap(on, b.at),
    ...facing(on, b.faces),
    width: b.size[0],
    depth: b.size[1],
  });
  const things = (on: Frame, list: Layout['things']): Fixture[] =>
    list.flatMap(({ kind, at, faces, count = 1, step = [0, 0], variety }) =>
      Array.from({ length: count }, (_, i) => {
        const own: At = [at[0] + step[0] * i, at[1] + step[1] * i];
        return {
          kind,
          ...onMap(on, own),
          ...facing(on, faces),
          variety: variety ?? varietyOf(layout.id, nameAt(kind, own)),
        };
      }),
    );
  const spots = (on: Frame, list: Layout['spots']): NamedSpot[] =>
    list.map(({ id, at, faces }) => ({ id, ...onMap(on, at), ...facing(on, faces) }));
  /** The rooms of a building, with everything in them. Its front is the north of their map. */
  const within = (b: Layout['buildings'][number]): Frame => {
    const { faceX, faceZ } = facing(frame, b.faces);
    return { ...onMap(frame, b.at), northX: faceX, northZ: faceZ };
  };
  const roomsOf = (b: Layout['buildings'][number]): { inside?: Inside } => {
    if (!b.inside) return {};
    const on = within(b);
    return {
      inside: {
        door: b.inside.door,
        partitions: b.inside.walls.map(([from, to]) => ({
          ...onMap(on, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]),
          ...facing(on, [from[1] - to[1], to[0] - from[0]]),
          width: Math.sqrt((to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2),
          depth: PARTITION,
        })),
        rooms: b.inside.rooms.map(({ id, ...room }) => ({
          id,
          ...box(on, { ...room, faces: [0, 1] }),
        })),
      },
    };
  };
  const camp = (
    on: Frame,
    c: Omit<Layout['camps'][number], 'at' | 'faces'>,
    isHidden: boolean,
  ): Camp => ({
    id: c.id,
    x: on.x,
    z: on.z,
    faceX: on.northX,
    faceZ: on.northZ,
    width: c.size[0],
    depth: c.size[1],
    isHidden,
    lanes: c.lanes.map((line) => drawLine(on, line)),
    yards: c.yards.map((yard) => box(on, yard)),
    fixtures: things(on, c.things),
    spots: spots(on, c.spots),
  });

  const camps = layout.camps.map((c) => {
    const { faceX, faceZ } = facing(frame, c.faces);
    return camp({ ...onMap(frame, c.at), northX: faceX, northZ: faceZ }, c, false);
  });
  const checkpoint = checkpointFrame(layout, roadIn);
  if (checkpoint) camps.push(camp(checkpoint, layout.checkpoint.camp, false));
  if (hidden) camps.push(camp(hidden, layout.hidden.camp, true));

  return {
    id: layout.id,
    radius: layout.radius,
    squareRadius: layout.squareRadius,
    reach: layout.reach,
    cultureId: layout.culture,
    streets: [...layout.streets.map((s) => s.points), ...(layout.lanes ?? [])].map((line) =>
      drawLine(frame, line),
    ),
    yards: (layout.yards ?? []).map((yard) => box(frame, yard)),
    buildings: layout.buildings.map((b): Building => ({
      id: b.id,
      use: b.use,
      ...box(frame, b),
      floors: b.floors,
      variety: b.variety ?? varietyOf(layout.id, b.id),
      ...(b.chalk !== undefined && { chalk: b.chalk }),
      ...roomsOf(b),
    })),
    bare: layout.buildings.filter((b) => b.bare).map((b) => b.id),
    fields: layout.fields.map((f): Field => ({
      ...box(frame, f),
      variety: f.variety ?? varietyOf(layout.id, nameAt('field', f.at)),
      scorched: (f.scorched ?? []).map(([x, z, radius]) => ({ x: -x, z, radius })),
      ...(f.crop && { crop: f.crop }),
      ...(f.open && { isOpen: true }),
    })),
    fixtures: [
      ...things(frame, layout.things),
      ...layout.buildings.flatMap((b) => (b.inside ? things(within(b), b.inside.things) : [])),
    ],
    spots: [
      ...spots(frame, layout.spots),
      ...layout.buildings.flatMap((b) => (b.inside ? spots(within(b), b.inside.spots) : [])),
    ],
    camps,
    plants: (layout.plants ?? []).map(({ species, at, turn, size, variety }) => ({
      species,
      ...onMap(frame, at),
      ...facing(frame, [0, 1]),
      turn,
      size,
      variety: variety ?? varietyOf(layout.id, nameAt(species, at)),
    })),
    cleared: (layout.cleared ?? []).map(({ at, radius }) => ({ ...onMap(frame, at), radius })),
  };
}
