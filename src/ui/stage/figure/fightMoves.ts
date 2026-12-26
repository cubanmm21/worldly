/**
 * Which movement answers what in a fight: a blow by what is held, a flinch by
 * where it came from and how hard, a parry by the weapon that meets it. Each is a
 * set of keys (keys.ts), made once when it begins.
 *
 * Depends on: blows.ts, lying.ts, keys.ts, piece.ts (types).
 */
import { blowOf, kick, offBlowOf } from './blows';
import { movement, type ArmKey, type Key, type Movement, type Triple } from './keys';
import { fallTo, riseFrom, type Form } from './lying';
import type { Hold, Style } from './piece';

/** How a movement of a fight is done. */
export interface Act {
  /** Which of the ways to do it, 0 and up. */
  readonly variant: number;
  /** Where a blow came from, in radians: 0 is the front, more than 0 the left. */
  readonly from: number;
  /** How hard it was, 0 to 1. */
  readonly force: number;
  /** How somebody lies, or will. */
  readonly form: Form;
  /** Whether whoever falls is dead. */
  readonly still: boolean;
}

/** An act with nothing special about it. */
export const STILL: Act = { variant: 0, from: 0, force: 0.5, form: 'back', still: false };

/** What is held, and how it is fought with. */
export interface Gear {
  readonly main: Hold;
  readonly off: Hold;
  readonly mainStyle: Style;
  readonly offStyle: Style;
}

/** Whether both hands are on one weapon. */
export const bothHands = ({ main, off }: Pick<Gear, 'main' | 'off'>): boolean =>
  off === 'empty' && (main === 'long' || main === 'pole');

/** The poses that are movements made of keys. */
export const MOVES = [
  'strike',
  'strikeOff',
  'hurt',
  'stagger',
  'block',
  'parry',
  'dodge',
  'fall',
  'rise',
  'jump',
  'drink',
  'help',
] as const;
/** The name of a movement. */
export type Move = (typeof MOVES)[number];

/** When the feet leave the ground in a jump, in seconds. It lands at `lands`. */
export const JUMP_OFF = 0.36;

/** A flinch away from where the blow came from: a scratch barely shows, a hard one costs a step. */
function hurt({ from, force, variant }: Act): Movement {
  const [side, front] = [Math.sin(from), Math.cos(from)];
  const push = 0.035 + 0.14 * force;
  const lasts = 0.48 + 0.42 * force;
  const peak = 0.08 + 0.04 * force;
  const spin = (variant % 2 === 0 ? -1 : 1) * (0.12 + 0.4 * force);
  const step = force > 0.3 ? force * 0.26 : 0;
  // The foot away from the blow catches the weight.
  const foot =
    Math.abs(side) > 0.7 ? (side > 0 ? 'footR' : 'footL') : front > 0 ? 'footR' : 'footL';
  const out = Math.abs(side) > 0.7 ? step : 0;
  const to: Triple = [out, 0, Math.abs(side) > 0.7 ? 0 : -front * step];
  const up: Triple = [out * 0.5, step > 0 ? 0.06 : 0, (to[2] ?? 0) * 0.5];
  // Whoever folds holds the hands further out, or a weapon would be pressed into the belly.
  const ahead = 0.03 + Math.max(0, front) * (0.05 + 0.04 * force);
  const sink = front > 0 ? 0.06 * force : -0.045 * force;
  const bent: Key = {
    at: peak,
    hips: [-side * push, -0.055 - 0.07 * force, -front * push],
    tilt: [-front * (0.05 + 0.2 * force), -0.34, side * (0.06 + 0.2 * force)],
    // Folded over a blow from the front, arched over one from behind.
    twist: [front * (0.15 + 0.35 * force), spin - side * 0.2, side * 0.2 * force],
    look: [front * (0.1 + 0.3 * force), -spin * 0.6, side * 0.35 * force],
    gaze: 0.4,
    lids: 1,
    mouth: 1,
    R: { shift: [0.06 * force, sink, ahead] },
    L: { shift: [0.08 * force, sink, ahead] },
    [foot]: { step: up },
  };
  return movement(lasts, 0, [
    { at: 0.02, [foot]: { step: [0, 0, 0] } },
    bent,
    { at: peak + 0.08, [foot]: { step: to } },
    {
      at: lasts * 0.42,
      hips: [-side * push * 0.9, -0.06 - 0.08 * force, -front * push * 0.95],
      lids: 1,
      mouth: 1,
      [foot]: { step: to },
    },
    { at: lasts * 0.52, lids: 0, mouth: 0 },
    { at: lasts * 0.7, [foot]: { step: up } },
    { at: lasts * 0.94, [foot]: { step: [0, 0, 0] } },
  ]);
}

