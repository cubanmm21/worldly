/**
 * Poses of people who stay where they are: by a fire with a bowl, a needle, or
 * dice, against a wall, on their knees, and huddled together. And the dead, as
 * they are found or laid out: quiet and whole, as if asleep, without a breath.
 *
 * Nobody here holds what they carry otherwise, except the dead, who keep hold
 * of a bow or a shield. Bowls and buckets are put into the hands by props.ts.
 *
 * Depends on: stance.ts, poseKit.ts, skeleton.ts.
 */
import { carry, ease, idle, plant, setArm, type Moment } from './poseKit';
import { HIP_WIDE, JOINT, SIDES } from './skeleton';
import type { Stance } from './stance';

/** How high the hips of somebody are who sits on the ground, from where they are when standing. */
const SEATED = 0.135 - JOINT.pelvis;
/** Seconds from one spoonful to the next, and from one stitch to the next. */
const SPOONFUL = 4.6;
const STITCH = 2.7;
/** Seconds from one throw of the dice to the next. */
const THROW = 6.5;

/** Puts away what the hands hold, and begins from standing. */
function empty(out: Stance, held: Moment, amount: number): Moment {
  const now: Moment = { ...held, main: 'empty', off: 'empty' };
  plant(out, 0.03, 0);
  carry(out, now);
  out.stowed = 1;
  idle(out, now, amount);
  return now;
}

/** Sits down on the ground with the legs crossed. */
function crossLegged(out: Stance): void {
  out.hips.y = SEATED;
  out.hips.z = -0.12;
  out.tilt.x = -0.06;
  out.twist.x += 0.2;
  for (const side of SIDES) {
    const leg = out.legs[side];
    // One foot lies before the other shin.
    leg.foot.set(-0.1, 0.075, side === 'L' ? 0.3 : 0.2);
    leg.knee.set(1, 0.42, 0.35);
    leg.pitch = 0.5;
    leg.yaw = 0.9;
    leg.limp = 1;
  }
}

/** Eating from a bowl in the left hand. */
export function eat(out: Stance, held: Moment): void {
  const now = empty(out, held, 0.6);
  crossLegged(out);
  const t = ((now.time + now.self * 31) % SPOONFUL) / SPOONFUL;
  // Down to the bowl, up to the mouth, and a while of chewing.
  const up = ease(t, 0.1, 0.24) - ease(t, 0.34, 0.48);
  setArm(out.arms.L, [-0.08, -0.25, 0.25], [-0.75, 0.35, 0.6], 0.35, [0.8, -0.8, -0.2]);
  setArm(
    out.arms.R,
    [-0.1 - up * 0.06, -0.22 + up * 0.27, 0.27 - up * 0.02],
    [-0.8, 0.35, 0.3],
    0.75,
    [0.75, -0.75, -0.1],
  );
  out.look.x += 0.22 - up * 0.2;
  out.mouth = up > 0.75 ? 0.6 : 0;
}

/** Sewing something that lies in the lap. */
export function mend(out: Stance, held: Moment): void {
  const now = empty(out, held, 0.35);
  crossLegged(out);
  const t = ((now.time + now.self * 31) % STITCH) / STITCH;
  // Through the cloth, then the thread is drawn out to its length.
  const drawn = ease(t, 0.25, 0.6) - ease(t, 0.75, 1);
  setArm(out.arms.L, [-0.1, -0.3, 0.27], [-0.5, 0.5, 0.7], 0.55, [0.9, -0.6, -0.3]);
  setArm(
    out.arms.R,
    [-0.1 + drawn * 0.17, -0.28 + drawn * 0.13, 0.27],
    [-0.8, 0.2, 0.5],
    0.8,
    [0.9, -0.6, -0.3],
  );
  out.twist.x += 0.1;
  out.look.x += 0.34;
}

/** Playing at dice: a shake in the hollow hand, a throw, and a look at what it was. */
export function play(out: Stance, held: Moment): void {
  const now = empty(out, held, 0.8);
  crossLegged(out);
  const t = ((now.time + now.self * THROW) % THROW) / THROW;
  const shaking = ease(t, 0.05, 0.12) - ease(t, 0.3, 0.33);
  const thrown = ease(t, 0.3, 0.37) - ease(t, 0.55, 0.75);
  const shake = Math.sin(now.time * 24) * 0.018 * shaking;
  setArm(
    out.arms.R,
    [
      0.02 + shaking * 0.03,
      -0.27 + shaking * 0.14 + shake - thrown * 0.04,
      0.24 + shaking * 0.04 + thrown * 0.17,
    ],
    [-0.6, 0.6 - thrown, 0.5],
    0.85 - thrown * 0.7,
    [0.9, -0.6, -0.4],
  );
  setArm(out.arms.L, [0.04, -0.3, 0.24], [-0.7, 0.1, 0.7], 0.3, [1, -0.2, -0.5]);
  out.twist.x += 0.1 + thrown * 0.12;
  out.look.x += 0.12 + thrown * 0.16;
}

/** Sitting on the ground with the back against something, too tired for more. */
export function rest(out: Stance, held: Moment): void {
  const now = empty(out, held, 0.5);
  leanBack(out);
  out.look.x += 0.1;
  const near = now.self > 0.5 ? 'L' : 'R';
  const leg = out.legs[near];
  // One knee is up, with an arm on it.
  leg.foot.set(HIP_WIDE + 0.05, JOINT.ankle, 0.42);
  leg.knee.set(0.2, 1, 0.3);
  leg.pitch = 0;
  leg.limp = 0;
  setArm(out.arms[near], [0.03, -0.2, 0.36], [-0.5, -0.2, 0.8], 0.25, [0.9, -0.5, -0.3]);
}

