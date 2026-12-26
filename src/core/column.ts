/**
 * Marching columns: soldiers in ranks, with banners and carts, on a road. Who
 * is in one, and when it is there, halts, and breaks up, is data
 * (src/content/data/columns.json). This file works out where everyone's place
 * is when the head of the column is somewhere along its way; the stage moves
 * the figures. A column changes nothing in the game.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, land.ts; content.ts and
 * state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import { landOf, outwardFrom, roadInto, type Land } from './land';
import { findPlace, placeSchema, type Spot } from './places';
import { z } from './schema';
import type { GameState } from './state';

/** Metres between two ranks, and between two people of a rank, unless data says otherwise. */
const RANKS_APART = 1.7;
const FILES_APART = 0.95;
/** Where the two people of a cart are, from its middle: between its shafts, and pushing behind it. */
export const CART = { hauls: 1.95, pushes: -1.62 } as const;

const when = z.array(conditionSchema).min(1).optional();

/** Schema for a stretch of a way that was drawn by hand. */
export const stretchSchema = z
  .strictObject({
    along: idSchema.describe('A way drawn by hand, by its ID in region.json, e.g. "north-road".'),
    from: placeSchema.describe('It begins on the way beside this place.'),
    to: placeSchema.describe('It ends at this place, if need be with some steps off the way.'),
  })
  .describe('A stretch of a way drawn by hand, in the direction in which it is walked.');
/** A stretch of a way that was drawn by hand. */
export type Stretch = z.infer<typeof stretchSchema>;

/** Schema for one column. */
export const columnSchema = z
  .strictObject({
    id: idSchema.max(50).describe('Unique column ID.'),
    settlement: idSchema
      .optional()
      .describe('It marches on the main road into this settlement, by its layout.'),
    way: stretchSchema.optional().describe('Or on this stretch of a way drawn by hand.'),
    from: z
      .number()
      .min(40)
      .max(900)
      .describe('Where its head is at first, in metres from the middle, or the end of the way.'),
    until: z
      .number()
      .min(0)
      .max(900)
      .describe('Where its head comes to a halt by itself, measured like "from".'),
    pace: z
      .union([z.enum(['hero', 'behind']), z.number().min(0.5).max(3)])
      .describe(
        'Metres a second, or "hero" to keep a little ahead of the player, or "behind" to follow.',
      ),
    when: when.describe('It is on the road only while all of these hold. Always if left out.'),
    halts: when.describe('It stands still while all of these hold.'),
    disperses: when.describe('It breaks up, and its people go to their tents, once these hold.'),
    camp: z
      .array(placeSchema)
      .min(1)
      .max(12)
      .optional()
      .describe('Where they go then, by turns. The tents of the first village if left out.'),
    ranks: z
      .array(
        z.strictObject({
          looks: z
            .array(idSchema)
            .min(1)
            .max(4)
            .describe(
              'The look of each person side by side. For a cart: who pulls it, and who pushes it.',
            ),
          cart: z.literal(true).optional().describe('A loaded cart, moved by these people.'),
          times: z
            .int()
            .min(1)
            .max(12)
            .optional()
            .describe('So many ranks like this. 1 if left out.'),
          gap: z
            .number()
            .min(1)
            .max(8)
            .optional()
            .describe('Metres to whoever is ahead. 1.7 if left out, and more around a cart.'),
        }),
      )
      .min(1)
      .max(40)
      .describe('From the head to the tail.'),
  })
  .refine((c) => (c.settlement === undefined) !== (c.way === undefined), {
    message: 'Give either a "settlement" or a "way".',
  })
  .describe('Soldiers who march along a road.');
/** Soldiers who march along a road. */
export type Column = z.infer<typeof columnSchema>;

/** Somebody's place in a column. */
export interface Marcher {
  /** The column and a number, such as "vanguard-7". */
  readonly id: string;
  readonly lookId: string;
  /** Metres behind the head, and to the left of the middle of the road. */
  readonly back: number;
  readonly side: number;
  /** What they do besides walking. */
  readonly role: 'march' | 'haul' | 'push';
}

/** Everybody's place in a column. */
export interface Formation {
  readonly people: readonly Marcher[];
  /** How far the middle of each cart is behind the head, in metres. */
  readonly carts: readonly number[];
  /** From the head to the last of them, in metres. */
  readonly length: number;
}

