/**
 * The camera: one movement of the scroll wheel, from over the player's
 * shoulder, up through the clouds, to a map of the whole world, and down again
 * anywhere on it.
 *
 * Its `height` says how far up that line it is. Below the clouds, that is the
 * distance to what it looks at in the 3D world. Above them it is the same for
 * the flat map (chart/chart.ts). In between nothing can be seen, so a notch of
 * the wheel goes farther there. The rig decides what is seen; it draws nothing.
 *
 * Depends on: three.js.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { SHEET, type Area } from './chart/sheet';

/** The nearest the camera goes to what it looks at, in metres. */
export const NEAREST = 7;
/** Where it is when a game begins, and the height at which the M key opens the map. */
export const USUAL_DISTANCE = 27;
export const MAP_HEIGHT = 4200;
/** The clouds begin at the first height, and at the second hide everything. */
const CLOUD_FROM = 58;
const CLOUD_FULL = 135;
/** Between these heights they part again over the map. */
const MAP_FROM = 900;
const MAP_CLEAR = 1700;
/** Inside the clouds the view changes from the land to the map here. */
const CHANGE = Math.sqrt(CLOUD_FULL * MAP_FROM);
/** One notch of the wheel goes this many times farther in full cloud. */
const RUSH = 5;
/** The fastest it moves along the line, in notches of `Math.E` a second. */
const FASTEST = 4;
/** Resting inside the clouds for this many seconds, it goes on by itself. */
const REST = 0.35;
/** Cloud thicker than this, of 1, is no place to rest. */
const THICK = 0.45;
/** Landing this near the hero, in metres, is coming home. */
const HOME = 260;
/** Far from the hero the camera stays this many times farther up, where the shape of the land shows. */
const ALOOF = 6;
/** Its lowest height there. */
const LOWEST_AWAY = 30;
/** Seconds the clouds take to close when the view jumps, and to part. */
const CLOSING = 0.28;
const PARTING = 0.55;
/** The longest the clouds wait for the land below to be built, in seconds. */
const PATIENCE = 2.5;
/** Frames before the land's own word that it is ready counts. */
const SETTLING = 3;
/** In a conversation: how near it comes, in metres; how far round to the side of the hero's
 * back it goes, in radians; and how far up the screen the speakers stand, in parts of its
 * height, which leaves the lower half to their words. */
const TALK_DISTANCE = 13;
const TALK_SIDE = 1.15;
const TALK_LIFT = 0.2;
/** Half the usual room between two people talking, in metres. */
const HALF_APART = 0.95;
/** A narrow lens, like a photograph of a model. */
const LENS = 28;
const HALF_LENS = Math.tan((LENS * Math.PI) / 360);
/** How tilted the camera is, in degrees, at some distances. Between them it is blended. */
const TILTS: readonly (readonly [distance: number, degrees: number])[] = [
  [NEAREST, 17],
  [14, 26],
  [27, 36],
  [70, 43],
  [CLOUD_FULL, 47],
];

/** What is seen: the world around the hero, the map, or bare land somewhere else. */
export type Sight = 'hero' | 'map' | 'away';

