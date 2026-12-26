/**
 * Poses: how figures stand, walk, run, talk, sit, and sleep, and the list of
 * all poses, those of a fight (fightPoses.ts) and still ones (stillPoses.ts) included. Each pose is a function
 * that writes a stance for a moment in time. Arms follow what is held: a spear is
 * carried upright, a shield is kept in front.
 *
 * Depends on: stance.ts, poseKit.ts, fightPoses.ts, fightMoves.ts, stillPoses.ts, piece.ts
 * (kinds of hold), skeleton.ts.
 */
import {
  cast,
  charge,
  fall,
  fallen,
  giveUp,
  guard,
  moved,
  onGuard,
  rise,
  shoot,
  shove,
  whirl,
} from './fightPoses';
import { movementOf, MOVES, STILL, type Move } from './fightMoves';
import type { Hold } from './piece';
import { atCart, between, carry, ease, idle, moveArm, plant, setArm, type Moment } from './poseKit';
import { HIP_WIDE, JOINT, SIDES, sign, type Side } from './skeleton';
import type { Stance } from './stance';
import {
  carryBucket,
  eat,
  huddle,
  kneel,
  laid,
  mend,
  play,
  rest,
  shielding,
  slumped,
} from './stillPoses';

/** Every pose, by name. */
export const POSES = [
  'stand',
  'walk',
  'run',
  'talk',
  'use',
  'sit',
  'tend',
  'camp',
  'sleep',
  'eat',
  'mend',
  'play',
  'rest',
  'kneel',
  'huddle',
  'bucket',
  'laid',
  'slumped',
  'shielding',
  'ready',
  'shoot',
  'shove',
  'whirl',
  'cast',
  'guard',
  'charge',
  'yield',
  'prone',
  'downed',
  'dead',
  ...MOVES,
] as const;

/** The name of a pose. */
export type Pose = (typeof POSES)[number];

/** How long a movement of a fight takes with a sword. The real time depends on what is held. */
function usually(name: Move): number {
  const gear = { main: 'blade', off: 'empty', mainStyle: 'sword', offStyle: 'fists' } as const;
  return movementOf(name, STILL, gear)?.lasts ?? 1;
}

/** Poses that play once and then give way to another, and how long they take, in seconds. */
export const ONCE: Partial<Readonly<Record<Pose, number>>> = {
  shoot: 1.7,
  shove: 0.8,
  whirl: 1.05,
  cast: 1.7,
  use: 1.3,
  ...Object.fromEntries(MOVES.map((name) => [name, usually(name)])),
};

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
  atCart(out, now);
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
  // Who stands to attention, or with their hands behind them, speaks without them.
  const { manner = 'ease' } = now;
  const free = (side: Side): boolean =>
    (side === 'R' ? now.main : now.off) === 'empty' &&
    (manner === 'ease' || (manner === 'hilt' && side === 'R'));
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

/** How much somebody moves about while they stand, by manner. */
const RESTLESS = { ease: 1, attention: 0.22, hilt: 0.8, behind: 0.6, folded: 0.7 } as const;

