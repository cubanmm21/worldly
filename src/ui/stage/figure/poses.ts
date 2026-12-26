/**
 * Poses: how figures stand, walk, run, talk, fight, sit, and sleep. Each
 * pose is a function that writes a stance for a moment in time. Arms follow
 * what is held: a spear is carried upright, a shield is kept in front.
 *
 * Depends on: stance.ts, piece.ts (kinds of hold), skeleton.ts.
 */
import type { Hold } from './piece';
import { HIP_WIDE, JOINT, SIDES, sign, type Side } from './skeleton';
import type { ArmStance, Stance } from './stance';

/** Every pose, by name. */
export const POSES = [
  'stand',
  'walk',
  'run',
  'talk',
  'use',
  'sit',
  'sleep',
  'ready',
  'strike',
  'shoot',
  'shove',
  'whirl',
  'cast',
  'guard',
  'hurt',
  'downed',
] as const;

/** The name of a pose. */
export type Pose = (typeof POSES)[number];

/** Poses that play once and then give way to another, and how long they take, in seconds. */
export const ONCE: Partial<Readonly<Record<Pose, number>>> = {
  strike: 0.85,
  shoot: 1.7,
  shove: 0.8,
  whirl: 1.05,
  cast: 1.7,
  hurt: 0.55,
  use: 1.3,
};

/** What a pose needs to know. */
export interface Moment {
  /** Seconds since the pose began, and since the figure was made. */
  readonly age: number;
  readonly time: number;
  /** For poses that play once: 0 at the start, 1 at the end. */
  readonly progress: number;
  /** How far through a pair of steps the feet are, 0 to 1. */
  readonly stride: number;
  /** Speed over the ground, in metres a second. */
  readonly speed: number;
  readonly main: Hold;
  readonly off: Hold;
  /** Half the distance between the shoulders. */
  readonly shoulder: number;
  /** A steady number for this figure, 0 to 1, so no two move alike. */
  readonly self: number;
}