/** Where a height lies on the line that the wheel moves along, and back. */
const onLine = (height: number): number => {
  const [low, high] = [Math.log(CLOUD_FULL), Math.log(MAP_FROM)];
  const h = Math.log(height);
  if (h <= low) return h;
  return h <= high ? low + (h - low) / RUSH : low + (high - low) / RUSH + h - high;
};
const heightAt = (line: number): number => {
  const [low, high] = [Math.log(CLOUD_FULL), Math.log(MAP_FROM)];
  const wide = (high - low) / RUSH;
  if (line <= low) return Math.exp(line);
  return Math.exp(line <= low + wide ? low + (line - low) * RUSH : high + line - low - wide);
};
const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A place on the ground, which may move. */
interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Moves the camera. Set what it should do; `update` eases it there. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(LENS, 1, 0.5, 6000);
  /** What the camera looks at, in metres. */
  readonly focus = new Vector3();
  /** The compass direction the camera looks from, in radians. 0 looks north. The map is always north up. */
  yaw = 0;
  /** Set by the stage: whether the land in view has been built. */
  ready = true;
  /** Set by the stage: the part of the map that may be looked at, and what of it is explored. */
  open: Area = SHEET;
  explored: (x: number, z: number) => boolean = () => true;
  #sight: Sight = 'hero';
  /** How far the view is from the player. Always 0 while the hero is in sight. */
  readonly #offset = new Vector3();
  /** Where it is on the line of heights, and where it is going. */
  #line = onLine(USUAL_DISTANCE);
  #goal = this.#line;
  #yawGoal = 0;
  readonly #follow = new Vector3();
  /** The point of the screen the map is zoomed in on, from -1 to 1 each way. */
  #aim: { readonly x: number; readonly y: number } | undefined;
  /** Going back to the hero over the map. */
  #homing = false;
  /** What to do once the clouds have closed. */
  #jump: (() => void) | undefined;
  /** How closed the clouds are for a jump or for land that is not ready. */
  #veil = 0;
  #waited = PATIENCE;
  #frames = SETTLING;
  #rested = 0;
  #rising = false;
  /** Who the hero is talking to, and the view to go back to afterwards. */
  #other: Spot | undefined;
  #before: { readonly yaw: number; readonly goal: number } | undefined;
  /** How far up the screen the middle of the view is, in parts of its height. */
  #lift = 0;

  /** How far up it is. See the top of this file. */
  get height(): number {
    return heightAt(this.#line);
  }

  /** Metres from the camera to what it looks at in the 3D world. It never leaves the clouds. */
  get distance(): number {
    return Math.min(CLOUD_FULL, this.height) * (this.#sight === 'away' ? ALOOF : 1);
  }

  /** What is seen now. */
  get sight(): Sight {
    return this.#sight;
  }

  /** How much cloud is before the view: 0 for none, 1 if nothing else can be seen. */
  get cloud(): number {
    return Math.max(this.#veil, this.#cloudAt(this.height));
  }

  /** Metres of the map from the middle of the screen to its upper edge. */
  get half(): number {
    return this.height * HALF_LENS;
  }

  /** The highest it goes: just enough to see all of the map that is open. */
  get highest(): number {
    const { width, height } = this.open;
    return Math.max(
      MAP_HEIGHT,
      (Math.max(height, width / this.camera.aspect) / 2 / HALF_LENS) * 1.04,
    );
  }

  /**
   * Moves closer (below 1) or farther (above 1). Over the map, closing in goes
   * toward `at`, a point of the screen from -1 to 1 each way. It goes down into
   * the land only where that has been explored.
   */
  zoom(factor: number, at?: { readonly x: number; readonly y: number }): void {
    this.#rising = factor > 1;
    this.#rested = 0;
    this.#homing = false;
    let lowest = onLine(this.#sight === 'hero' ? NEAREST : LOWEST_AWAY);
    if (this.#sight === 'map') {
      this.#aim = this.#rising ? undefined : (at ?? { x: 0, y: 0 });
      if (!this.#canLand()) lowest = Math.min(this.#line, onLine(MAP_CLEAR));
    }
    this.#goal = Math.max(lowest, Math.min(onLine(this.highest), this.#goal + Math.log(factor)));
  }

  /** Goes to a height, easing or at once. */
  goTo(height: number, atOnce = false): void {
    this.#aim = undefined;
    this.#goal = onLine(Math.min(height, this.highest));
    this.#rising = this.#goal > this.#line;
    this.#rested = 0;
    if (!atOnce) return;
    this.#line = this.#goal;
    this.#sight = height > CHANGE ? 'map' : 'hero';
    if (this.#sight === 'hero') this.#offset.set(0, 0, 0);
  }

  /** Looks from one side at once, in radians. 0 looks from +Z. */
  face(yaw: number): void {
    this.yaw = yaw;
    this.#yawGoal = yaw;
  }

  /**
   * Shows the hero and whoever they are talking to from the side, above where the words are.
   * Without anyone, goes back to the view there was before.
   */
  converse(other: Spot | undefined): void {
    if (other === this.#other) return;
    if (other && !this.#before) {
      this.#before = { yaw: this.#yawGoal, goal: this.#goal };
      const back = Math.atan2(this.#follow.x - other.x, this.#follow.z - other.z);
      // Round to whichever side is nearer to where it is now.
      const [right, left] = [TALK_SIDE, -TALK_SIDE].map((side) => {
        const turn = back + side - this.yaw;
        return Math.atan2(Math.sin(turn), Math.cos(turn));
      });
      const turn = Math.abs(right ?? 0) < Math.abs(left ?? 0) ? right : left;
      this.#yawGoal = this.yaw + (turn ?? 0);
      if (this.#sight === 'hero') this.goTo(Math.min(this.height, TALK_DISTANCE));
    } else if (!other && this.#before) {
      const { yaw, goal } = this.#before;
      const turn = yaw - this.yaw;
      this.#yawGoal = this.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
      if (this.#sight === 'hero') this.goTo(heightAt(goal));
      this.#before = undefined;
    }
    this.#other = other;
  }

  /** The row of the picture that the view is centred on, from 0 at the bottom to 1. */
  get centre(): number {
    return 0.5 + this.#lift;
  }

  /** Turns around what it looks at, in radians. */
  turn(angle: number): void {
    if (this.#sight !== 'map') this.#yawGoal += angle;
  }

  /** Moves the view over the map or over far land by a part of the screen's height, right and down. */
  drag(right: number, down: number): void {
    if (this.#sight === 'hero') return;
    this.#aim = undefined;
    this.#homing = false;
    const map = this.#sight === 'map';
    const [x, z] = [this.#offset.x, this.#offset.z];
    const metres = map ? this.half * 2 : this.distance * HALF_LENS * 2;
    const yaw = map ? 0 : this.yaw;
    this.#offset.x -= (right * Math.cos(yaw) + down * Math.sin(yaw)) * metres;
    this.#offset.z -= (-right * Math.sin(yaw) + down * Math.cos(yaw)) * metres;
    if (map) return;
    if (!this.explored(this.#follow.x + this.#offset.x, this.#follow.z + this.#offset.z)) {
      this.#offset.set(x, 0, z);
    } else if (Math.hypot(this.#offset.x, this.#offset.z) < HOME * 0.7) this.comeHome();
  }

  /** Goes back to the hero from wherever it is. */
  comeHome(): void {
    if (this.#sight === 'hero') {
      if (this.#goal > onLine(CLOUD_FULL * 0.9)) this.goTo(USUAL_DISTANCE);
      return;
    }
    if (this.#sight === 'map') {
      this.goTo(USUAL_DISTANCE);
      this.#homing = true;
      return;
    }
    this.#jump ??= () => {
      this.#offset.set(0, 0, 0);
      this.#sight = 'hero';
      this.goTo(USUAL_DISTANCE);
    };
  }

  /** Puts the camera over a spot at once, for the first frame. */
  jumpTo(target: Vector3): void {
    this.#follow.copy(target);
    this.#offset.set(0, 0, 0);
    if (this.#sight === 'away') this.#sight = 'hero';
  }

  /** The hero is somewhere else all at once: clouds hide the change, and the map stays where it is. */
  cutTo(target: Vector3): void {
    const to = target.clone();
    if (this.#sight === 'map') {
      this.#offset.add(this.#follow).sub(to);
      this.#follow.copy(to);
      return;
    }
    this.#jump = () => {
      this.jumpTo(to);
    };
  }

  /** Eases toward the player. `groundAt` keeps the camera out of hills. */
  update(seconds: number, target: Vector3, groundAt: (x: number, z: number) => number): void {
    const ease = (rate: number): number => 1 - Math.exp(-seconds * rate);
    this.#move(seconds, ease(7));
    this.#part(seconds);
    this.yaw += (this.#yawGoal - this.yaw) * ease(9);
    this.#lift += ((this.#other ? TALK_LIFT : 0) - this.#lift) * ease(5);
    if (!this.#jump) {
      // Halfway between two people talking, or at the hero.
      const [dx, dz] = this.#other ? [this.#other.x - target.x, this.#other.z - target.z] : [0, 0];
      const part = Math.min(0.5, HALF_APART / (Math.hypot(dx, dz) || 1));
      this.#follow.x += (target.x + dx * part - this.#follow.x) * ease(9);
      this.#follow.z += (target.z + dz * part - this.#follow.z) * ease(9);
      this.#follow.y += (target.y - this.#follow.y) * ease(5);
    }
    if (this.#homing) this.#offset.multiplyScalar(1 - ease(6));
    this.#stayInside();
    this.focus.copy(this.#follow).add(this.#offset);
    if (this.#sight !== 'hero') this.focus.y = Math.max(0, groundAt(this.focus.x, this.focus.z));
    this.#place(groundAt);
  }

  /** Moves along the line of heights, and changes what is seen on the way. */
  #move(seconds: number, ease: number): void {
    const before = this.half;
    const step = (this.#goal - this.#line) * ease;
    this.#line += Math.min(FASTEST * seconds, Math.max(-FASTEST * seconds, step));
    // Thick cloud is not a place to stay.
    const { height } = this;
    this.#rested += seconds;
    if (this.#rested > REST && this.#cloudAt(heightAt(this.#goal)) > THICK) {
      // It keeps to what is under the pointer.
      this.#goal = onLine(this.#rising ? MAP_CLEAR : CLOUD_FROM * 1.25);
      this.#rested = 0;
    }

    const map = this.#sight === 'map';
    if (map && this.#aim) {
      // What is under the pointer stays there, down to where the map ends.
      const closer = before - Math.max(height, CHANGE) * HALF_LENS;
      this.#offset.x += this.#aim.x * this.camera.aspect * closer;
      this.#offset.z -= this.#aim.y * closer;
      if (height <= CHANGE) {
        this.#offset.x += this.#aim.x * this.camera.aspect * CHANGE * HALF_LENS;
        this.#offset.z -= this.#aim.y * CHANGE * HALF_LENS;
      }
    }
    if (height > CHANGE === map) return;
    const homing = this.#homing;
    const far = Math.hypot(this.#offset.x, this.#offset.z) > HOME;
    const { x, z } = this.#follow;
    if (map && !homing && far && !this.explored(x + this.#offset.x, z + this.#offset.z)) {
      // The view was moved onto bare parchment on the way down. Nobody can land there.
      this.#aim = undefined;
      this.#rising = true;
      this.#goal = onLine(MAP_CLEAR);
      this.#line = onLine(CHANGE * 1.01);
      return;
    }
    this.#aim = undefined;
    this.#homing = false;
    this.#hide();
    if (!map) this.#sight = 'map';
    else if (!homing && far) this.#sight = 'away';
    else {
      this.#offset.set(0, 0, 0);
      this.#sight = 'hero';
    }
  }

  /** Whether what is under the pointer on the map is explored land, or near the hero. */
  #canLand(): boolean {
    const { x, y } = this.#aim ?? { x: 0, y: 0 };
    const right = this.#offset.x + x * this.half * this.camera.aspect;
    const down = this.#offset.z - y * this.half;
    return (
      Math.hypot(right, down) < HOME || this.explored(this.#follow.x + right, this.#follow.z + down)
    );
  }

  /** Closes the clouds for a jump, and parts them once what is below is ready. */
  #part(seconds: number): void {
    if (this.#jump) {
      this.#veil = Math.min(1, this.#veil + seconds / CLOSING);
      if (this.#veil < 1) return;
      this.#jump();
      this.#jump = undefined;
      this.#hide();
      return;
    }
    if (this.#cloudAt(this.height) >= 1) {
      this.#veil = 1;
      return;
    }
    this.#waited += seconds;
    this.#frames += 1;
    const ready = this.#sight === 'map' || (this.ready && this.#frames > SETTLING);
    if (ready || this.#waited > PATIENCE) this.#veil = Math.max(0, this.#veil - seconds / PARTING);
  }

  /** Closes the clouds at once, until what is below is ready. */
  #hide(): void {
    this.#veil = 1;
    this.#waited = 0;
    this.#frames = 0;
  }

  /** How thick the clouds are at a height, from 0 to 1. */
  #cloudAt(height: number): number {
    const h = Math.log(height);
    return height < CHANGE
      ? smooth(Math.log(CLOUD_FROM), Math.log(CLOUD_FULL), h)
      : 1 - smooth(Math.log(MAP_FROM), Math.log(MAP_CLEAR), h);
  }

  /** Puts the camera where it belongs above the 3D world. */
  #place(groundAt: (x: number, z: number) => number): void {
    const { camera, focus, distance } = this;
    const tilt = (this.#tilt(distance) * Math.PI) / 180;
    // Up close, look at the chest instead of the feet.
    const lift = 1.15 * Math.min(1, 40 / distance);
    const flat = Math.cos(tilt) * distance;
    camera.position.set(
      focus.x + Math.sin(this.yaw) * flat,
      focus.y + lift + Math.sin(tilt) * distance,
      focus.z + Math.cos(this.yaw) * flat,
    );
    // Above every bit of ground between here and there.
    let raise = 0;
    for (let i = 2; i <= 8; i++) {
      const t = i / 8;
      const x = focus.x + (camera.position.x - focus.x) * t;
      const z = focus.z + (camera.position.z - focus.z) * t;
      const line = focus.y + lift + (camera.position.y - focus.y - lift) * t;
      raise = Math.max(raise, (groundAt(x, z) + 1.2 - line) / t);
    }
    camera.position.y += raise;
    camera.lookAt(focus.x, focus.y + lift, focus.z);
    const near = Math.max(0.4, distance * 0.04);
    const lifted = camera.view?.enabled ? camera.view.offsetY : 0;
    const lifting = Math.abs(lifted - this.#lift) > 0.0005;
    // Shifting the picture, and not turning the camera, keeps the ground as tilted as it was.
    if (lifting) camera.setViewOffset(1, 1, 0, this.#lift, 1, 1);
    if (Math.abs(camera.near - near) > near * 0.02) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  /** Keeps the view of the map on its sheet, and the view of far land on the land. */
  #stayInside(): void {
    if (this.#sight === 'hero') return;
    const map = this.#sight === 'map';
    const { x, z, width, height } = map ? this.open : SHEET;
    const high = map ? this.half : 0;
    const wide = high * this.camera.aspect;
    const within = (at: number, from: number, size: number, half: number): number =>
      half * 2 >= size ? from + size / 2 : Math.min(from + size - half, Math.max(from + half, at));
    this.#offset.x = within(this.#follow.x + this.#offset.x, x, width, wide) - this.#follow.x;
    this.#offset.z = within(this.#follow.z + this.#offset.z, z, height, high) - this.#follow.z;
  }

  /** The tilt for a distance, blended between the listed ones. */
  #tilt(distance: number): number {
    for (let i = 1; i < TILTS.length; i++) {
      const [to, toTilt] = TILTS[i] as readonly [number, number];
      if (distance > to) continue;
      const [from, fromTilt] = TILTS[i - 1] as readonly [number, number];
      const t = Math.log(distance / from) / Math.log(to / from);
      return fromTilt + (toTilt - fromTilt) * Math.max(0, t);
    }
    return TILTS[TILTS.length - 1]?.[1] ?? 45;
  }
}
