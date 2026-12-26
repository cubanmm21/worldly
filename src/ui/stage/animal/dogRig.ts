/**
 * A dog's measures and skeleton. The body bends between chest and hips, and has
 * a neck, head, jaw, two ears, two upper eyelids, and a tail in four links. Each leg
 * has three joints; hind legs bend forward at the knee and back at the hock,
 * and have a fourth joint at the toes, so that the foot lies flat when the
 * dog sits. Lids and toes move only finely sculpted dogs.
 *
 * Space: metres, the dog faces +Z, and the ground is at 0.
 *
 * Depends on: core/animals.ts, figure/sculpt.ts (types), figure/skeleton.ts.
 */
import type { DogLooks } from '../../../core/animals';
import type { Weights } from '../figure/sculpt';
import { buildRig, type BoneSpec, type Rig } from '../figure/skeleton';

/** The four legs, left before right, front before back. */
export const LEGS = ['FL', 'FR', 'HL', 'HR'] as const;
/** One of the four legs. */
export type Leg = (typeof LEGS)[number];
/** How many links the tail has. */
export const TAIL_LINKS = 4;

/** Everything about a dog's size, in metres. */
export interface DogSize {
  /** Height of the joints at the top of the front and hind legs. */
  readonly shoulder: number;
  readonly hip: number;
  /** Half the distance between front and hind legs. */
  readonly half: number;
  /** Half the width between a pair of legs. */
  readonly apart: number;
  /** Half the width and depth of the chest. */
  readonly wide: number;
  readonly deep: number;
  /** Height of the middle of the body. */
  readonly middle: number;
  /** Radius of the skull. */
  readonly skull: number;
  readonly muzzle: number;
  readonly jaws: number;
  readonly neck: number;
  readonly tail: number;
  /** Lengths of the parts of the legs, from the top down. */
  readonly front: readonly [number, number];
  readonly hind: readonly [number, number, number];
  /** Where the left eye is, from the middle of the skull, and its radius, if not where a dog has it (see `eyeOf`). */
  readonly eye?: { readonly at: readonly [number, number, number]; readonly radius: number };
  /** Whether its lips draw back from its teeth: then there is a bone for them, "snarl". */
  readonly snarls?: true;
}

/**
 * What makes a wild beast of a dog. It is not part of a dog's data: only the
 * stage knows it (wolf.ts), and an animal without it is sculpted exactly as ever.
 */
export interface Wild {
  /** Its measures, instead of those worked out from its height. */
  readonly size: DogSize;
  /** How much longer the fur of its ruff, back, and tail is than a long-haired dog's. */
  readonly shaggy: number;
  /** How far its face has gone grey, 0 to 1. */
  readonly grey: number;
  /** Old scars across its face and shoulder, and a torn right ear. */
  readonly scarred: boolean;
}

/** The looks of a dog, or of a wild beast built like one. */
export type BeastLooks = DogLooks & { readonly wild?: Wild };

/** Works out a dog's size. Heads are a little large, like those of people here. */
export function sizeOf(looks: BeastLooks): DogSize {
  if (looks.wild) return looks.wild.size;
  const h = looks.height / 100;
  const deep = h * 0.25 * (0.55 + 0.45 * looks.girth);
  const shoulder = h * 0.74;
  const hip = h * 0.76;
  return {
    shoulder,
    hip,
    half: h * looks.length * 0.36,
    apart: h * 0.145 * looks.girth,
    wide: h * 0.195 * looks.girth,
    deep,
    middle: h * 0.98 - deep,
    // Small dogs have bigger heads for their size.
    skull: h * 0.17 + 0.03,
    muzzle: (h * 0.2 + 0.03) * looks.muzzle,
    jaws: (h * 0.085 + 0.016) * looks.jaws,
    neck: h * 0.24,
    tail: h * 0.62 * looks.tail,
    front: [shoulder * 0.48, shoulder * 0.52],
    hind: [hip * 0.44, hip * 0.42, hip * 0.3],
  };
}

/** Where the joints of a hind leg are at rest, seen from the side, as [height, forward]. */
export function hindRest({ hip, hind }: DogSize): readonly (readonly [number, number])[] {
  const hock = [hind[2], -hip * 0.2] as const;
  // The knee sits where both bones reach, on the front side.
  return [[hip, 0], bend([hip, 0], hock, hind[0], hind[1], 1), hock, [0, -hip * 0.16]];
}

/** The joint between two bones that join two points; `forward` is 1 to bend it ahead, -1 behind. */
export function bend(
  [ay, az]: readonly [number, number],
  [by, bz]: readonly [number, number],
  first: number,
  second: number,
  forward: 1 | -1,
): readonly [number, number] {
  const far = Math.hypot(by - ay, bz - az) || 0.001;
  const reach = Math.min(far, (first + second) * 0.999);
  const along = (first * first - second * second + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, first * first - along * along)) * forward;
  const [dy, dz] = [(by - ay) / far, (bz - az) / far];
  // Straight down the leg, out to the front is +Z.
  return [ay + dy * along + dz * out, az + dz * along - dy * out];
}

