/**
 * How a dog holds itself and moves. A pose says how high the shoulders and
 * hips are, where each paw is, and how the head, tail, and jaw are carried;
 * the legs bend to fit. So every pose keeps its feet on the ground.
 *
 * Depends on: dogRig.ts.
 */
import type { GaitName } from './dogGait';

/** Everything a dog can be doing. */
export const DOG_POSES = ['stand', 'walk', 'run', 'sit', 'lie', 'sniff', 'bow', 'petted'] as const;
/** Something a dog can be doing. */
export type DogPose = (typeof DOG_POSES)[number];

/** How far the eyes are shut when nothing is going on. Wide open, a dog looks startled. */
const RESTING_LIDS = 0.26;

/** Where a paw is, from its place when standing: forward and up, in leg lengths. */
export interface PawPlace {
  z: number;
  y: number;
}

/** How a dog holds itself. Angles are in radians; heights are shares of standing height. */
export interface DogStance {
  front: number;
  rear: number;
  /** How far the body is shifted forward, in body lengths. */
  ahead: number;
  /** How far the back is folded: 1 with the hips drawn under the belly, -1 stretched out. */
  fold: number;
  /** How far the hips and the chest are turned to the left, in radians. */
  hipTurn: number;
  chestTurn: number;
  roll: number;
  /** The way the head points, up or down and to the side, as seen from outside. */
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** How far the neck leans forward: 0 as it stands, 1 straight ahead and down. */
  neck: number;
  jaw: number;
  /** Ears laid back (positive) or pricked (negative). */
  ears: number;
  /** How far the eyes are shut, 0 to 1. Blinking is added to this. */
  lids: number;
  tailLift: number;
  tailWag: number;
  /** Wags a second. */
  wagSpeed: number;
  /** How far the lips are drawn back from the teeth, 0 to 1. Only wild beasts can. */
  snarl: number;
  /** The whole animal, feet and all, moved off its place: to its left, up, and ahead, in metres. */
  aside: number;
  lift: number;
  leap: number;
  /** How far it is tipped over onto its right side, in radians; below 0 onto its left. */
  tip: number;
  /** Front left, front right, hind left, hind right. */
  readonly paws: readonly [PawPlace, PawPlace, PawPlace, PawPlace];
}

/** What a pose needs to know. */
export interface DogMoment {
  readonly time: number;
  /** How far through a stride it is, 0 to 1, and in which gait. The feet are in dogGait.ts. */
  readonly stride: number;
  readonly gait: GaitName;
  /** How happy it is, 0 to 1: decides the tail and the panting. */
  readonly joy: number;
  /** A steady number from 0 to 1 that differs between dogs. */
  readonly self: number;
}

/**
 * Changes a pose that was just written, for things no dog does, such as a
 * wolf's bite. It says how firmly the feet stand on the ground of the world
 * (1; with 0 the paws go where the stance lays them out), and how quickly the
 * body follows, per second.
 */
export type DogAct = (
  stance: DogStance,
  moment: DogMoment,
) => { readonly planted: number; readonly ease: number };

/** A stance to write into. */
export function createDogStance(): DogStance {
  const paw = (): PawPlace => ({ z: 0, y: 0 });
  return {
    front: 1,
    rear: 1,
    ahead: 0,
    fold: 0,
    hipTurn: 0,
    chestTurn: 0,
    roll: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    neck: 0,
    jaw: 0,
    ears: 0,
    lids: RESTING_LIDS,
    tailLift: 0.5,
    tailWag: 0,
    wagSpeed: 2,
    snarl: 0,
    aside: 0,
    lift: 0,
    leap: 0,
    tip: 0,
    paws: [paw(), paw(), paw(), paw()],
  };
}

/** Moves a stance part of the way to another. */
export function easeStance(now: DogStance, to: DogStance, t: number): void {
  const keys = [
    'front',
    'rear',
    'ahead',
    'fold',
    'hipTurn',
    'chestTurn',
    'roll',
    'headPitch',
    'headYaw',
    'headRoll',
    'neck',
    'jaw',
    'ears',
    'lids',
    'tailLift',
    'tailWag',
    'wagSpeed',
    'snarl',
    'aside',
    'lift',
    'leap',
    'tip',
  ] as const;
  for (const key of keys) now[key] += (to[key] - now[key]) * t;
  now.paws.forEach((paw, i) => {
    const goal = to.paws[i] ?? paw;
    paw.z += (goal.z - paw.z) * t;
    paw.y += (goal.y - paw.y) * t;
  });
}

const turn = Math.PI * 2;

/** Writes a pose into a stance. */
export function writePose(stance: DogStance, pose: DogPose, moment: DogMoment): void {
  Object.assign(stance, { ...createDogStance(), paws: stance.paws });
  for (const paw of stance.paws) Object.assign(paw, { z: 0, y: 0 });
  const { time, joy, self } = moment;
  const breath = Math.sin(time * 2.2 + self * 9);
  const glance = Math.sin(time * 0.43 + self * 20) * Math.sin(time * 0.17 + self * 7);
  stance.front = 1 + breath * 0.006;
  stance.tailWag = 0.12 + joy * 0.6;
  stance.wagSpeed = 1.2 + joy * 2.6;
  stance.tailLift = 0.45 + joy * 0.4;
  stance.headYaw = glance * 0.5;
  WRITERS[pose](stance, moment);
  // Panting when happy or running.
  if (joy > 0.5 && pose !== 'sniff') stance.jaw = 0.2 + Math.sin(time * 17) * 0.05;
}