/** Thrown off balance: two steps back, arms out, and a moment to find the ground again. */
function stagger({ from, force }: Act): Movement {
  const front = Math.cos(from) >= 0 ? 1 : -1;
  const side = Math.sin(from);
  const far = (0.2 + 0.16 * force) * -front;
  const [first, second] = front > 0 ? (['footR', 'footL'] as const) : (['footL', 'footR'] as const);
  return movement(1.35, 0, [
    {
      at: 0.12,
      hips: [-side * 0.08, -0.1, far * 0.5],
      tilt: [-front * 0.26, -0.3, side * 0.2],
      twist: [front * 0.4, -0.3, 0],
      look: [front * 0.35, 0.1, 0],
      gaze: 0.5,
      lids: 1,
      mouth: 1,
      [first]: { step: [0.02, 0.09, far * 0.6] },
    },
    {
      at: 0.27,
      hips: [-side * 0.12, -0.13, far * 0.95],
      tilt: [-front * 0.2, -0.1, side * 0.1 - 0.12],
      twist: [front * 0.1, 0.35, 0.1],
      lids: 0,
      R: { hand: [0.34, -0.02, 0.14], elbow: [0.4, -0.8, -0.6] },
      L: { hand: [0.34, -0.12, 0.16], elbow: [0.4, -0.8, -0.6] },
      [first]: { step: [0.05, 0, far * 1.35] },
      [second]: { step: [0, 0, 0] },
    },
    { at: 0.38, [second]: { step: [0.03, 0.08, far * 0.4] } },
    {
      at: 0.5,
      hips: [-side * 0.1, -0.17, far * 1.0],
      tilt: [front * 0.1, -0.35, 0.1],
      twist: [0.3, -0.2, -0.08],
      mouth: 0,
      R: { hand: [0.26, -0.22, 0.2] },
      L: { hand: [0.3, -0.04, 0.2] },
      [second]: { step: [0.05, 0, far * 0.75] },
    },
    {
      at: 0.78,
      hips: [0, -0.13, far * 0.8],
      twist: [0.24, -0.1, 0],
      gaze: 1,
      [first]: { step: [0.05, 0, far * 1.35] },
      [second]: { step: [0.05, 0, far * 0.75] },
    },
    { at: 0.92, [second]: { step: [0.02, 0.05, far * 0.4] } },
    {
      at: 1.05,
      [second]: { step: [0, 0, 0] },
      [first]: { step: [0.05, 0, far * 1.35] },
    },
    { at: 1.17, [first]: { step: [0.02, 0.05, far * 0.6] } },
    { at: 1.3, [first]: { step: [0, 0, 0] } },
  ]);
}

/** Where a shield meets a blow: high, at the chest, and low. */
const SHIELD_AT: readonly Triple[] = [
  [-0.07, 0.08, 0.33],
  [-0.05, -0.12, 0.35],
  [-0.04, -0.26, 0.32],
];

/** The shield goes up to the blow, takes it, and gives a little. */
function block({ variant, force }: Act): Movement {
  const meet = SHIELD_AT[variant % SHIELD_AT.length] as Triple;
  const give = 0.05 + 0.07 * force;
  return movement(0.85, 0.2, [
    {
      at: 0.2,
      hips: [0, -0.11, 0.05],
      tilt: [0.12, -0.34, 0],
      twist: [0.16, -0.3, 0],
      look: [0.05, 0, 0],
      gaze: 1,
      L: { hand: meet, thumb: [0, 1, 0], face: [0.35, 0.08, 0.93], elbow: [0.7, -0.9, -0.2] },
      R: { shift: [0.05, 0, -0.1] },
      footR: { pitch: 0 },
    },
    {
      at: 0.27,
      hips: [0, -0.15, 0.05 - give * 1.3],
      tilt: [0.05, -0.34, 0],
      twist: [0.26, -0.42, 0],
      L: { hand: [meet[0] + 0.02, meet[1] - 0.02, meet[2] - give], face: [0.5, 0.2, 0.86] },
      lids: 1,
      footR: { pitch: 0.25 },
    },
    {
      at: 0.45,
      hips: [0, -0.12, 0],
      twist: [0.16, -0.3, 0],
      L: { hand: [meet[0], meet[1], meet[2] - 0.04], face: [0.4, 0.08, 0.92] },
      lids: 0,
      footR: { pitch: 0 },
    },
  ]);
}

