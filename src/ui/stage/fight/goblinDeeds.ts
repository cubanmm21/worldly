/**
 * How goblins move and fight. They never stand up straight: knees and
 * elbows out, head thrust forward, always twitching. In a hurry they go on all
 * fours. Each deed writes a stance of the skeleton people have (stance.ts), and
 * what no stance holds: where the whole body is thrown, how the jaw and the ears
 * are, and where the sling swings.
 *
 * Lengths are those of a figure 1.75 m tall; the goblin is made small.
 *
 * Depends on: actor.ts, goblinGear.ts (type), figure (poses: how long steps are; skeleton, stance), random.ts.
 */
import { groundShare, strideLength } from '../figure/poses';
import { HIP_WIDE, JOINT, SIDES, sign, type Side } from '../figure/skeleton';
import type { ArmStance, Stance } from '../figure/stance';
import { hash } from '../random';
import type { Deed, DeedOptions, Timing } from './actor';
import type { Rank } from './goblinGear';

/** What a deed needs to know. */
export interface Scuttle {
  readonly age: number;
  readonly time: number;
  /** How far through a pair of steps it is, and how fast it goes, in its own size. */
  readonly stride: number;
  readonly speed: number;
  /** A number of its own, 0 to 1. */
  readonly self: number;
  readonly rank: Rank;
  readonly variant: number;
  readonly from: number;
  readonly force: number;
}

/** What a stance does not hold. */
export interface Extra {
  /** The whole body off its place: to its left, up, and ahead, and turned to its left. */
  aside: number;
  lift: number;
  leap: number;
  turn: number;
  /** How far the jaw hangs open, in radians. */
  jaw: number;
  /** Ears laid back (1) or spread (0). */
  ears: number;
  /** Where the cord of the sling points from the hand: to its left, up, and ahead. */
  slingX: number;
  slingY: number;
  slingZ: number;
  /** 1 while a stone lies in the pouch. */
  stone: number;
}
/** How high the hips are when it lies on its hump. The bristles under it are pressed into the grass. */
const LYING = 0.215;

/** Nothing out of the usual. */
export const createExtra = (): Extra => ({
  aside: 0,
  lift: 0,
  leap: 0,
  turn: 0,
  jaw: 0.08,
  ears: 0,
  slingX: 0,
  slingY: -1,
  slingZ: 0,
  stone: 1,
});

/** One way of doing something. */
export interface GoblinDeed {
  readonly timing: Timing;
  /** What it goes on to by itself; null if it is kept up. */
  readonly then: Deed | null;
  readonly write: (out: Stance, more: Extra, now: Scuttle) => void;
  /** Seconds to blend into it. */
  readonly blend: number;
}

/** From 0 to 1 between two moments, beginning and ending softly. */
export const ease = (t: number, from: number, to: number): number => {
  const s = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** Up from 0 to 1 between the first two moments, and down again between the others. */
export const swell = (t: number, a: number, b: number, c: number, d: number): number =>
  ease(t, a, b) - ease(t, c, d);
const arc = (t: number, from: number, to: number): number =>
  Math.sin(Math.PI * Math.max(0, Math.min(1, (t - from) / (to - from))));
/** The value between two others; `t` runs from 0 to 1. */
export const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** A place or a way: out to its side, up, and ahead. */
export type Spot = readonly [number, number, number];

/** How far the chest is bowed forward, in radians. */
const bowed = (out: Stance): number => out.tilt.x + out.twist.x;

/**
 * Puts a wrist somewhere from its shoulder: out to its side, up, and ahead as
 * seen from outside, however far the chest is bowed. The thumb and the elbow
 * point ways given the same way. `share` moves it only part of the way there.
 */
export function put(
  out: Stance,
  side: Side,
  hand: Spot,
  thumb: Spot,
  curl: number,
  elbow: Spot = [1, 0.35, -0.5],
  share = 1,
): void {
  const arm: ArmStance = out.arms[side];
  const [sin, cos] = [Math.sin(bowed(out)), Math.cos(bowed(out))];
  const turned = (v: ArmStance['hand'], [x, y, z]: Spot): void => {
    v.set(
      between(v.x, x, share),
      between(v.y, y * cos + z * sin, share),
      between(v.z, z * cos - y * sin, share),
    );
  };
  turned(arm.hand, hand);
  turned(arm.thumb, thumb);
  turned(arm.elbow, elbow);
  arm.curl = between(arm.curl, curl, share);
}

/** A twitch: holds still at one value, then jumps to another. */
export function twitch(time: number, every: number, salt: number): number {
  const beat = time / every;
  const at = (i: number): number => hash(i, salt, 77) * 2 - 1;
  const i = Math.floor(beat);
  return between(at(i - 1), at(i), ease(beat - i, 0, 0.16));
}

/** The crouch everything begins from. `low` is 1 as usual, more when lower. */
export function crouch(out: Stance, now: Scuttle, low = 1): void {
  const breath = Math.sin(now.time * 5 + now.self * 9);
  out.hips.set(0, -0.2 * low + breath * 0.004, -0.09);
  out.tilt.set(0.38 * low, 0, 0);
  out.twist.set(0.44 + breath * 0.012, 0, 0);
  out.look.set(-0.72 * low, 0, 0);
  out.join = out.joinAt = out.lids = out.mouth = out.draw = out.flight = out.stowed = 0;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.075, JOINT.ankle, side === 'L' ? 0.07 : -0.05);
    leg.knee.set(0.85, 0, 1);
    leg.pitch = 0;
    leg.yaw = 0.5;
    out.arms[side].face.set(0.7, 0, 0.7);
  }
}

