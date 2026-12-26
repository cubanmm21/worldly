/**
 * Greetings: the short lines townsfolk say in passing. They are data
 * (src/content/data/greetings.json) and change nothing in the game.
 *
 * Depends on: schema.ts (Zod), ids.ts; character.ts (type).
 */
import { idSchema } from './ids';
import type { Character } from './character';
import { z } from './schema';

const hourOfDay = z.int().min(0).max(23);

/** Schema for one greeting. */
export const greetingSchema = z
  .strictObject({
    id: idSchema.describe('Unique greeting ID.'),
    text: z.string().min(1).max(90).describe('One short line, said in passing.'),
    from: hourOfDay.describe('The first hour of the day it suits.'),
    until: hourOfDay.describe('The hour from which it no longer suits. May be past midnight.'),
    trait: idSchema.optional().describe('Only said to someone with this trait.'),
    race: idSchema.optional().describe('Only said to someone of this race.'),
  })
  .describe('A line townsfolk say in passing.');
/** A line townsfolk say in passing. */
export type Greeting = z.infer<typeof greetingSchema>;

/** Whether a greeting suits an hour of the day and the person greeted. */
export function suits(greeting: Greeting, hour: number, to: Character): boolean {
  const { from, until, trait, race } = greeting;
  if (trait !== undefined && !to.traits.includes(trait)) return false;
  if (race !== undefined && to.raceId !== race) return false;
  return from < until ? hour >= from && hour < until : hour >= from || hour < until;
}
