/**
 * A figure who is walked about for the eye only: along a way, turning, and
 * animated less the farther off it is. Shared by the soldiers at their posts
 * (garrison.ts) and those on the march (marching.ts).
 *
 * Depends on: core/wayfinding.ts (types), figure/figure.ts, quality.ts.
 */
import type { Step } from '../../core/wayfinding';
import type { Figure, Pose } from './figure/figure';
import type { Quality } from './quality';

/** Farther from the hero than this, people are not animated, and farther still not drawn, in metres. */
const ANIMATE_WITHIN = 75;
const DRAW_WITHIN = 150;
/** Cloaks move at least this near the camera, on any setting, or legs would show through. */
const CLOAKS_WITHIN = 14;
/** People in less detail move only every so many frames. */
const COARSE_EVERY = 3;
/** Once drawn in less detail, someone must come this share nearer to change back, so nobody flickers. */
const RETURN = 0.85;
/** How quickly they turn, per second. */
const TURNING = 6;

/** What is needed to draw people for one frame. */
export interface Scene {
  readonly seconds: number;
  /** The hero. */
  readonly x: number;
  readonly z: number;
  /** How far a spot is from the camera, or infinity if it is out of view. */
  readonly seenFrom: (x: number, y: number, z: number) => number;
  readonly heightAt: (x: number, z: number) => number;
  readonly quality: Quality;
  /** The number of this frame. */
  readonly frame: number;
}

/** Somebody who is walked about for the eye only. */
export class Bystander {
  readonly id: string;
  readonly figure: Figure;
  x = 0;
  z = 0;
  /** The way the body faces, in radians. 0 faces +Z. */
  facing = 0;
  /** Where they still have to go. */
  way: Step[] = [];
  /** Hidden, as in a tent. */
  hidden = false;
  /** Out of sight because others are nearer, and only so many are drawn. */
  crowdedOut = false;
  /** Seconds since they were last animated. */
  #stale = 0;
  readonly #turn: number;

  /** `turn` is any whole number: it decides which frames are theirs when not all are. */
  constructor(id: string, figure: Figure, turn: number) {
    this.id = id;
    this.figure = figure;
    this.#turn = turn;
    // People who look alike must not move alike.
    figure.vary(((turn * 0.618034) % 1) + 0.001);
  }

  /** Puts them somewhere at once. */
  put(x: number, z: number, facing: number): void {
    this.x = x;
    this.z = z;
    this.facing = facing;
    this.way = [];
  }

  /** Turns toward an angle, a little more each frame. */
  turnTo(angle: number, seconds: number): void {
    const turn = Math.atan2(Math.sin(angle - this.facing), Math.cos(angle - this.facing));
    this.facing += turn * (1 - Math.exp(-seconds * TURNING));
  }

  /** Walks on along the way for a frame. Returns whether there was any left to walk. */
  walkOn(pace: number, seconds: number): boolean {
    const next = this.way[0];
    if (!next) return false;
    const [dx, dz] = [next.x - this.x, next.z - this.z];
    const left = Math.hypot(dx, dz);
    const step = Math.min(left, pace * seconds);
    if (left > 0.001) {
      this.x += (dx / left) * step;
      this.z += (dz / left) * step;
      this.turnTo(Math.atan2(dx, dz), seconds);
    }
    if (left - step < 0.1) this.way.shift();
    return true;
  }

  /** Draws them for a frame, in `pose`, as finely as their distance calls for. */
  show(scene: Scene, pose: Pose, speed = 0): void {
    const { figure } = this;
    const { quality } = scene;
    const away = Math.hypot(this.x - scene.x, this.z - scene.z);
    const { group } = figure;
    group.visible = !this.hidden && !this.crowdedOut && away < DRAW_WITHIN;
    if (!group.visible) return;
    const y = scene.heightAt(this.x, this.z);
    group.position.set(this.x, y, this.z);
    group.rotation.y = this.facing;
    // Blows and gestures give way to the next pose by themselves, but for those that go on.
    if (figure.pose !== pose) figure.play(pose, { loop: true, blend: 0.3 });
    figure.speed = speed;
    this.#stale += scene.seconds;
    const seen = scene.seenFrom(this.x, y, this.z);
    if (away > ANIMATE_WITHIN || seen === Infinity) return;
    const { figureRange: range, looseRange } = quality;
    figure.coarse = seen > (figure.coarse ? range * RETURN : range);
    figure.loose =
      seen < looseRange ? 'all' : seen < looseRange * 1.6 + CLOAKS_WITHIN ? 'cloak' : 'none';
    // They take turns, so that no frame has them all.
    if (figure.coarse && (scene.frame + this.#turn) % COARSE_EVERY !== 0) return;
    figure.update(this.#stale);
    this.#stale = 0;
  }

  /** Takes them out of the world. */
  dispose(): void {
    this.figure.group.removeFromParent();
    this.figure.dispose();
  }
}