/** Smoothly 0 before `from` and 1 after `to`. */
const ease = (p: number, from: number, to: number): number => {
  const t = Math.max(0, Math.min(1, (p - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Sets an arm. The numbers are the wrist, the thumb's direction, and the elbow's. */
function setArm(
  arm: ArmStance,
  hand: readonly [number, number, number],
  thumb: readonly [number, number, number],
  curl: number,
  elbow: readonly [number, number, number] = [0.45, -0.1, -1],
): void {
  arm.hand.set(...hand);
  arm.thumb.set(...thumb);
  arm.elbow.set(...elbow);
  arm.curl = curl;
}

/** Moves an arm part of the way towards another place. */
function moveArm(
  arm: ArmStance,
  t: number,
  hand: readonly [number, number, number],
  thumb: readonly [number, number, number],
  elbow?: readonly [number, number, number],
): void {
  const pull = (v: ArmStance['hand'], to: readonly [number, number, number]): void => {
    v.set(between(v.x, to[0], t), between(v.y, to[1], t), between(v.z, to[2], t));
  };
  pull(arm.hand, hand);
  pull(arm.thumb, thumb);
  if (elbow) pull(arm.elbow, elbow);
}

/** Carries whatever each hand holds, at ease. */
function carry(out: Stance, now: Moment): void {
  const holds: Readonly<Record<Side, Hold>> = { R: now.main, L: now.off };
  for (const side of SIDES) {
    const arm = out.arms[side];
    arm.face.set(0.75, 0, 0.66);
    switch (holds[side]) {
      case 'blade':
        setArm(arm, [0.115, -0.375, 0.1], [0.04, -0.5, 0.86], 1);
        break;
      case 'long':
        setArm(arm, [0.13, -0.36, 0.11], [0.04, -0.46, 0.86], 1);
        break;
      case 'pole':
        setArm(arm, [0.13, -0.225, 0.235], [0.03, 1, 0.02], 1, [0.5, -0.5, -1]);
        break;
      case 'torch':
        setArm(arm, [0.13, -0.1, 0.3], [0.16, 1, 0.22], 1, [0.5, -0.8, -0.6]);
        break;
      case 'bow':
        setArm(arm, [0.13, -0.385, 0.08], [0.12, 0.42, 0.9], 1);
        break;
      case 'shield':
        setArm(arm, [0.09, -0.27, 0.2], [0, 1, 0.05], 1, [0.7, -0.4, -0.8]);
        break;
      default:
        setArm(arm, [0.075, -0.425, 0.045], [-0.35, -0.12, 1], 0.32);
    }
  }
}

/** Both feet flat, one a little ahead, and nothing turned. */
function plant(out: Stance, wide = 0.02, stagger = 0.03): void {
  out.hips.set(0, -0.012, 0);
  out.tilt.set(0, 0, 0);
  out.twist.set(0, 0, 0);
  out.look.set(0, 0, 0);
  out.join = 0;
  out.joinAt = 0;
  out.lids = 0;
  out.mouth = 0;
  out.draw = 0;
  out.flight = 0;
  out.stowed = 0;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + wide, JOINT.ankle, side === 'L' ? stagger : -stagger);
    leg.knee.set(0.22, 0, 1);
    leg.pitch = 0;
    leg.yaw = side === 'L' ? 0.2 : 0.34;
  }
}

/**
 * Places the other hand on the same handle, `reach` metres along it from the
 * main hand. This says about where; the solver then locks the palm onto it.
 */
function joinHands(out: Stance, now: Moment, reach: number): void {
  const { R, L } = out.arms;
  const thumb = R.thumb.clone().normalize();
  L.hand.set(
    -(now.shoulder * 2 + R.hand.x) - thumb.x * reach,
    R.hand.y + thumb.y * reach,
    R.hand.z + thumb.z * reach,
  );
  L.thumb.set(-R.thumb.x, R.thumb.y, R.thumb.z);
  L.elbow.set(0.8, -0.8, -0.3);
  L.curl = 1;
  out.join = 1;
  out.joinAt = reach;
}

/** Breathing, a slow shift of weight, and small glances. */
function idle(out: Stance, now: Moment, amount = 1): void {
  const t = now.time + now.self * 20;
  const breath = Math.sin(t * 1.7);
  const shift = Math.sin(t * 0.43);
  out.hips.x += shift * 0.012 * amount;
  out.hips.y += breath * 0.0022 * amount;
  out.tilt.z += -shift * 0.02 * amount;
  out.twist.x += breath * 0.013 * amount;
  out.twist.z += shift * 0.026 * amount;
  for (const side of SIDES) out.arms[side].hand.y += breath * 0.005 * amount;
  // Now and then the head turns to look at something, holds, and turns back.
  const glance = Math.sin(t * 0.31) + Math.sin(t * 0.73 + 2);
  out.look.y += Math.sign(glance) * ease(Math.abs(glance), 0.7, 1.15) * 0.36 * amount;
  out.look.x += Math.sin(t * 0.5) * 0.03 * amount;
}

/** How far one foot moves over the ground during one step, in metres. */
export const strideLength = (speed: number): number => {
  const run = ease(speed, 2, 3.2);
  return between(Math.min(0.5, 0.26 + speed * 0.17), 0.56, run);
};
/** The part of a stride during which a foot is on the ground. */
export const groundShare = (speed: number): number => between(0.62, 0.36, ease(speed, 2, 3.2));
/** Pairs of steps taken each second at a speed. */
export const cadence = (speed: number): number =>
  (speed * groundShare(speed)) / strideLength(speed);

/** Walking and running: feet hold still on the ground while the body passes over them. */
function gait(out: Stance, now: Moment): void {
  const { speed } = now;
  plant(out, 0, 0);
  carry(out, now);
  const run = ease(speed, 2, 3.2);
  const share = groundShare(speed);
  const reach = strideLength(speed);
  const effort = Math.min(1, speed / 1.2);
  const wave = now.stride * Math.PI * 2;

  for (const side of SIDES) {
    const leg = out.legs[side];
    const phase = (now.stride + (side === 'L' ? 0 : 0.5)) % 1;
    const toe = 0.115;
    let z: number;
    let lift = 0;
    let pitch: number;
    if (phase < share) {
      // On the ground: heel first, then flat, then rolling off the toes.
      const t = phase / share;
      z = reach * (0.5 - t);
      pitch =
        -0.32 * (1 - ease(t, 0, 0.16)) * (1 - run) + ease(t, 0.55, 1) * between(0.72, 0.85, run);
    } else {
      const t = (phase - share) / (1 - share);
      z = reach * (ease(t, 0, 1) * 0.35 + t * 0.65 - 0.5);
      lift = Math.sin(t * Math.PI) * between(0.055, 0.17, run) * effort;
      pitch = between(between(0.72, 0.85, run), -0.32 * (1 - run), ease(t, 0.05, 0.85));
    }
    // Pitching down turns the foot on its toes; pitching up, on its heel.
    const pivot = pitch > 0 ? toe : -0.05;
    const y = JOINT.ankle * Math.cos(pitch) + pivot * Math.sin(pitch);
    const back = pivot - pivot * Math.cos(pitch) + JOINT.ankle * Math.sin(pitch);
    leg.foot.set(HIP_WIDE - 0.012 - run * 0.02, y + lift, z + back + run * 0.02);
    leg.pitch = pitch;
    leg.yaw = between(0.1, 0.02, run);
    leg.knee.set(0.08, 0, 1);
  }

  // The body dips when both feet are down and rises over each foot; the run is a bound.
  const bob = Math.cos(wave * 2 - (share - 0.5) * Math.PI * 2);
  out.hips.y =
    between(-0.036 - bob * 0.014, -0.045 + Math.cos(wave * 2 - share * Math.PI * 2) * -0.032, run) *
    effort;
  out.hips.x = Math.sin(wave + 0.9) * 0.012 * (1 - run);
  out.tilt.set(
    between(0.03, 0.17, run) * effort,
    -Math.cos(wave) * between(0.1, 0.14, run),
    Math.sin(wave + 0.9) * 0.035,
  );
  out.twist.set(
    between(0.02, 0.1, run),
    Math.cos(wave) * between(0.2, 0.32, run),
    -Math.sin(wave + 0.9) * 0.04,
  );
  out.look.set(between(-0.03, -0.2, run), -Math.cos(wave) * between(0.08, 0.14, run), 0);

  const holds: Readonly<Record<Side, Hold>> = { R: now.main, L: now.off };
  for (const side of SIDES) {
    const arm = out.arms[side];
    // Each arm swings with the opposite leg.
    const swing = -Math.cos(wave) * sign(side);
    const hold = holds[side];
    if (hold === 'empty') {
      const forward = swing * between(0.15, 0.17, run);
      arm.hand.set(
        between(0.07, 0.1, run),
        between(-0.415 + Math.abs(swing) * 0.02, -0.22 + swing * 0.08, run),
        between(0.03, 0.15, run) + forward,
      );
      arm.thumb.set(-0.3, between(-0.1, 0.6, run) + swing * 0.2, 1);
      arm.curl = between(0.4, 0.85, run);
    } else {
      const loose = hold === 'blade' || hold === 'long' || hold === 'bow' ? 1 : 0.35;
      arm.hand.z += swing * between(0.075, 0.1, run) * loose;
      arm.hand.y += run * 0.07 * loose + Math.sin(wave * 2) * 0.008;
      if (hold === 'pole' && run > 0)
        arm.thumb.lerp(arm.thumb.clone().set(0.05, 0.45, 0.9), run * 0.75);
    }
  }
}

/** Talking: gestures with a free hand, nods, and a moving mouth. */
function talk(out: Stance, now: Moment): void {
  stand(out, now);
  const t = now.time + now.self * 9;
  // Speech comes in phrases, with a breath between.
  const phrase = Math.sin(t * 0.9) > -0.55 ? 1 : 0;
  out.mouth = phrase && Math.sin(t * 17) + Math.sin(t * 11.3) > 0.1 ? 1 : 0;
  out.look.x += Math.sin(t * 2.6) * 0.055 * phrase;
  out.look.z += Math.sin(t * 1.1) * 0.05;
  const free = (side: Side): boolean => (side === 'R' ? now.main : now.off) === 'empty';
  for (const side of SIDES) {
    if (!free(side)) continue;
    const beat = Math.sin(t * 2.3 + (side === 'L' ? 1.4 : 0));
    const raise = ease(Math.sin(t * 0.8 + (side === 'L' ? 2 : 0)), -0.3, 0.5);
    moveArm(
      out.arms[side],
      raise,
      [0.08 + beat * 0.03, -0.2 + beat * 0.03, 0.24 + beat * 0.03],
      [0.5, 0.75, 0.35],
      [0.5, -0.8, -0.6],
    );
    out.arms[side].curl = between(0.3, 0.14, raise);
  }
}

/** Standing at ease. */
function stand(out: Stance, now: Moment): void {
  plant(out);
  carry(out, now);
  idle(out, now);
}

/** Reaching out to open, take, or work something. */
function use(out: Stance, now: Moment): void {
  stand(out, now);
  const p = now.progress;
  const reach = ease(p, 0.05, 0.35) - ease(p, 0.7, 1);
  const work = Math.sin(now.age * 9) * reach;
  out.tilt.x += 0.1 * reach;
  out.twist.x += 0.2 * reach;
  out.look.x += 0.2 * reach;
  out.look.y *= 1 - reach;
  out.hips.y -= 0.02 * reach;
  const side: Side = now.main === 'empty' || now.off !== 'empty' ? 'R' : 'L';
  moveArm(
    out.arms[side],
    reach,
    [-0.07, -0.13 + work * 0.015, 0.37],
    [-0.6 + work * 0.2, 0.8, 0.2],
    [0.6, -0.8, -0.3],
  );
  out.arms[side].curl = between(out.arms[side].curl, 0.45 + work * 0.2, reach);
}

/** Sitting on something about 0.42 m high. */
function sit(out: Stance, held: Moment): void {
  const now: Moment = { ...held, main: 'empty', off: 'empty' };
  plant(out, 0.03, 0);
  carry(out, now);
  out.stowed = 1;
  idle(out, now, 0.7);
  out.hips.y = -0.33;
  out.hips.z = -0.08;
  out.tilt.x = -0.05;
  out.twist.x += 0.1;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.045, JOINT.ankle, side === 'L' ? 0.31 : 0.26);
    leg.knee.set(0.2, 0.5, 1);
    setArm(out.arms[side], [-0.015, -0.335, 0.215], [-0.75, 0.3, 0.75], 0.25, [0.9, -0.2, -0.7]);
  }
}

