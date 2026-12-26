/**
 * What a person is made of when they are limp (ragdoll.ts): their heavy points, and
 * how far each joint gives. Scrattlings share the skeleton, and so this list.
 *
 * Depends on: ragdoll.ts (types), skeleton.ts.
 */
import type { Limp, LimpBone, LimpPoint } from '../ragdoll';
import { SIDES, sign, type Side } from './skeleton';

const other = (side: Side): Side => (side === 'L' ? 'R' : 'L');

const points: Record<string, LimpPoint> = {
  waist: { bone: 'spine', at: [0, 0.02, 0], thick: 0.1, mass: 4 },
  heart: { bone: 'chest', at: [0, 0.05, 0.015], thick: 0.125, mass: 4 },
  neck: { bone: 'neck', thick: 0.055, mass: 1.5 },
  skull: { bone: 'head', at: [0, 0.1, -0.01], thick: 0.115, mass: 1.6 },
  // Heavier in front, so that a head on its back rolls to one side.
  face: { bone: 'head', at: [0, 0.06, 0.1], thick: 0.035, mass: 0.6 },
};
for (const side of SIDES) {
  points[`hip${side}`] = { bone: `thigh${side}`, thick: 0.09, mass: 3 };
  points[`shoulder${side}`] = { bone: `upperArm${side}`, thick: 0.065, mass: 2 };
  points[`elbow${side}`] = { bone: `foreArm${side}`, thick: 0.045, mass: 0.9 };
  points[`wrist${side}`] = { bone: `hand${side}`, thick: 0.035, mass: 0.6 };
  points[`palm${side}`] = { bone: `hand${side}`, at: [0, -0.1, 0], thick: 0.03, mass: 0.3 };
  points[`knee${side}`] = { bone: `shin${side}`, thick: 0.06, mass: 1.8 };
  points[`ankle${side}`] = { bone: `foot${side}`, thick: 0.05, mass: 1 };
  points[`toe${side}`] = { bone: `foot${side}`, at: [0, -0.055, 0.13], thick: 0.035, mass: 0.4 };
}

const bones: LimpBone[] = [
  {
    bone: 'hips',
    lines: [
      [['hipR'], ['hipL']],
      [['hipL', 'hipR'], ['waist']],
    ],
  },
  {
    bone: 'spine',
    // Halfway between hips and chest.
    lines: [
      [
        ['hipR', 'shoulderR'],
        ['hipL', 'shoulderL'],
      ],
      [
        ['hipL', 'hipR'],
        ['shoulderL', 'shoulderR'],
      ],
    ],
  },
  {
    bone: 'chest',
    lines: [
      [['shoulderR'], ['shoulderL']],
      [['waist'], ['shoulderL', 'shoulderR']],
    ],
  },
  { bone: 'neck', from: 'neck', to: 'skull' },
  {
    bone: 'head',
    lines: [
      [['neck'], ['skull']],
      [['skull'], ['face']],
    ],
  },
];