/** Nervous little turns of the head. */
export function fidget(out: Stance, more: Extra, now: Scuttle, much = 1): void {
  const t = now.time + now.self * 40;
  out.look.y += twitch(t, 0.7, 1) * 0.28 * much;
  out.look.z += twitch(t, 0.93, 2) * 0.3 * much;
  out.look.x += twitch(t, 0.81, 3) * 0.08 * much;
  more.ears = 0.1 + Math.abs(twitch(t, 0.57, 4)) * 0.35;
}

/** Whatever the hands do at rest: claws spread before it, or a sling idly swinging. */
export function handsUp(out: Stance, more: Extra, now: Scuttle): void {
  const t = now.time + now.self * 40;
  const work = Math.sin(t * 7);
  put(out, 'L', [0.12, -0.12 + work * 0.012, 0.25], [-0.2, 0.75, 0.6], 0.32 + work * 0.12);
  if (now.rank === 'slinger') {
    const swing = Math.sin(t * 3.4);
    put(out, 'R', [0.17, -0.1, 0.2], [0.1, 0.5, 0.85], 1);
    more.slingZ = swing * 0.32;
    more.slingX = -0.12;
  } else {
    put(out, 'R', [0.12, -0.1 - work * 0.012, 0.25], [-0.2, 0.75, 0.6], 0.32 - work * 0.12);
  }
  armedHands(out, now, work);
}

/** Where the hands of each rank are with what they hold. */
function armedHands(out: Stance, now: Scuttle, work: number): void {
  const t = now.time + now.self * 40;
  switch (now.rank) {
    case 'sickle':
      put(out, 'R', [0.18, -0.06 - work * 0.012, 0.2], [0.05, 0.85, 0.5], 1);
      return;
    case 'fork':
      put(out, 'R', [0.1, -0.24, 0.06], [-0.22, 0.2 + work * 0.02, 1], 1, [1, 0.1, -0.8]);
      out.join = 1;
      out.joinAt = 0.36;
      return;
    case 'bow':
      put(out, 'R', [-0.04, -0.17, 0.27], [-0.05, 0.02, 1], 1, [0.8, -0.8, -0.1]);
      out.join = 1;
      out.joinAt = 0.2;
      return;
    case 'pots':
      // Tossed from the palm, and caught.
      put(out, 'R', [0.18, -0.02 + Math.abs(Math.sin(t * 3)) * 0.03, 0.22], [0, 1, 0.1], 1);
      return;
    case 'cleavers':
      for (const s of SIDES) put(out, s, [0.17, -0.1, 0.2], [0.12, 0.8, 0.55], 1);
      return;
    case 'chief':
      // The blade rests on her shoulder. She does not fidget with it.
      put(out, 'R', [0.02, -0.16, 0.26], [0.25, 0.85, -0.35], 1, [1, -0.3, -0.2]);
      out.join = 1;
      out.joinAt = -0.2;
      return;
    case 'drum':
      for (const s of SIDES) {
        const tap = Math.max(0, Math.sin(t * 7 + (s === 'L' ? Math.PI : 0)));
        put(out, s, [0.06, 0.0 + tap * 0.05, 0.27], [-0.35, 0.1 + tap * 0.4, 0.9], 1);
      }
      return;
    default:
  }
}

/** Whether its hands are full, so that it cannot run on all fours. */
const isArmed = ({ rank }: Scuttle): boolean => rank !== 'digger' && rank !== 'slinger';

function ready(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  const t = now.time * 2.3 + now.self * 17;
  // It hops from foot to foot.
  const hop = Math.sin(t);
  out.hips.x = hop * 0.035;
  out.hips.y += Math.abs(Math.cos(t)) * 0.018;
  out.tilt.z = -hop * 0.07;
  out.twist.y = hop * 0.14;
  for (const side of SIDES) {
    const up = Math.max(0, -hop * sign(side) - 0.55) * 0.09;
    out.legs[side].foot.y += up;
    out.legs[side].pitch = up * 4;
  }
  fidget(out, more, now);
  handsUp(out, more, now);
  more.jaw = 0.1 + Math.max(0, twitch(now.time + now.self * 9, 0.5, 8)) * 0.2;
}