/** Lying on the back, asleep. */
function sleep(out: Stance, now: Moment): void {
  plant(out, 0.03, 0);
  const breath = Math.sin(now.time * 1.15 + now.self * 6);
  out.hips.set(0, 0.135 - JOINT.pelvis, 0);
  out.tilt.set(-Math.PI / 2, 0, 0);
  out.twist.set(0.05 + breath * 0.014, 0, 0);
  out.look.set(0.1, 0.38, 0.06);
  out.lids = 1;
  out.stowed = 1;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.02, 0.085, 0.74 - (side === 'R' ? 0.05 : 0));
    leg.pitch = -1.25;
    leg.yaw = 0.35;
    leg.knee.set(0.25, 1, 0);
    out.arms[side].face.set(0, 0, 1);
  }
  setArm(out.arms.R, [-0.1, -0.245, 0.175 + breath * 0.006], [-0.9, 0.35, 0.3], 0.2, [1, 0, -0.35]);
  setArm(out.arms.L, [0.13, -0.41, 0.0], [0.2, -0.3, 1], 0.3, [1, 0, -0.1]);
}

/** Ready to fight: knees bent, weapon up. */
function ready(out: Stance, now: Moment): void {
  plant(out, 0.045, 0.12);
  carry(out, now);
  const t = now.time + now.self * 7;
  const bounce = Math.sin(t * 3.1);
  out.hips.set(0, -0.055 + bounce * 0.006, 0);
  out.tilt.set(0.07, -0.34, 0);
  out.twist.set(0.09 + bounce * 0.012, -0.12, 0);
  out.look.set(-0.09, 0.44, 0);
  out.legs.R.yaw = 0.75;
  out.legs.R.knee.set(0.6, 0, 1);

  const twoHands = now.off === 'empty' && (now.main === 'long' || now.main === 'pole');
  switch (now.main) {
    case 'pole':
      setArm(out.arms.R, [0.1, -0.31, 0.02], [-0.42, 0.18, 0.9], 1, [0.7, 0.2, -1]);
      break;
    case 'empty':
      setArm(out.arms.R, [0.0, -0.16, 0.25], [-0.2, 0.9, 0.35], 0.95, [0.6, -0.9, -0.4]);
      break;
    default:
      setArm(
        out.arms.R,
        twoHands ? [-0.12, -0.17, 0.25] : [0.08, -0.2, 0.24],
        [-0.22, 0.84, 0.52],
        1,
        [0.8, -0.7, -0.6],
      );
  }
  out.arms.R.hand.y += bounce * 0.008;
  if (now.off === 'empty') {
    setArm(out.arms.L, [0.02, -0.17, 0.27], [-0.2, 0.9, 0.35], 0.85, [0.6, -0.9, -0.4]);
  }
  if (now.off === 'shield') {
    setArm(out.arms.L, [-0.03, -0.17, 0.3 + bounce * 0.006], [0, 1, 0.08], 1, [0.8, -0.7, -0.4]);
    out.arms.L.face.set(0.62, 0.02, 0.8);
  }
  if (now.off === 'bow') setArm(out.arms.L, [0.1, -0.25, 0.27], [0.15, 0.85, 0.5], 1);
  if (twoHands) joinHands(out, now, now.main === 'pole' ? 0.36 : -0.1);
}

