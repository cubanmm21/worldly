/**
 * What poses are made with: setting arms and feet, carrying what is held, and
 * the small movements of someone who stands.
 *
 * Depends on: core/looks.ts (ways of standing), stance.ts, piece.ts (kinds of hold), skeleton.ts.
 */
import type { Manner } from '../../../core/looks';
import type { Act } from './fightMoves';
import type { Movement } from './keys';
import type { Hold, Style } from './piece';
import { HIP_WIDE, JOINT, SIDES, type Side } from './skeleton';
import type { ArmStance, Stance } from './stance';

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
  /** How each of them fights with it. */
  readonly mainStyle: Style;
  readonly offStyle: Style;
  /** Half the distance between the shoulders. */
  readonly shoulder: number;
  /** For movements of a fight: the curves to play, and how somebody lies on the ground. */
  readonly move: Movement | null;
  readonly act: Act;
  /** What the hands do with a cart: pull it by its shafts, or push it from behind. */
  readonly cart?: 'haul' | 'push' | null;
  /** How they stand about. At ease if left out. */
  readonly manner?: Manner;
  /** A steady number for this figure, 0 to 1, so no two move alike. */
  readonly self: number;
}

/** Smoothly 0 before `from` and 1 after `to`. */
export const ease = (p: number, from: number, to: number): number => {
  const t = Math.max(0, Math.min(1, (p - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** The number part of the way from one to another. */
export const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Sets an arm. The numbers are the wrist, the thumb's direction, and the elbow's. */
export function setArm(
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
export function moveArm(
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
export function carry(out: Stance, now: Moment): void {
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
      case 'tuck':
        setArm(arm, [0.14, -0.3, 0.25], [-0.35, 0.5, 0.8], 0.5, [1, -0.35, -0.5]);
        break;
      default:
        setArm(arm, [0.075, -0.425, 0.045], [-0.35, -0.12, 1], 0.32);
    }
  }
}

/** Puts both hands to a cart, and leans into it when it moves. */
export function atCart(out: Stance, now: Moment): void {
  if (!now.cart) return;
  const effort = Math.min(1, now.speed);
  const isAhead = now.cart === 'haul';
  for (const side of SIDES) {
    if (isAhead) setArm(out.arms[side], [0.2, -0.4, -0.08], [0, 0.1, 1], 1, [0.5, 0, -1]);
    else setArm(out.arms[side], [0.06, -0.27, 0.36], [-0.7, 0.7, 0.1], 0.3, [0.8, -0.8, -0.2]);
  }
  out.tilt.x += (isAhead ? 0.08 : 0.14) * effort;
  out.twist.y *= 0.4;
}

/** Both feet flat, one a little ahead, and nothing turned. */
export function plant(out: Stance, wide = 0.02, stagger = 0.03): void {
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
  out.lying = 0;
  out.gaze = 0;
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + wide, JOINT.ankle, side === 'L' ? stagger : -stagger);
    leg.knee.set(0.22, 0, 1);
    leg.pitch = 0;
    leg.limp = 0;
    out.arms[side].brace = 0;
    leg.yaw = side === 'L' ? 0.2 : 0.34;
  }
}

/**
 * Places the other hand on the same handle, `reach` metres along it from the
 * main hand. This says about where; the solver then locks the palm onto it.
 */
export function joinHands(out: Stance, now: Moment, reach: number): void {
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
export function idle(out: Stance, now: Moment, amount = 1): void {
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
