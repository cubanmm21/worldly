/**
 * Springs for loose things: a strand is a short chain of bones that wants to
 * keep its shape, and is pulled about by gravity, wind, and movement. Used for
 * hair, beards, cloaks, necklaces, and whatever hangs from a belt.
 *
 * It follows the "spring bone" way of the VRM standard: each joint is pulled
 * back to its pose, may only lean so far from it, and is pushed out of a few
 * simple shapes. That is what keeps it neat. Everything is in the space of
 * the figure, in metres and seconds.
 *
 * Depends on: three.js.
 */
import { Quaternion, Vector3 } from 'three';

/** How something loose behaves. */
export interface Feel {
  /** How quickly it loses speed, per second. */
  readonly drag: number;
  /** How strongly it is pulled back to its pose, per second squared. */
  readonly pull: number;
  /** The share of gravity it feels. */
  readonly gravity: number;
  /** The share of wind and of its owner's movement it feels. */
  readonly air: number;
  /** The furthest each joint may lean from its pose, in radians. The last counts for the rest. */
  readonly limits: readonly number[];
}

/** Pushes a point out of something: moves `point` and returns whether it did. */
export type Collider = (point: Vector3, above: Vector3) => boolean;

/** What pushes loose things this moment. */
export interface Push {
  /** Wind, air rushing past, and the body speeding up, as one acceleration. */
  readonly force: Vector3;
}

/** How hard things fall, in metres per second squared. Less than real, for a softer swing. */
export const FALL = 7.5;
/** The longest step that is worked out at once, in seconds, and the most steps a frame. */
const STEP = 1 / 60;
const MOST_STEPS = 4;
/** After a gap this long, in seconds, everything starts again at rest. */
const GAP = 0.25;

const AIM = new Vector3();
const WAY = new Vector3();
const NEXT = new Vector3();
const SIDE = new Vector3();
const TURN = new Quaternion();
const BEND = new Quaternion();

/** How far a joint may lean, worked out once. */
interface Limit {
  readonly cos: number;
  readonly sin: number;
}

/** A chain of loose joints. */
export class Strand {
  /** Where each joint ends. */
  readonly tips: readonly Vector3[];
  /** How each joint is turned, in the space of the figure. */
  readonly turns: readonly Quaternion[];
  readonly #speeds: readonly Vector3[];
  readonly #lengths: readonly number[];
  /** The way each joint points when nothing moves. */
  readonly #rests: readonly Vector3[];
  readonly #limits: readonly Limit[];
  readonly #feel: Feel;
  #fresh = true;

