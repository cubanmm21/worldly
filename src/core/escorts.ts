/**
 * Escorts: people of the story who walk along with the hero from one place to
 * another: the squad on the road north, its scout a little ahead, its sergeant
 * at the hero's side. An escort is data (src/content/data/escorts.json) and
 * changes nothing in the game. While it is under way its residents are near the
 * hero, so that one can talk to them anywhere, and near its end they go where
 * their own "stays" or a tableau have them.
 *
 * Nothing about it is saved. Where everybody is follows from where the hero is
 * along the way, so it is right after loading, too. How they walk, wait, and
 * step aside is the stage's business (src/ui/stage/escort.ts).
 *
 * Depends on: schema.ts (Zod), ids.ts, column.ts (ways),
 * conditions.ts, land.ts; content.ts, places.ts, and state.ts (types).
 */
import { stretchOf, stretchSchema, type March, type OnWay } from './column';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import { landOf, type Land } from './land';
import type { Spot } from './places';
import { z } from './schema';
import type { GameState } from './state';

/** This near its end, in metres along the way, an escort is over and everybody goes to their place. */
const ARRIVES = 14;
/** How far the hero may stray from the way before the others wait where they are, in metres. */
const STRAYS = 45;
/** Shares of their distance to the side of the way tried until somebody can stand there. */
const NARROWER = [1, 0.5, 0] as const;

/** Schema for one escort. */
export const escortSchema = z
  .strictObject({
    id: idSchema.describe('Unique escort ID.'),
    note: z.string().min(1).max(200).describe('Who goes where, for writers.'),
    when: z
      .array(conditionSchema)
      .min(1)
      .describe('Only while all of these hold. The first escort that fits counts.'),
    way: stretchSchema,
    people: z
      .array(
        z.strictObject({
          resident: idSchema.describe('A resident, by their ID.'),
          ahead: z
            .number()
            .min(-20)
            .max(25)
            .describe('Metres ahead of the hero along the way. Less than 0 is behind, 0 beside.'),
          side: z
            .number()
            .min(-4)
            .max(4)
            .describe('Metres to the right of the way. Less than 0 is to the left.'),
        }),
      )
      .min(1)
      .max(12)
      .describe('Who walks along, and where in the group.'),
  })
  .describe('People who walk along with the hero.');
/** People who walk along with the hero. */
export type Escort = z.infer<typeof escortSchema>;
type Walker = Escort['people'][number];

/** An escort that is under way. */
export interface EscortNow {
  readonly escort: Escort;
  readonly way: March;
  /** How far along the way the hero is, in metres. */
  readonly hero: number;
}

/** The escort that is under way now, if any. */
export function escortNow(state: GameState, content: GameContent): EscortNow | undefined {
  const escort = Object.values(content.escorts).find((e) => allHold(e.when, state, content));
  const way = escort && stretchOf(state, content, escort.way);
  if (!escort || !way) return undefined;
  const { x, z } = state.position;
  const hero = way.nearest(x, z);
  if (hero > way.length - ARRIVES) return undefined;
  return { escort, way, hero };
}

/** Whether a spot is too far from the way for the others to go on without whoever is there. */
export function strays(way: March, { x, z }: { readonly x: number; readonly z: number }): boolean {
  const near = way.spot(way.nearest(x, z));
  return (near.x - x) ** 2 + (near.z - z) ** 2 > STRAYS * STRAYS;
}

/** Where somebody of an escort walks when the hero is so far along the way. */
export function placeOnWay(
  land: Pick<Land, 'canWalk'>,
  way: March,
  { ahead, side }: Pick<Walker, 'ahead' | 'side'>,
  hero: number,
): Spot {
  const along = Math.max(0, Math.min(way.length, hero + ahead));
  const { x, z, dirX, dirZ }: OnWay = way.spot(along);
  for (const share of NARROWER) {
    const aside = side * share;
    const spot = { x: x - dirZ * aside, z: z + dirX * aside };
    if (land.canWalk(x, z, spot.x, spot.z)) return { ...spot, faceX: dirX, faceZ: dirZ };
  }
  return { x, z, faceX: dirX, faceZ: dirZ };
}

/** Where a resident is who walks along with the hero now, or undefined for everybody else. */
export function escortedPlace(
  state: GameState,
  content: GameContent,
  residentId: string,
): Spot | undefined {
  const now = escortNow(state, content);
  const walker = now?.escort.people.find((p) => p.resident === residentId);
  return now && walker && placeOnWay(landOf(state), now.way, walker, now.hero);
}