/** Metres between two who push a cart. */
const PUSHERS_APART = 0.84;
/** Half the length of a cart with whoever moves it, in metres. */
const CART_ROOM = { ahead: 2.5, behind: 2.1 } as const;

/** Works out everybody's place in a column. */
export function formationOf({ id, ranks }: Column): Formation {
  const people: Marcher[] = [];
  const carts: number[] = [];
  let back = 0;
  /** What the rank before takes up behind itself. */
  let room = 0;
  for (const { looks, cart, times = 1, gap = RANKS_APART } of ranks) {
    for (let i = 0; i < times; i++) {
      if (people.length > 0) back += gap + room + (cart ? CART_ROOM.ahead : 0);
      room = cart ? CART_ROOM.behind : 0;
      if (cart) carts.push(back);
      for (const [n, lookId] of looks.entries()) {
        const number = people.length + 1;
        const role = cart ? (n === 0 ? 'haul' : 'push') : 'march';
        const along = cart ? (n === 0 ? CART.hauls : CART.pushes) : 0;
        people.push({
          id: `${id}-${number}`,
          lookId,
          back: back - along,
          side: cart
            ? // Two who push do so side by side.
              looks.length > 2 && n > 0
              ? (n - looks.length / 2) * PUSHERS_APART
              : 0
            : ((looks.length - 1) / 2 - n) * FILES_APART,
          role,
        });
      }
    }
  }
  const last = Math.max(0, ...people.map((p) => p.back));
  // Whoever hauls the first cart may be ahead of the head.
  return { people, carts, length: last };
}

/** A spot on a way, and which way it goes on, as a unit vector. */
export interface OnWay {
  readonly x: number;
  readonly z: number;
  readonly dirX: number;
  readonly dirZ: number;
}

/** A way that knows how long it is. */
export class March {
  readonly #points: readonly { readonly x: number; readonly z: number; readonly at: number }[];

