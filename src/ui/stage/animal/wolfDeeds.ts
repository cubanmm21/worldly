/**
 * How a wolf fights: what it does with its body for each deed of a fight.
 * Each is a function that writes over the stance of a standing or going dog
 * (see `DogAct`). A bite that lands somewhere else goes there and comes back:
 * the animal always ends where it began, since whoever plays the fight moves it.
 *
 * Lengths are in heights of its shoulder, so a bigger wolf leaps further.
 *
 * Depends on: dogPoses.ts, fight/actor.ts (types).
 */
import type { Deed, DeedOptions, Timing } from '../fight/actor';
import type { DogMoment, DogPose, DogStance } from './dogPoses';

/** What a deed needs to know, besides what every pose does. */
export interface WolfMoment extends DogMoment {
  /** Seconds since it began. */
  readonly age: number;
  /** The height of its shoulder, in metres. */
  readonly tall: number;
  readonly variant: number;
  readonly from: number;
  readonly force: number;
}

/** One way of doing something. */
export interface WolfDeed {
  /** Which pose of a dog it is laid over. */
  readonly pose: DogPose;
  readonly timing: Timing;
  /** What it goes on to by itself: `ready` unless it says otherwise; null if it is kept up. */
  readonly then: Deed | null;
  /** Writes the stance, and says how firmly the feet stand (see `DogAct`). */
  readonly write: (stance: DogStance, now: WolfMoment) => number;
  /** How quickly the body follows, per second. */
  readonly ease?: number;
}

