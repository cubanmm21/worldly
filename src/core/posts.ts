/**
 * Posts: the soldiers of the camps and the village. A post is one or more
 * people who do the same thing in the same place: a pair on a round, a row at
 * drill, some around a fire. They have no names and no dialogue; whoever greets
 * them gets a line from remarks.json. Posts are data
 * (src/content/data/posts.json) and change nothing in the game.
 *
 * Places are named as residents name theirs ("settlement" and "spot",
 * "patrol", "indoors"), so that one way of finding them can serve both.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, land.ts, tableaux.ts,
 * time.ts, townPlan.ts; content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import { landOf, type Land } from './land';
import { findPlace, placeState, settlementOf } from './places';
import { z } from './schema';
import type { GameState } from './state';
import { castById } from './tableaux';
import { shiftOf } from './time';
import { FIXTURE_KINDS, type Fixture, type FixtureKind, type NamedSpot } from './townPlan';

/** A spot where someone can stand, and the way they face there, as a unit vector. */
type Spot = Omit<NamedSpot, 'id'>;

/** What people at a post can be doing. */
export const TASKS = ['stand', 'sit', 'tend', 'drill', 'lead', 'work', 'talk'] as const;
/** What someone at a post does. */
export type Task = (typeof TASKS)[number];

/** How somebody at a post speaks: as a plain soldier, or as one of the scouts, who say little. */
export const POST_VOICES = ['soldier', 'scout'] as const;
/** How somebody at a post speaks. */
export type PostVoice = (typeof POST_VOICES)[number];

/** Metres between people who stand in a row, and who sit around something, unless data says otherwise. */
const APART = 1.1;
/** How far from the middle of a fire people squat to tend it, and sit around it, in metres. */
const RING = { tend: 1.25, sit: 1.95 } as const;
/** How far in front of a tent its people go in, in metres. */
const TENT_DOOR = 1.9;
/** What soldiers sleep in. */
const TENTS: readonly FixtureKind[] = ['tent', 'bell-tent'];
/** Steps tried around a spot that is taken, in metres. */
const ASIDE = [0, 0.5, -0.5, 1, -1, 1.6, -1.6] as const;

/** Schema for a named spot. */
const postSpotSchema = z.strictObject({
  settlement: idSchema.describe('The settlement, by the ID of its layout, e.g. "ashfield".'),
  spot: idSchema.describe('A named spot of it, or of one of its camps.'),
});
type PostSpot = z.infer<typeof postSpotSchema>;

/** Schema for what a post does during a part of the day. */
const dutySchema = z
  .strictObject({
    settlement: postSpotSchema.shape.settlement.optional(),
    spot: postSpotSchema.shape.spot.optional(),
    patrol: z
      .array(postSpotSchema)
      .min(2)
      .max(12)
      .optional()
      .describe('Instead of one spot: a round of spots, walked side by side, for ever.'),
    indoors: z
      .literal(true)
      .optional()
      .describe('They are in the tents nearest to the spot, so that nobody sees them.'),
    doing: z
      .enum(TASKS)
      .optional()
      .describe(
        'What they do there: "stand" in their own manner (if left out), "sit" on the ground, "tend" a fire, "drill" with their weapons, "lead" a drill, "work" with their hands, or "talk".',
      ),
    around: z
      .enum(FIXTURE_KINDS)
      .optional()
      .describe(
        'They are around the nearest thing of this kind, such as "cook-fire", not in a row.',
      ),
    off: z
      .tuple([z.number().min(-8).max(8), z.number().min(-8).max(8)])
      .optional()
      .describe(
        'How far from the spot, in metres, seen the way it faces: [to the right, forward]. With a forward of more than 0 they look back at the spot.',
      ),
    apart: z.number().min(0.7).max(4).optional().describe('Metres between them. 1.1 if left out.'),
  })
  .superRefine((duty, context) => {
    const isOne = duty.settlement !== undefined && duty.spot !== undefined;
    const isRound = duty.patrol !== undefined;
    const message =
      isOne === isRound || (isRound && (duty.settlement ?? duty.spot) !== undefined)
        ? 'Give either a "settlement" and a "spot", or a "patrol".'
        : isRound && (duty.indoors ?? duty.doing ?? duty.around) !== undefined
          ? 'Whoever walks a round does nothing else.'
          : undefined;
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  })
  .describe('Where they are, and what they do.');
type Duty = z.infer<typeof dutySchema>;

