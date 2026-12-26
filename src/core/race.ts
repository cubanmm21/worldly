/**
 * Races: the peoples a body can belong to, apart from the homeland it grew up
 * in. Two live everywhere; each homeland also has one of its own. All share
 * one human-shaped frame, so everything worn fits everyone
 * (docs/design/characters.md). The data is in src/content/data/races.json.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts, appearance.ts; character.ts
 * (attribute and skill lists).
 */
import { raceLooksSchema } from './appearance';
import { attributeSchema, skillSchema } from './attributes';
import type { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import { z } from './schema';

/** How common each kind of race is among the people of a homeland. */
const COMMON = { human: 6, everywhere: 1, homeland: 3 } as const;
/** The race most people are. */
const MOST_COMMON = 'human';

/** Schema for one race. */
export const raceSchema = z
  .strictObject({
    id: idSchema.describe('Unique race ID, e.g. "elfin".'),
    name: nameSchema.describe('Name shown to the player.'),
    cultureId: idSchema
      .optional()
      .describe('The only homeland it is found in. Left out if it lives everywhere.'),
    description: z.string().min(1).max(400).describe('Two or three sentences for the player.'),
    attributes: z
      .partialRecord(attributeSchema, z.int().min(1).max(2))
      .describe('Added to starting attributes.'),
    skills: z
      .partialRecord(skillSchema, z.int().min(1).max(2))
      .describe('Added to starting skills.'),
    extraPoints: z.int().min(0).max(3).describe('More attribute points to spend at creation.'),
    looks: raceLooksSchema,
  })
  .describe('One of the peoples a character can be born to.');
/** One of the peoples a character can be born to. */
export type Race = z.infer<typeof raceSchema>;

/** The races someone from a homeland can be, the common ones first. */
export function racesOf(races: Readonly<Record<string, Race>>, cultureId: string): Race[] {
  return Object.values(races)
    .filter((r) => r.cultureId === undefined || r.cultureId === cultureId)
    .sort((a, b) => Number(a.cultureId !== undefined) - Number(b.cultureId !== undefined));
}

/** The race of someone met in a homeland. */
export function randomRace(
  dice: Dice,
  races: Readonly<Record<string, Race>>,
  cultureId: string,
): Race {
  return dice.weighted(racesOf(races, cultureId), (r) =>
    r.id === MOST_COMMON ? COMMON.human : r.cultureId ? COMMON.homeland : COMMON.everywhere,
  );
}
