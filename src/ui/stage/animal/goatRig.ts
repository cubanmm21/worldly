/**
 * A goat's measures and skeleton: one grown goat, 70 cm at the shoulder. Every
 * goat is this one. What tells them apart is the size of some of its bones
 * (goatHerd.ts): a kid has a large head and hardly any horns, a billy great
 * horns and a long beard, and only a nanny has an udder.
 *
 * Space: metres, the goat faces +Z, its left is +X, and the ground is at 0.
 *
 * Depends on: figure/skeleton.ts.
 */
import { buildRig, type BoneSpec, type Rig } from '../figure/skeleton';

/** The four legs, in the order in which they step. */
export const GOAT_LEGS = ['HL', 'FL', 'HR', 'FR'] as const;
/** One of the four legs. */
export type GoatLeg = (typeof GOAT_LEGS)[number];

/** A joint seen from the side: height and forward, in metres. */
export type Joint2 = readonly [number, number];

/** Where joints are when a goat stands still. */
export const GOAT = {
  /** The middle of the body, and how far before and behind it the back bends. */
  middle: 0.54,
  bends: 0.1,
  neck: [0.585, 0.31],
  neck2: [0.735, 0.385],
  /** Where the head sits on the neck, and how far the nose points below level, in radians. */
  poll: [0.885, 0.43],
  nose: 0.62,
  tail: [0.665, -0.355],
  udder: [0.4, -0.19],
  /** Half the width between a pair of legs. */
  apart: { front: 0.078, hind: 0.088 },
  /** Shoulder, knee, and fetlock; and hip, stifle, hock, and fetlock. */
  front: [
    [0.56, 0.21],
    [0.305, 0.225],
    [0.085, 0.222],
  ],
  hind: [
    [0.6, -0.21],
    [0.425, -0.15],
    [0.275, -0.325],
    [0.085, -0.3],
  ],
} as const;

/** The eye on the left, from the poll, in the space of the head, and its radius. */
export const GOAT_EYE = { at: [0.0425, 0.026, 0.06], radius: 0.0215 } as const;

const gap = (to: Joint2, from: Joint2): Joint2 => [to[0] - from[0], to[1] - from[1]];

/** Makes the bones of a goat. */
export function goatRig(): Rig {
  const { middle, bends, neck, neck2, poll, tail, udder } = GOAT;
  const chest: Joint2 = [middle, bends];
  const rump: Joint2 = [middle, -bends];
  const at = (to: Joint2, from: Joint2, x = 0): readonly [number, number, number] => [
    x,
    ...gap(to, from),
  ];
  const [ex, ey, ez] = GOAT_EYE.at;
  const bones: BoneSpec[] = [
    { name: 'body', parent: null, at: [0, middle, 0] },
    { name: 'chest', parent: 'body', at: [0, 0, bends] },
    { name: 'rump', parent: 'body', at: [0, 0, -bends] },
    { name: 'neck', parent: 'chest', at: at(neck, chest) },
    { name: 'neck2', parent: 'neck', at: at(neck2, neck) },
    { name: 'collar', parent: 'neck2', at: [0, 0, 0] },
    { name: 'head', parent: 'neck2', at: at(poll, neck2), pitch: GOAT.nose },
    { name: 'jaw', parent: 'head', at: [0, -0.034, 0.03] },
    { name: 'beard', parent: 'jaw', at: [0, -0.024, 0.115] },
    { name: 'horns', parent: 'head', at: [0, 0.05, 0.012] },
    { name: 'earL', parent: 'head', at: [0.05, 0.034, -0.004] },
    { name: 'earR', parent: 'head', at: [-0.05, 0.034, -0.004] },
    { name: 'lidL', parent: 'head', at: [ex, ey, ez] },
    { name: 'lidR', parent: 'head', at: [-ex, ey, ez] },
    { name: 'tail', parent: 'rump', at: at(tail, rump) },
    { name: 'udder', parent: 'rump', at: at(udder, rump) },
  ];
  for (const leg of GOAT_LEGS) {
    const front = leg.startsWith('F');
    const side = leg.endsWith('L') ? 1 : -1;
    const joints: readonly Joint2[] = front ? GOAT.front : GOAT.hind;
    const x = side * (front ? GOAT.apart.front : GOAT.apart.hind);
    joints.forEach((joint, i) => {
      const above = joints[i - 1];
      bones.push({
        name: `${leg}${i}`,
        parent: above ? `${leg}${i - 1}` : front ? 'chest' : 'rump',
        at: above ? at(joint, above) : at(joint, front ? chest : rump, x),
      });
    });
  }
  return buildRig(bones);
}