/** Where a weapon meets a blow, which way it points, and where both go from there. */
const PARRIES: readonly (readonly [Triple, Triple, Triple, Triple])[] = [
  // Across, high.
  [
    [-0.02, 0.0, 0.35],
    [-0.72, 0.66, 0.25],
    [-0.12, -0.08, 0.3],
    [-0.9, 0.3, 0.3],
  ],
  // Upright, beaten out to the right.
  [
    [0.02, -0.12, 0.35],
    [0.0, 0.95, 0.35],
    [0.2, -0.14, 0.26],
    [0.4, 0.88, 0.3],
  ],
  // Upright, beaten across to the left.
  [
    [-0.12, -0.12, 0.35],
    [-0.12, 0.95, 0.35],
    [-0.24, -0.16, 0.26],
    [-0.5, 0.82, 0.3],
  ],
];

/** The same with a shaft, held across the body so that neither end meets a leg. */
const SHAFT_PARRIES: typeof PARRIES = [
  [
    [0.0, -0.1, 0.28],
    [-0.9, 0.42, 0.15],
    [0.0, -0.13, 0.25],
    [-0.9, 0.3, 0.3],
  ],
  [
    [0.05, -0.22, 0.27],
    [-0.72, 0.68, 0.2],
    [0.1, -0.24, 0.24],
    [-0.6, 0.76, 0.2],
  ],
  [
    [0.0, -0.16, 0.28],
    [-0.98, 0.12, 0.2],
    [0.0, -0.18, 0.26],
    [-0.9, 0.05, 0.4],
  ],
];

/** The weapon, or bare forearms, meets the blow and turns it aside. */
function parry({ variant, force }: Act, gear: Gear): Movement {
  const lands = 0.19;
  const body: Key[] = [
    {
      at: lands,
      hips: [0, -0.09, 0.03],
      tilt: [0.06, -0.3, 0],
      twist: [0.08, 0.1, 0],
      gaze: 1,
    },
    {
      at: lands + 0.09,
      hips: [0, -0.12, 0.02 - 0.06 * force],
      twist: [0.14, variant % 3 === 1 ? -0.3 : 0.3, 0],
      footR: { pitch: 0.2 },
    },
    { at: 0.44, hips: [0, -0.09, 0], footR: { pitch: 0 } },
  ];
  const holds = gear.main !== 'empty' && gear.main !== 'bow';
  if (!holds) {
    const up = variant % 2 === 0;
    const arms = { thumb: [-0.35, 1, -0.05], elbow: [0.5, -1, 0.1], curl: 0.95 } as const;
    return movement(0.75, lands, [
      ...body,
      {
        at: lands,
        L: { hand: [-0.05, up ? 0.08 : -0.08, 0.27], ...arms },
        R: { hand: [-0.02, up ? 0.0 : -0.12, 0.24], ...arms },
      },
      {
        at: lands + 0.1,
        L: { hand: [0.08, up ? 0.06 : -0.1, 0.22] },
        R: { hand: [-0.02, up ? -0.04 : -0.14, 0.2] },
      },
    ]);
  }
  const both = bothHands(gear);
  const shaft = gear.main === 'pole';
  const ways = shaft ? SHAFT_PARRIES : PARRIES;
  const [hand, thumb, after, turned] = ways[variant % ways.length] as (typeof PARRIES)[0];
  // Two hands on a sword stay nearer to the middle.
  const inward = ([x, y, z]: Triple): Triple =>
    both && !shaft ? [Math.min(x, 0.02) - 0.08, y, z - 0.03] : [x, y, z];
  return movement(0.78, lands, [
    ...body,
    { at: lands, R: { hand: inward(hand), thumb, elbow: [0.8, -0.7, -0.3] } },
    { at: lands + 0.1, R: { hand: inward(after), thumb: turned } },
  ]);
}