/** Steps of a crouched body: feet wide, high-lifted, and slapped down flat. */
export function steps(out: Stance, now: Scuttle, wide: number, high: number): void {
  const share = groundShare(now.speed);
  const reach = strideLength(now.speed) * 0.95;
  for (const side of SIDES) {
    const leg = out.legs[side];
    const phase = (now.stride + (side === 'L' ? 0 : 0.5)) % 1;
    if (phase < share) {
      const t = phase / share;
      leg.foot.z = reach * (0.5 - t);
      leg.pitch = ease(t, 0.6, 1) * 0.6;
      leg.foot.y = JOINT.ankle + ease(t, 0.6, 1) * 0.05;
    } else {
      const t = (phase - share) / (1 - share);
      leg.foot.z = reach * (ease(t, 0, 1) - 0.5);
      leg.foot.y = JOINT.ankle + Math.sin(t * Math.PI) * high + (1 - t) * 0.05;
      leg.pitch = between(0.6, -0.35, ease(t, 0, 0.7)) * (1 - ease(t, 0.8, 1));
    }
    leg.foot.x = HIP_WIDE + wide;
    leg.foot.z -= 0.02;
  }
}

/** A sneaking scuttle, hands dangling. */
function walk(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.05);
  steps(out, now, 0.055, 0.12);
  const wave = now.stride * Math.PI * 2;
  out.hips.x = Math.sin(wave + 0.9) * 0.035;
  out.hips.y += Math.cos(wave * 2) * 0.014;
  out.tilt.z = Math.sin(wave + 0.9) * 0.1;
  out.twist.y = Math.cos(wave) * 0.26;
  fidget(out, more, now, 0.6);
  for (const side of SIDES) {
    const swing = -Math.cos(wave) * sign(side);
    put(
      out,
      side,
      [0.12, -0.3 + Math.abs(swing) * 0.03, 0.12 + swing * 0.14],
      [-0.2, 0.2, 1],
      0.45,
    );
  }
  if (isArmed(now)) handsUp(out, more, now);
  if (now.rank === 'slinger') more.slingZ = Math.sin(wave) * 0.3;
}

/** With its hands full it runs on two legs, bent low, with great splashing steps. */
function dash(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.15);
  steps(out, now, 0.055, 0.2);
  const wave = now.stride * Math.PI * 2;
  out.hips.x = Math.sin(wave + 0.9) * 0.03;
  out.hips.y += Math.abs(Math.sin(wave)) * 0.05;
  out.tilt.x = 0.62;
  out.tilt.z = Math.sin(wave + 0.9) * 0.08;
  out.twist.y = Math.cos(wave) * 0.2;
  out.look.x = -0.95;
  handsUp(out, more, now);
  more.jaw = 0.25;
  more.ears = 0.75;
}

/** On all fours: hands and feet by turns, the back bending and stretching. */
function run(out: Stance, more: Extra, now: Scuttle): void {
  if (isArmed(now)) {
    dash(out, more, now);
    return;
  }
  crouch(out, now);
  steps(out, now, 0.05, 0.15);
  const wave = now.stride * Math.PI * 2;
  const beat = Math.sin(wave * 2);
  out.hips.y = -0.3 + beat * 0.035;
  out.hips.z = -0.2;
  out.tilt.x = 1.08 + beat * 0.08;
  out.twist.set(0.42 - beat * 0.1, Math.cos(wave) * 0.22, 0);
  out.look.set(-1.2, -Math.cos(wave) * 0.12, 0);
  for (const side of SIDES) {
    // A hand comes down with the foot across from it.
    const phase = (now.stride + (side === 'L' ? 0.5 : 0) + 0.12) % 1;
    const down = phase < 0.5;
    const t = down ? phase * 2 : phase * 2 - 1;
    const z = down ? between(0.24, -0.16, t) : between(-0.16, 0.24, ease(t, 0, 1));
    const y = -0.44 + (down ? 0 : Math.sin(t * Math.PI) * 0.14);
    put(out, side, [0.07, y, z + 0.1], [0, 0.1, 1], down ? 0.12 : 0.6, [1, 0.3, -0.8]);
  }
  more.jaw = 0.28;
  more.ears = 0.8;
  more.lift = 0.02 + Math.max(0, beat) * 0.04;
  more.slingZ = -1;
  more.slingY = -0.4;
}

