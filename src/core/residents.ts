/**
 * Residents: handcrafted people, by name and with their own dialogue. Each lives
 * anywhere in a settlement, camp, or site, keeps hours, may walk a round, and
 * comes, goes, or says something else as the story goes on. The first are the
 * owner's friends in the first village (docs/design/people.md). How to write
 * one is in docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, appearance.ts, conditions.ts, escorts.ts,
 * land.ts, looks.ts (types), places.ts, scene.ts, tableaux.ts, time.ts, townPlan.ts,
 * turn.ts.
 */
import { appearanceSchema, OUTFIT_SLOTS, wornSchema, type Appearance } from './appearance';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { isElsewhere } from './guardLog';
import { escortedPlace } from './escorts';
import { idSchema, nameSchema } from './ids';
import { landOf } from './land';
import type { Manner } from './looks';
import { beside, findPlace, placeFields, placeProblem, placeSchema, settlementOf } from './places';
import type { Spot } from './places';
import { memberOf } from './party';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { roleOf, type TableauDoing } from './tableaux';
import { clockAt } from './time';
import { FIXTURE_KINDS, BUILDING_USES } from './townPlan';
import type { Turn } from './turn';

export type { Spot } from './places';

/** The hours of the day spent at work. The evening comes after, then the night. */
const WORK_FROM = 7;
const WORK_UNTIL = 18;
const BED_FROM = 23;
/** Minutes of the clock that someone on a round has for each spot, unless their data says otherwise. */
const ROUND_MINUTES = 40;
/** How near the party must be to where someone belongs to talk to them, in metres. */
const TALK_WITHIN = 90;

/** Schema for a spot beside a building or thing of the first village. */
export const hauntSchema = z.strictObject({
  at: z.enum([...BUILDING_USES, ...FIXTURE_KINDS]).describe('The building or thing they stand by.'),
  aside: z.number().min(-8).max(8).describe('How far to the side of its door or front, in metres.'),
});

/** Schema for where someone spends a part of the day. */
const staySchema = z
  .strictObject({
    ...placeFields,
    patrol: z
      .array(placeSchema)
      .min(2)
      .max(12)
      .optional()
      .describe('Instead of one place: a round of places, walked one after the other, for ever.'),
    minutes: z
      .int()
      .min(5)
      .max(600)
      .optional()
      .describe(
        'For a round: minutes of the clock for each place, the way there included. 40 if left out.',
      ),
    indoors: z
      .literal(true)
      .optional()
      .describe('They are behind the door there, so that nobody sees or talks to them.'),
  })
  .superRefine((stay, context) => {
    const { patrol, minutes } = stay;
    const message = patrol
      ? Object.keys(placeFields).some((field) => field in stay)
        ? 'Give either one place or a "patrol", not both.'
        : undefined
      : minutes !== undefined
        ? '"minutes" only goes with "patrol".'
        : placeProblem(stay);
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  })
  .describe('Where they are.');
type Stay = z.infer<typeof staySchema>;

const when = z.array(conditionSchema).min(1).optional();

/** Schema for one resident. */
export const residentSchema = z
  .strictObject({
    id: idSchema.describe('Unique resident ID.'),
    name: nameSchema.describe('Name shown to the player.'),
    look: idSchema
      .optional()
      .describe(
        'How they look, wear, and stand, by its ID in looks.json. Left out, it is the look with their own ID, if there is one.',
      ),
    appearance: appearanceSchema.optional().describe('For whoever has no look.'),
    outfit: z
      .partialRecord(z.enum(OUTFIT_SLOTS), wornSchema)
      .optional()
      .describe('What they wear, for whoever has no look.'),
    stays: z
      .array(
        z.strictObject({
          when: when.describe('Only while all of these hold. Always if left out.'),
          day: staySchema.describe('Where they are by day, from 7 to 18.'),
          evening: staySchema.optional().describe('From 18 to 23. As by day if left out.'),
          night: staySchema.optional().describe('From 23 to 7. As in the evening if left out.'),
        }),
      )
      .describe(
        'Where they live. The first that fits counts. While none does, they are not in the world: so people arrive, leave, or move.',
      ),
    scenes: z
      .array(
        z.strictObject({
          when: when.describe('Only while all of these hold for whoever talks to them.'),
          sceneId: idSchema.describe('The dialogue.'),
        }),
      )
      .describe(
        'What begins when someone talks to them: the first that fits. While none does, they only greet.',
      ),
  })
  .describe('A handcrafted person who is in every world.');
/** A resident as the data has them. */
type ResidentEntry = z.infer<typeof residentSchema>;
/** A handcrafted person who is in every world, dressed. */
export interface Resident extends Omit<ResidentEntry, 'look' | 'appearance' | 'outfit'> {
  readonly appearance: Appearance;
  readonly outfit: NonNullable<ResidentEntry['outfit']>;
  /** How they stand about. At ease if it is not set. */
  readonly manner?: Manner | undefined;
}

