/**
 * Lays somebody down exactly on the ground: finds the lowest place of the trunk
 * and the head, whatever they wear, so that nobody sinks in or floats.
 *
 * Depends on: three.js, solve.ts, skeleton.ts.
 */
import { Vector3 } from 'three';
import { JOINT } from './skeleton';
import type { Solver } from './solve';

/** Places of the trunk that are looked at: the bone that moves each, and its height at rest. */
const TRUNK = [
  ['hips', 0.8],
  ['hips', 0.9],
  ['spine', 1.0],
  ['chest', 1.12],
  ['chest', 1.22],
] as const;
/** Directions looked at around the trunk. */
const AROUND = 8;
/** The middle of the head above its bone, and half its size, in metres. */
const HEAD = { up: 0.11, half: 0.125 } as const;
/** Skirts and soft clothes give way by this much, in metres. */
const GIVE = 0.012;

const point = new Vector3();

/** How high above the ground the lowest place of the trunk and the head is, in metres. */
export function lowest(solver: Solver): number {
  const head = point.set(0, HEAD.up, 0).applyQuaternion(solver.turn('head'));
  let low = head.y + solver.place('head').y - HEAD.half;
  for (const [bone, height] of TRUNK) {
    const reach = solver.room?.reach(height) ?? { x: 0.16, front: 0.11, back: 0.11 };
    const place = solver.place(bone);
    const turn = solver.turn(bone);
    const rest = bone === 'hips' ? JOINT.pelvis : bone === 'spine' ? JOINT.waist : JOINT.chest;
    for (let i = 0; i < AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      const z = Math.cos(angle);
      point.set(Math.sin(angle) * reach.x, height - rest, z * (z > 0 ? reach.front : reach.back));
      low = Math.min(low, point.applyQuaternion(turn).y + place.y + GIVE);
    }
  }
  return low;
}
