/**
 * Residents: handcrafted people who live in a certain kind of place in every
 * world, by name and with their own dialogue. The first are the owner's
 * friends in the first village (docs/design/people.md).
 *
 * Depends on: schema.ts (Zod), ids.ts, appearance.ts, land.ts, scene.ts,
 * time.ts, townPlan.ts, turn.ts, world.ts.
 */
import { appearanceSchema, OUTFIT_SLOTS, wornSchema } from './appearance';
import type { GameContent } from './content';
import { idSchema, nameSchema } from './ids';
import { landOf } from './land';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { clockAt } from './time';
import { doorOf } from './townPlan';
import type { Turn } from './turn';

/** Where a resident can spend part of the day. */
const HAUNTS = [
  'inn',
  'shrine',
  'house',
  'smith',
  'alchemist',
  'store',
  'healer',
  'well',
  'stall',
  'board',
] as const;
/** The hours of the day spent at work. The evening place comes after, then home to bed. */
const WORK_FROM = 7;
const WORK_UNTIL = 18;
const BED_FROM = 23;

/** Schema for a spot beside a building or thing. */
export const hauntSchema = z.strictObject({
  at: z.enum(HAUNTS).describe('The building or thing they stand by.'),
  aside: z.number().min(-8).max(8).describe('How far to the side of its door or front, in metres.'),
});

/** Schema for one resident. */
export const residentSchema = z
  .strictObject({
    id: idSchema.describe('Unique resident ID.'),
    name: nameSchema.describe('Name shown to the player.'),
    home: z.enum(['start']).describe('Which settlement: "start" is the first village.'),
    appearance: appearanceSchema,
    outfit: z.partialRecord(z.enum(OUTFIT_SLOTS), wornSchema).describe('What they wear.'),
    day: hauntSchema.describe('Where they are by day.'),
    evening: hauntSchema.describe('Where they are once work is done.'),
    night: hauntSchema.describe('The door behind which they sleep.'),
    sceneId: idSchema.describe('The dialogue that begins when the player talks to them.'),
  })
  .describe('A handcrafted person who is in every world.');
/** A handcrafted person who is in every world. */
export type Resident = z.infer<typeof residentSchema>;

/** A spot where someone can stand, and the way they face there, as a unit vector. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
}

/** A resident and where they are now. */
export interface ResidentPlace extends Spot {
  readonly resident: Resident;
  readonly settlementId: string;
  /** Whether they are in bed, so that nobody can see or talk to them. */
  readonly indoors: boolean;
}

/** Where every resident is at this hour. */
export function residentPlaces(state: GameState, content: GameContent): ResidentPlace[] {
  const { hour } = clockAt(state.hour);
  const part =
    hour >= WORK_FROM && hour < WORK_UNTIL
      ? 'day'
      : hour >= WORK_UNTIL && hour < BED_FROM
        ? 'evening'
        : 'night';
  return Object.values(content.residents).map((resident) => {
    const settlementId = state.world.startId;
    const spot = hauntSpot(state, settlementId, resident[part]);
    return { resident, settlementId, ...spot, indoors: part === 'night' };
  });
}

/** Begins the dialogue of a resident of the settlement the player is in. */
export function talk(turn: Turn, residentId: string, by?: string): void {
  const { state, content } = turn;
  const place = residentPlaces(state, content).find((p) => p.resident.id === residentId);
  if (!place || place.indoors || !state.inTown || state.placeId !== place.settlementId) {
    throw new Error(`"${residentId}" is not here.`);
  }
  startScene(turn, place.resident.sceneId, { by, with: { kind: 'person', id: residentId } });
}

/** The spot beside a building or thing of a settlement, on ground where one can stand. */
export function hauntSpot(
  state: GameState,
  settlementId: string,
  { at, aside }: Resident['day'],
): Spot {
  const land = landOf(state);
  const plan = land.planOf(settlementId);
  const building = plan.buildings.find((b) => b.use === at);
  const fixture = plan.fixtures.find((f) => f.kind === at);
  // Every settlement has houses, so there is always somewhere.
  const thing = building ?? fixture ?? plan.buildings[0];
  if (!thing) throw new Error(`The settlement "${settlementId}" is empty.`);
  const { faceX, faceZ } = thing;
  const front =
    'depth' in thing ? doorOf(thing) : { x: thing.x + faceX * 1.9, z: thing.z + faceZ * 1.9 };
  // Step farther from the wall until nothing is in the way.
  for (let out = 0.5; out < 6; out += 0.5) {
    for (const side of [aside, aside * 0.5, 0, -aside]) {
      const x = front.x + faceX * out - faceZ * side;
      const z = front.z + faceZ * out + faceX * side;
      if (land.canStand(x, z)) return { x, z, faceX, faceZ };
    }
  }
  return { ...front, faceX, faceZ };
}
