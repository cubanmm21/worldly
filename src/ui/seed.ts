/**
 * Random values the UI needs before a game exists: a readable world seed for
 * players who leave the seed blank, and the random suffix that makes each
 * save ID unique. They come from `crypto.getRandomValues`, never from core,
 * which stays free of randomness (all in-game chance uses the seeded RNG).
 *
 * Depends on: the Web Crypto API (available in browsers, Tauri, and Node).
 */

/** Returns `count` random 32-bit integers. Swapped for a fixed source in tests. */
export type RandomInts = (count: number) => Uint32Array;

/** Random integers from the Web Crypto API. */
export const cryptoRandom: RandomInts = (count) => crypto.getRandomValues(new Uint32Array(count));

/** First words of generated seeds. */
const SEED_ADJECTIVES = [
  'amber',
  'ashen',
  'bitter',
  'broken',
  'cold',
  'crooked',
  'dusky',
  'faded',
  'gilded',
  'grey',
  'hollow',
  'iron',
  'last',
  'lonely',
  'mossy',
  'old',
  'quiet',
  'red',
  'salt',
  'silver',
  'stone',
  'sunken',
  'thorny',
  'wild',
];

/** Second words of generated seeds. */
const SEED_NOUNS = [
  'abbey',
  'barrow',
  'bridge',
  'crown',
  'ferry',
  'field',
  'ford',
  'gate',
  'hollow',
  'heath',
  'hill',
  'keep',
  'marsh',
  'mill',
  'moor',
  'orchard',
  'road',
  'shrine',
  'tower',
  'vale',
  'well',
  'wood',
  'yard',
  'tor',
];

/** Characters used in save ID suffixes. */
const SUFFIX_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Length of the random part of a save ID. 36^4 ≈ 1.7 million possibilities. */
const SUFFIX_LENGTH = 4;

/** Longest name part of a save ID, leaving room for the suffix (IDs are at most 64). */
const MAX_SLUG_LENGTH = 40;

/**
 * Picks an item from a list using a random 32-bit integer. The tiny bias from
 * the remainder does not matter for names and IDs.
 */
function pick<T>(items: readonly T[], value: number): T {
  const item = items[value % items.length];
  if (item === undefined) {
    throw new Error('Cannot pick from an empty list.');
  }
  return item;
}

/** Makes a readable random seed, e.g. `amber-hollow-412`. */
export function randomSeed(random: RandomInts = cryptoRandom): string {
  const [a = 0, b = 0, c = 0] = random(3);
  return `${pick(SEED_ADJECTIVES, a)}-${pick(SEED_NOUNS, b)}-${100 + (c % 900)}`;
}

/**
 * Turns a character name into lowercase words joined by "-", keeping only
 * a–z and 0–9 (accents are dropped, e.g. "Élise" → "elise"). Returns
 * "character" if nothing is left.
 */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    // NFKD splits accented letters into letter + accent mark; drop the marks.
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'character' : slug;
}

/**
 * Makes a new save ID from a character name, e.g. `ada-the-bold-k3f9`. The
 * random suffix keeps two characters with the same name apart. The result
 * always passes `isValidSaveId`.
 */
export function newSaveId(name: string, random: RandomInts = cryptoRandom): string {
  const suffix = Array.from(random(SUFFIX_LENGTH), (value) => pick([...SUFFIX_CHARS], value));
  return `${slugify(name)}-${suffix.join('')}`;
}
