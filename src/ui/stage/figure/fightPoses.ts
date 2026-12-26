/**
 * Poses of a fight: ready with each kind of weapon, guarding, shoving, whirling,
 * shooting, casting, and everything that is played from keys (fightMoves.ts).
 *
 * Whoever fights looks at the enemy: the head turns against the hips and the chest
 * by itself (`gaze`). Heels lift by rolling over the toes, and hips sink as far as
 * both feet need to reach the ground, so no pose has to work that out.
 *
 * Depends on: three.js, poseKit.ts, keys.ts, lying.ts, stance.ts, skeleton.ts.
 */
import { Euler, Vector3 } from 'three';
import { bothHands } from './fightMoves';
import { playKeys, type Triple } from './keys';
import { lie } from './lying';
import type { Style } from './piece';
import { between, carry, ease, joinHands, moveArm, plant, setArm, type Moment } from './poseKit';
import { HIP_WIDE, JOINT, SIDES, sign } from './skeleton';
import { blendStances, createStance, type Stance } from './stance';

/** How each way of fighting stands: ready, weapon in front, weight on both feet. */
interface Guard {
  readonly hand: Triple;
  readonly thumb: Triple;
  readonly elbow?: Triple;
  /** How far the body stands turned away, in radians; how deep; and how far it leans. */
  readonly turn?: number;
  readonly deep?: number;
  readonly lean?: number;
  /** How far the feet are apart, to the side and lengthwise, in metres. */
  readonly wide?: number;
  readonly long?: number;
  /** For two hands: how far apart they are along the handle, in metres. */
  readonly apart?: number;
}

const USUAL: Triple = [0.8, -0.7, -0.6];
const GUARDS: Readonly<Record<Style, Guard>> = {
  sword: { hand: [0.08, -0.2, 0.24], thumb: [-0.22, 0.84, 0.52], elbow: USUAL },
  // Held back and high, ready to wheel.
  curved: { hand: [0.14, -0.08, 0.14], thumb: [-0.1, 0.95, -0.1], elbow: [0.9, -0.4, -0.5] },
  // Tall and side on, the point at the enemy's eyes.
  fence: {
    hand: [0.0, -0.14, 0.3],
    thumb: [-0.12, 0.24, 1],
    elbow: [0.6, -0.9, -0.4],
    turn: -0.5,
    deep: 0.045,
    lean: 0.01,
    long: 0.15,
  },
  // Resting towards the shoulder: the weight is in the head.
  chop: { hand: [0.12, -0.14, 0.16], thumb: [0.05, 0.96, -0.22], elbow: [0.9, -0.6, -0.5] },
  // Low, crouched, and close.
  knife: {
    hand: [0.02, -0.24, 0.26],
    thumb: [-0.3, 0.45, 0.85],
    elbow: [0.7, -0.6, -0.8],
    deep: 0.1,
    lean: 0.16,
    wide: 0.06,
  },
  // At the right hip, the point up.
  great: {
    hand: [-0.06, -0.24, 0.24],
    thumb: [-0.14, 0.86, 0.5],
    elbow: USUAL,
    deep: 0.075,
    wide: 0.06,
    long: 0.15,
    apart: -0.1,
  },
  // In the middle, the point at the throat.
  katana: {
    hand: [-0.12, -0.23, 0.28],
    thumb: [-0.06, 0.55, 0.83],
    elbow: [0.7, -0.9, -0.4],
    turn: -0.16,
    long: 0.15,
    apart: -0.1,
  },
  spear: { hand: [0.12, -0.27, 0.06], thumb: [-0.2, 0.26, 0.95], elbow: [0.6, -0.1, -1] },
  pike: {
    hand: [0.1, -0.31, 0.02],
    thumb: [-0.42, 0.18, 0.9],
    elbow: [0.7, 0.2, -1],
    turn: -0.45,
    deep: 0.08,
    long: 0.16,
    apart: 0.36,
  },
  staff: {
    hand: [0.06, -0.3, 0.12],
    thumb: [-0.45, 0.72, 0.55],
    elbow: [0.7, 0, -1],
    apart: 0.32,
  },
  fists: {
    hand: [0.0, -0.1, 0.23],
    thumb: [-0.3, 0.95, 0.1],
    elbow: [0.5, -1, -0.2],
    deep: 0.065,
  },
};

/** How far the head can turn to keep looking at the enemy, in radians. */
const NECK = 1.25;

/**
 * Ready to fight. Nobody is ever frozen, and no two are in step: weight rocks
 * from foot to foot, knees give, and the weapon wanders and is gripped anew.
 */
