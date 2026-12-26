/**
 * The camera: one lens for everything, from over the player's shoulder to
 * the whole world. Only its distance changes; the angle and the view follow
 * from that, smoothly, so near and far are one unbroken movement.
 *
 * Depends on: three.js, ground.ts (how far there is ground).
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { GROUND } from './ground';

/** The nearest and farthest the camera goes from what it looks at, in metres. */
export const NEAREST = 7;
export const FARTHEST = 13500;
/** Where it is when a game begins. */
export const USUAL_DISTANCE = 27;
/** From about this distance the world starts to look like a map, and here it fully does. */
const MAP_FROM = 420;
const MAP_FULL = 2200;
/** A narrow lens, like a photograph of a model. */
const LENS = 28;
/** How tilted the camera is, in degrees, at some distances. Between them it is blended. */
const TILTS: readonly (readonly [distance: number, degrees: number])[] = [
  [NEAREST, 17],
  [14, 26],
  [27, 36],
  [70, 43],
  [300, 50],
  [1200, 64],
  [4000, 80],
  [FARTHEST, 86],
];

/** Moves the camera. Set what it should do; `update` eases it there. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(LENS, 1, 0.5, 40000);
  /** What the camera looks at, in metres. */
  readonly focus = new Vector3();
  /** The compass direction the camera looks from, in radians. 0 looks north. */
  yaw = 0;
  /** How far the view is moved away from the player, for looking around the map. */
  readonly offset = new Vector3();
  /** The farthest it may go now. The stage widens it as the world becomes known. */
  farthest = FARTHEST;
  /** The distance it is easing toward. */
  #goal = USUAL_DISTANCE;
  #distance = USUAL_DISTANCE;
  #yawGoal = 0;
  readonly #follow = new Vector3();

  /** Metres from the camera to what it looks at. */
  get distance(): number {
    return this.#distance;
  }

  /** 0 on the ground, 1 when the world is seen as a map. */
  get map(): number {
    const t = Math.max(
      0,
      Math.min(1, Math.log(this.#distance / MAP_FROM) / Math.log(MAP_FULL / MAP_FROM)),
    );
    return t * t * (3 - 2 * t);
  }

  /** Moves closer (below 1) or farther (above 1). */
  zoom(factor: number): void {
    this.#goal = Math.max(NEAREST, Math.min(this.farthest, this.#goal * factor));
  }

  /** Goes to a distance, easing or at once. */
  goTo(distance: number, atOnce = false): void {
    this.#goal = distance;
    if (atOnce) this.#distance = distance;
  }

  /** Turns around what it looks at, in radians. */
  turn(angle: number): void {
    this.#yawGoal += angle;
  }

  /** Puts the camera over a spot without easing. */
  jumpTo(target: Vector3): void {
    this.#follow.copy(target);
    this.offset.set(0, 0, 0);
  }

  /** Eases toward the player. `groundAt` keeps the camera out of hills. */
  update(seconds: number, target: Vector3, groundAt: (x: number, z: number) => number): void {
    const ease = (rate: number): number => 1 - Math.exp(-seconds * rate);
    this.#distance = Math.exp(
      Math.log(this.#distance) + (Math.log(this.#goal) - Math.log(this.#distance)) * ease(7),
    );
    this.yaw += (this.#yawGoal - this.yaw) * ease(9);
    this.#follow.x += (target.x - this.#follow.x) * ease(9);
    this.#follow.z += (target.z - this.#follow.z) * ease(9);
    this.#follow.y += (target.y - this.#follow.y) * ease(5);
    this.focus.copy(this.#follow).add(this.offset);
    this.#stayInside();
    if (this.offset.lengthSq() > 1)
      this.focus.y = Math.max(0, groundAt(this.focus.x, this.focus.z));

    const tilt = (this.#tilt() * Math.PI) / 180;
    const { camera, focus } = this;
    // Up close, look at the chest instead of the feet.
    const lift = 1.15 * Math.min(1, 40 / this.#distance);
    const flat = Math.cos(tilt) * this.#distance;
    camera.position.set(
      focus.x + Math.sin(this.yaw) * flat,
      focus.y + lift + Math.sin(tilt) * this.#distance,
      focus.z + Math.cos(this.yaw) * flat,
    );
    // Above every bit of ground between here and there.
    if (this.#distance < 600) {
      let raise = 0;
      for (let i = 2; i <= 8; i++) {
        const t = i / 8;
        const x = focus.x + (camera.position.x - focus.x) * t;
        const z = focus.z + (camera.position.z - focus.z) * t;
        const line = focus.y + lift + (camera.position.y - focus.y - lift) * t;
        raise = Math.max(raise, (groundAt(x, z) + 1.2 - line) / t);
      }
      camera.position.y += raise;
    }
    camera.lookAt(focus.x, focus.y + lift, focus.z);
    const near = Math.max(0.4, this.#distance * 0.04);
    if (Math.abs(camera.near - near) > near * 0.02) {
      camera.near = near;
      camera.far = Math.max(6000, this.#distance * 4);
      camera.updateProjectionMatrix();
    }
  }

  /** Keeps the view of the map off the edge of the sea, beyond which there is nothing. */
  #stayInside(): void {
    if (this.#distance < 2000) return;
    const high = this.#distance * Math.tan((LENS * Math.PI) / 360);
    const { x, z, size } = GROUND;
    const within = (at: number, from: number, half: number): number =>
      half * 2 >= size ? from + size / 2 : Math.min(from + size - half, Math.max(from + half, at));
    this.focus.x = within(this.focus.x, x, high * this.camera.aspect * 1.05);
    this.focus.z = within(this.focus.z, z, high * 1.15);
  }

  /** The tilt for the current distance, blended between the listed ones. */
  #tilt(): number {
    const d = this.#distance;
    for (let i = 1; i < TILTS.length; i++) {
      const [to, toTilt] = TILTS[i] as readonly [number, number];
      if (d > to) continue;
      const [from, fromTilt] = TILTS[i - 1] as readonly [number, number];
      const t = Math.log(d / from) / Math.log(to / from);
      return fromTilt + (toTilt - fromTilt) * Math.max(0, t);
    }
    return TILTS[TILTS.length - 1]?.[1] ?? 80;
  }
}