/** Schema for one post. */
export const postSchema = z
  .strictObject({
    id: idSchema.max(56).describe('Unique post ID.'),
    looks: z
      .array(idSchema)
      .min(1)
      .max(8)
      .describe('The look of each person (looks.json). Using few keeps the game quick.'),
    voice: z
      .enum(POST_VOICES)
      .optional()
      .describe('Which remarks they say. "soldier" if left out.'),
    stays: z
      .array(
        z.strictObject({
          when: z
            .array(conditionSchema)
            .min(1)
            .optional()
            .describe('Only while all of these hold. Always if left out.'),
          day: dutySchema.describe('By day, from 7 to 18.'),
          evening: dutySchema.optional().describe('From 18 to 23. As by day if left out.'),
          night: dutySchema.optional().describe('From 23 to 7. As in the evening if left out.'),
        }),
      )
      .min(1)
      .describe('The first that fits counts. While none does, they are not there.'),
  })
  .describe('One or more nameless people who do the same thing in the same place.');
/** One or more nameless people who do the same thing in the same place. */
export type Post = z.infer<typeof postSchema>;

/** Somebody of a post, and where they are to be now. */
export interface PostPlace extends Spot {
  /** The post and a number, such as "north-drill-2". */
  readonly id: string;
  readonly postId: string;
  readonly lookId: string;
  readonly doing: Task;
  /** They are in a tent, unseen. */
  readonly indoors: boolean;
  /** The round they walk, if they do. `x` and `z` are then its first spot. */
  readonly round?: readonly Spot[];
  /** How far to the side of the round they walk, in metres. */
  readonly beside: number;
}

/** Spots worked out for each land, by what they are for: they never change. */
const found = new WeakMap<Land, Map<string, readonly Spot[]>>();

/** Everybody at a post, and where they are to be at this hour. */
export function postPlaces(state: GameState, content: GameContent): PostPlace[] {
  const part = shiftOf(state.hour);
  return Object.values(content.posts).flatMap((post) => {
    const stay = post.stays.find((s) => allHold(s.when, state, content));
    if (!stay) return [];
    const evening = stay.evening ?? stay.day;
    const duty = part === 'day' ? stay.day : part === 'evening' ? evening : (stay.night ?? evening);
    // Nobody keeps watch over a village that burns, or over what is left of it.
    const settlement = duty.settlement ?? duty.patrol?.[0]?.settlement;
    if (settlement !== undefined && placeState(state, settlement) !== 'whole') return [];
    const round = duty.patrol?.flatMap((place) => spotOf(state, content, place) ?? []);
    const spots = round ?? placesOf(state, content, duty, post.looks.length);
    return post.looks.flatMap((lookId, i): PostPlace[] => {
      const spot = round ? round[0] : spots[i];
      if (!spot) return [];
      return [
        {
          ...spot,
          id: `${post.id}-${i + 1}`,
          postId: post.id,
          lookId,
          doing: duty.doing ?? 'stand',
          indoors: duty.indoors ?? false,
          ...(round && { round }),
          beside: (i - (post.looks.length - 1) / 2) * (duty.apart ?? APART),
        },
      ];
    });
  });
}

/** How somebody speaks, if they are at a post or in a tableau, by their ID on the stage. */
export function voiceOf(
  content: Pick<GameContent, 'posts' | 'tableaux'>,
  personId: string,
): PostVoice | 'folk' | undefined {
  const postId = personId.replace(/-\d+$/, '');
  const post = Object.hasOwn(content.posts, postId) ? content.posts[postId] : undefined;
  return post ? (post.voice ?? 'soldier') : castById(content, personId)?.voice;
}

/** The IDs of all named spots of a layout, those in its camps and its rooms included. */
export function spotIdsOf(layout: GameContent['layouts'][string]): string[] {
  const camps = [...layout.camps, layout.checkpoint?.camp, layout.hidden?.camp];
  return [
    ...layout.spots,
    ...camps.flatMap((camp) => camp?.spots ?? []),
    ...layout.buildings.flatMap((b) => b.inside?.spots ?? []),
  ].map(({ id }) => id);
}

