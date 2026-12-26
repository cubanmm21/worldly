/**
 * Abilities: what a class teaches for a fight. Their numbers and words are
 * data (src/content/data/abilities.json); what each one does is a rule in
 * acting.ts, found by its `does`.
 *
 * Depends on: schema.ts (Zod), ids.ts.
 */
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';

/** What an ability does. Each has a rule in acting.ts. */
export const ABILITY_KINDS = ['shove', 'whirl', 'charge', 'hold'] as const;

/** Schema for one ability. */
export const abilitySchema = z
  .strictObject({
    id: idSchema.describe('Unique ability ID, e.g. "whirl".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: z.string().min(1).max(300).describe('One or two sentences for the player.'),
    classId: idSchema.describe('The class that teaches it.'),
    rank: z.int().min(1).max(6).describe('The class rank at which it is learned.'),
    does: z.enum(ABILITY_KINDS).describe('Which rule it follows.'),
    stamina: z.int().min(0).max(10).describe('What it costs.'),
    metres: z
      .number()
      .min(0)
      .max(12)
      .describe('How far it pushes, runs, or reaches, in metres. 0 if it does not.'),
    damage: z
      .number()
      .min(0)
      .max(3)
      .describe('Its damage as a share of an ordinary hit. 0 if it does none.'),
  })
  .describe('Something a class teaches for a fight.');
/** Something a class teaches for a fight. */
export type Ability = z.infer<typeof abilitySchema>;

/** The abilities someone has at a rank of a class. */
export function abilitiesOf(
  data: Readonly<Record<string, Ability>>,
  classId: string,
  rank: number,
): Ability[] {
  return Object.values(data).filter((a) => a.classId === classId && a.rank <= rank);
}