/** One blow: wind up, strike through, and recover. */
function strike(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const wind = ease(p, 0, 0.3) - ease(p, 0.36, 0.46);
  const blow = ease(p, 0.34, 0.48) - ease(p, 0.68, 1);
  const twoHands = now.off === 'empty' && (now.main === 'long' || now.main === 'pole');
  out.hips.z += -0.05 * wind + 0.16 * blow;
  out.hips.y -= 0.03 * wind + 0.05 * blow;
  out.legs.L.foot.z += 0.2 * blow;
  out.legs.L.foot.y += Math.sin(Math.max(0, Math.min(1, (p - 0.3) / 0.18)) * Math.PI) * 0.06;
  out.legs.R.pitch = 0.4 * blow;
  out.legs.R.foot.y += 0.045 * blow;
  out.tilt.x += -0.05 * wind + 0.14 * blow;
  out.look.y += 0.3 * wind - 0.42 * blow;
  if (now.main === 'pole') {
    // A thrust, driven from the back foot.
    out.twist.y += -0.3 * wind + 0.62 * blow;
    moveArm(out.arms.R, wind, [0.12, -0.24, -0.16], [-0.35, 0.05, 1]);
    moveArm(out.arms.R, blow, [-0.06, -0.12, 0.36], [-0.1, -0.02, 1], [0.8, -0.2, -0.6]);
    if (twoHands) joinHands(out, now, 0.36 - blow * 0.16);
    return;
  }
  out.twist.y += -0.5 * wind + 0.95 * blow;
  out.twist.x += -0.12 * wind + 0.22 * blow;
  moveArm(
    out.arms.R,
    wind,
    twoHands ? [0.0, 0.05, 0.2] : [0.13, 0.17, 0.02],
    // Over the shoulder, clear of the head.
    twoHands ? [0.62, 0.62, -0.48] : [0.1, 0.75, -0.75],
    [0.9, 0.3, 0.2],
  );
  moveArm(
    out.arms.R,
    blow,
    twoHands ? [-0.12, -0.27, 0.3] : [-0.16, -0.24, 0.32],
    [-0.7, -0.45, 0.62],
    [0.9, 0, -0.4],
  );
  if (twoHands) joinHands(out, now, -0.1);
}