/** Leaps in and rakes with one hand, or with both. */
function rake(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const t = now.age;
  // Whoever has one blade strikes with that; two blades and claws, by turns.
  const single = now.rank === 'sickle' || now.rank === 'pots';
  const both = !single && now.variant % 3 === 2;
  const main: Side = !single && now.variant % 3 === 1 ? 'L' : 'R';
  const s = sign(main);
  const wind = swell(t, 0, 0.2, 0.24, 0.34);
  const there = ease(t, 0.22, 0.38) - ease(t, 0.56, 0.84);
  const fly = arc(t, 0.22, 0.42);
  const back = arc(t, 0.58, 0.84);
  const cut = ease(t, 0.3, 0.42);
  const done = ease(t, 0.55, 0.8);
  more.leap = there * 0.62;
  more.lift = fly * (both ? 0.3 : 0.16) + back * 0.08;
  out.hips.y += -wind * 0.1 + fly * 0.12;
  out.tilt.x += wind * 0.1 - fly * 0.22;
  out.twist.x += -wind * 0.05 + (cut - done) * 0.2;
  out.look.x -= wind * 0.1;
  if (!both) out.twist.y = s * (wind * 0.7 - (cut - done) * 0.8);
  for (const side of SIDES) {
    if (!both && side !== main) continue;
    put(
      out,
      side,
      [0.2, 0.26, -0.02],
      [0.2, 0.8, -0.5],
      0.3,
      [1, 0.6, -0.4],
      Math.max(wind, fly * (1 - cut)),
    );
    put(out, side, [-0.1, -0.24, 0.32], [-0.7, 0.2, 0.7], 0.42, [1, 0.3, -0.3], cut - done);
    out.legs[side].pitch = fly * 0.7;
  }
  for (const side of SIDES) {
    out.legs[side].foot.y += fly * 0.12 + back * 0.05;
    out.legs[side].foot.z += fly * 0.1 * (side === 'L' ? 1 : -0.4);
  }
  more.jaw = 0.12 + swell(t, 0.15, 0.3, 0.5, 0.7) * 0.6;
  more.ears = Math.max(wind, there);
}

/** A thrust with a long shaft: back to the hip, then out as far as it goes. */
function thrust(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const t = now.age;
  const wind = swell(t, 0, 0.22, 0.26, 0.36);
  const out2 = ease(t, 0.28, 0.39) - ease(t, 0.55, 0.84);
  // Low for the belly, or high for the face.
  const high = now.variant % 2 === 1 ? 0.22 : 0;
  put(out, 'R', [0.12, -0.24, -0.16], [-0.24, 0.12 + high, 1], 1, [1, 0.2, -1], wind);
  put(out, 'R', [-0.02, -0.16 + high * 0.4, 0.36], [-0.16, 0.1 + high, 1], 1, [1, 0, -0.6], out2);
  more.leap = out2 * 0.42 - wind * 0.08;
  out.twist.y = -wind * 0.55 + out2 * 0.4;
  out.hips.z += out2 * 0.08;
  out.legs.L.foot.z += out2 * 0.2;
  more.jaw = 0.12 + out2 * 0.5;
  more.ears = Math.max(wind, out2);
}

/** The ploughblade: up over the head with her whole back, and down; or round at the height of a knee. */
function cleave(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 0.9);
  handsUp(out, more, now);
  const t = now.age;
  const wind = swell(t, 0, 0.34, 0.42, 0.54);
  const cut = ease(t, 0.44, 0.56) - ease(t, 0.86, 1.18);
  const fly = arc(t, 0.4, 0.58);
  const flat = now.variant % 3 === 1;
  if (flat) {
    put(out, 'R', [0.32, -0.02, 0.0], [0.7, 0.35, -0.6], 1, [1, 0.2, -0.6], wind);
    put(out, 'R', [-0.12, -0.14, 0.34], [-0.75, -0.05, 0.65], 1, [1, 0.1, -0.2], cut);
    out.twist.y = -wind * 0.8 + cut * 0.8;
  } else {
    put(out, 'R', [0.0, 0.3, 0.06], [0, 0.5, -0.85], 1, [1, 0.4, 0], wind);
    put(out, 'R', [-0.08, -0.2, 0.36], [-0.05, 0.02, 1], 1, [1, 0.2, -0.3], cut);
    out.tilt.x += -wind * 0.3 + cut * 0.16;
  }
  out.hips.y += wind * 0.06 - cut * 0.1;
  more.leap = cut * 0.5;
  more.lift = fly * 0.12;
  out.legs.L.foot.z += cut * 0.16;
  more.jaw = 0.1 + swell(t, 0.3, 0.45, 0.6, 0.8) * 0.5;
  more.ears = Math.max(wind, cut);
}

/** Squints along the crossbow, lets go, and hauls the string back with both feet on the bow. */
function loose(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 0.85);
  handsUp(out, more, now);
  const t = now.age;
  const aim = swell(t, 0, 0.3, 0.78, 0.95);
  const kick = swell(t, 0.7, 0.73, 0.76, 0.98);
  const load = swell(t, 1.0, 1.2, 1.5, 1.75);
  put(out, 'R', [-0.1, -0.02, 0.25], [-0.02, 0.02 + kick * 0.3, 1], 1, [0.9, -0.7, -0.1], aim);
  put(out, 'R', [-0.06, -0.3, 0.26], [-0.1, -1, 0.35], 1, [1, 0, -0.4], load);
  out.look.z -= aim * 0.22;
  out.look.x += aim * 0.1 + load * 0.4;
  more.leap = -kick * 0.1;
  out.tilt.x += load * 0.2 - kick * 0.12;
  out.hips.y += Math.sin(load * Math.PI) * 0.04 - load * 0.06;
  more.jaw = 0.06 + load * 0.4;
  more.ears = aim;
}