  /** `points` run the way the column goes. */
  constructor(points: readonly { readonly x: number; readonly z: number }[]) {
    if (points.length < 2) throw new Error('A way needs two points.');
    let at = 0;
    this.#points = points.map(({ x, z }, i) => {
      const last = points[i - 1];
      if (last) at += Math.sqrt((x - last.x) ** 2 + (z - last.z) ** 2);
      return { x, z, at };
    });
  }

  /** Its length, in metres. */
  get length(): number {
    return this.#points[this.#points.length - 1]?.at ?? 0;
  }

  /** The spot so many metres along it. Before its beginning and after its end it goes straight on. */
  spot(along: number): OnWay {
    // Turning over a few metres, as people do, instead of at a corner.
    const [a, b] = [this.#raw(along - SMOOTH), this.#raw(along + SMOOTH)];
    const here = this.#raw(along);
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const length = Math.sqrt(dx * dx + dz * dz) || 1;
    return {
      x: here.x * 0.5 + (a.x + b.x) * 0.25,
      z: here.z * 0.5 + (a.z + b.z) * 0.25,
      dirX: dx / length,
      dirZ: dz / length,
    };
  }

  /** How far along it is nearest to a spot, in metres. */
  nearest(x: number, z: number): number {
    let [best, least] = [0, Infinity];
    for (const [i, b] of this.#points.entries()) {
      const a = this.#points[i - 1];
      if (!a) continue;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(
        0,
        Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
      );
      const away = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2;
      if (away < least) [best, least] = [a.at + (b.at - a.at) * t, away];
    }
    return best;
  }

  #raw(along: number): { x: number; z: number } {
    const points = this.#points;
    let i = 1;
    while (i < points.length - 1 && (points[i]?.at ?? 0) < along) i++;
    // Safe: there are at least two points, and i is between 1 and the last.
    const [a, b] = [points[i - 1], points[i]] as [(typeof points)[0], (typeof points)[0]];
    const t = (along - a.at) / (b.at - a.at || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
}
/** Metres before and after a spot that a way is smoothed over. */
const SMOOTH = 2.2;

/** What was worked out for each land. */
const stretches = new WeakMap<Land, WeakMap<Stretch, { readonly way: March | undefined }>>();

/** A stretch of a way drawn by hand, or undefined in a world that does not have it. */
export function stretchOf(
  state: Pick<GameState, 'seed' | 'world'>,
  content: Pick<GameContent, 'layouts'>,
  stretch: Stretch,
): March | undefined {
  const land = landOf(state);
  const known = stretches.get(land) ?? new WeakMap<Stretch, { readonly way: March | undefined }>();
  stretches.set(land, known);
  let found = known.get(stretch);
  if (!found) {
    const drawn = land.ways.find((w) => w.id === stretch.along);
    const [from, to] = [stretch.from, stretch.to].map((p) => findPlace(state, content, p));
    found = { way: drawn && from && to && cutOut(new March(drawn.points), from, to) };
    known.set(stretch, found);
  }
  return found.way;
}

/** The part of a way from beside one spot to beside another, with the last steps to that one. */
function cutOut(whole: March, from: Spot, to: Spot): March {
  const [a, b] = [whole.nearest(from.x, from.z), whole.nearest(to.x, to.z)];
  const steps = Math.max(1, Math.ceil(Math.abs(b - a) / CUT_EVERY));
  const points = Array.from({ length: steps + 1 }, (_, i) => whole.spot(a + ((b - a) * i) / steps));
  const last = points[steps];
  const isAside = last && (last.x - to.x) ** 2 + (last.z - to.z) ** 2 > CUT_EVERY ** 2;
  return new March(isAside ? [...points, to] : points);
}
/** Metres from one point to the next of a stretch that is cut out of a way. */
const CUT_EVERY = 4;

/** The column that is on the road now, if any, and what it does. */
export function columnNow(
  state: GameState,
  content: GameContent,
): { readonly column: Column; readonly doing: 'march' | 'halt' | 'disperse' } | undefined {
  const column = Object.values(content.columns).find((c) => allHold(c.when, state, content));
  if (!column) return undefined;
  const isSo = (list: Column['halts']): boolean =>
    list !== undefined && allHold(list, state, content);
  return {
    column,
    doing: isSo(column.disperses) ? 'disperse' : isSo(column.halts) ? 'halt' : 'march',
  };
}

/**
 * Where people go when a column breaks up: to the places its data names, or in
 * front of the tents of the first village, the nearest to the road first.
 */
export function tentsFor(
  state: GameState,
  content?: Pick<GameContent, 'layouts'>,
  camp?: Column['camp'],
): { readonly x: number; readonly z: number }[] {
  if (content && camp) return camp.flatMap((place) => findPlace(state, content, place) ?? []);
  const plan = landOf(state).planOf(state.world.startId);
  const { x, z } = spotOnRoad(state);
  return plan.camps
    .flatMap((c) => c.fixtures)
    .filter((f) => f.kind === 'tent')
    .map((f) => ({ x: f.x + f.faceX * TENT_DOOR, z: f.z + f.faceZ * TENT_DOOR }))
    .sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2));
}
/** How far in front of a tent its people go in, in metres. */
const TENT_DOOR = 1.9;

/** Where the main road reaches the staging field, in the world. */
function spotOnRoad(state: GameState): { x: number; z: number } {
  const { way, ends } = marchOf(state, { from: 200, until: 90 });
  return way.spot(ends);
}

/**
 * The way a column takes, from far off to the middle of the settlement, and how
 * far along it the head begins and halts.
 */
export function marchOf(
  state: GameState,
  { from, until, way: stretch, pace }: Pick<Column, 'from' | 'until'> & Partial<Column>,
  content?: Pick<GameContent, 'layouts'>,
): { readonly way: March; readonly starts: number; readonly ends: number } {
  const drawn = stretch && content && stretchOf(state, content, stretch);
  const way = drawn ?? mainRoad(state);
  const { x, z } = state.position;
  const starts = way.length - from;
  const ends = way.length - until;
  // One that follows the hero is never far behind, wherever the game goes on.
  const caughtUp = pace === 'behind' ? Math.min(ends, way.nearest(x, z) - FOLLOWS) : starts;
  return { way, starts: Math.max(starts, caughtUp), ends };
}
/** How far behind the hero the head of a column that follows is, in metres. */
export const FOLLOWS = 24;

/** The main road into the first village, from far off to its middle. */
function mainRoad(state: GameState): March {
  const { startId } = state.world;
  return new March([...outwardFrom(roadInto(landOf(state), startId), startId)].reverse());
}
