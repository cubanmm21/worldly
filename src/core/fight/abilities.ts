/**
 * Abilities: what a class teaches for a fight. Their numbers and words are
 * data (src/content/data/abilities.json); what each one does is a rule in
 * acting.ts or tricks.ts, found by its `does`.
 *
 * Depends on: schema.ts (Zod), ids.ts, attributes.ts; conditions.ts of this
 * folder.
 */
import { skillSchema } from '../attributes';
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';
import { CONDITIONS } from './conditions';

/**
 * What an ability does. Each has a rule in acting.ts or tricks.ts:
 * - `shove`, `whirl`, `charge`: the Fighter's.
 * - `stance`: gives whoever uses it a condition, such as holding the line.
 * - `strike`: a blow or a shot that is better, worse, or leaves something behind.
 * - `hinder`: no blow, but a condition for an enemy, or for everyone around a spot.
 * - `mend`: gives health back, to oneself or to a friend.
 */
export const ABILITY_KINDS = [
  'shove',
  'whirl',
  'charge',
  'stance',
  'strike',
  'hinder',
  'mend',
] as const;

/** What can be seen where an ability lands. How each looks is up to the stage. */
export const SHOWN = ['dirt', 'flash', 'frost'] as const;
/** What can be seen where an ability lands. */
export type Shown = (typeof SHOWN)[number];

/** Schema for one ability. */
export const abilitySchema = z
  .strictObject({
    id: idSchema.describe('Unique ability ID, e.g. "whirl". Its icon is the asset "fight.<id>".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: z.string().min(1).max(300).describe('One or two sentences for the player.'),
    classId: idSchema.describe('The class that teaches it.'),
    rank: z.int().min(1).max(6).describe('The class rank at which it is learned.'),
    does: z.enum(ABILITY_KINDS).describe('Which rule it follows.'),
    takes: z.enum(['action', 'quick']).describe('What it takes of a turn.'),
    stamina: z.int().min(0).max(10).describe('What it costs.'),
    metres: z
      .number()
      .min(0)
      .max(24)
      .describe('How far it pushes, runs, or reaches, in metres. 0 if it does not.'),
    damage: z
      .number()
      .min(0)
      .max(3)
      .describe('Its damage as a share of an ordinary hit. 0 if it does none.'),
    gives: z
      .strictObject({
        condition: z.enum(CONDITIONS).describe('The condition.'),
        turns: z.int().min(1).max(9).describe('For how many of their own turns.'),
      })
      .optional()
      .describe('What it leaves: on whoever is hit or hindered, or on whoever takes a stance.'),
    aim: z
      .int()
      .min(-50)
      .max(50)
      .optional()
      .describe('For a strike: added to the chance to hit, in percent.'),
    weapon: z
      .enum(['bow', 'arms'])
      .optional()
      .describe('For a strike: it needs a bow in hand, or anything but a bow.'),
    still: z
      .literal(true)
      .optional()
      .describe('It needs half of the movement of a turn, and takes all that is left.'),
    seesPast: z.literal(true).optional().describe('For a strike: half cover does not count.'),
    test: z
      .strictObject({
        skill: skillSchema.describe('What it is done with.'),
        base: z.int().min(5).max(95).describe('The chance against an equal, in percent.'),
        dark: z.int().min(0).max(50).optional().describe('Added to it at night, in percent.'),
      })
      .optional()
      .describe('For hindering: a skill against the Grace of the target. Certain without it.'),
    radius: z
      .number()
      .min(0.5)
      .max(5)
      .optional()
      .describe('For hindering: it falls on a spot, and on everyone this near to it, friends too.'),
    shows: z.enum(SHOWN).optional().describe('What can be seen where it lands.'),
    heals: z
      .strictObject({
        health: z.int().min(1).max(60).describe('Health it gives back.'),
        skill: skillSchema.describe('A skill whose bonus is added.'),
        bandage: z.boolean().describe('Whether it uses up a bandage.'),
      })
      .optional()
      .describe('For mending.'),
  })
  .refine((a) => a.does !== 'stance' || a.gives, 'A stance needs "gives".')
  .refine((a) => a.does !== 'hinder' || a.gives, 'Hindering needs "gives".')
  .refine((a) => a.does !== 'mend' || a.heals, 'Mending needs "heals".')
  .describe('Something a class teaches for a fight.');
/** Something a class teaches for a fight. */
export type Ability = z.infer<typeof abilitySchema>;

/** What someone must point at to use an ability. */
export type AimedAt = 'nothing' | 'enemy' | 'friend' | 'spot' | 'way';

/** What an ability is aimed at. */
export function aimedAt(ability: Ability): AimedAt {
  switch (ability.does) {
    case 'whirl':
    case 'stance':
      return 'nothing';
    case 'shove':
    case 'strike':
      return 'enemy';
    case 'charge':
      return 'way';
    case 'hinder':
      return ability.radius === undefined ? 'enemy' : 'spot';
    case 'mend':
      return ability.metres > 0 ? 'friend' : 'nothing';
  }
}

/** The abilities someone has at a rank of a class. */
export function abilitiesOf(
  data: Readonly<Record<string, Ability>>,
  classId: string,
  rank: number,
): Ability[] {
  return Object.values(data).filter((a) => a.classId === classId && a.rank <= rank);
}