/** Winds up with its whole body, throws a pot of fire, and hops to see where it lands. */
function hurl(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 0.9);
  handsUp(out, more, now);
  const t = now.age;
  const wind = swell(t, 0, 0.36, 0.44, 0.54);
  const go = ease(t, 0.44, 0.56) - ease(t, 0.8, 1.1);
  put(out, 'R', [0.2, 0.2, -0.24], [0.1, 0.8, -0.5], 1, [1, 0.6, -0.3], wind);
  put(out, 'R', [-0.05, 0.12, 0.4], [-0.2, 0.3, 0.9], 0.15, [1, 0.2, -0.2], go);
  put(out, 'L', [0.2, 0.05, 0.3], [0, 0.6, 0.8], 0.2, [1, 0, -0.4], wind);
  out.twist.y = -wind * 0.7 + go * 0.6;
  out.tilt.x += go * 0.2 - wind * 0.2;
  // Gone from its hand, until it takes the next from its belt.
  out.stowed = t > 0.53 && t < 1.2 ? 1 : 0;
  put(out, 'R', [0.1, -0.4, 0.05], [0, 0.6, 0.8], 0.6, [1, 0, -0.6], swell(t, 1.0, 1.15, 1.2, 1.4));
  const glee = swell(t, 0.7, 0.8, 1.2, 1.4);
  more.lift = Math.abs(Math.sin((t - 0.7) * 14)) * glee * 0.08;
  more.jaw = 0.1 + glee * 0.5 + wind * 0.2;
  more.ears = wind - glee * 0.3;
}

/** Beats the drum with all it has: four great blows, each arm in turn, and its feet going too. */
function beat(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 0.9);
  handsUp(out, more, now);
  const t = now.age;
  const on = swell(t, 0, 0.12, 1.45, 1.65);
  const wave = t * Math.PI * 2 * 1.5;
  for (const s of SIDES) {
    const up = Math.max(0, Math.sin(wave + (s === 'L' ? Math.PI : 0)));
    put(
      out,
      s,
      [0.08 + up * 0.1, -0.03 + up * 0.3, 0.27 - up * 0.08],
      [-0.35, -0.1 + up * 1.2, 0.9 - up * 0.6],
      1,
      [1, 0.3, -0.3],
      on,
    );
    out.legs[s].foot.y += up * 0.07 * on;
  }
  out.look.x -= on * 0.16;
  out.look.z += Math.sin(wave) * 0.16 * on;
  out.tilt.z = Math.sin(wave) * 0.07 * on;
  more.jaw = 0.1 + on * (0.4 + Math.max(0, Math.sin(wave * 2)) * 0.3);
  more.ears = -on * 0.3;
}

/** Spits a pebble into its palm, lays it in the sling, whirls it overhead, and lets it go. */
function shoot(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 0.9);
  handsUp(out, more, now);
  const t = now.age;
  const spit = swell(t, 0, 0.16, 0.3, 0.44);
  const load = swell(t, 0.32, 0.44, 0.52, 0.62);
  const whirl = swell(t, 0.5, 0.64, 1.14, 1.24);
  const throws = ease(t, 1.08, 1.2) - ease(t, 1.42, 1.75);
  // The left hand goes to the mouth, then to the pouch.
  put(out, 'L', [-0.13, 0.0, 0.3], [-0.9, 0.2, 0.4], 0.35, [0.9, -0.5, 0.1], spit);
  put(out, 'L', [-0.16, -0.24, 0.26], [-0.7, 0.4, 0.5], 0.5, [0.9, -0.2, 0], load);
  out.look.x += spit * 0.34 + load * 0.2 - whirl * 0.1;
  more.jaw = 0.08 + swell(t, 0.08, 0.16, 0.22, 0.32) * 0.5 + throws * 0.4;
  more.stone = t > 0.46 && t < 1.15 ? 1 : 0;
  // Overhead, faster and faster.
  put(out, 'R', [0.12, 0.34, 0.04], [0.1, 0.4, 0.9], 1, [1, 0.3, -0.2], whirl);
  put(out, 'R', [0.02, -0.02, 0.42], [-0.2, 0.1, 1], 1, [1, 0.2, -0.2], throws);
  put(
    out,
    'L',
    [0.22, 0.02, 0.24],
    [0, 0.4, 0.9],
    0.2,
    [1, 0, -0.5],
    Math.max(whirl, throws) * 0.9,
  );
  out.tilt.x -= whirl * 0.14;
  out.twist.x += throws * 0.34 - whirl * 0.16;
  out.twist.y = -whirl * 0.3 + throws * 0.5;
  out.hips.z += throws * 0.12;
  out.legs.L.foot.z += (whirl + throws) * 0.1;
  const spun = Math.max(0, t - 0.52);
  const angle = spun * spun * 26;
  const round = whirl;
  more.slingX = between(-0.1, Math.sin(angle), round) * (1 - throws);
  more.slingZ = between(more.slingZ, Math.cos(angle), round) * (1 - throws) + throws;
  more.slingY = between(-1, 0.12, round) * (1 - throws) - throws * 0.25;
  more.ears = whirl;
}