/** Out of the way: a hop back, a duck under it, or a lean aside, by turns. */
function dodge({ variant, from }: Act): Movement {
  const lands = 0.22;
  const way = variant % 3;
  if (way === 0 && Math.abs(from) < 2) {
    return movement(0.9, lands, [
      { at: 0.07, hips: [0, -0.14, 0.02], twist: [0.1, 0, 0], gaze: 1 },
      {
        at: lands,
        hips: [0, -0.05, -0.2],
        tilt: [-0.12, -0.34, 0],
        twist: [0.42, 0, 0],
        look: [0.1, 0, 0],
        R: { shift: [0.04, 0.02, 0.06] },
        L: { shift: [0.06, 0.02, 0.06] },
        footL: { step: [0, 0.1, -0.12] },
        footR: { step: [0.02, 0.08, -0.2] },
      },
      {
        at: 0.33,
        hips: [0, -0.17, -0.25],
        tilt: [0.08, -0.34, 0],
        twist: [0.24, 0, 0],
        footL: { step: [0, 0, -0.24] },
        footR: { step: [0.02, 0, -0.27] },
      },
      {
        at: 0.52,
        hips: [0, -0.1, -0.24],
        gaze: 1,
        footL: { step: [0, 0, -0.24] },
        footR: { step: [0.02, 0, -0.27] },
      },
      { at: 0.61, footL: { step: [0, 0.05, -0.12] } },
      { at: 0.7, footL: { step: [0, 0, 0] }, footR: { step: [0.02, 0, -0.27] } },
      { at: 0.78, footR: { step: [0.01, 0.05, -0.14] } },
      { at: 0.87, footR: { step: [0, 0, 0] } },
    ]);
  }
  // Away from the side it came from.
  const s = from > 0.3 ? -1 : from < -0.3 ? 1 : way === 1 ? 1 : -1;
  const [near, far] = s > 0 ? (['footL', 'footR'] as const) : (['footR', 'footL'] as const);
  const low = way === 1;
  return movement(0.85, lands, [
    { at: 0.06, hips: [0, -0.1, 0], [near]: { step: [0, 0, 0] } },
    { at: 0.14, [near]: { step: [0.12, 0.06, 0] } },
    {
      at: lands,
      hips: [s * 0.18, low ? -0.27 : -0.15, 0.02],
      tilt: [low ? 0.24 : 0, -0.34, -s * 0.12],
      twist: [low ? 0.42 : 0.05, s * 0.2, -s * 0.38],
      look: [low ? -0.1 : 0, 0, s * 0.28],
      gaze: 1,
      [near]: { step: [0.24, 0, 0.02] },
      [far]: { pitch: 0.35 },
    },
    {
      at: 0.4,
      hips: [s * 0.18, low ? -0.24 : -0.15, 0.02],
      tilt: [low ? 0.2 : 0, -0.34, -s * 0.08],
      [near]: { step: [0.24, 0, 0.02] },
      [far]: { pitch: 0.35 },
    },
    { at: 0.55, [near]: { step: [0.12, 0.05, 0] } },
    { at: 0.68, [near]: { step: [0, 0, 0] }, [far]: { pitch: 0 } },
  ]);
}

/** A crouch, a leap off the back foot, knees drawn up, and a deep landing. */
const JUMP = movement(1.2, 0.8, [
  {
    at: 0.24,
    hips: [0, -0.27, -0.03],
    tilt: [0.3, -0.1, 0],
    twist: [0.3, 0, 0],
    gaze: 1,
    R: { hand: [0.2, -0.32, -0.1] },
    L: { hand: [0.2, -0.32, -0.12] },
    footL: { step: [0, 0, 0], pitch: 0 },
    footR: { step: [0, 0, 0], pitch: 0 },
  },
  {
    at: JUMP_OFF,
    hips: [0, 0.03, 0.1],
    tilt: [0.18, -0.05, 0],
    twist: [0.0, 0, 0],
    footL: { step: [0, 0.01, 0], pitch: 0.7 },
    footR: { step: [0, 0.01, 0], pitch: 0.8 },
  },
  {
    at: 0.56,
    hips: [0, 0.3, 0.06],
    tilt: [0.2, 0, 0],
    twist: [0.24, 0, 0],
    R: { hand: [0.24, -0.02, 0.24] },
    L: { hand: [0.26, 0.0, 0.24] },
    footL: { step: [0, 0.52, 0.16], pitch: 0.1 },
    footR: { step: [0.02, 0.4, -0.06], pitch: 0.7 },
  },
  {
    at: 0.8,
    hips: [0, -0.08, 0],
    tilt: [0.1, -0.1, 0],
    footL: { step: [0, 0, 0.04], pitch: -0.05 },
    footR: { step: [0, 0, 0], pitch: 0.25 },
  },
  {
    at: 0.91,
    hips: [0, -0.3, 0.03],
    tilt: [0.32, -0.2, 0],
    twist: [0.3, 0, 0],
    R: { hand: [0.2, -0.26, 0.2] },
    L: { hand: [0.2, -0.24, 0.24] },
    footL: { step: [0, 0, 0.04], pitch: 0 },
    footR: { step: [0, 0, 0], pitch: 0.45 },
  },
]);