/** Drops the shoulder and drives forward with shield, shaft, or both hands. */
function shove(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const gather = ease(p, 0, 0.26) - ease(p, 0.3, 0.42);
  const drive = ease(p, 0.28, 0.42) - ease(p, 0.62, 1);
  out.hips.z += -0.08 * gather + 0.24 * drive;
  out.hips.y -= 0.07 * gather + 0.05 * drive;
  out.tilt.x += 0.05 * gather + 0.24 * drive;
  out.tilt.y *= 1 - drive;
  out.twist.y += 0.25 * gather - 0.15 * drive;
  out.look.x -= 0.2 * drive;
  out.look.y *= 1 - drive;
  out.legs.L.foot.z += 0.25 * drive;
  out.legs.L.foot.y += Math.sin(Math.max(0, Math.min(1, (p - 0.26) / 0.16)) * Math.PI) * 0.05;
  out.legs.R.pitch = 0.6 * drive;
  out.legs.R.foot.y += 0.06 * drive;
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
function whirl(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const wind = ease(p, 0, 0.2) - ease(p, 0.2, 0.32);
  const out1 = ease(p, 0.16, 0.3) - ease(p, 0.76, 1);
  // The blow goes from the right to the left, so the body turns to its left.
  const angle = ease(p, 0.16, 0.84) * Math.PI * 2;
  out.hips.y -= 0.05 * Math.max(wind, out1);
  out.twist.y += -0.55 * wind + 0.2 * out1;
  out.twist.x += 0.12 * out1;
  out.look.y += 0.4 * wind;
  moveArm(out.arms.R, wind, [0.1, -0.12, -0.05], [0.7, 0.3, -0.5]);
  moveArm(out.arms.R, out1, [0.3, -0.16, 0.22], [0.86, 0.02, 0.5], [0.4, -0.6, -0.8]);
  if (now.off !== 'shield' && now.off !== 'bow') {
    moveArm(out.arms.L, out1, [0.34, -0.12, -0.02], [0, 0.6, 0.8], [0.3, -0.7, -0.6]);
  } else {
    moveArm(out.arms.L, out1, [0.24, -0.16, 0.2], [0, 1, 0]);
  }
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
    out.legs[side].pitch = 0.3 * out1;
    foot.y += 0.03 * out1;
  }
}