/** Where the neck leaves the body, and the head sits, in the bind pose. */
export const neckRoot = (d: DogSize): readonly [number, number] => [
  d.middle + d.deep * 0.45,
  d.half + d.deep * 0.25,
];
/** The middle of the skull in the bind pose, as [height, forward]. */
export const headAt = (d: DogSize): readonly [number, number] => {
  const [y, z] = neckRoot(d);
  return [y + d.neck * 0.86, z + d.neck * 0.5];
};
/**
 * The middle and the radius of a finely sculpted eye, from the middle of the
 * skull. The upper lid turns about this point to blink. `side` is 1 for the left.
 */
export const eyeOf = (
  d: DogSize,
  side: 1 | -1,
): { readonly at: readonly [number, number, number]; readonly radius: number } =>
  d.eye
    ? { at: [side * d.eye.at[0], d.eye.at[1], d.eye.at[2]], radius: d.eye.radius }
    : {
        at: [side * d.skull * 0.6, d.skull * 0.2, d.skull * 0.64],
        radius: d.skull * 0.265,
      };
/** The middle of the line where the lips meet, from the middle of the skull: the lips draw back from here. */
export const snarlAt = (d: DogSize): readonly [number, number, number] => [
  0,
  -d.skull * 0.26 - d.jaws * 0.52,
  d.skull * 0.85 + d.muzzle * 0.5,
];
/** Where the tail begins, as [height, forward]. */
export const tailRoot = (d: DogSize): readonly [number, number] => [
  d.middle + d.deep * 0.55,
  -d.half - d.deep * 0.62,
];

/** How far before and behind its middle the back bends: at the last ribs, and at the loins. */
export const bendsAt = (d: DogSize): number => d.half * 0.3;

/** Which bones carry a point of the trunk, by how far forward it is. */
export function trunkAt(d: DogSize, z: number): Weights {
  const share = (from: number, to: number, at: number): number => {
    const t = Math.max(0, Math.min(1, (at - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const chest = share(-0.05, 0.75, z / d.half);
  const rump = share(-0.05, 0.75, -z / d.half);
  const middle = Math.max(0, 1 - chest - rump);
  return [
    ['chest', chest],
    ['body', middle],
    ['rump', rump],
  ];
}

/** Makes the bones of a dog. */
export function dogRig(d: DogSize): Rig {
  const [ny, nz] = neckRoot(d);
  const [hy, hz] = headAt(d);
  const [ty, tz] = tailRoot(d);
  const [, knee, hock, toe] = hindRest(d);
  const bones: BoneSpec[] = [
    { name: 'body', parent: null, at: [0, d.middle, 0] },
    { name: 'chest', parent: 'body', at: [0, 0, bendsAt(d)] },
    { name: 'rump', parent: 'body', at: [0, 0, -bendsAt(d)] },
    { name: 'neck', parent: 'chest', at: [0, ny - d.middle, nz - bendsAt(d)] },
    { name: 'head', parent: 'neck', at: [0, hy - ny, hz - nz] },
    { name: 'jaw', parent: 'head', at: [0, -d.skull * 0.42, d.skull * 0.35] },
    { name: 'earL', parent: 'head', at: [d.skull * 0.62, d.skull * 0.66, -d.skull * 0.1] },
    { name: 'earR', parent: 'head', at: [-d.skull * 0.62, d.skull * 0.66, -d.skull * 0.1] },
    { name: 'lidL', parent: 'head', at: eyeOf(d, 1).at },
    { name: 'lidR', parent: 'head', at: eyeOf(d, -1).at },
  ];
  for (let i = 0; i < TAIL_LINKS; i++) {
    bones.push({
      name: `tail${i}`,
      parent: i === 0 ? 'rump' : `tail${i - 1}`,
      at: i === 0 ? [0, ty - d.middle, tz + bendsAt(d)] : [0, 0, -d.tail / TAIL_LINKS],
    });
  }
  for (const leg of LEGS) {
    const x = leg.endsWith('L') ? d.apart : -d.apart;
    if (leg.startsWith('F')) {
      bones.push(
        {
          name: `upper${leg}`,
          parent: 'chest',
          at: [x, d.shoulder - d.middle, d.half - bendsAt(d)],
        },
        { name: `lower${leg}`, parent: `upper${leg}`, at: [0, -d.front[0], 0] },
        { name: `paw${leg}`, parent: `lower${leg}`, at: [0, -d.front[1] + d.shoulder * 0.08, 0] },
      );
    } else if (knee && hock && toe) {
      bones.push(
        { name: `upper${leg}`, parent: 'rump', at: [x, d.hip - d.middle, bendsAt(d) - d.half] },
        { name: `lower${leg}`, parent: `upper${leg}`, at: [0, knee[0] - d.hip, knee[1]] },
        { name: `paw${leg}`, parent: `lower${leg}`, at: [0, hock[0] - knee[0], hock[1] - knee[1]] },
        { name: `toe${leg}`, parent: `paw${leg}`, at: [0, toe[0] - hock[0], toe[1] - hock[1]] },
      );
    }
  }
  if (d.snarls) bones.push({ name: 'snarl', parent: 'head', at: snarlAt(d) });
  return buildRig(bones);
}