/** All the spots a duty needs, one for each person. */
function placesOf(
  state: GameState,
  content: GameContent,
  duty: Duty,
  count: number,
): readonly Spot[] {
  const { settlement, spot: name, doing = 'stand', around, indoors, off, apart = APART } = duty;
  if (settlement === undefined || name === undefined) return [];
  const land = landOf(state);
  const known = found.get(land) ?? new Map<string, readonly Spot[]>();
  found.set(land, known);
  const key = [settlement, name, doing, around, indoors, off, apart, count].join(' ');
  const before = known.get(key);
  if (before) return before;
  const named = spotOf(state, content, { settlement, spot: name });
  if (!named) return [];
  const spot = off ? shifted(named, off) : named;
  const things = thingsOf(land, settlementOf(state, content, settlement) ?? state.world.startId);
  const people = Array.from({ length: count }, (_, i) => i);
  let spots: Spot[];
  if (indoors) {
    const tents = nearestFirst(
      things.filter((f) => TENTS.includes(f.kind)),
      spot,
    );
    spots = people.map((i) => {
      const tent = tents[i % Math.max(1, tents.length)];
      return tent ? inFrontOf(tent, TENT_DOOR) : spot;
    });
  } else {
    const thing =
      around &&
      nearestFirst(
        things.filter((f) => f.kind === around),
        spot,
      )[0];
    spots = people.map((i) =>
      thing
        ? doing === 'tend'
          ? onRing(land, thing, spot, i, RING.tend, apart)
          : onRing(land, thing, spot, i + 1, RING.sit, apart)
        : inRow(land, spot, (i - (count - 1) / 2) * apart),
    );
  }
  known.set(key, spots);
  return spots;
}

/** A named spot of a settlement or of one of its camps. */
const spotOf = (
  state: GameState,
  content: Pick<GameContent, 'layouts'>,
  { settlement, spot }: PostSpot,
): Spot | undefined => findPlace(state, content, { settlement, spot });

function thingsOf(land: Land, settlementId: string): Fixture[] {
  const plan = land.planOf(settlementId);
  return [...plan.fixtures, ...plan.camps.flatMap((c) => c.fixtures)];
}

function nearestFirst(things: Fixture[], { x, z }: Spot): Fixture[] {
  const away = (f: Fixture): number => (f.x - x) ** 2 + (f.z - z) ** 2;
  return things.sort((a, b) => away(a) - away(b));
}

/** The spot in front of something, facing it. */
const inFrontOf = ({ x, z, faceX, faceZ }: Spot, out: number): Spot => ({
  x: x + faceX * out,
  z: z + faceZ * out,
  faceX: -faceX,
  faceZ: -faceZ,
});

/** A spot moved to its right and forward. Whoever stands in front of it looks back. */
function shifted({ x, z, faceX, faceZ }: Spot, [right, forward]: readonly [number, number]): Spot {
  const way = forward > 0 ? -1 : 1;
  return {
    x: x - faceZ * right + faceX * forward,
    z: z + faceX * right + faceZ * forward,
    faceX: faceX * way,
    faceZ: faceZ * way,
  };
}

/** A place in a row through a spot, everyone facing the same way. */
function inRow(land: Land, spot: Spot, beside: number): Spot {
  const { faceX, faceZ } = spot;
  for (const more of ASIDE) {
    const x = spot.x - faceZ * beside + faceX * more;
    const z = spot.z + faceX * beside + faceZ * more;
    if (land.canStand(x, z)) return { ...spot, x, z };
  }
  return spot;
}

/** A place on a ring around something, facing it. The side of `spot` is for whoever tends it; those who sit go around from there by turns. */
function onRing(
  land: Land,
  thing: Spot,
  spot: Spot,
  index: number,
  radius: number,
  apart: number,
): Spot {
  const [awayX, awayZ] = [spot.x - thing.x, spot.z - thing.z];
  const away = Math.sqrt(awayX * awayX + awayZ * awayZ) || 1;
  const side = index % 2 ? 1 : -1;
  let way: readonly [number, number] = [awayX / away, awayZ / away];
  for (let i = 0; i < Math.ceil(index / 2); i++) way = turned(way, (side * apart) / radius);
  for (const more of ASIDE) {
    const [dx, dz] = turned(way, side * 0.3 * more);
    const [x, z] = [thing.x + dx * radius, thing.z + dz * radius];
    if (land.canStand(x, z)) return { x, z, faceX: -dx, faceZ: -dz };
  }
  return spot;
}

/** A direction turned by about so many radians, exactly alike on every machine. Good up to about 1. */
function turned([x, z]: readonly [number, number], angle: number): readonly [number, number] {
  const half = angle / 2;
  const whole = 1 + half * half;
  const [cos, sin] = [(1 - half * half) / whole, (2 * half) / whole];
  return [x * cos + z * sin, z * cos - x * sin];
}
