/**
 * What a wolf looks like: the measures of its body, and a coat of its own for
 * each. It is built with the same bones, legs, and fur as the dogs (dog.ts);
 * what differs is listed here as numbers.
 *
 * Depends on: dogRig.ts, random.ts.
 */
import { hash } from '../random';
import type { BeastLooks, DogSize } from './dogRig';

/**
 * The build of a wolf, as shares of its height at the shoulder: long legs, a
 * deep but narrow chest, and a long head that is small for a dog's here.
 */
const BUILD = {
  shoulder: 0.75,
  hip: 0.77,
  half: 0.4,
  apart: 0.105,
  wide: 0.158,
  deep: 0.2,
  skull: 0.128,
  muzzle: 0.2,
  jaws: 0.084,
  neck: 0.27,
  tail: 0.58,
} as const;
/** How much bigger the head of an old wolf is, and how much heavier its body. */
const OLD = { skull: 1.04, wide: 1.12, deep: 1.05 } as const;
/** How much one wolf differs from the next, as a share of each measure. */
const VARIES = 0.05;

/** The coats wolves are born with: the main colour, the dark guard hairs, and the pale parts. */
const COATS = [
  ['#7d7468', '#2e2a2a', '#cfc3ac'],
  ['#8a7a64', '#38302a', '#d8c8a8'],
  ['#6c6a6c', '#26262c', '#c0bcb4'],
  ['#8c6e50', '#3a2c26', '#d4be9a'],
  ['#565254', '#1e1c20', '#a09a92'],
] as const;
/** The coat of an old wolf. */
const OLD_COAT = ['#8b8986', '#3c3a40', '#dcd8cc'] as const;
/** Yellow, from straw to amber. */
const EYES = ['#e8c04a', '#dca838', '#e6d070'] as const;

/** Works out the measures of a wolf that stands `height` metres at the shoulder. */
function wolfSize(height: number, old: boolean, seed: number): DogSize {
  const vary = (salt: number): number => 1 + (hash(seed, salt, 7) - 0.5) * 2 * VARIES;
  const h = height * vary(1);
  const grown = old ? OLD : { skull: 1, wide: 1, deep: 1 };
  const shoulder = h * BUILD.shoulder;
  const hip = h * BUILD.hip;
  const deep = h * BUILD.deep * grown.deep;
  const skull = h * BUILD.skull * grown.skull;
  return {
    shoulder,
    hip,
    half: h * BUILD.half * vary(2),
    apart: h * BUILD.apart * grown.wide,
    wide: h * BUILD.wide * grown.wide * vary(3),
    deep,
    middle: h * 0.98 - deep,
    skull,
    muzzle: h * BUILD.muzzle * vary(4),
    jaws: h * BUILD.jaws * grown.skull,
    neck: h * BUILD.neck,
    tail: h * BUILD.tail,
    front: [shoulder * 0.48, shoulder * 0.52],
    hind: [hip * 0.44, hip * 0.42, hip * 0.3],
    eye: { at: [skull * 0.55, skull * 0.24, skull * 0.68], radius: skull * 0.215 },
    snarls: true,
  };
}

/**
 * The looks of a wolf of a height in metres, the same every time for a seed.
 * An `old` one is grey about the face, scarred, and has a torn ear.
 */
export function wolfLooks(height: number, old: boolean, seed: number): BeastLooks {
  const [main, second, pale] = old
    ? OLD_COAT
    : (COATS[Math.floor(hash(seed, 11) * COATS.length)] ?? COATS[0]);
  return {
    height: Math.round(height * 100),
    length: 1,
    girth: 1,
    muzzle: 1,
    jaws: 1,
    ears: 'upright',
    tail: 1,
    coat: 'saddle',
    fur: 'long',
    main,
    second,
    pale,
    eyes: old ? '#e2cc80' : (EYES[Math.floor(hash(seed, 12) * EYES.length)] ?? EYES[0]),
    underbite: false,
    closedEye: 'none',
    sculpt: 'fine',
    wild: {
      size: wolfSize(height, old, seed),
      shaggy: old ? 1.75 : 1.5 + hash(seed, 13) * 0.25,
      grey: old ? 1 : hash(seed, 14) * 0.25,
      scarred: old,
    },
  };
}