/** Smoothly 0 before `from` and 1 after `to`. */
const ease = (t: number, from: number, to: number): number => {
  const s = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** Rises from `a` to `b`, stays, and falls from `c` to `d`. */
const swell = (t: number, a: number, b: number, c: number, d: number): number =>
  ease(t, a, b) - ease(t, c, d);
/** An arc from 0 over 1 back to 0, between two moments. */
const arc = (t: number, from: number, to: number): number =>
  Math.sin(Math.PI * Math.max(0, Math.min(1, (t - from) / (to - from))));

/** Kept up until told otherwise. */
const KEPT: Timing = { lasts: 0, lands: 0 };
/** How quickly the body follows in a sudden deed. */
const SUDDEN = 34;

/** Lays out all four paws: ahead and up, in leg lengths, front pair and hind pair. */
function paws(
  s: DogStance,
  front: readonly [number, number],
  hind: readonly [number, number],
): void {
  s.paws.forEach((paw, i) => {
    [paw.z, paw.y] = i < 2 ? front : hind;
    // Never quite in step.
    paw.z += i % 2 ? 0.05 : -0.05;
  });
}

/** What every deed begins from: eyes on the enemy, ears flat, tail low, lips back. */
function menace(s: DogStance, { time, self }: DogMoment, much = 1): void {
  const growl = Math.sin(time * 31) * 0.5 + Math.sin(time * 2.1 + self * 6) * 0.5;
  s.neck = 0.72 * much;
  s.headPitch = 0.1;
  s.headYaw = Math.sin(time * 0.7 + self * 9) * 0.07;
  s.headRoll = Math.sin(time * 0.53 + self * 4) * 0.05;
  s.jaw = 0.11 * much + growl * 0.012;
  s.snarl = 0.85 * much + growl * 0.08;
  s.ears = 0.55 * much;
  s.lids = 0.24;
  s.tailLift = 0.02;
  s.tailWag = 0.05;
  s.wagSpeed = 0.6;
}

/** Head low between the shoulders, weight going from foot to foot, always about to come. */
function ready(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.time * 1.5 + now.self * 11;
  const sway = Math.sin(t);
  s.front = 0.87 + Math.sin(t * 2) * 0.012;
  s.rear = 0.95;
  s.ahead = -0.03 + Math.sin(t * 0.63) * 0.03;
  s.aside = sway * 0.045 * now.tall;
  s.roll = -sway * 0.035;
  s.hipTurn = sway * 0.07;
  s.chestTurn = -sway * 0.08;
  return 1;
}

/** Low, stiff, and unhurried. */
function walk(s: DogStance, now: WolfMoment): number {
  const nod = s.headPitch;
  menace(s, now, 0.7);
  s.headPitch = nod + 0.05;
  s.front *= 0.95;
  return 1;
}

/** Flat out: the head reaches forward, and the tail streams behind. */
function run(s: DogStance, now: WolfMoment): number {
  const { neck, ears } = s;
  menace(s, now, 0.6);
  s.neck = neck + 0.2;
  s.ears = Math.max(0.5, ears);
  s.jaw = 0.22;
  s.tailLift = 0.2;
  s.headYaw = 0;
  return 1;
}

/** Gathers itself, leaps with open jaws, bites, wrenches, and springs back. */
function lunge(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.age;
  const gather = swell(t, 0, 0.2, 0.24, 0.32);
  const there = ease(t, 0.25, 0.43) - ease(t, 0.72, 0.98);
  const fly = arc(t, 0.25, 0.48);
  const back = arc(t, 0.72, 0.98);
  const held = swell(t, 0.4, 0.45, 0.66, 0.76);
  s.front = 0.9 - gather * 0.24 + fly * 0.16 - held * 0.08;
  s.rear = 0.95 - gather * 0.3 + fly * 0.02;
  s.ahead = -gather * 0.16;
  s.leap = there * 0.95 * now.tall;
  s.lift = (fly * 0.3 + back * 0.12) * now.tall;
  s.fold = gather * 0.8 - fly * 0.9;
  s.neck = 0.7 - fly * 0.35;
  s.headPitch = 0.08 - fly * 0.22 + held * 0.15;
  s.jaw = 0.1 + swell(t, 0.24, 0.35, 0.41, 0.45) * 0.95 + held * 0.16;
  s.snarl = 1;
  s.headYaw = Math.sin(t * 38) * 0.42 * held;
  s.headRoll = Math.sin(t * 38 + 1) * 0.3 * held;
  s.tailLift = 0.2 + fly * 0.35;
  paws(s, [fly * 0.62 + held * 0.14, fly * 0.3], [-fly * 0.55, fly * 0.16]);
  return t > 0.25 && t < 0.99 ? 0 : 1;
}

/** Comes in low from the side, slashes upward, and is gone again. */
function slash(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.age;
  const way = now.variant % 4 < 2 ? 1 : -1;
  const gather = swell(t, 0, 0.16, 0.2, 0.28);
  const there = ease(t, 0.18, 0.36) - ease(t, 0.5, 0.8);
  const rip = swell(t, 0.3, 0.42, 0.5, 0.72);
  const hop = arc(t, 0.2, 0.38) + arc(t, 0.52, 0.8);
  s.front = 0.84 - gather * 0.16 + rip * 0.3;
  s.rear = 0.92 - gather * 0.14;
  s.leap = there * 0.8 * now.tall;
  s.aside = way * (there * 0.3 + gather * 0.08) * now.tall;
  s.lift = hop * 0.1 * now.tall;
  s.hipTurn = -way * there * 0.35;
  s.chestTurn = way * (gather * 0.2 - there * 0.3);
  s.neck = 0.95 - rip * 0.75;
  s.headYaw = way * (gather * 0.5 - there * 0.55);
  s.headRoll = way * rip * 0.75;
  s.headPitch = 0.2 - rip * 0.35;
  s.jaw = 0.12 + swell(t, 0.18, 0.28, 0.35, 0.4) * 0.85;
  s.snarl = 1;
  paws(s, [there * 0.2 + hop * 0.16, hop * 0.14], [-hop * 0.24, hop * 0.1]);
  return t > 0.19 && t < 0.81 ? 0 : 1;
}

/** Struck: the body gives way from the blow, and the head whips round. */
function hurt(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const jolt = swell(now.age, 0, 0.07, 0.16, 0.5) * (0.45 + now.force * 0.75);
  const [side, front] = [Math.sin(now.from), Math.cos(now.from)];
  s.leap = -front * jolt * 0.24 * now.tall;
  s.aside = -side * jolt * 0.26 * now.tall;
  s.roll = side * jolt * 0.3;
  s.front = 0.88 - jolt * (0.1 + front * 0.12);
  s.rear = 0.94 - jolt * (0.1 - front * 0.1);
  s.chestTurn = -side * jolt * 0.3;
  s.headYaw = -side * jolt * 0.7;
  s.headPitch = 0.1 - front * jolt * 0.55;
  s.neck = 0.7 - jolt * 0.4;
  s.jaw = 0.1 + jolt * 0.55;
  s.snarl = 1;
  s.ears = 0.6 + jolt * 0.6;
  s.lids = jolt * 0.95;
  s.tailLift = -0.25 * jolt;
  return 1;
}

/** Hit hard: the legs go, and it finds them again. */
function stagger(s: DogStance, now: WolfMoment): number {
  hurt(s, now);
  const t = now.age;
  const reel = swell(t, 0.04, 0.2, 0.5, 1.05);
  const side = Math.abs(Math.sin(now.from)) > 0.2 ? Math.sign(Math.sin(now.from)) : 1;
  s.aside -= side * reel * 0.2 * now.tall;
  s.leap -= reel * 0.1 * now.tall;
  s.front -= reel * 0.12;
  s.rear -= reel * 0.3;
  s.roll += side * reel * 0.16 + Math.sin(t * 13) * 0.05 * reel;
  s.neck += reel * 0.5;
  s.headRoll = Math.sin(t * 9) * 0.3 * reel;
  s.lids = Math.max(s.lids, reel * 0.5);
  return 1;
}

/** Leaps aside, and is back before the blow has passed. */
function dodge(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.age;
  // Away from the blow, or to either side by turns.
  const lean = Math.sin(now.from);
  const way = Math.abs(lean) > 0.2 ? -Math.sign(lean) : now.variant % 2 ? -1 : 1;
  const out = ease(t, 0.04, 0.22) - ease(t, 0.42, 0.68);
  const hop = arc(t, 0.04, 0.24) + arc(t, 0.42, 0.68) * 0.5;
  s.aside = way * out * 0.75 * now.tall;
  s.leap = -out * 0.3 * now.tall;
  s.lift = hop * 0.2 * now.tall;
  s.roll = -way * hop * 0.25;
  s.front = 0.86 - out * 0.12;
  s.rear = 0.9 - out * 0.1;
  s.headYaw = -way * out * 0.4;
  s.chestTurn = -way * out * 0.2;
  paws(s, [hop * 0.12, hop * 0.18], [hop * 0.1, hop * 0.16]);
  return t > 0.05 && t < 0.69 ? 0 : 1;
}

/** Springs over something. Whoever plays the fight carries it along the ground. */
function jump(s: DogStance, now: WolfMoment): number {
  menace(s, now, 0.6);
  const t = now.age;
  const gather = swell(t, 0, 0.12, 0.14, 0.22);
  const fly = arc(t, 0.14, 0.66);
  const up = swell(t, 0.14, 0.26, 0.36, 0.56);
  const land = swell(t, 0.6, 0.68, 0.7, 0.85);
  s.front = 0.92 - gather * 0.2 + up * 0.12 - land * 0.22;
  s.rear = 0.95 - gather * 0.3 - land * 0.1;
  s.lift = fly * 0.8 * now.tall;
  s.fold = gather * 0.8 - up * 0.8 + land * 0.5;
  s.neck = 0.4;
  s.tailLift = 0.4 * fly;
  paws(s, [up * 0.6 + land * 0.1, fly * 0.32], [-up * 0.5 + land * 0.2, fly * 0.26]);
  return t > 0.13 && t < 0.67 ? 0 : 1;
}

/** On its side. `lying` is how far it has gone over, and `alive` how much it struggles. */
function lie(s: DogStance, now: WolfMoment, lying: number, alive: number): number {
  const way = now.variant % 2 ? -1 : 1;
  const kick = Math.sin(now.time * 7 + now.self * 5) * alive;
  const breath = Math.sin(now.time * (alive ? 5 : 0)) * 0.012;
  s.tip = way * lying * 1.5;
  s.front = 1 - lying * 0.02 + breath;
  s.rear = 1 - lying * 0.04;
  s.neck = 0.55 * lying - alive * 0.3 * lying;
  s.headPitch = 0.45 * lying - alive * 0.3;
  s.headRoll = -way * lying * alive * 0.55;
  s.headYaw = 0;
  s.tailLift = -0.1;
  s.tailWag = 0;
  s.fold = 0.35 * lying;
  s.ears = 0.4;
  s.paws.forEach((paw, i) => {
    const beat = i % 2 ? kick : -kick;
    paw.z = lying * ((i < 2 ? 0.2 : 0.12) + (i % 2 ? 0.12 : -0.1) + beat * 0.14);
    paw.y = lying * (0.16 + (i % 2 ? 0.1 : 0) + beat * 0.06);
  });
  return 1 - lying;
}

/** Knocked over, and trying to get its feet under it. */
function prone(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  return lie(s, now, 1, 1);
}

/** Dead: limp, with its eyes shut and its jaw open a little. */
function dead(s: DogStance, now: WolfMoment): number {
  s.snarl = 0;
  s.jaw = 0.16;
  s.lids = 1;
  return lie(s, now, 1, 0);
}

/** Goes over: the legs fold, and the shoulder hits the ground. */
function fall(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.age;
  const lying = ease(t, 0.08, 0.46);
  const planted = lie(s, now, lying, ease(t, 0.5, 0.8));
  const fold = swell(t, 0, 0.18, 0.2, 0.44);
  s.front -= fold * 0.4;
  s.rear -= fold * 0.2;
  s.jaw = 0.4 * swell(t, 0, 0.1, 0.4, 0.7) + 0.1;
  // It bounces once.
  s.lift = arc(t, 0.44, 0.6) * 0.05 * now.tall;
  return planted;
}

/** Rolls back onto its chest, and heaves itself up, hindquarters last. */
function rise(s: DogStance, now: WolfMoment): number {
  menace(s, now);
  const t = now.age;
  const lying = 1 - ease(t, 0.05, 0.42);
  const crouch = swell(t, 0.05, 0.4, 0.5, 0.95);
  const planted = lie(s, now, lying, lying);
  s.front = 0.88 - crouch * 0.34;
  s.rear = 0.95 - crouch * 0.5;
  s.neck = 0.5;
  // It shakes itself.
  s.roll += Math.sin(t * 42) * 0.09 * swell(t, 0.85, 0.95, 1.05, 1.2);
  return planted;
}

/** Runs straight at someone, and throws its weight in at the end. */
function charge(s: DogStance, now: WolfMoment): number {
  run(s, now);
  const t = now.age;
  const fly = arc(t, 0.72, 1);
  s.jaw = 0.25 + swell(t, 0.7, 0.8, 0.9, 0.95) * 0.75;
  s.snarl = 1;
  s.lift = fly * 0.22 * now.tall;
  s.front += fly * 0.14;
  if (fly > 0) paws(s, [fly * 0.6, fly * 0.24], [-fly * 0.5, fly * 0.12]);
  return fly > 0 ? 0 : 1;
}

/** Drives its shoulder in. */
function shove(s: DogStance, now: WolfMoment): number {
  lunge(s, now);
  s.jaw = 0.1;
  s.headPitch += 0.5;
  s.neck += 0.4;
  s.headYaw = 0;
  return now.age > 0.25 && now.age < 0.99 ? 0 : 1;
}

/** Crouched low, watching for its moment. */
function guard(s: DogStance, now: WolfMoment): number {
  ready(s, now);
  s.front = 0.72;
  s.rear = 0.78;
  s.ahead = -0.12;
  s.neck = 0.6;
  s.ears = 0.95;
  return 1;
}

/** Given up: belly low, ears flat, tail between its legs, eyes away. */
function cower(s: DogStance, now: WolfMoment): number {
  menace(s, now, 0);
  const shiver = Math.sin(now.time * 40) * 0.004;
  s.front = 0.6 + shiver;
  s.rear = 0.55;
  s.neck = 0.9;
  s.headPitch = 0.35;
  s.headYaw = 0.5;
  s.ears = 1;
  s.lids = 0.4;
  s.tailLift = -0.55;
  return 1;
}

/** Licks a wound, or noses at one of its own. */
function nose(s: DogStance, now: WolfMoment): number {
  menace(s, now, 0);
  s.neck = 1.15;
  s.headPitch = 0.7 + Math.sin(now.time * 10) * 0.05;
  s.jaw = 0.1 + Math.sin(now.time * 10) * 0.06;
  return 1;
}

const kept = (pose: DogPose, write: WolfDeed['write'], quick?: number): WolfDeed => ({
  pose,
  timing: KEPT,
  then: null,
  write,
  ...(quick ? { ease: quick } : {}),
});
const once = (
  lasts: number,
  lands: number,
  write: WolfDeed['write'],
  more: Partial<WolfDeed> = {},
): WolfDeed => ({
  pose: 'stand',
  timing: { lasts, lands },
  then: 'ready',
  write,
  ease: SUDDEN,
  ...more,
});

const LUNGE = once(1.05, 0.43, lunge);
const DODGE = once(0.72, 0.16, dodge);

/** Everything a wolf does. What it has no way to do, it does its own way: it leaps aside instead of blocking. */
const DEEDS_OF: Readonly<Record<Deed, WolfDeed>> = {
  ready: kept('stand', ready, 11),
  walk: kept('walk', walk),
  run: kept('run', run),
  guard: kept('stand', guard, 11),
  prone: kept('stand', prone, 14),
  downed: kept('stand', dead, 14),
  dead: kept('stand', dead, 14),
  strike: LUNGE,
  'strike-off': once(0.85, 0.36, slash),
  shoot: LUNGE,
  shove: once(1.05, 0.43, shove),
  whirl: once(0.85, 0.36, slash),
  charge: once(1.05, 0.9, charge, { pose: 'run' }),
  jump: once(0.88, 0.66, jump),
  drink: once(1.2, 0.6, nose, { ease: 11 }),
  help: once(1.2, 0.6, nose, { ease: 11 }),
  cast: once(1.2, 0.6, nose, { ease: 11 }),
  yield: once(1.4, 0.4, cower, { ease: 11 }),
  rise: once(1.25, 0.9, rise, { ease: 24 }),
  hurt: once(0.52, 0.06, hurt),
  stagger: once(1.1, 0.06, stagger),
  block: DODGE,
  parry: DODGE,
  dodge: DODGE,
  // It stays down until it is told to rise.
  fall: once(0.85, 0.44, fall, { then: 'prone' }),
};

/** How a wolf does something: every second bite is a slash. */
export const wolfDeed = (deed: Deed, { variant = 0 }: DeedOptions = {}): WolfDeed =>
  deed === 'strike' && variant % 2 === 1 ? DEEDS_OF['strike-off'] : DEEDS_OF[deed];