export function ready(out: Stance, now: Moment): void {
  const both = bothHands(now);
  const armed = now.main !== 'empty';
  const guard = GUARDS[now.mainStyle];
  const { turn = -0.34, deep = 0.055, lean = 0.07, wide = 0.045, long = 0.12 } = guard;
  plant(out, wide, long);
  carry(out, now);
  const pace = 0.85 + now.self * 0.3;
  const t = now.time * pace + now.self * 40;
  const bounce = Math.sin(t * 2.7);
  // Slow rocking that never quite repeats.
  const rock = Math.sin(t * 0.9) * 0.6 + Math.sin(t * 0.53 + 1.7) * 0.4;
  const settle = ease(Math.sin(t * 0.37 + 2), 0.55, 0.95);
  out.hips.set(rock * 0.012, -deep + bounce * 0.006 - settle * 0.02, rock * 0.026);
  out.tilt.set(lean, turn, -rock * 0.012);
  out.twist.set(0.09 + bounce * 0.012, -0.12 + rock * 0.05, 0);
  out.look.set(0, 0, rock * 0.02);
  out.gaze = 1;
  out.legs.R.yaw = 0.75;
  out.legs.R.knee.set(0.6, 0, 1);
  out.legs.R.pitch = 0.06 + Math.max(0, rock) * 0.1;

  if (armed) setArm(out.arms.R, guard.hand, guard.thumb, 1, guard.elbow);
  else setArm(out.arms.R, GUARDS.fists.hand, GUARDS.fists.thumb, 0.95, GUARDS.fists.elbow);
  const { R, L } = out.arms;
  R.hand.x += Math.sin(t * 0.8) * 0.008;
  R.hand.y += bounce * 0.008 + rock * 0.01;
  R.thumb.x += Math.sin(t * 1.1) * 0.05;
  R.thumb.z += Math.sin(t * 0.7 + 1) * 0.06 + settle * 0.12;
  switch (now.off) {
    case 'shield':
      setArm(
        L,
        [-0.03, -0.17 - settle * 0.02, 0.3 + bounce * 0.006],
        [0, 1, 0.08],
        1,
        [0.8, -0.7, -0.4],
      );
      L.face.set(0.62, 0.02, 0.8);
      break;
    case 'bow':
      setArm(L, [0.1, -0.25, 0.27], [0.15, 0.85, 0.5], 1);
      break;
    case 'empty':
      if (now.mainStyle === 'fence') setArm(L, [0.14, -0.2, 0.12], [-0.2, 0.8, 0.5], 0.5, USUAL);
      else setArm(L, [0.0, -0.1 - bounce * 0.006, 0.29], [-0.3, 0.95, 0.1], 0.9, [0.5, -1, -0.2]);
      break;
    default: {
      const other = GUARDS[now.offStyle];
      setArm(L, other.hand, other.thumb, 1, other.elbow);
      L.hand.y -= 0.03;
    }
  }
  if (both) joinHands(out, now, guard.apart ?? -0.1);
}

const E = new Euler(0, 0, 0, 'YXZ');
const joint = new Vector3();
/** How long a leg is from hip to ankle, in metres, less a little so that knees never lock. */
const LEG = JOINT.hip - JOINT.ankle - 0.006;
/** From the ankle to the ball of the foot, in metres. */
const BALL = 0.115;

/** Rolls feet over their toes, turns the head to the enemy, and lets the hips sink until feet reach. */
function finish(out: Stance): void {
  for (const side of SIDES) {
    const { foot, pitch, yaw, limp } = out.legs[side];
    if (pitch <= 0 || limp >= 1) continue;
    const share = 1 - limp;
    foot.y += (BALL * Math.sin(pitch) + JOINT.ankle * (Math.cos(pitch) - 1)) * share;
    const on = (BALL * (1 - Math.cos(pitch)) + JOINT.ankle * Math.sin(pitch)) * share;
    foot.x += on * Math.sin(yaw);
    foot.z += on * Math.cos(yaw);
  }
  if (out.gaze > 0) {
    const across = -(out.tilt.y + out.twist.y) * 0.92;
    out.look.y += Math.max(-NECK, Math.min(NECK, across)) * out.gaze;
    out.look.x -= (out.tilt.x + out.twist.x) * 0.72 * out.gaze;
    out.look.z -= (out.tilt.z + out.twist.z) * 0.5 * out.gaze;
  }
  if (out.lying >= 1) return;
  E.set(out.tilt.x, out.tilt.y, out.tilt.z);
  let sink = 0;
  for (const side of SIDES) {
    const { foot, limp } = out.legs[side];
    joint
      .set(sign(side) * HIP_WIDE, JOINT.hip - JOINT.pelvis, 0)
      .applyEuler(E)
      .add(out.hips);
    const flat = Math.hypot(foot.x * sign(side) - joint.x, foot.z - joint.z);
    const most = foot.y + Math.sqrt(Math.max(0, LEG * LEG - flat * flat));
    sink = Math.max(sink, (joint.y + JOINT.pelvis - most) * (1 - limp));
  }
  out.hips.y -= sink * (1 - out.lying);
}