/** Draws a bow, holds, and looses. */
function shoot(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const up = ease(p, 0, 0.22) - ease(p, 0.84, 1);
  const pull = ease(p, 0.2, 0.48);
  const loosed = p > 0.66 ? 1 : 0;
  out.tilt.set(0, between(out.tilt.y, -0.75, up), 0);
  out.twist.set(-0.03 * up, between(out.twist.y, -0.7, up), 0);
  out.look.set(0, between(out.look.y, 1.38, up), 0);
  out.hips.y = between(out.hips.y, -0.035, up);
  out.arms.L.face.set(0, 0, 1);
  // The chest is side on, so "away from the body" is now towards the target.
  moveArm(out.arms.L, up, [0.42, 0.035, 0.1], [0.05, 1, 0], [0.2, -0.6, -0.8]);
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
function cast(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const gather = ease(p, 0, 0.35);
  const press = ease(p, 0.55, 0.66);
  const done = ease(p, 0.86, 1);
  const on = gather * (1 - done);
  const shiver = Math.sin(now.age * 34) * 0.004 * gather * (1 - press);
  out.tilt.y *= 1 - on;
  out.twist.y *= 1 - on;
  out.look.y *= 1 - on;
  out.hips.z += (-0.03 * gather + 0.09 * press) * (1 - done);
  out.twist.x += (-0.14 * gather + 0.3 * press) * (1 - done);
  out.look.x += (0.1 * gather - 0.16 * press) * (1 - done);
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
function guard(out: Stance, now: Moment): void {
  ready(out, now);
  const breath = Math.sin(now.time * 2.2 + now.self * 5) * 0.004;
  out.hips.y = -0.1 + breath;
  out.hips.z = -0.03;
  out.tilt.x = 0.12;
  out.twist.x = 0.14;
  out.look.x = -0.16;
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

/** Struck: a sharp flinch back. */
function hurt(out: Stance, now: Moment): void {
  ready(out, now);
  const p = now.progress;
  const jolt = ease(p, 0, 0.14) - ease(p, 0.4, 1);
  out.hips.z -= 0.11 * jolt;
  out.hips.y -= 0.045 * jolt;
  out.tilt.x -= 0.16 * jolt;
  out.twist.x += 0.5 * jolt;
  out.twist.y -= 0.3 * jolt;
  out.look.x += 0.3 * jolt;
  out.look.z += 0.2 * jolt;
  out.lids = jolt > 0.35 ? 1 : 0;
  out.mouth = jolt > 0.35 ? 1 : 0;
  out.legs.R.foot.z -= 0.13 * jolt;
  // A weapon in both hands is thrown up, not pulled into the belly.
  const [up, back] = out.join > 0 ? [0.12, -0.03] : [0.03, 0.05];
  for (const side of SIDES) {
    const { hand } = out.arms[side];
    hand.set(hand.x + 0.05 * jolt, hand.y + up * jolt, hand.z - back * jolt);
  }
}

/** Fallen, out of the fight. */
function downed(out: Stance, now: Moment): void {
  plant(out, 0.03, 0);
  const breath = Math.sin(now.time * 1.6 + now.self * 6);
  out.hips.set(0, 0.14 - JOINT.pelvis, 0);
  out.tilt.set(-Math.PI / 2 + 0.03, 0, 0);
  out.twist.set(0.02 + breath * 0.012, 0, 0.12);
  out.look.set(-0.05, -0.75, 0);
  out.lids = 1;
  out.legs.L.foot.set(0.17, 0.09, 0.44);
  out.legs.L.knee.set(0.3, 1, 0.1);
  out.legs.L.yaw = 0.25;
  out.legs.R.foot.set(0.2, 0.085, 0.72);
  out.legs.R.pitch = -1.1;
  out.legs.R.yaw = 0.7;
  out.legs.R.knee.set(0.5, 1, 0);
  setArm(
    out.arms.R,
    [0.33, -0.2, 0.0],
    [0.5, 0.85, 0.1],
    now.main === 'empty' ? 0.35 : 0.9,
    [0.2, -1, 0.1],
  );
  setArm(
    out.arms.L,
    [0.3, 0.16, 0.0],
    [-0.3, 0.9, 0.2],
    now.off === 'empty' ? 0.35 : 0.9,
    [0.6, -0.8, 0.1],
  );
  out.arms.L.face.set(0, 0, 1);
  out.arms.R.face.set(0, 0, 1);
}

/** The function that writes each pose. */
export const POSE_WRITERS: Readonly<Record<Pose, (out: Stance, now: Moment) => void>> = {
  stand,
  walk: gait,
  run: gait,
  talk,
  use,
  sit,
  sleep,
  ready,
  strike,
  shoot,
  shove,
  whirl,
  cast,
  guard,
  hurt,
  downed,
};