  /** `links` runs from the first joint on: each joint's end, seen from its start, at rest. */
  constructor(links: readonly Vector3[], feel: Feel) {
    this.#feel = feel;
    this.#lengths = links.map((link) => link.length());
    this.#rests = links.map((link) => link.clone().normalize());
    this.#limits = links.map((_, i) => {
      const most = feel.limits[Math.min(i, feel.limits.length - 1)] ?? 0;
      return { cos: Math.cos(most), sin: Math.sin(most) };
    });
    this.tips = links.map(() => new Vector3());
    this.turns = links.map(() => new Quaternion());
    this.#speeds = links.map(() => new Vector3());
  }

  /** Forgets all movement: the next step starts at rest. */
  settle(): void {
    this.#fresh = true;
  }

  /**
   * Moves on by some seconds. `root` is where the first joint starts, and
   * `pose` how the thing it hangs from is turned.
   */
  move(
    seconds: number,
    root: Vector3,
    pose: Quaternion,
    push: Push,
    colliders: readonly Collider[],
  ): void {
    if (this.#fresh || seconds > GAP) {
      this.#rest(root, pose);
      this.#fresh = false;
    }
    const steps = Math.min(MOST_STEPS, Math.ceil(seconds / STEP - 1e-6));
    const step = steps > 0 ? Math.min(seconds / steps, STEP * 1.5) : 0;
    for (let i = 0; i < steps; i++) this.#step(step, root, pose, push, colliders);
    this.#turnAll(root, pose);
    const end = this.tips[this.tips.length - 1] as Vector3;
    if (!Number.isFinite(end.x + end.y + end.z)) this.#rest(root, pose);
  }

  /** Puts every joint in its pose, standing still. */
  #rest(root: Vector3, pose: Quaternion): void {
    let above = root;
    this.tips.forEach((tip, i) => {
      WAY.copy(this.#rests[i] as Vector3).applyQuaternion(pose);
      tip.copy(above).addScaledVector(WAY, this.#lengths[i] as number);
      this.#speeds[i]?.set(0, 0, 0);
      this.turns[i]?.copy(pose);
      above = tip;
    });
  }

  #step(
    dt: number,
    root: Vector3,
    pose: Quaternion,
    { force }: Push,
    colliders: readonly Collider[],
  ): void {
    const { drag, pull, gravity, air } = this.#feel;
    const keep = Math.exp(-drag * dt);
    const turn = TURN.copy(pose);
    let above = root;
    for (let i = 0; i < this.tips.length; i++) {
      const tip = this.tips[i] as Vector3;
      const speed = this.#speeds[i] as Vector3;
      const long = this.#lengths[i] as number;
      const rest = AIM.copy(this.#rests[i] as Vector3).applyQuaternion(turn);

      NEXT.copy(above).addScaledVector(rest, long).sub(tip);
      speed.addScaledVector(NEXT, pull * dt).addScaledVector(force, air * dt);
      speed.y -= FALL * gravity * dt;
      speed.multiplyScalar(keep).clampLength(0, long / 2 / dt);

      NEXT.copy(tip).addScaledVector(speed, dt);
      this.#hold(NEXT, above, rest, i);
      speed.copy(NEXT).sub(tip).divideScalar(dt);
      for (let round = 0; round < 2; round++) {
        let moved = false;
        for (const collide of colliders) {
          SIDE.copy(NEXT);
          if (!collide(NEXT, above)) continue;
          moved = true;
          // Being pushed out takes away the speed into the thing, and adds none.
          SIDE.subVectors(NEXT, SIDE).normalize();
          speed.addScaledVector(SIDE, -Math.min(0, speed.dot(SIDE)));
        }
        if (!moved) break;
        NEXT.sub(above).setLength(long).add(above);
      }
      tip.copy(NEXT);
      WAY.subVectors(tip, above).normalize();
      turn.premultiply(BEND.setFromUnitVectors(rest, WAY));
      above = tip;
    }
  }

  /** Keeps a joint at its length, and within its limit. */
  #hold(point: Vector3, above: Vector3, rest: Vector3, i: number): void {
    const { cos, sin } = this.#limits[i] as Limit;
    WAY.subVectors(point, above);
    if (WAY.lengthSq() < 1e-12) WAY.copy(rest);
    WAY.normalize();
    const lean = WAY.dot(rest);
    if (lean < cos) {
      WAY.addScaledVector(rest, -lean);
      if (WAY.lengthSq() < 1e-12) WAY.copy(rest);
      else WAY.normalize().multiplyScalar(sin).addScaledVector(rest, cos);
    }
    point.copy(above).addScaledVector(WAY, this.#lengths[i] as number);
  }

  /** Works out how each joint is turned from where its ends are. */
  #turnAll(root: Vector3, pose: Quaternion): void {
    let above = root;
    const turn = TURN.copy(pose);
    this.tips.forEach((tip, i) => {
      const rest = AIM.copy(this.#rests[i] as Vector3).applyQuaternion(turn);
      WAY.subVectors(tip, above).normalize();
      turn.premultiply(BEND.setFromUnitVectors(rest, WAY));
      this.turns[i]?.copy(turn);
      above = tip;
    });
  }
}

/** Keeps points out of a thick line between two places, such as an arm. */
export function capsule(from: Vector3, to: Vector3, radius: number): Collider {
  const line = new Vector3();
  const near = new Vector3();
  return (point) => {
    line.subVectors(to, from);
    const t = near.subVectors(point, from).dot(line) / Math.max(1e-9, line.lengthSq());
    near.copy(from).addScaledVector(line, Math.max(0, Math.min(1, t)));
    line.subVectors(point, near);
    const far = line.length();
    if (far >= radius) return false;
    if (far < 1e-6) line.set(0, 0, 1);
    else line.divideScalar(far);
    point.copy(near).addScaledVector(line, radius);
    return true;
  };
}

/**
 * Keeps points in front of the chest or behind it, never inside: an upright
 * tube with an oval outline, that goes and turns with the chest. Points are
 * pushed forwards or back, not sideways, so they do not slip off it.
 */
export function trunk(
  middle: Vector3,
  turn: Quaternion,
  size: { readonly x: number; readonly front: number; readonly back: number; readonly top: number },
): Collider {
  const local = new Vector3();
  const undo = new Quaternion();
  return (point) => {
    local.subVectors(point, middle).applyQuaternion(undo.copy(turn).invert());
    if (local.y > size.top || Math.abs(local.x) >= size.x) return false;
    const across = local.x / size.x;
    const deep = Math.sqrt(1 - across * across);
    const wall = local.z >= 0 ? deep * size.front : -deep * size.back;
    if (Math.abs(local.z) >= Math.abs(wall)) return false;
    local.z = wall;
    point.copy(local.applyQuaternion(turn)).add(middle);
    return true;
  };
}
