/**
 * Injuries: what going down in a fight leaves behind. A fight only decides who
 * gets which; healing, festering, and scars belong to medicine, later in M3.
 *
 * Depends on: schema.ts (Zod), ids.ts, attributes.ts, dice.ts.
 */
import { skillSchema } from '../attributes';
import type { Dice } from '../dice';
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';

/** What can bring someone down. The first four are what weapons do. */
export const CAUSES = [
  'cut',
  'stab',
  'crush',
  'bite',
  'bleeding',
  'fall',
  'collision',
  'water',
  'burn',
] as const;
/** Schema for what hurt someone. */
export const causeSchema = z.enum(CAUSES);
/** What hurt someone. */
export type Cause = z.infer<typeof causeSchema>;

/** Schema for one injury. */
export const injurySchema = z
  .strictObject({
    id: idSchema.describe('Unique injury ID, e.g. "cracked-ribs".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: z.string().min(1).max(300).describe('One or two sentences for the player.'),
    causes: z.array(causeSchema).min(1).describe('What can leave it.'),
    weight: z.int().min(1).max(20).describe('How likely it is among those that fit.'),
    severe: z.boolean().describe('Whether it can leave a scar.'),
    days: z.int().min(1).max(120).describe('Days to heal without treatment.'),
    skills: z
      .partialRecord(skillSchema, z.int().min(-4).max(-1))
      .describe('What it takes from skills until it heals.'),
  })
  .describe('What going down in a fight leaves behind.');
/** What going down in a fight leaves behind. */
export type Injury = z.infer<typeof injurySchema>;

/** Draws an injury that fits what brought someone down. */
export function drawInjury(
  dice: Dice,
  data: Readonly<Record<string, Injury>>,
  cause: Cause,
): Injury {
  const all = Object.values(data);
  const fitting = all.filter((i) => i.causes.includes(cause));
  return dice.weighted(fitting.length > 0 ? fitting : all, (i) => i.weight);
}
