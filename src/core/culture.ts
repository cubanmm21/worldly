/**
 * Cultures: the invented peoples of the world. A culture decides what people
 * and places are called, which lands its country tends to have, what its
 * ruler is called, and which regional class it teaches.
 *
 * Culture data is in src/content/data/cultures.json, validated with
 * `cultureSchema`. This file also makes names from it.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts.
 */
import type { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import { z } from './schema';

/** The kinds of land a region can have. */
export const TERRAINS = ['plains', 'forest', 'hills', 'mountains', 'marsh', 'steppe'] as const;

/** Schema for a kind of land. */
export const terrainSchema = z.enum(TERRAINS);

/** A kind of land. */
export type Terrain = (typeof TERRAINS)[number];

/** Schema for one culture. */
export const cultureSchema = z
  .strictObject({
    id: idSchema.describe('Unique culture ID, e.g. "kaihara".'),
    name: nameSchema.describe('The homeland as people speak of it, e.g. "Kaihara".'),
    realm: z
      .literal(true)
      .optional()
      .describe('Set for one culture only: the Realm, where every game begins, always has it.'),
    people: nameSchema.describe('The people, as an adjective or noun, e.g. "Kaiharan".'),
    description: z
      .string()
      .min(1)
      .max(400)
      .describe('A sentence or two for the character creation screen.'),
    rulerTitle: nameSchema.describe('What its ruler is called, e.g. "King" or "Shogun".'),
    rulerTitles: z
      .record(nameSchema, z.array(nameSchema).min(1))
      .optional()
      .describe('Other titles, each with the given names it goes with, e.g. "Queen" with "Maud".'),
    familyFirst: z.boolean().describe('True if the family name comes before the given name.'),
    givenNames: z.array(nameSchema).min(20).describe('Given names, usable by anyone.'),
    familyNames: z.array(nameSchema).min(16).describe('Family names or bynames.'),
    countryNames: z.array(nameSchema).min(2).describe('Names its country may have.'),
    placeStarts: z.array(nameSchema).min(16).describe('First halves of place names.'),
    placeEnds: z.array(nameSchema).min(6).describe('Second halves of place names, lowercase.'),
    terrains: z
      .array(terrainSchema)
      .min(3)
      .describe('Lands its country tends to have. Repeat one to make it more likely.'),
  })
  .describe('One of the peoples of the world.');

/** One of the peoples of the world. */
export type Culture = z.infer<typeof cultureSchema>;

/** A random ruler of a culture's country: a title that goes with the name, and the name. */
export function rulerName(dice: Dice, culture: Culture): string {
  const given = dice.pick(culture.givenNames);
  const family = dice.pick(culture.familyNames);
  const other = Object.entries(culture.rulerTitles ?? {}).find(([, names]) =>
    names.includes(given),
  );
  return `${other?.[0] ?? culture.rulerTitle} ${fullName(culture, given, family)}`;
}

/** A first and a family name in the order a culture says them. */
export function fullName(culture: Culture, given: string, family: string): string {
  return culture.familyFirst ? `${family} ${given}` : `${given} ${family}`;
}

/**
 * A random place name in a culture's style that is not in `taken`, and adds
 * it there. After many clashes it falls back to a numbered name, so it always
 * finishes.
 */
export function placeName(dice: Dice, culture: Culture, taken: Set<string>): string {
  for (let attempt = 1; ; attempt++) {
    const base = `${dice.pick(culture.placeStarts)}${dice.pick(culture.placeEnds)}`;
    const name = attempt > 50 ? `${base} ${attempt}` : base;
    if (!taken.has(name)) {
      taken.add(name);
      return name;
    }
  }
}