/** Ready, with the head turned to the enemy. */
export function onGuard(out: Stance, now: Moment): void {
  ready(out, now);
  finish(out);
}

const start = createStance();
const end = createStance();

/** Plays a movement over the ready stance. */
export function moved(out: Stance, now: Moment): void {
  const { move } = now;
  ready(out, now);
  if (!move) {
    finish(out);
    return;
  }
  playKeys(out, move, now.age);
  if (out.join > 0) joinHands(out, now, out.joinAt);
  finish(out);
}

/** Plays a movement from one stance to another; what no key names is blended. `beneath` is the one that stands. */
function fromTo(out: Stance, now: Moment, beneath: Stance): void {
  if (!now.move) return;
  const p = ease(now.age, 0, now.move.lasts);
  blendStances(out, start, end, p);
  playKeys(out, now.move, now.age, start, end, beneath);
  finish(out);
}

/** Falls from standing to however they will lie. */
export function fall(out: Stance, now: Moment): void {
  const { form, still } = now.act;
  ready(start, now);
  lie(end, now, form, still ? 'dead' : form === 'side' ? 'downed' : 'prone');
  fromTo(out, now, start);
}

/** Gets up from however they lie, and is ready. */
export function rise(out: Stance, now: Moment): void {
  const { form } = now.act;
  lie(start, now, form, form === 'side' ? 'downed' : 'prone');
  ready(end, now);
  fromTo(out, now, end);
}

/** Running at somebody, weapon already raised. */
export function charge(out: Stance, now: Moment, run: (out: Stance, now: Moment) => void): void {
  ready(start, now);
  run(out, now);
  const wave = Math.cos(now.stride * Math.PI * 2);
  const rise = ease(now.age, 0, 0.35);
  for (const side of SIDES) {
    const [arm, held] = [out.arms[side], start.arms[side]];
    if ((side === 'R' ? now.main : now.off) === 'empty' && now.main === 'empty') continue;
    for (const part of ['hand', 'thumb', 'elbow', 'face'] as const)
      arm[part].lerp(held[part], rise);
    arm.hand.z += wave * sign(side) * 0.025;
    arm.curl = 1;
  }
  out.tilt.x += 0.06 * rise;
  if (bothHands(now)) joinHands(out, now, start.joinAt);
}

/** Beaten: hands up, the weapon held away and pointing down, eyes lowered. */
export function giveUp(out: Stance, now: Moment): void {
  ready(out, now);
  const tremble = Math.sin(now.time * 23 + now.self * 9) * 0.003;
  const breath = Math.sin(now.time * 2.6 + now.self * 5);
  out.join = 0;
  out.hips.set(0, -0.045 + breath * 0.004, -0.04);
  out.tilt.set(-0.02, -0.08, 0);
  out.twist.set(0.16 + breath * 0.02, 0, 0);
  out.gaze = 0.6;
  out.look.x += 0.16;
  for (const side of SIDES) {
    const arm = out.arms[side];
    const hold = side === 'R' ? now.main : now.off;
    if (hold === 'empty') {
      setArm(arm, [0.15, 0.1 + tremble, 0.17], [-0.15, 1, -0.15], 0.06, [0.6, -1, -0.1]);
    } else if (hold === 'shield') {
      setArm(arm, [0.24, -0.3, 0.08], [0, 1, 0.1], 1, [0.7, -0.2, -0.8]);
      arm.face.set(1, 0, 0.2);
    } else if (hold === 'pole') {
      setArm(arm, [0.26, -0.2, 0.2], [0.05, 1, 0.02], 1, [0.6, -0.6, -0.7]);
    } else {
      setArm(arm, [0.27, -0.27 + tremble, 0.14], [0.5, -0.45, 0.75], 0.85, [0.6, -0.3, -0.8]);
    }
  }
  finish(out);
}