/** Struck: folds up around the blow and is thrown from it. */
function hurt(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const jolt = swell(now.age, 0, 0.07, 0.18, 0.5) * (0.5 + now.force * 0.7);
  const [side, front] = [Math.sin(now.from), Math.cos(now.from)];
  more.leap = -front * jolt * 0.26;
  more.aside = -side * jolt * 0.26;
  more.lift = arc(now.age, 0, 0.26) * 0.08 * now.force;
  out.hips.y -= jolt * 0.06;
  out.tilt.x -= front * jolt * 0.35;
  out.tilt.z += side * jolt * 0.35;
  out.twist.x += jolt * 0.3;
  out.twist.y -= side * jolt * 0.4;
  out.look.x += front * jolt * 0.3;
  out.look.z += side * jolt * 0.5;
  for (const s of SIDES) put(out, s, [0.24, 0.12, 0.12], [0, 0.9, 0.2], 0.1, [1, 0, -0.5], jolt);
  out.lids = jolt > 0.4 ? 1 : 0;
  more.jaw = 0.1 + jolt * 0.65;
  more.ears = jolt;
}

function stagger(out: Stance, more: Extra, now: Scuttle): void {
  hurt(out, more, now);
  const t = now.age;
  const reel = swell(t, 0.05, 0.2, 0.55, 1.05);
  more.leap -= Math.cos(now.from) * reel * 0.2;
  more.aside -= Math.sin(now.from) * reel * 0.2;
  out.tilt.z += Math.sin(t * 9) * 0.28 * reel;
  out.look.z += Math.sin(t * 9 + 1) * 0.4 * reel;
  out.hips.y -= reel * 0.08;
  out.hips.x += Math.sin(t * 9) * 0.05 * reel;
  for (const s of SIDES) {
    put(
      out,
      s,
      [0.34, 0.02 + Math.sin(t * 11) * 0.08, 0.08],
      [0, 0.7, 0.6],
      0.1,
      [1, 0.2, -0.6],
      reel,
    );
    out.legs[s].foot.y += Math.max(0, Math.sin(t * 9 + (s === 'L' ? 0 : Math.PI))) * 0.07 * reel;
  }
}

/** Springs aside and lands on all fours, and hops back. */
function dodge(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const t = now.age;
  const lean = Math.sin(now.from);
  const way = Math.abs(lean) > 0.2 ? -Math.sign(lean) : now.variant % 2 ? -1 : 1;
  const there = ease(t, 0.03, 0.22) - ease(t, 0.44, 0.7);
  const hop = arc(t, 0.03, 0.24) + arc(t, 0.44, 0.7) * 0.5;
  more.aside = way * there * 0.62;
  more.leap = -there * 0.2;
  more.lift = hop * 0.2;
  out.hips.y -= there * 0.14 * (1 - hop);
  out.tilt.x += there * 0.3 * (1 - hop);
  out.tilt.z = -way * hop * 0.35;
  out.look.y = -way * there * 0.35;
  for (const s of SIDES) {
    out.legs[s].foot.y += hop * 0.1;
    put(out, s, [0.24, -0.26 + hop * 0.3, 0.16], [0, 0.3, 1], 0.12, [1, 0.4, -0.4], there);
  }
  more.ears = there;
}

/** Arms crossed before its face. */
function guard(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.2);
  fidget(out, more, now, 0.3);
  const shiver = Math.sin(now.time * 37) * 0.003;
  for (const s of SIDES) {
    put(
      out,
      s,
      [-0.1 + shiver, 0.07, s === 'L' ? 0.3 : 0.25],
      [-0.7, 0.75, 0],
      0.5,
      [1, -0.6, 0.2],
    );
  }
  more.ears = 0.9;
  if (now.rank === 'slinger') more.slingZ = 0.2;
}
function block(out: Stance, more: Extra, now: Scuttle): void {
  guard(out, more, now);
  const jolt = swell(now.age, 0.05, 0.12, 0.2, 0.4);
  more.leap = -jolt * 0.16;
  out.tilt.x -= jolt * 0.2;
  out.lids = jolt > 0.5 ? 1 : 0;
}