/** Lays the back against something, with both legs out in front. */
function leanBack(out: Stance): void {
  out.hips.y = SEATED;
  out.hips.z = 0;
  out.tilt.x = -0.3;
  out.twist.x += 0.18;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.07, 0.085, 0.8);
    leg.knee.set(0.35, 1, 0.1);
    leg.pitch = -1.2;
    leg.yaw = 0.4;
    leg.limp = 0;
    setArm(out.arms[side], [0.05, -0.41, 0.14], [-0.4, -0.2, 0.9], 0.3, [0.9, 0.1, -0.7]);
  }
}

/** On one knee, the head bowed: beside a grave, or beside somebody. */
export function kneel(out: Stance, held: Moment): void {
  empty(out, held, 0.3);
  onOneKnee(out);
  out.look.set(out.look.x + 0.42, out.look.y * 0.2, 0);
  setArm(out.arms.L, [-0.02, -0.27, 0.3], [-0.7, 0.1, 0.7], 0.25, [0.9, -0.3, -0.5]);
  setArm(out.arms.R, [-0.16, -0.3, 0.27], [-0.8, 0.1, 0.6], 0.3, [0.9, -0.4, -0.5]);
}

/** The right knee on the ground, the left one up. */
function onOneKnee(out: Stance): void {
  out.hips.y = -0.4;
  out.hips.z = 0.02;
  out.tilt.x = 0.08;
  out.twist.x += 0.14;
  const { L, R } = out.legs;
  L.foot.set(HIP_WIDE + 0.04, JOINT.ankle, 0.33);
  L.knee.set(0.2, 0.4, 1);
  R.foot.set(HIP_WIDE + 0.03, JOINT.ankle + 0.02, -0.42);
  R.knee.set(0.15, -0.3, 1);
  R.pitch = 1.25;
}

/** Drawn together on the ground with the head on the knees, as under one cloak with others. */
export function huddle(out: Stance, held: Moment): void {
  const now = empty(out, held, 0.35);
  out.hips.y = SEATED;
  out.hips.z = -0.16;
  out.tilt.x = 0.02;
  out.twist.x += 0.42;
  // Some sleep, some look out.
  const asleep = now.self > 0.45;
  out.look.x += asleep ? 0.42 : -0.2;
  out.look.z += (now.self - 0.5) * 0.4;
  out.lids = asleep ? 1 : 0;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE - 0.01, JOINT.ankle, 0.2);
    leg.knee.set(0.06, 1, 0.5);
    setArm(out.arms[side], [-0.12, -0.27, 0.32], [-0.9, 0.2, 0.3], 0.3, [0.9, -0.4, 0.1]);
  }
}

/** Standing with something heavy in the right hand. */
export function carryBucket(out: Stance, held: Moment): void {
  empty(out, held, 0.6);
  setArm(out.arms.R, [0.09, -0.45, 0.03], [0, -0.05, 1], 1);
  setArm(out.arms.L, [0.16, -0.38, 0.05], [-0.2, -0.1, 1], 0.4);
  // The body leans away from the weight.
  out.twist.z += 0.09;
  out.hips.x += 0.015;
}

/** Lying on the back with the hands folded, as somebody laid them. */
export function laid(out: Stance): void {
  plant(out, 0, 0);
  out.hips.set(0, SEATED, 0);
  out.tilt.set(-Math.PI / 2, 0, 0);
  out.look.set(0.08, 0, 0);
  out.lids = 1;
  out.stowed = 1;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE - 0.01, 0.085, 0.79);
    leg.pitch = -1.3;
    leg.yaw = 0.16;
    leg.knee.set(0.1, 1, 0);
    out.arms[side].face.set(0, 0, 1);
  }
  setArm(out.arms.R, [-0.13, -0.27, 0.165], [-0.85, 0.45, 0.2], 0.2, [1, -0.1, -0.35]);
  setArm(out.arms.L, [-0.11, -0.3, 0.14], [-0.85, 0.45, 0.2], 0.2, [1, -0.1, -0.35]);
}

/** Sitting dead against a trunk. A bow lies across the knees. */
export function slumped(out: Stance, now: Moment): void {
  plant(out, 0.03, 0);
  carry(out, now);
  leanBack(out);
  out.tilt.x = -0.2;
  out.twist.set(0.24, 0, 0.05);
  out.look.set(0.5, 0.2, 0.16);
  out.lids = 1;
  const isArcher = now.main === 'bow';
  if (!isArcher) {
    out.stowed = 1;
    return;
  }
  setArm(out.arms.R, [0.02, -0.37, 0.24], [-1, 0.02, 0.05], 0.8, [0.9, 0, -0.6]);
  setArm(out.arms.L, [-0.02, -0.4, 0.22], [-0.8, 0, 0.6], 0.35, [0.9, 0, -0.6]);
}

/** Dead on one knee behind a shield that still stands. */
export function shielding(out: Stance, now: Moment): void {
  plant(out);
  carry(out, now);
  onOneKnee(out);
  out.tilt.x = 0.2;
  out.twist.set(0.34, -0.1, 0);
  out.look.set(0.5, 0.12, 0.1);
  out.lids = 1;
  const { L, R } = out.arms;
  setArm(L, [-0.1, -0.24, 0.33], [0, 1, 0.12], 1, [0.8, -0.5, -0.4]);
  L.face.set(0, 0.05, 1);
  setArm(R, [0.07, -0.43, 0.12], [0.1, -0.7, 0.8], 0.8, [0.6, 0, -1]);
}
