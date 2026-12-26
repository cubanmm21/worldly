/**
 * How a hand closes around a handle: how far the fingers and the thumb must
 * turn at each joint to lie against it. Worked out from the thickness of the
 * handle and of the fingers, so any hand, bare or gloved, holds any handle.
 *
 * Depends on: three.js, skeleton.ts (where the joints of a hand are).
 */
import { Quaternion, Vector3 } from 'three';
import { FINGER_JOINT, FINGER_ROOT, GRIP_AT, THUMB } from './skeleton';

/** The turns of a left hand's joints; a right hand mirrors them. */
export interface Grasp {
  /** Turns of the fingers at the knuckles and at their middle joint, in radians. */
  readonly fingers: number;
  readonly tips: number;
  /** Turns of the thumb at its root and at its joint. */
  readonly thumb: Quaternion;
  readonly thumbTip: Quaternion;
}

/** The handle most things have, and a bare finger and thumb: half their thickness, in metres. */
export const HANDLE = 0.0135;
const FINGER = 0.0112;
const THUMB_THICK = 0.0125;
/** How far the thumb crosses over towards the fingers at its joint and its end, in metres. */
const CROSS = [-0.002, -0.009] as const;

/**
 * The way a straight piece of finger must point, as an angle from straight
 * down towards the palm side, to run from a joint along a round thing.
 * `over` picks the side of it that is passed.
 */
function along(x: number, y: number, round: number, over: 1 | -1): number {
  const [dx, dy] = [GRIP_AT[0] - x, GRIP_AT[1] - y];
  const far = Math.hypot(dx, dy);
  return Math.atan2(-dx, -dy) + over * Math.asin(Math.min(1, round / far));
}

/** Works out how to hold a handle `thick` metres from its middle to its side, in gloves `glove` metres thick. */
export function graspOf(thick = HANDLE, glove = 0): Grasp {
  // Fingers pass under the handle and come up on its far side.
  const round = thick + FINGER + glove;
  const first = along(0, FINGER_ROOT, round, -1);
  const bend = [
    -Math.sin(first) * FINGER_JOINT,
    FINGER_ROOT - Math.cos(first) * FINGER_JOINT,
  ] as const;
  const second = along(bend[0], bend[1], round, -1);

  // The thumb passes over it from the other side, and down to meet them.
  const near = thick + THUMB_THICK + glove;
  const [root, joint, end] = THUMB.map((at) => new Vector3(...at)) as [Vector3, Vector3, Vector3];
  const rest = [joint.clone().sub(root), end.clone().sub(joint)] as const;
  const wanted: Vector3[] = [];
  let [x, y] = [root.x, root.y];
  rest.forEach((piece, i) => {
    const turn = along(x, y, near, 1);
    const long = Math.sqrt(piece.lengthSq() - (CROSS[i] ?? 0) ** 2);
    wanted.push(new Vector3(-Math.sin(turn) * long, -Math.cos(turn) * long, CROSS[i]));
    x -= Math.sin(turn) * long;
    y -= Math.cos(turn) * long;
  });
  const turned = rest.map((piece, i) =>
    new Quaternion().setFromUnitVectors(
      piece.clone().normalize(),
      (wanted[i] as Vector3).normalize(),
    ),
  ) as [Quaternion, Quaternion];
  return {
    fingers: first,
    tips: second - first,
    thumb: turned[0],
    thumbTip: turned[0].clone().invert().multiply(turned[1]),
  };
}
