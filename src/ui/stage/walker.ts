/**
 * The walker: turns keys and clicks into smooth movement of the player's
 * character, and reports it to the game's rules. Core decides where anyone
 * can stand; this file slides along walls and eases speed so that it feels
 * good.
 *
 * Depends on: core/land.ts, core/walking.ts (step size), core/wayfinding.ts.
 */
import type { Land } from '../../core/land';
import { MAX_STEP } from '../../core/walking';
import { findWay, type Step } from '../../core/wayfinding';

/** Speeds at full push, in metres per second. */
export const WALK = 3.1;
/** The speed of a run, in metres per second. */
export const RUN = 6.6;
/** Wading and climbing slow a walker down. */
const WADE = 0.6;
/** How quickly speed changes, per second. */
const AGILITY = 11;
/** How quickly the body turns, per second. */
const TURNING = 12;
/** How far to walk between reports to core, in metres. */
const REPORT_EVERY = 2.5;
/** Ways to try when the way ahead is blocked, in radians off the wanted one. */
const SLIDES = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];

/** What the player is pressing: right and up, each from -1 to 1. */
export interface Steering {
  readonly right: number;
  readonly up: number;
  readonly running: boolean;
}

/** Moves the player's character. */
export class Walker {
  x: number;
  z: number;
  /** The way the body faces, in radians. 0 faces +Z. */
  facing = 0;
  /** Metres per second, eased. */
  speed = 0;
  /** How many times faster than usual it goes, for those who must catch up. */
  haste = 1;
  readonly #land: Land;
  readonly #blocked: (x: number, z: number) => boolean;
  readonly #report: (x: number, z: number) => void;
  /** The last spot core knows of. */
  #known: Step;
  #way: Step[] = [];
  #running = false;
  #onArrival: (() => void) | undefined;

  constructor(
    land: Land,
    start: Step,
    blocked: (x: number, z: number) => boolean,
    report: (x: number, z: number) => void,
  ) {
    this.#land = land;
    this.#blocked = blocked;
    this.#report = report;
    this.x = start.x;
    this.z = start.z;
    this.#known = { x: start.x, z: start.z };
  }

  /** Whether it is on its way somewhere the player clicked. */
  get isGoing(): boolean {
    return this.#way.length > 0;
  }

  /** The end of the way it is on, if any. */
  get destination(): Step | undefined {
    return this.#way[this.#way.length - 1];
  }

  /** Walks to a spot, around obstacles. `then` runs on getting there. */
  goTo(spot: Step, then?: () => void): void {
    this.#way = findWay(this.#land, this, spot, this.#blocked);
    const far = Math.hypot(spot.x - this.x, spot.z - this.z);
    this.#running = far > 9;
    this.#onArrival = then;
    if (this.#way.length === 0) this.#arrive();
  }

  /** Stops where it is. */
  stop(): void {
    this.#way = [];
    this.#onArrival = undefined;
  }

  /** Moves without walking, after core moved the party. */
  placeAt(spot: Step): void {
    this.stop();
    this.x = spot.x;
    this.z = spot.z;
    this.speed = 0;
    this.#known = { x: spot.x, z: spot.z };
  }

  /** Moves for one frame. `yaw` is the camera's direction, which keys follow. */
  update(seconds: number, steering: Steering, yaw: number): void {
    const push = Math.hypot(steering.right, steering.up);
    let wanted = 0;
    let angle = this.facing;
    if (push > 0.05) {
      this.stop();
      angle = Math.atan2(steering.right, -steering.up) + yaw;
      wanted = (steering.running ? RUN : WALK) * Math.min(1, push) * this.haste;
    } else {
      const next = this.#way[0];
      if (next) {
        angle = Math.atan2(next.x - this.x, next.z - this.z);
        wanted = this.#running ? RUN : WALK;
        const left = Math.hypot(next.x - this.x, next.z - this.z);
        // Slow down for the last stretch, so it comes to rest instead of stopping dead.
        if (this.#way.length === 1) wanted = Math.min(wanted, 1.2 + left * 3.5);
      }
    }
    if (this.#land.heightAt(this.x, this.z) < -0.1) wanted *= WADE;
    this.speed += (wanted - this.speed) * (1 - Math.exp(-seconds * AGILITY));
    if (this.speed < 0.05) this.speed = 0;
    if (wanted > 0) {
      let turn = angle - this.facing;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.facing += turn * (1 - Math.exp(-seconds * TURNING));
    }

    if (this.speed > 0 && wanted > 0) this.#step(this.speed * seconds, angle);
    this.#followWay();
    this.#tell(this.speed === 0);
  }

  /** Tells core where the walker is now, however little it moved. */
  settle(): void {
    this.#tell(true);
  }

  /** Moves a little way, sliding along whatever is in front. */
  #step(length: number, angle: number): void {
    for (const slide of SLIDES) {
      const far = length * Math.cos(slide);
      const x = this.x + Math.sin(angle + slide) * far;
      const z = this.z + Math.cos(angle + slide) * far;
      if (!this.#land.canWalk(this.x, this.z, x, z)) continue;
      // Anyone who is inside a tree already may walk out of it.
      if (this.#blocked(x, z) && !this.#blocked(this.x, this.z)) continue;
      const before = { x: this.x, z: this.z };
      this.x = x;
      this.z = z;
      // Core walks in straight lines, so corners must be reported.
      if (!this.#land.canWalk(this.#known.x, this.#known.z, x, z)) this.#send(before);
      return;
    }
    this.speed = 0;
    this.stop();
  }

  /** Goes on to the next step of a clicked way when one is reached. */
  #followWay(): void {
    const next = this.#way[0];
    if (!next || Math.hypot(next.x - this.x, next.z - this.z) > 0.25) return;
    this.#way.shift();
    if (this.#way.length === 0) this.#arrive();
  }

  #arrive(): void {
    const then = this.#onArrival;
    this.stop();
    this.#tell(true);
    then?.();
  }

  #tell(now: boolean): void {
    const moved = Math.hypot(this.x - this.#known.x, this.z - this.#known.z);
    if (moved > (now ? 0.01 : REPORT_EVERY)) this.#send(this);
  }

  #send(spot: Step): void {
    const length = Math.hypot(spot.x - this.#known.x, spot.z - this.#known.z);
    if (length === 0) return;
    if (length > MAX_STEP) throw new Error('The walker outran its reports.');
    this.#known = { x: spot.x, z: spot.z };
    this.#report(spot.x, spot.z);
  }
}