/** On its back, limbs folded like a dead spider's. `alive` is how much it still kicks. */
function lying(out: Stance, more: Extra, now: Scuttle, alive: number): void {
  crouch(out, now);
  const kick = (salt: number): number => Math.sin(now.time * 9 + salt * 2.4 + now.self * 5) * alive;
  const breath = alive > 0 ? Math.sin(now.time * 5) * 0.012 : 0;
  // It lies on its hump, so the hips are off the ground.
  out.hips.set(0, LYING - JOINT.pelvis, -0.06);
  out.tilt.set(-1.62, 0, 0.1);
  out.twist.set(0.08 + alive * 0.26 + breath, 0, 0.2);
  out.look.set(-0.45 + alive * 0.68, 0.5 * (1 - alive * 0.6), 0.25);
  SIDES.forEach((s, i) => {
    const leg = out.legs[s];
    leg.foot.set(
      HIP_WIDE + 0.12 + i * 0.05,
      0.5 - i * 0.16 + kick(i) * 0.1,
      0.34 + i * 0.12 + kick(i + 3) * 0.08,
    );
    leg.knee.set(0.5, 1, 0.2);
    leg.pitch = -0.7;
    leg.yaw = 0.5;
    const arm = out.arms[s];
    arm.hand.set(
      0.12 + i * 0.1,
      -0.12 + i * 0.1 + kick(i + 5) * 0.05,
      0.22 - i * 0.12 + kick(i + 7) * 0.05,
    );
    arm.thumb.set(-0.4, 0.8, 0.4);
    arm.elbow.set(1, -0.5, 0.1);
    arm.curl = 0.7 - alive * 0.4;
  });
  more.slingX = -0.6;
  more.slingY = -0.25;
  more.slingZ = 0.5;
  // Folded forward over its chest, since behind it is the ground.
  more.ears = -0.75;
}
function prone(out: Stance, more: Extra, now: Scuttle): void {
  lying(out, more, now, 1);
  more.jaw = 0.35;
}
function downed(out: Stance, more: Extra, now: Scuttle): void {
  lying(out, more, now, 0.12);
  out.lids = 1;
  more.jaw = 0.2;
  more.stone = 0;
}
function dead(out: Stance, more: Extra, now: Scuttle): void {
  lying(out, more, now, 0);
  out.lids = 1;
  more.jaw = 0.38;
  more.stone = 0;
}

/** Bowled over backwards, feet in the air. */
function fall(out: Stance, more: Extra, now: Scuttle): void {
  const t = now.age;
  lying(out, more, now, ease(t, 0.4, 0.7));
  const over = ease(t, 0, 0.36);
  const left = 1 - over;
  out.hips.y = between(-0.2, LYING - JOINT.pelvis, over);
  out.tilt.x = between(0.2, -1.62, over);
  more.lift = arc(t, 0, 0.36) * 0.22 + arc(t, 0.36, 0.52) * 0.05;
  for (const s of SIDES) {
    const { foot } = out.legs[s];
    foot.set(
      foot.x,
      between(JOINT.ankle, foot.y + 0.1 * arc(t, 0.1, 0.5), over),
      foot.z - left * 0.2,
    );
    put(out, s, [0.36, 0.16, 0.1], [0, 0.8, 0.5], 0.1, [1, 0, -0.4], swell(t, 0, 0.1, 0.3, 0.55));
  }
  more.jaw = 0.55;
  more.ears = -0.75 * over;
}

/** Rolls over its hump and is on its feet at once. */
function rise(out: Stance, more: Extra, now: Scuttle): void {
  const t = now.age;
  const up = ease(t, 0.12, 0.46);
  crouch(out, now, 1 + (1 - ease(t, 0.4, 0.8)) * 0.35);
  handsUp(out, more, now);
  out.tilt.x = between(-1.62, out.tilt.x, up);
  out.hips.y = between(LYING - JOINT.pelvis, out.hips.y, up);
  out.look.x *= up;
  more.lift = arc(t, 0.14, 0.5) * 0.12;
  for (const s of SIDES) {
    const { foot } = out.legs[s];
    foot.y = between(0.42, foot.y, up);
    foot.z = between(0.38, foot.z, up);
    put(
      out,
      s,
      [0.26, -0.24, 0.05],
      [0, 0.2, 1],
      0.1,
      [1, 0.4, -0.4],
      swell(t, 0.1, 0.3, 0.5, 0.75),
    );
  }
  // It shakes the earth out of its ears.
  out.look.y = Math.sin(t * 46) * 0.3 * swell(t, 0.6, 0.68, 0.8, 0.92);
  more.jaw = 0.2;
}

function jump(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const t = now.age;
  const gather = swell(t, 0, 0.12, 0.14, 0.2) + swell(t, 0.58, 0.66, 0.7, 0.85);
  const fly = arc(t, 0.13, 0.62);
  out.hips.y -= gather * 0.14;
  out.tilt.x += gather * 0.2 - fly * 0.25;
  more.lift = fly * 0.85;
  for (const s of SIDES) {
    out.legs[s].foot.y += fly * 0.2;
    out.legs[s].foot.z += (s === 'L' ? 0.14 : -0.1) * fly;
    out.legs[s].pitch = fly * 0.6;
    put(out, s, [0.34, 0.2, 0.1], [0.2, 0.9, 0.3], 0.1, [1, 0, -0.4], fly);
  }
  more.ears = -fly * 0.4;
  more.jaw = 0.3 * fly + 0.1;
}

function charge(out: Stance, more: Extra, now: Scuttle): void {
  run(out, more, now);
  const t = now.age;
  const fly = arc(t, 0.7, 0.98);
  more.lift += fly * 0.3;
  out.tilt.x -= fly * 0.55;
  for (const s of SIDES) put(out, s, [0.12, 0.18, 0.34], [0, 0.9, 0.3], 0.3, [1, 0.2, -0.3], fly);
  more.jaw = 0.3 + fly * 0.4;
}

