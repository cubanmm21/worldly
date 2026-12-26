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
/** Skirts and soft clothes give way by this much, in metres. */
const GIVE = 0.012;

const point = new Vector3();

/** Horns, feathers, and crests further than this from the middle of the head are not lain on, in metres. */
const CREST = 0.24;
/** The middle of the head above its bone, in metres. */
const MIDDLE = 0.11;
/** Directions in which the head is measured. */
const WAYS = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z))),
);

/**
 * The outermost points of a head with all that is worn on it, from its bone:
 * what it can lie on. `points` are all of its points.
 */
export function outermost(points: readonly Vector3[]): Vector3[] {
  const near = points.filter(({ x, y, z }) => Math.hypot(x, y - MIDDLE, z) < CREST);
  const found = new Set<Vector3>();
  for (const way of WAYS) {
    let [most, best]: [number, Vector3 | null] = [-Infinity, null];
    for (const place of near) {
      const far = place.dot(way);
      if (far > most) [most, best] = [far, place];
    }
    if (best) found.add(best);
  }
  return [...found];
}

/** How high above the ground the lowest place of the trunk and the head is, in metres. */
export function lowest(solver: Solver): number {
  let low = Infinity;
  for (const place of solver.skull) {
    const { y } = point.copy(place).applyQuaternion(solver.turn('head'));
    low = Math.min(low, y + solver.place('head').y);
  }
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