/** Standing about, each in their own manner. Hands that hold something keep to that. */
function stand(out: Stance, now: Moment): void {
  const { manner = 'ease', shoulder } = now;
  plant(out);
  carry(out, now);
  idle(out, now, RESTLESS[manner]);
  if (now.cart) {
    atCart(out, now);
    return;
  }
  if (manner === 'ease') return;
  const { L, R } = out.arms;
  const free = { L: now.off === 'empty', R: now.main === 'empty' };
  if (manner === 'attention') {
    for (const side of SIDES) {
      const leg = out.legs[side];
      leg.foot.set(HIP_WIDE - 0.022, JOINT.ankle, 0);
      leg.yaw = 0.24;
      if (free[side]) setArm(out.arms[side], [0.045, -0.44, 0.012], [-0.1, -0.1, 1], 0.45);
    }
    out.twist.x -= 0.05;
  } else if (manner === 'hilt') {
    // The left hand lies on the pommel of the sword at that hip, the weight on the other leg.
    if (free.L) setArm(L, [0.085, -0.225, 0.1], [-0.5, 0.1, 0.85], 0.5, [1, -0.1, -0.7]);
    out.hips.x -= 0.018;
    out.tilt.z += 0.03;
    out.twist.z -= 0.03;
    out.twist.x -= 0.03;
  } else if (manner === 'behind') {
    if (free.R) setArm(R, [0.03 - shoulder, -0.375, -0.2], [-0.4, 0.9, -0.1], 0.5, [1, 0, -0.35]);
    if (free.L)
      setArm(L, [0.045 - shoulder, -0.335, -0.225], [-0.4, 0.9, -0.1], 0.6, [1, 0, -0.35]);
    out.twist.x -= 0.04;
  } else if (free.R && free.L) {
    // Arms folded: the right forearm lies over the left one.
    setArm(R, [-1.55 * shoulder, -0.215, 0.235], [-0.25, 0.85, 0.4], 0.3, [0.9, -0.9, 0.15]);
    setArm(L, [-1.45 * shoulder, -0.265, 0.19], [-0.2, 0.9, 0.35], 0.75, [0.9, -0.9, 0.15]);
    out.twist.x -= 0.03;
    out.hips.x += 0.015;
    out.tilt.z -= 0.025;
  }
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

/** Squatting to see to something low in front, such as a pot on a fire: one hand stirs, the other rests on a knee. */
function tend(out: Stance, held: Moment): void {
  const now: Moment = { ...held, main: 'empty', off: 'empty' };
  plant(out, 0.055, 0.06);
  carry(out, now);
  out.stowed = 1;
  idle(out, now, 0.5);
  const t = now.time * 1.9 + now.self * 9;
  // Now and then the stirring stops.
  const busy = ease(Math.sin(now.time * 0.27 + now.self * 7), -0.7, -0.35);
  out.hips.y = -0.4;
  out.hips.z = -0.13;
  out.tilt.x = 0.3;
  out.twist.x += 0.2;
  out.look.x += -0.12 + 0.06 * busy;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.knee.set(0.42, 0.35, 1);
    leg.yaw = 0.42;
  }
  // The heel behind comes off the ground.
  out.legs.R.pitch = 0.5;
  out.legs.R.foot.y += 0.045;
  setArm(
    out.arms.R,
    [-0.03 + Math.cos(t) * 0.035 * busy, -0.2, 0.36 + Math.sin(t) * 0.035 * busy],
    [-0.55, 0.7, 0.3],
    0.85,
    [0.7, -0.6, -0.3],
  );
  setArm(out.arms.L, [0.03, -0.3, 0.25], [-0.8, 0.2, 0.6], 0.25, [1, -0.1, -0.6]);
}

/** Sitting on the ground with the knees up and the arms around them, as by a fire. */
function camp(out: Stance, held: Moment): void {
  const now: Moment = { ...held, main: 'empty', off: 'empty' };
  plant(out, 0.03, 0);
  carry(out, now);
  out.stowed = 1;
  idle(out, now, 0.8);
  out.hips.y = 0.135 - JOINT.pelvis;
  out.hips.z = -0.2;
  out.tilt.x = -0.16;
  out.twist.x += 0.34;
  out.look.x -= 0.08;
  // One leg is drawn up more than the other, not the same one for everybody.
  const near: Side = now.self > 0.5 ? 'L' : 'R';
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.05, JOINT.ankle, side === near ? 0.27 : 0.38);
    leg.knee.set(0.3, 1, 0.4);
    leg.yaw = 0.25;
  }
  setArm(out.arms[near], [0.02, -0.15, 0.31], [-0.35, -0.1, 0.9], 0.45, [1, -0.5, -0.2]);
  const other: Side = near === 'L' ? 'R' : 'L';
  setArm(out.arms[other], [0.04, -0.2, 0.31], [-0.35, -0.2, 0.9], 0.3, [1, -0.5, -0.2]);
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

/** The function that writes each pose. */
export const POSE_WRITERS: Readonly<Record<Pose, (out: Stance, now: Moment) => void>> = {
  stand,
  walk: gait,
  run: gait,
  talk,
  use,
  sit,
  tend,
  camp,
  sleep,
  eat,
  mend,
  play,
  rest,
  kneel,
  huddle,
  bucket: carryBucket,
  laid,
  slumped,
  shielding,
  ready: onGuard,
  shoot,
  shove,
  whirl,
  cast,
  guard,
  charge: (out, now) => {
    charge(out, now, gait);
  },
  yield: giveUp,
  prone: fallen('prone'),
  downed: fallen('downed'),
  dead: fallen('dead'),
  strike: moved,
  strikeOff: moved,
  hurt: moved,
  stagger: moved,
  block: moved,
  parry: moved,
  dodge: moved,
  jump: moved,
  drink: moved,
  help: moved,
  fall,
  rise,
};