/** A limp person. */
export const PERSON_LIMP: Limp = {
  points,
  bones: [
    ...bones,
    ...SIDES.flatMap((s): LimpBone[] => [
      {
        bone: `upperArm${s}`,
        from: `shoulder${s}`,
        to: `elbow${s}`,
        bends: { end: `wrist${s}`, way: -1 },
      },
      { bone: `foreArm${s}`, from: `elbow${s}`, to: `wrist${s}` },
      { bone: `hand${s}`, from: `wrist${s}`, to: `palm${s}` },
      {
        bone: `thigh${s}`,
        from: `hip${s}`,
        to: `knee${s}`,
        bends: { end: `ankle${s}`, way: 1 },
      },
      { bone: `shin${s}`, from: `knee${s}`, to: `ankle${s}` },
      { bone: `foot${s}`, from: `ankle${s}`, to: `toe${s}` },
    ]),
  ],
  rods: [
    ['waist', 'heart'],
    ['waist', 'neck'],
    ['heart', 'neck'],
    ['neck', 'skull'],
    ['neck', 'face'],
    ['skull', 'face'],
    ['hipL', 'hipR'],
    ['shoulderL', 'shoulderR'],
    ...SIDES.flatMap((s) => [
      ['waist', `hip${s}`] as const,
      ['waist', `shoulder${s}`] as const,
      ['heart', `shoulder${s}`] as const,
      ['neck', `shoulder${s}`] as const,
      [`wrist${s}`, `palm${s}`] as const,
      [`ankle${s}`, `toe${s}`] as const,
      [`shoulder${s}`, `elbow${s}`] as const,
      [`elbow${s}`, `wrist${s}`] as const,
      [`hip${s}`, `knee${s}`] as const,
      [`knee${s}`, `ankle${s}`] as const,
    ]),
  ],
  reach: SIDES.flatMap((s) => [
    // The trunk twists and leans only so far.
    { between: [`shoulder${s}`, `hip${s}`] as const, least: 0.78, most: 1.12 },
    { between: [`shoulder${s}`, `hip${other(s)}`] as const, least: 0.86, most: 1.08 },
    { between: ['face', `shoulder${s}`] as const, least: 0.7 },
    { between: [`shoulder${s}`, `wrist${s}`] as const, least: 0.3 },
    { between: [`hip${s}`, `ankle${s}`] as const, least: 0.4 },
    { between: [`elbow${s}`, `palm${s}`] as const, least: 0.86 },
    { between: [`knee${s}`, `toe${s}`] as const, least: 0.82, most: 1.2 },
  ]),
  apart: [
    ['kneeL', 'kneeR', 0.13],
    ['ankleL', 'ankleR', 0.11],
    ['wristL', 'wristR', 0.09],
    ...SIDES.flatMap((s) => [
      [`ankle${s}`, `knee${other(s)}`, 0.12] as const,
      ...[s, other(s)].flatMap((o) => [[`wrist${s}`, `hip${o}`, 0.14] as const]),
      [`wrist${s}`, 'waist', 0.17] as const,
      [`wrist${s}`, 'heart', 0.17] as const,
      [`wrist${s}`, 'skull', 0.16] as const,
      [`elbow${s}`, 'waist', 0.17] as const,
      [`elbow${s}`, 'heart', 0.18] as const,
      [`elbow${s}`, 'skull', 0.16] as const,
      [`palm${s}`, 'waist', 0.15] as const,
      [`palm${s}`, 'heart', 0.15] as const,
      [`palm${s}`, `knee${s}`, 0.09] as const,
    ]),
  ],
  cones: [
    // Backs bend forward more than back.
    { bone: 'hips', from: 'waist', to: 'neck', way: [0, 1, 0.3], most: 0.6 },
    { bone: 'chest', from: 'neck', to: 'skull', way: [0, 1, 0.15], most: 0.65 },
    ...SIDES.flatMap((s) => [
      {
        bone: 'hips',
        from: `hip${s}`,
        to: `knee${s}`,
        way: [sign(s) * 0.25, -1, 0.75] as const,
        most: 0.95,
      },
      {
        bone: 'chest',
        from: `shoulder${s}`,
        to: `elbow${s}`,
        way: [sign(s) * 0.85, -0.45, 0.45] as const,
        most: 1.45,
      },
    ]),
  ],
  hinges: SIDES.flatMap((s) => [
    { bone: 'hips', joint: [`hip${s}`, `knee${s}`, `ankle${s}`] as const, way: 1 as const },
    { bone: 'chest', joint: [`shoulder${s}`, `elbow${s}`, `wrist${s}`] as const, way: -1 as const },
  ]),
  tone: [
    ['hipL', 'ankleL', 0.4],
    ['hipR', 'ankleR', 0.4],
    ['shoulderL', 'hipL', 0.6],
    ['shoulderR', 'hipR', 0.6],
    ['shoulderL', 'wristL', 0.3],
    ['shoulderR', 'wristR', 0.3],
    ['neck', 'hipL', 0.6],
    ['skull', 'heart', 0.45],
  ],
  struck: {
    skull: 1.2,
    face: 1.2,
    neck: 1.15,
    heart: 1.1,
    shoulderL: 1.1,
    shoulderR: 1.1,
    waist: 0.8,
    hipL: 0.6,
    hipR: 0.6,
    elbowL: 0.8,
    elbowR: 0.8,
    wristL: 0.5,
    wristR: 0.5,
    kneeL: 0.25,
    kneeR: 0.25,
  },
};