/** A flask from the belt to the mouth, with the hand that is free. */
function drink(gear: Gear): Movement {
  const side = gear.off !== 'empty' && gear.main === 'empty' ? 'R' : 'L';
  const level: Key = { at: 0, join: 0, gaze: 0.6 };
  return movement(1.7, 0.8, [
    level,
    {
      at: 0.3,
      twist: [0.12, 0, 0],
      look: [0.3, 0, 0],
      join: 0,
      [side]: { hand: [0.03, -0.36, 0.13], thumb: [-0.3, 0.7, 0.6], curl: 0.9 },
    },
    {
      at: 0.72,
      tilt: [0, -0.2, 0],
      twist: [-0.1, 0, 0],
      look: [-0.35, 0, 0],
      join: 0,
      [side]: {
        hand: [-0.13, 0.07, 0.24],
        thumb: [-0.55, 0.6, -0.55],
        elbow: [0.9, -0.5, -0.1],
        curl: 0.9,
      },
    },
    {
      at: 1.15,
      tilt: [-0.05, -0.2, 0],
      twist: [-0.16, 0, 0],
      look: [-0.5, 0, 0],
      join: 0,
      [side]: { hand: [-0.13, 0.1, 0.23], thumb: [-0.6, 0.35, -0.75] },
    },
    { at: 1.45, look: [0.05, 0, 0], [side]: { hand: [0.03, -0.28, 0.2] } },
  ]);
}

/** Down on one knee beside somebody, hands on the wound. */
function help(gear: Gear): Movement {
  const tend = (spot: Triple): ArmKey => ({
    brace: 1,
    spot,
    thumb: [-0.6, 0.2, 0.8],
    elbow: [1, 0.2, -0.4],
    curl: 0.2,
  });
  // A weapon is laid on the ground beside the knee, still in the hand.
  const aside: ArmKey = { brace: 1, spot: [0.3, 0.075, 0.26], thumb: [0.25, 0, 1] };
  const right = gear.main === 'empty';
  const at = (time: number, low: number): Key => ({
    at: time,
    hips: [0, -0.4, 0.02],
    tilt: [0.34, 0, 0],
    twist: [0.4 + low, 0, 0],
    look: [0.3, 0, 0],
    gaze: 0,
    join: 0,
    R: right ? tend([-0.03, 0.2 - low * 0.4, 0.5]) : aside,
    L: gear.off === 'empty' ? tend([-0.02, 0.22 - low * 0.4, 0.47]) : aside,
    footL: { step: [0.04, 0, 0.08], pitch: 0 },
    footR: { step: [0, 0, -0.14], pitch: 1.2, knee: [0.35, -0.2, 1] },
  });
  return movement(2.2, 0.95, [
    { at: 0.1, R: { brace: 0 }, L: { brace: 0 } },
    { at: 0.24, footL: { step: [0.02, 0.05, 0.04] } },
    at(0.62, 0),
    at(0.95, 0.12),
    at(1.2, 0.02),
    at(1.5, 0.12),
    { at: 1.95, R: { brace: 0 }, L: { brace: 0 } },
  ]);
}

/** The keys of a movement, or nothing for poses that are not made of keys. */
export function movementOf(pose: string, act: Act, gear: Gear): Movement | null {
  switch (pose as Move) {
    case 'strike':
      return blowOf(gear.mainStyle, act.variant);
    case 'strikeOff':
      // With both hands on a weapon, a foot is what is left.
      if (bothHands(gear)) return kick(gear.main === 'pole');
      return offBlowOf(gear.offStyle, gear.off === 'shield', act.variant);
    case 'hurt':
      return hurt(act);
    case 'stagger':
      return stagger(act);
    case 'block':
      return gear.off === 'shield' ? block(act) : parry(act, gear);
    case 'parry':
      return parry(act, gear);
    case 'dodge':
      return dodge(act);
    case 'fall':
      return fallTo(act.form);
    case 'rise':
      return riseFrom(act.form);
    case 'jump':
      return JUMP;
    case 'drink':
      return drink(gear);
    case 'help':
      return help(gear);
    default:
      return null;
  }
}

/** The pose somebody stays in after a movement that ends on the ground. */
export function fallenAs(pose: string, { still, form }: Act): 'dead' | 'downed' | 'prone' | null {
  if (pose !== 'fall') return null;
  return still ? 'dead' : form === 'side' ? 'downed' : 'prone';
}
