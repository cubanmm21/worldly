/**
 * Animals that live among people, by name. The first are three dogs in the
 * first village of every world (docs/design/people.md). Core knows who they
 * are, where they belong, and what happens when they are petted; how they
 * run about between is only for the eye, and is up to the stage.
 *
 * Depends on: schema.ts (Zod), appearance.ts, conditions.ts, content.ts, ids.ts,
 * places.ts, residents.ts, scene.ts, turn.ts.
 */
import { colourSchema } from './appearance';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema, nameSchema } from './ids';
import { findPlace, placeSchema } from './places';
import { hauntSchema, hauntSpot, type Spot } from './residents';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import type { Turn } from './turn';

/** How a coat is marked. */
export const COATS = ['brindle', 'patched', 'saddle'] as const;
/** How ears are carried. */
export const EAR_KINDS = ['sideways', 'folded', 'upright'] as const;
/** How finely a dog is modelled. */
export const SCULPTS = ['plain', 'fine'] as const;
/** How an animal spends its days. */
export const TEMPERS = ['lively', 'watchful', 'wandering'] as const;

/** How long the fur of a dog can be. */
export const FURS = ['short', 'long'] as const;

const share = (what: string): z.ZodNumber => z.number().min(0.3).max(2).describe(what);

/** Schema for how a dog is built and marked. */
export const dogLooksSchema = z
  .strictObject({
    height: z.int().min(20).max(90).describe('Height at the shoulder, in centimetres.'),
    length: share('Length of the body, as a share of the height.'),
    girth: share('How stocky it is: 1 is usual.'),
    muzzle: share('Length of the muzzle: 1 is usual.'),
    jaws: share('Width of the muzzle: 1 is usual.'),
    ears: z.enum(EAR_KINDS).describe('How the ears are carried.'),
    tail: share('Length of the tail: 1 is usual.'),
    tailBend: z
      .int()
      .min(-120)
      .max(120)
      .optional()
      .describe(
        'A kink in the tail, in degrees toward the right of the animal, or below 0 to its left. A tail with one is as thick at its tip as a stub. Left out for a straight tail.',
      ),
    coat: z.enum(COATS).describe('How the coat is marked.'),
    fur: z
      .enum(FURS)
      .optional()
      .describe(
        'How long the fur is. "long" has a ruff, tufted cheeks and thighs, and a bushy tail; only the fine sculpt shows it. Left out for "short".',
      ),
    main: colourSchema.describe('The colour of most of the coat.'),
    second: colourSchema.describe('The colour of its markings.'),
    pale: colourSchema.describe('The colour of the chest and other light parts.'),
    eyes: colourSchema,
    underbite: z.boolean().describe('Whether the lower teeth always show.'),
    closedEye: z.enum(['none', 'left', 'right']).describe('An eye that is closed for good.'),
    sculpt: z
      .enum(SCULPTS)
      .optional()
      .describe(
        'How finely it is modelled. "fine" has a sculpted face, eyes that blink, legs with shaped joints, paws with toes, and a coat painted in finer pixels. Left out for "plain".',
      ),
    collar: z
      .strictObject({
        colour: colourSchema,
        bow: colourSchema.optional().describe('A bow on it.'),
        tag: colourSchema.optional().describe('A tag hanging from it.'),
      })
      .optional()
      .describe('Left out for a stray.'),
  })
  .describe('How a dog is built and marked.');
/** How a dog is built and marked. */
export type DogLooks = z.infer<typeof dogLooksSchema>;

/** Schema for one animal. */
export const animalSchema = z
  .strictObject({
    id: idSchema.describe('Unique animal ID.'),
    name: nameSchema.describe('Name shown to the player.'),
    home: z.enum(['start']).describe('Which settlement: "start" is the first village.'),
    looks: dogLooksSchema,
    temper: z.enum(TEMPERS).describe('How it spends its days.'),
    nights: z.enum(['indoors', 'outdoors']).describe('Where it sleeps.'),
    people: z.array(idSchema).max(8).describe('The residents it loves best. Empty for a stray.'),
    haunt: hauntSchema.describe('Where it belongs, and comes back to.'),
    sceneId: idSchema.describe('What happens when the player pets it.'),
    stays: z
      .array(
        z.strictObject({
          when: z.array(conditionSchema).min(1).describe('Every condition must hold.'),
          place: placeSchema,
          doing: z
            .enum(['sit', 'lie'])
            .optional()
            .describe('It keeps to that spot and does this. Left out, it only belongs there.'),
        }),
      )
      .min(1)
      .optional()
      .describe('Where the story has it instead. The first that fits counts.'),
  })
  .describe('An animal that is in every world.');
/** An animal that is in every world. */
export type Animal = z.infer<typeof animalSchema>;

/** An animal and the spot it belongs to. */
export interface AnimalPlace extends Spot {
  readonly animal: Animal;
  readonly settlementId: string;
  /** What it does there and nowhere else, if the story says so. */
  readonly keeps?: 'sit' | 'lie' | undefined;
}

/** Where every animal belongs. */
export function animalPlaces(state: GameState, content: GameContent): AnimalPlace[] {
  const settlementId = state.world.startId;
  return Object.values(content.animals).map((animal) => {
    const stay = animal.stays?.find((s) => allHold(s.when, state, content));
    const spot = stay && findPlace(state, content, stay.place);
    return {
      animal,
      settlementId,
      ...(spot ?? hauntSpot(state, settlementId, animal.haunt)),
      ...(spot && { keeps: stay.doing }),
    };
  });
}

/** Pets an animal of the settlement the player is in. */
export function pet(turn: Turn, animalId: string, by?: string): void {
  const { state, content } = turn;
  const animal = Object.hasOwn(content.animals, animalId) ? content.animals[animalId] : undefined;
  if (!animal || !state.inTown || state.placeId !== state.world.startId) {
    throw new Error(`"${animalId}" is not here.`);
  }
  startScene(turn, animal.sceneId, { by, with: { kind: 'animal', id: animalId } });
}
