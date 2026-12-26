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
import { landOf, outwardFrom, roadInto } from './land';
import { z } from './schema';
import type { GameState } from './state';

/** Metres between two ranks, and between two people of a rank, unless data says otherwise. */
const RANKS_APART = 1.7;
const FILES_APART = 0.95;
/** Where the two people of a cart are, from its middle: between its shafts, and pushing behind it. */
export const CART = { hauls: 1.95, pushes: -1.62 } as const;

const when = z.array(conditionSchema).min(1).optional();

/** Schema for one column. */
export const columnSchema = z
  .strictObject({
    id: idSchema.max(50).describe('Unique column ID.'),
    settlement: idSchema.describe(
      'It marches on the main road into this settlement, by its layout.',
    ),
    from: z
      .number()
      .min(40)
      .max(900)
      .describe('Where its head is at first, in metres along the road from the middle.'),
    until: z
      .number()
      .min(0)
      .max(900)
      .describe('Where its head comes to a halt by itself, in metres from the middle.'),
    pace: z
      .union([z.literal('hero'), z.number().min(0.5).max(3)])
      .describe('Metres a second, or "hero" to keep a little ahead of the player.'),
    when: when.describe('It is on the road only while all of these hold. Always if left out.'),
    halts: when.describe('It stands still while all of these hold.'),
    disperses: when.describe('It breaks up, and its people go to their tents, once these hold.'),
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

/** In front of which tents of the settlement people go when a column breaks up: the nearest to the road first. */
export function tentsFor(state: GameState): { readonly x: number; readonly z: number }[] {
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
  { from, until }: Pick<Column, 'from' | 'until'>,
): { readonly way: March; readonly starts: number; readonly ends: number } {
  const land = landOf(state);
  const { startId } = state.world;
  const points = [...outwardFrom(roadInto(land, startId), startId)].reverse();
  const way = new March(points);
  return { way, starts: way.length - from, ends: way.length - until };
}