/** Lying knocked over, badly hurt, or dead. */
export const fallen =
  (left: 'prone' | 'downed' | 'dead') =>
  (out: Stance, now: Moment): void => {
    lie(out, now, left === 'downed' ? 'side' : now.act.form, left);
  };

/** Drops the shoulder and drives forward with shield, shaft, or both hands. */
function shovePose(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const gather = ease(p, 0, 0.26) - ease(p, 0.3, 0.42);
  const drive = ease(p, 0.28, 0.42) - ease(p, 0.62, 1);
  out.hips.z += -0.08 * gather + 0.24 * drive;
  out.hips.y -= 0.07 * gather + 0.05 * drive;
  out.tilt.x += 0.05 * gather + 0.24 * drive;
  out.tilt.y *= 1 - drive;
  out.twist.y += 0.25 * gather - 0.15 * drive;
  out.legs.L.foot.z += 0.25 * drive;
  out.legs.L.foot.y += Math.sin(Math.max(0, Math.min(1, (p - 0.26) / 0.16)) * Math.PI) * 0.05;
  out.legs.R.pitch = 0.6 * drive;
  for (const side of SIDES) {
    const hold = side === 'R' ? now.main : now.off;
    const arm = out.arms[side];
    if (hold === 'shield') {
      moveArm(arm, gather, [0.0, -0.18, 0.18], [0, 1, 0]);
      moveArm(arm, drive, [-0.06, -0.1, 0.4], [0, 1, 0.1]);
      arm.face.lerp(arm.face.clone().set(0.1, 0, 1), drive);
    } else if (hold === 'empty') {
      moveArm(arm, gather, [0.03, -0.17, 0.13], [0.1, 1, 0.1], [0.7, -0.5, -0.8]);
      moveArm(arm, drive, [0.0, -0.05, 0.42], [0.15, 1, -0.1], [0.8, -0.6, -0.2]);
      arm.curl = between(arm.curl, 0.08, Math.max(gather, drive));
    } else if (side === 'R' && now.off === 'empty') {
      // The shaft or blade is pushed out crosswise, in both fists.
      moveArm(arm, drive, [-0.05, -0.08, 0.38], [-1, 0.25, 0.05], [0.8, -0.6, -0.2]);
      arm.thumb.lerp(arm.thumb.clone().set(-0.8, 0.6, 0.2), gather);
    }
  }
  if (now.off === 'empty' && (now.main === 'long' || now.main === 'pole')) {
    joinHands(out, now, now.main === 'pole' ? 0.36 : -0.1);
  }
}

/** A full turn on the spot with the weapon out at arm's length. */
export function whirl(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const wind = ease(p, 0, 0.2) - ease(p, 0.2, 0.32);
  const out1 = ease(p, 0.16, 0.3) - ease(p, 0.76, 1);
  // The blow goes from the right to the left, so the body turns to its left.
  const angle = ease(p, 0.16, 0.84) * Math.PI * 2;
  out.hips.y -= 0.05 * Math.max(wind, out1);
  out.twist.y += -0.55 * wind + 0.2 * out1;
  out.twist.x += 0.12 * out1;
  moveArm(out.arms.R, wind, [0.1, -0.12, -0.05], [0.7, 0.3, -0.5]);
  moveArm(out.arms.R, out1, [0.3, -0.16, 0.22], [0.86, 0.02, 0.5], [0.4, -0.6, -0.8]);
  if (now.off !== 'shield' && now.off !== 'bow') {
    moveArm(out.arms.L, out1, [0.34, -0.12, -0.02], [0, 0.6, 0.8], [0.3, -0.7, -0.6]);
  } else {
    moveArm(out.arms.L, out1, [0.24, -0.16, 0.2], [0, 1, 0]);
  }
  for (const side of SIDES) out.legs[side].pitch = 0.3 * out1;
  finish(out);
  // The feet step round with the body, a little apart in time.
  out.tilt.y += angle;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  for (const side of SIDES) {
    const s = sign(side);
    const { foot, knee } = out.legs[side];
    for (const spot of [foot, knee]) {
      const x = spot.x * s;
      const { z } = spot;
      spot.x = (x * cos + z * sin) * s;
      spot.z = z * cos - x * sin;
    }
    foot.y += Math.max(0, Math.sin(angle * 1.5 + (side === 'L' ? 0 : Math.PI))) * 0.05 * out1;
    out.legs[side].yaw += angle * s;
  }
}