/** Puts its head down and pushes with both hands. */
function shove(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now);
  handsUp(out, more, now);
  const t = now.age;
  const wind = swell(t, 0, 0.18, 0.22, 0.32);
  const drive = ease(t, 0.24, 0.36) - ease(t, 0.55, 0.85);
  more.leap = drive * 0.4 - wind * 0.06;
  out.hips.y -= wind * 0.08;
  out.hips.z += drive * 0.1;
  out.look.x += drive * 0.3;
  for (const s of SIDES) {
    put(out, s, [0.06, -0.06, 0.12], [0, 1, 0], 0.1, [1, -0.2, -0.6], wind);
    put(out, s, [0.02, -0.02, 0.42], [0.1, 1, 0], 0.05, [1, 0, -0.2], drive);
  }
  out.legs.R.pitch = drive * 0.6;
  out.legs.R.foot.y += drive * 0.05;
}

/** Spins round with both claws out. */
function whirl(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.1);
  handsUp(out, more, now);
  const t = now.age;
  const wide = swell(t, 0.1, 0.24, 0.66, 0.85);
  more.turn = ease(t, 0.14, 0.72) * Math.PI * 2;
  more.lift = arc(t, 0.14, 0.7) * 0.1;
  for (const s of SIDES) {
    put(out, s, [0.4, -0.02, 0.08], [0, 0.2, 1], 0.2, [1, 0.3, -0.6], wide);
    out.legs[s].foot.x += wide * 0.05;
  }
  more.jaw = 0.4 * wide + 0.1;
  more.ears = -wide * 0.4;
}

/** Bent over something in its hands: eating, or poking at a friend. */
function busy(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.25);
  const work = Math.sin(now.time * 14);
  out.look.x += 0.45;
  for (const s of SIDES) {
    put(out, s, [-0.08, -0.06 + work * 0.02 * sign(s), 0.27], [-0.6, 0.7, 0.3], 0.5);
  }
  more.jaw = 0.12 + Math.max(0, work) * 0.2;
}

/** Grovelling: flat on its knees, with its hands over its head. */
function cower(out: Stance, more: Extra, now: Scuttle): void {
  crouch(out, now, 1.5);
  const shiver = Math.sin(now.time * 43) * 0.005;
  out.hips.y = -0.36 + shiver;
  out.tilt.x = 0.75;
  out.look.x = -0.2;
  for (const s of SIDES) put(out, s, [-0.02, 0.2, 0.2], [-0.6, 0.2, 0.7], 0.3, [1, 0.1, 0.4]);
  out.lids = Math.sin(now.time * 1.7) > 0 ? 1 : 0;
  more.ears = 1;
}

const kept = (write: GoblinDeed['write'], blend = 0.14): GoblinDeed => ({
  timing: { lasts: 0, lands: 0 },
  then: null,
  write,
  blend,
});
const once = (
  lasts: number,
  lands: number,
  write: GoblinDeed['write'],
  then: Deed = 'ready',
): GoblinDeed => ({ timing: { lasts, lands }, then, write, blend: 0.06 });

const DEEDS_OF: Readonly<Record<Deed, GoblinDeed>> = {
  ready: kept(ready),
  walk: kept(walk),
  run: kept(run),
  guard: kept(guard),
  prone: kept(prone, 0.2),
  downed: kept(downed, 0.25),
  dead: kept(dead, 0.25),
  strike: once(0.9, 0.39, rake),
  'strike-off': once(0.9, 0.39, rake),
  shoot: once(1.8, 1.15, shoot),
  shove: once(0.88, 0.35, shove),
  whirl: once(0.9, 0.36, whirl),
  charge: once(1.05, 0.88, charge),
  jump: once(0.88, 0.62, jump),
  drink: once(1.3, 0.7, busy),
  help: once(1.3, 0.7, busy),
  cast: once(1.3, 0.7, busy),
  yield: once(1.6, 0.4, cower),
  rise: once(1, 0.5, rise),
  hurt: once(0.52, 0.05, hurt),
  stagger: once(1.1, 0.05, stagger),
  block: once(0.5, 0.1, block),
  parry: once(0.5, 0.1, block),
  dodge: once(0.74, 0.14, dodge),
  // It stays down until it is told to rise.
  fall: once(0.8, 0.36, fall, 'prone'),
};

/** What a rank does its own way, because of what it holds. */
const OWN: Readonly<Partial<Record<Rank, Partial<Record<Deed, GoblinDeed>>>>> = {
  fork: { strike: once(0.9, 0.38, thrust), 'strike-off': once(0.9, 0.38, thrust) },
  chief: { strike: once(1.25, 0.55, cleave), 'strike-off': once(1.25, 0.55, cleave) },
  bow: { shoot: once(1.8, 0.71, loose) },
  pots: { shoot: once(1.45, 0.53, hurl), cast: once(1.45, 0.53, hurl) },
  drum: { cast: once(1.7, 0.85, beat) },
};

/** How a goblin of a rank does something. */
export const goblinDeed = (deed: Deed, rank: Rank): GoblinDeed =>
  OWN[rank]?.[deed] ?? DEEDS_OF[deed];

/** Three blows in a row differ; one with the other hand is that. */
export const variantOf = (deed: Deed, { variant = 0 }: DeedOptions): number =>
  deed === 'strike-off' ? 1 : variant;