/** How high the body is carried: the faster, the lower, or the legs would be too short for the steps. */
const CROUCH = { walk: 0.96, trot: 0.92, gallop: 0.95 } as const;

/** How the body is carried in each gait. A stride begins as the left hind foot comes down. */
const GOING: Readonly<Record<GaitName, (s: DogStance, m: DogMoment) => void>> = {
  walk: (s, { stride }) => {
    // Hips follow the hind feet, and the bend runs forward through the back to the chest.
    s.hipTurn = -Math.cos(stride * turn) * 0.13;
    s.chestTurn = -Math.cos((stride - 0.25) * turn) * 0.1;
    s.front = CROUCH.walk + Math.sin(stride * turn * 2) * 0.014;
    s.rear = CROUCH.walk - Math.sin(stride * turn * 2) * 0.014;
    s.roll = Math.sin(stride * turn) * 0.03;
    // The head nods as each front foot takes the weight.
    s.headPitch = Math.sin(stride * turn * 2 + 1) * 0.05;
    s.neck = 0.18 + Math.sin(stride * turn * 2 + 0.4) * 0.05;
  },
  trot: (s, { stride }) => {
    // Up between the two pairs of feet, down on each.
    const bounce = -Math.cos(stride * turn * 2 - 0.9) * 0.03;
    s.front = CROUCH.trot + bounce;
    s.rear = CROUCH.trot + bounce;
    s.hipTurn = -Math.cos(stride * turn) * 0.06;
    s.chestTurn = Math.cos(stride * turn) * 0.06;
    s.neck = 0.28;
    s.headYaw *= 0.4;
    s.ears = 0.15;
    s.tailLift += 0.15;
  },
  gallop: (s, { stride }) => {
    // Folded as the hind feet land ahead of where the front ones were, then
    // stretched out as they push off.
    const beat = Math.sin(stride * turn);
    s.fold = Math.cos((stride - 0.03) * turn);
    s.front = CROUCH.gallop + beat * 0.1;
    s.rear = CROUCH.gallop - beat * 0.09;
    s.ahead = beat * 0.03;
    s.neck = 0.42 - beat * 0.12;
    s.headPitch = -0.05;
    s.headYaw = 0;
    s.ears = 0.5 + beat * 0.2;
    s.tailLift = 0.35 + beat * 0.2;
    s.tailWag = 0.15;
  },
};

const WRITERS: Readonly<Record<DogPose, (s: DogStance, m: DogMoment) => void>> = {
  stand: () => undefined,
  walk: (s, m) => {
    GOING[m.gait](s, m);
  },
  run: (s, m) => {
    GOING[m.gait](s, m);
  },
  sit: (s, { time, self }) => {
    // On the rump, with the knees up beside the belly and the feet flat ahead of the hips.
    s.rear = 0.36;
    s.front = 1.03;
    s.ahead = -0.1;
    s.paws[2].z = s.paws[3].z = 0.78;
    s.headPitch = 0.05;
    s.headYaw *= 1.4;
    s.headRoll = Math.max(0, Math.sin(time * 0.31 + self * 5) - 0.85) * 2;
    s.tailLift = 0.02;
    s.neck = -0.25;
  },
  lie: (s, { time, self }) => {
    s.rear = 0.3;
    s.front = 0.36;
    s.paws[0].z = s.paws[1].z = 0.62;
    s.paws[2].z = s.paws[3].z = 0.8;
    s.tailLift = -0.12;
    s.tailWag *= 0.5;
    // The head sinks to the paws and comes up again.
    const doze = Math.max(0, Math.min(1, Math.sin(time * 0.16 + self * 11) * 2));
    s.neck = 0.25 + doze * 0.75;
    s.headPitch = doze * 0.05;
    s.ears = doze * 0.2;
    // Asleep once the head is down.
    s.lids = Math.max(RESTING_LIDS, doze * 2 - 1);
  },
  sniff: (s, { time }) => {
    s.front = 0.93;
    s.neck = 1.25;
    s.headPitch = 0.75 + Math.sin(time * 9) * 0.04;
    s.headYaw = Math.sin(time * 1.3) * 0.35;
    s.tailLift = 0.3;
    s.ears = 0.15;
  },
  bow: (s, { time }) => {
    // The invitation to play: chest down, rear up.
    s.front = 0.5;
    s.rear = 1.02;
    s.paws[0].z = s.paws[1].z = 0.55;
    s.neck = 0;
    s.headPitch = -0.1;
    s.tailLift = 1;
    s.tailWag = 0.8;
    s.wagSpeed = 4.4;
    s.headRoll = Math.sin(time * 3) * 0.12;
  },
  petted: (s, { time }) => {
    s.front = 0.99;
    s.neck = -0.35;
    s.headPitch = -0.38 + Math.sin(time * 2.4) * 0.06;
    s.headYaw = Math.sin(time * 1.2) * 0.18;
    s.headRoll = Math.sin(time * 1.7) * 0.16;
    s.ears = 0.7;
    // Eyes half shut with pleasure.
    s.lids = 0.4;
    s.tailWag = 0.75;
    s.wagSpeed = 3.6;
    s.roll = Math.sin(time * 3.6 * turn) * 0.02;
  },
};
