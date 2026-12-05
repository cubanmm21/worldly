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
 * A random integer from 0 to `count - 1`, without bias. It keeps only the
 * lowest bits needed to cover `count` (a bit mask) and draws again whenever
 * the result is too large (rejection sampling), so every value is equally
 * likely. A plain remainder (`value % count`) would favour small values.
 */
function randomBelow(count: number, random: RandomInts): number {
  if (!Number.isInteger(count) || count < 1 || count > 2 ** 31) {
    throw new RangeError(`Cannot pick a random number below ${count}.`);
  }
  // The smallest all-ones bit mask that covers every value below `count`.
  const mask = 2 ** Math.ceil(Math.log2(count)) - 1;
  for (;;) {
    const value = (random(1)[0] ?? 0) & mask;
    if (value < count) return value;
  }
}

/** Picks an item from a list at random, every item equally likely. */
function pick<T>(items: readonly T[], random: RandomInts): T {
  const item = items[randomBelow(items.length, random)];
  if (item === undefined) {
    throw new Error('Cannot pick from an empty list.');
  }
  return item;
}

/** Makes a readable random seed, e.g. `amber-hollow-412`. */
export function randomSeed(random: RandomInts = cryptoRandom): string {
  const adjective = pick(SEED_ADJECTIVES, random);
  const noun = pick(SEED_NOUNS, random);
  return `${adjective}-${noun}-${100 + randomBelow(900, random)}`;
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
  const chars = [...SUFFIX_CHARS];
  const suffix = Array.from({ length: SUFFIX_LENGTH }, () => pick(chars, random));
  return `${slugify(name)}-${suffix.join('')}`;
}