/** Draws a bow, holds, and looses. */
function shootPose(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const up = ease(p, 0, 0.22) - ease(p, 0.84, 1);
  const pull = ease(p, 0.2, 0.48);
  const loosed = p > 0.66 ? 1 : 0;
  out.tilt.set(0, between(out.tilt.y, -0.75, up), 0);
  out.twist.set(-0.03 * up, between(out.twist.y, -0.7, up), 0);
  out.hips.y = between(out.hips.y, -0.035, up);
  out.arms.L.face.set(0, 0, 1);
  // The chest is side on, so "away from the body" is now towards the target.
  moveArm(out.arms.L, up, [0.42, 0.035, 0.1], [-0.14, 1, 0], [0.2, -0.6, -0.8]);
  const back = pull * (1 - loosed);
  const free = loosed * ease(p, 0.66, 0.7);
  moveArm(
    out.arms.R,
    up,
    [between(-0.62, -0.13, pull) + free * 0.1, 0.05, between(0.13, 0.175, pull)],
    [0, 1, 0.1],
    [1, 0.12, -0.5],
  );
  out.arms.R.curl = between(0.85, 0.25, free);
  out.arms.L.curl = 1;
  out.draw = up * (p > 0.16 && !loosed ? Math.max(0.05, back) : 0);
  out.flight = loosed ? Math.min(12, (p - 0.66) * 90) : 0;
}

/** Slowly raising both hands, holding, and pressing out. */
function castPose(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const gather = ease(p, 0, 0.35);
  const press = ease(p, 0.55, 0.66);
  const done = ease(p, 0.86, 1);
  const on = gather * (1 - done);
  const shiver = Math.sin(now.age * 34) * 0.004 * gather * (1 - press);
  out.tilt.y *= 1 - on;
  out.twist.y *= 1 - on;
  out.hips.z += (-0.03 * gather + 0.09 * press) * (1 - done);
  out.twist.x += (-0.14 * gather + 0.3 * press) * (1 - done);
  for (const side of SIDES) {
    const hold = side === 'R' ? now.main : now.off;
    const arm = out.arms[side];
    if (hold === 'pole') {
      moveArm(
        arm,
        on,
        [0.05, between(-0.02, -0.08, press), between(0.24, 0.36, press)],
        [0, 1, between(-0.08, 0.3, press)],
        [0.7, -0.7, -0.5],
      );
      continue;
    }
    moveArm(
      arm,
      on,
      [between(0.03, 0.0, press) + shiver, between(0.0, -0.03, press), between(0.2, 0.41, press)],
      hold === 'empty' ? [0.25, 1, -0.1] : [0, 1, 0.2],
      [0.8, -0.8, -0.2],
    );
    if (hold === 'empty') arm.curl = between(arm.curl, between(0.42, 0.06, press), on);
  }
}

/** Braced behind a shield or a raised weapon. */
function guardPose(out: Stance, now: Moment): void {
  ready(out, now);
  const breath = Math.sin(now.time * 2.2 + now.self * 5) * 0.004;
  out.hips.y = -0.1 + breath;
  out.hips.z = -0.03;
  out.tilt.x = 0.12;
  out.twist.x = 0.14;
  if (now.off === 'shield') {
    setArm(out.arms.L, [-0.07, -0.075, 0.31], [0, 1, -0.06], 1, [0.7, -0.9, -0.2]);
    out.arms.L.face.set(0.5, 0.05, 0.87);
    if (now.main !== 'pole') moveArm(out.arms.R, 1, [0.12, -0.19, 0.08], [-0.2, 0.8, 0.6]);
    return;
  }
  if (now.main === 'empty') {
    for (const side of SIDES)
      setArm(out.arms[side], [-0.07, 0.03, 0.22], [-0.35, 1, -0.1], 0.95, [0.5, -1, 0.1]);
    return;
  }
  setArm(out.arms.R, [-0.02, -0.02, 0.28], [-0.96, 0.28, 0.12], 1, [0.8, -0.8, -0.1]);
  if (now.off === 'empty') joinHands(out, now, now.main === 'pole' ? 0.4 : -0.1);
}

/** Ends a pose: feet on the ground, eyes on the enemy. */
const finished =
  (pose: (out: Stance, now: Moment) => void) =>
  (out: Stance, now: Moment): void => {
    pose(out, now);
    finish(out);
  };
/** Shoving, shooting, casting, and guarding. */
export const shove = finished(shovePose);
export const shoot = finished(shootPose);
export const cast = finished(castPose);
export const guard = finished(guardPose);
