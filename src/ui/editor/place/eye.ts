/**
 * The camera of the World room: it circles a spot on the ground, from close
 * by to high above. The ground can be taken hold of and pulled along.
 *
 * Depends on: three.js.
 */
import { PerspectiveCamera, Vector3, type Ray } from 'three';

/** How near and far it can be, in metres, and how flat and steep it can look, in radians. */
const DISTANCES = [4, 650] as const;
const PITCHES = [0.12, 1.54] as const;
/** How far from the first spot it can go, in metres. */
const FARTHEST = 900;
/** How quickly it follows what is asked of it. Higher is quicker. */
const EASE = 14;
/** Radians for each pixel, and metres each second for each metre of distance. */
const TURN = 0.0055;
const PACE = 0.9;
/** It never comes nearer to the ground than this, in metres. */
const CLEARANCE = 1.2;

const clamp = (n: number, [least, most]: readonly [number, number]): number =>
  Math.min(most, Math.max(least, n));

/** Looks at the template world. */
export class Eye {
  readonly camera = new PerspectiveCamera(36, 1, 0.3, 6000);
  /** The spot on the ground in the middle of the picture. */
  readonly target = new Vector3();
  distance: number;
  /** The way it looks, in radians: 0 is toward -z. */
  yaw: number;
  pitch = 0.75;
  readonly #home: { readonly at: Vector3; readonly yaw: number; readonly distance: number };
  readonly #surface: (x: number, z: number) => number;
  readonly #wantedTarget = new Vector3();
  #wantedDistance: number;

  /** `yaw` is the way it looks at first; `surface` gives the height of the ground. */
  constructor(
    at: { readonly x: number; readonly z: number },
    yaw: number,
    distance: number,
    surface: (x: number, z: number) => number,
  ) {
    this.#surface = surface;
    this.#home = { at: new Vector3(at.x, surface(at.x, at.z), at.z), yaw, distance };
    this.yaw = yaw;
    this.distance = this.#wantedDistance = distance;
    this.target.copy(this.#home.at);
    this.#wantedTarget.copy(this.target);
    this.update(0);
  }

  /** Goes back to where it began. */
  goHome(): void {
    this.#wantedTarget.copy(this.#home.at);
    this.#wantedDistance = this.#home.distance;
    this.yaw = this.#home.yaw;
    this.pitch = 0.75;
  }

  /** Looks at a spot from no farther than `distance`. */
  lookAt(x: number, z: number, distance: number): void {
    this.#wantedTarget.set(x, 0, z);
    this.#wantedDistance = Math.min(this.#wantedDistance, clamp(distance, DISTANCES));
  }

  /** Turns by pixels of the mouse. */
  turn(dx: number, dy: number): void {
    this.yaw -= dx * TURN;
    this.pitch = clamp(this.pitch + dy * TURN, PITCHES);
  }

  /** Comes nearer or goes farther, toward the spot under the pointer. */
  zoom(by: number, toward: Vector3 | undefined): void {
    const before = this.#wantedDistance;
    this.#wantedDistance = clamp(before * Math.exp(by), DISTANCES);
    if (!toward) return;
    const share = 1 - this.#wantedDistance / before;
    this.#wantedTarget.lerp(toward, Math.max(-0.5, share));
  }

  /** Goes ahead and aside, as keys do. Both from -1 to 1. */
  go(ahead: number, aside: number, seconds: number): void {
    const step = Math.max(12, this.distance) * PACE * seconds;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.#wantedTarget.x += (-sin * ahead + cos * aside) * step;
    this.#wantedTarget.z += (-cos * ahead - sin * aside) * step;
  }

  /** Pulls the ground so that a spot that was taken hold of lies under the pointer again. */
  pull(held: Vector3, ray: Ray): void {
    const { origin, direction } = ray;
    const down = (held.y - origin.y) / direction.y;
    // Near the horizon a pixel would be a kilometre.
    if (!(down > 0) || down > this.distance * 6) return;
    const dx = held.x - (origin.x + direction.x * down);
    const dz = held.z - (origin.z + direction.z * down);
    for (const at of [this.target, this.#wantedTarget]) {
      at.x += dx;
      at.z += dz;
    }
    this.#place();
  }

  /** Moves on by some seconds. */
  update(seconds: number): void {
    const wanted = this.#wantedTarget;
    const { at } = this.#home;
    const away = Math.hypot(wanted.x - at.x, wanted.z - at.z);
    if (away > FARTHEST) {
      wanted.x = at.x + ((wanted.x - at.x) * FARTHEST) / away;
      wanted.z = at.z + ((wanted.z - at.z) * FARTHEST) / away;
    }
    wanted.y = Math.max(0, this.#surface(wanted.x, wanted.z));
    const share = 1 - Math.exp(-seconds * EASE);
    this.target.lerp(wanted, share);
    this.distance += (this.#wantedDistance - this.distance) * share;
    this.#place();
  }

  #place(): void {
    const { camera, target, distance, yaw, pitch } = this;
    const flat = Math.cos(pitch) * distance;
    camera.position.set(
      target.x + Math.sin(yaw) * flat,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * flat,
    );
    const least = this.#surface(camera.position.x, camera.position.z) + CLEARANCE;
    camera.position.y = Math.max(camera.position.y, least);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
}