/** A resident with their look on. A look counts for more than clothes of their own. */
export function dressed(
  { look: named, appearance, outfit, ...rest }: ResidentEntry,
  looks: GameContent['looks'],
): Resident {
  const id = named ?? rest.id;
  const look = Object.hasOwn(looks, id) ? looks[id] : undefined;
  if (look) {
    return { ...rest, appearance: look.appearance, outfit: look.outfit, manner: look.manner };
  }
  if (named !== undefined || !appearance) {
    throw new Error(`Resident "${rest.id}" has no look: there is no "${id}" in looks.json.`);
  }
  return { ...rest, appearance, outfit: outfit ?? {} };
}

/** A resident and where they are now. */
export interface ResidentPlace extends Spot {
  readonly resident: Resident;
  /** The settlement they are in, if any. */
  readonly settlementId?: string;
  /** Whether they are behind a door, so that nobody can see or talk to them. */
  readonly indoors: boolean;
  /** What they do there, if a tableau says so. */
  readonly doing?: TableauDoing;
}

/** Where every resident who is in the world is now. */
export function residentPlaces(state: GameState, content: GameContent): ResidentPlace[] {
  return Object.values(content.residents).flatMap((r) => residentPlace(state, content, r) ?? []);
}

/** Where a resident is now, or undefined while they are not in the world. */
export function residentPlace(
  state: GameState,
  content: GameContent,
  resident: Resident,
): ResidentPlace | undefined {
  if (isElsewhere(state, content, resident.id)) return undefined;
  const escorted = escortedPlace(state, content, resident.id);
  if (escorted) return { resident, ...escorted, indoors: false };
  // What the story has them do now counts for more than where they live.
  const role = roleOf(state, content, resident.id);
  const stay: Stay | undefined = role ? role.place : stayOf(state, content, resident);
  const place = stay?.patrol ? stay.patrol[turnOfRound(state, stay)] : stay;
  const spot = place && findPlace(state, content, place);
  if (!stay || !place || !spot) return undefined;
  const settlementId =
    place.settlement === undefined ? undefined : settlementOf(state, content, place.settlement);
  return {
    resident,
    ...(settlementId !== undefined && { settlementId }),
    ...spot,
    indoors: stay.indoors ?? false,
    ...(role && { doing: role.doing }),
  };
}

/** Where someone spends this part of the day. */
function stayOf(state: GameState, content: GameContent, resident: Resident): Stay | undefined {
  const life = resident.stays.find((s) => allHold(s.when, state, content));
  if (!life) return undefined;
  const { hour } = clockAt(state.hour);
  if (hour >= WORK_FROM && hour < WORK_UNTIL) return life.day;
  const evening = life.evening ?? life.day;
  return hour >= WORK_UNTIL && hour < BED_FROM ? evening : (life.night ?? evening);
}

/** Which place of their round someone is at, by the clock, so that everyone sees the same. */
function turnOfRound(state: GameState, { patrol, minutes = ROUND_MINUTES }: Stay): number {
  return Math.floor((state.hour * 60 + state.minute) / minutes) % (patrol?.length ?? 1);
}

/** The dialogue that someone of the party would have with a resident now, if any. */
export function sceneWith(
  state: GameState,
  content: GameContent,
  resident: Resident,
  who?: Parameters<typeof allHold>[3],
): string | undefined {
  // Whoever is with the party has things to say of their own.
  const scenes = state.party.includes(resident.id)
    ? (content.companions[resident.id]?.scenes ?? [])
    : resident.scenes;
  return scenes.find((s) => allHold(s.when, state, content, who))?.sceneId;
}

/** Begins the dialogue of a resident who is near. */
export function talk(turn: Turn, residentId: string, by?: string): void {
  const { state, content } = turn;
  const speaker = memberOf(state, by);
  const resident = Object.hasOwn(content.residents, residentId)
    ? content.residents[residentId]
    : undefined;
  const place = resident && residentPlace(state, content, resident);
  const isHere = place && !place.indoors && isNear(state, place);
  if (!resident || (!isHere && !state.party.includes(residentId))) {
    throw new Error(`"${residentId}" is not here.`);
  }
  const sceneId = sceneWith(state, content, resident, speaker);
  if (sceneId === undefined) throw new Error(`"${residentId}" has nothing to say.`);
  startScene(turn, sceneId, { by: speaker.id, with: { kind: 'person', id: residentId } });
}

/** Whether someone is near: in the same settlement, or not far from the party. */
function isNear(state: GameState, { settlementId, x, z }: ResidentPlace): boolean {
  if (state.inTown && state.placeId === settlementId) return true;
  return (state.position.x - x) ** 2 + (state.position.z - z) ** 2 <= TALK_WITHIN ** 2;
}

/** The spot beside a building or thing of a settlement, on ground where one can stand. */
export function hauntSpot(
  state: GameState,
  settlementId: string,
  { at, aside }: z.infer<typeof hauntSchema>,
): Spot {
  const land = landOf(state);
  const plan = land.planOf(settlementId);
  const building = plan.buildings.find((b) => b.use === at);
  const fixture = plan.fixtures.find((f) => f.kind === at);
  // Every settlement has houses, so there is always somewhere.
  const thing = building ?? fixture ?? plan.buildings[0];
  if (!thing) throw new Error(`The settlement "${settlementId}" is empty.`);
  return beside(land, thing, aside);
}
