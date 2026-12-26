/**
 * A stance: where the hips, hands, feet, and head are at one moment. Poses
 * write stances, stances are blended into each other, and solve.ts bends the
 * bones to fit. Saying where a hand is, rather than how each joint turns,
 * keeps feet planted and weapons where they should be.
 *
 * Depends on: three.js, skeleton.ts.
 */
import { Euler, Quaternion, Vector3 } from 'three';
import type { Side } from './skeleton';

/** Where an arm is. X points away from the body on both sides. */
export interface ArmStance {
  /** The wrist, from the shoulder, in the space of the chest. */
  readonly hand: Vector3;
  /** Which way the elbow points. */
  readonly elbow: Vector3;
  /** Which way the thumb side of the fist points: the way a weapon points. */
  readonly thumb: Vector3;
  /** Which way a shield faces. */
  readonly face: Vector3;
  /** 0 is an open hand, 1 a fist. */
  curl: number;
  /**
   * How firmly the wrist is held to `spot`, a place in the space of the figure, 0 to 1:
   * for leaning on the ground. The ways above are then in that space too.
   */
  brace: number;
  readonly spot: Vector3;
}

/** Where a leg is. X points away from the body on both sides. */
export interface LegStance {
  /** The ankle, in the space of the figure. */
  readonly foot: Vector3;
  /** Which way the knee points. */
  readonly knee: Vector3;
  /** Toes down (more than 0) or up, and turned outwards, in radians. */
  pitch: number;
  yaw: number;
  /** 1 when the foot hangs from the shin, as on somebody lying down, instead of standing flat. */
  limp: number;
}

/** Where every part of the body is. */
export interface Stance {
  /** How far the hips are from where they stand at rest. */
  readonly hips: Vector3;
  /** Turns of the hips, back, and head around X (nod), Y (turn), and Z (tilt). */
  readonly tilt: Vector3;
  readonly twist: Vector3;
  readonly look: Vector3;
  readonly arms: Readonly<Record<Side, ArmStance>>;
  readonly legs: Readonly<Record<Side, LegStance>>;
  /**
   * How firmly the left hand holds what the right one does, 0 to 1, and where:
   * metres along the handle from the right hand towards the point.
   */
  join: number;
  joinAt: number;
  /** 1 when the eyes are shut, or the mouth wide open. It is a little open around 0.5. */
  lids: number;
  mouth: number;
  /** How far a bow is drawn, 0 to 1, and how far its arrow has flown, in metres. */
  draw: number;
  flight: number;
  /** 1 when whatever the hands hold has been put away, as when asleep. */
  stowed: number;
  /** How much the trunk rests on the ground, 0 to 1. It is then laid down exactly on it. */
  lying: number;
  /** How far the head turns against the body to keep looking ahead, 0 to 1. Fights use it. */
  gaze: number;
}

const arm = (): ArmStance => ({
  hand: new Vector3(),
  elbow: new Vector3(),
  thumb: new Vector3(),
  face: new Vector3(),
  curl: 0,
  brace: 0,
  spot: new Vector3(),
});
const leg = (): LegStance => ({
  foot: new Vector3(),
  knee: new Vector3(),
  pitch: 0,
  yaw: 0,
  limp: 0,
});

/** Makes an empty stance. */
export function createStance(): Stance {
  return {
    hips: new Vector3(),
    tilt: new Vector3(),
    twist: new Vector3(),
    look: new Vector3(),
    arms: { L: arm(), R: arm() },
    legs: { L: leg(), R: leg() },
    join: 0,
    joinAt: 0,
    lids: 0,
    mouth: 0,
    draw: 0,
    flight: 0,
    stowed: 0,
    lying: 0,
    gaze: 0,
  };
}

const E = new Euler();
const QA = new Quaternion();
const QB = new Quaternion();

/** Turns the hips from one way to another by the shortest way: rolling over, not standing up. */
function roll(out: Vector3, a: Vector3, b: Vector3, t: number): void {
  QA.setFromEuler(E.set(a.x, a.y, a.z, 'YXZ'));
  QB.setFromEuler(E.set(b.x, b.y, b.z, 'YXZ'));
  E.setFromQuaternion(QA.slerp(QB, t), 'YXZ');
  out.set(E.x, E.y, E.z);
}

const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Writes the stance between two others into `out`; `t` runs from 0 (`a`) to 1 (`b`). */
export function blendStances(out: Stance, a: Stance, b: Stance, t: number): void {
  for (const key of ['hips', 'tilt', 'twist', 'look'] as const) {
    out[key].lerpVectors(a[key], b[key], t);
  }
  if (a.lying > 0 && b.lying > 0 && t > 0 && t < 1) roll(out.tilt, a.tilt, b.tilt, t);
  for (const key of ['lids', 'mouth', 'draw', 'flight', 'stowed', 'lying', 'gaze'] as const) {
    out[key] = between(a[key], b[key], t);
  }
  // A hand that lets go stays level with the place it held.
  const [heldA, heldB] = [a.join * (1 - t), b.join * t];
  const held = heldA + heldB;
  out.joinAt = held > 0 ? (a.joinAt * heldA + b.joinAt * heldB) / held : 0;
  out.join = held;
  for (const side of ['L', 'R'] as const) {
    for (const key of ['hand', 'elbow', 'thumb', 'face', 'spot'] as const) {
      out.arms[side][key].lerpVectors(a.arms[side][key], b.arms[side][key], t);
    }
    // An arm that is not held to a spot has none, and takes that of the other stance.
    if (a.arms[side].brace <= 0) out.arms[side].spot.copy(b.arms[side].spot);
    else if (b.arms[side].brace <= 0) out.arms[side].spot.copy(a.arms[side].spot);
    for (const key of ['curl', 'brace'] as const) {
      out.arms[side][key] = between(a.arms[side][key], b.arms[side][key], t);
    }
    for (const key of ['foot', 'knee'] as const) {
      out.legs[side][key].lerpVectors(a.legs[side][key], b.legs[side][key], t);
    }
    for (const key of ['pitch', 'yaw', 'limp'] as const) {
      out.legs[side][key] = between(a.legs[side][key], b.legs[side][key], t);
    }
  }
}

/** Takes whole turns out of a stance, so blending on from a spin does not unwind it. */
export function unwind(stance: Stance): void {
  const turns = Math.round(stance.tilt.y / (Math.PI * 2)) * Math.PI * 2;
  stance.tilt.y -= turns;
  stance.legs.L.yaw -= turns;
  stance.legs.R.yaw += turns;
}
