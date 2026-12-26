/**
 * Where a dog's feet are. A paw that is down stays on its spot in the world
 * until it is lifted, and then swings to where the body will need it next, so
 * that feet never slide and never turn around with the body. Which foot moves
 * when depends on the speed: a walk in four beats, a trot on diagonal pairs,
 * or a gallop. A dog that stands or turns on the spot puts its feet right one
 * after the other.
 *
 * Nothing here knows about bones: dog.ts bends the legs to reach these feet.
 * See docs/design/figures.md, "How dogs move".
 *
 * Depends on: nothing.
 */

/** A way of going. */
export type GaitName = 'walk' | 'trot' | 'gallop';

/** The feet, in the order used everywhere: front left, front right, hind left, hind right. */
export const FEET = 4;

/** What makes a gait. Lengths are in heights of the shoulder. */
interface Gait {
  /** How far the dog gets in one stride. */
  readonly stride: number;
  /** The share of a stride for which each foot is down. */
  readonly grounded: number;
  /** How high the paws are lifted. */
  readonly lift: number;
  /** When in the stride each foot comes down, 0 to 1. */
  readonly lands: readonly [number, number, number, number];
}

/** The gaits. A walk goes hind, then front on the same side; a gallop hind pair, then front pair. */
export const GAITS: Readonly<Record<GaitName, Gait>> = {
  walk: { stride: 1.7, grounded: 0.62, lift: 0.15, lands: [0.25, 0.75, 0, 0.5] },
  trot: { stride: 2.25, grounded: 0.44, lift: 0.2, lands: [0.5, 0, 0, 0.5] },
  gallop: { stride: 4.6, grounded: 0.28, lift: 0.3, lands: [0.55, 0.44, 0, 0.1] },
};

/** Speeds at which a dog changes its gait, as shares of the root of gravity times shoulder height. */
const TROTS_FROM = 0.75;
const GALLOPS_FROM = 1.75;
/** A gait is kept until the speed is this share past the border, so that it does not flicker. */
const HOLDS = 0.08;
const GRAVITY = 9.81;
/** Below this speed, in metres a second, a dog counts as standing. */
const STANDS = 0.05;
/** Seconds that a step takes when a standing dog puts a foot right. */
const SHUFFLE = 0.2;
/** How far a foot of a standing dog may be from its place, in shoulder heights. */
const SLACK = 0.1;
/** How much slower and faster than its gait a foot may swing, to fall into step again. */
const HURRY = { least: 0.8, most: 1.9, gain: 3 } as const;
/** The most a paw can move in a second: metres, and times the speed of the dog. */
const FASTEST = { still: 3, moving: 3.1 } as const;
/** How far a foot that is down may trail or lead its place before it is lifted early, in shoulder heights. */
const STRETCH = 0.85;
/** How far a swinging foot may be from its place, in shoulder heights: the leg fully stretched. */
const REACHES = 1.05;
/** Metres that a dog can move in a frame before it counts as put somewhere else. */
const PLACED = 1.5;
/** How far a trail of turning is looked ahead, at most, in radians. */
const MOST_TURN = 0.9;

/** One foot, in the world. */
export interface Foot {
  x: number;
  y: number;
  z: number;
  /** 0 while it is down, and how far through its swing it is otherwise. */
  swing: number;
  lifted: boolean;
}

/** The dog the feet belong to. Lengths in metres. */
export interface Stood {
  readonly shoulder: number;
  /** Where each foot stands at rest: to the side (left is positive) and ahead of the middle. */
  readonly homes: readonly (readonly [side: number, ahead: number])[];
}

/** Where the body is, and the ground under it. */
export interface Footfall {
  readonly seconds: number;
  readonly x: number;
  readonly z: number;
  /** The way it faces: 0 is toward +Z, and a quarter turn toward +X. */
  readonly facing: number;
  /** Metres a second, ahead. */
  readonly speed: number;
  readonly heightAt: (x: number, z: number) => number;
}

/** Which gait suits a speed. `now` is kept near a border. */
export function gaitFor(speed: number, shoulder: number, now: GaitName = 'walk'): GaitName {
  const pace = speed / Math.sqrt(GRAVITY * shoulder);
  const border = (from: number, past: boolean): number => from * (past ? 1 - HOLDS : 1 + HOLDS);
  if (pace > border(GALLOPS_FROM, now === 'gallop')) return 'gallop';
  return pace > border(TROTS_FROM, now !== 'walk') ? 'trot' : 'walk';
}

/** Eases a paw forward: it leaves slowly, travels, and is nearly still over its new place. */
const travel = (t: number): number => t * t * (3 - 2 * t);

/** How high a swinging paw is, 0 to 1: up quickly, and down onto the ground more slowly. */
const arc = (t: number): number => Math.sin(Math.PI * Math.pow(t, 0.8));

/** The four feet of one dog. */
export class Footing {
  readonly feet: readonly Foot[];
  /** How far through a stride it is, 0 to 1. */
  stride = 0;
  gait: GaitName = 'walk';
  readonly #dog: Stood;
  /** The height each foot was lifted from. */
  readonly #from: number[];
  #last: { x: number; z: number; facing: number } | undefined;
  #turning = 0;

  constructor(dog: Stood) {
    this.#dog = dog;
    this.feet = dog.homes.map(() => ({ x: 0, y: 0, z: 0, swing: 0, lifted: false }));
    this.#from = dog.homes.map(() => 0);
  }

  /** How fast it turns, in radians a second; positive is to its left. */
  get turning(): number {
    return this.#turning;
  }

  /** Puts all feet in their places at once. */
  place(at: Footfall): void {
    this.feet.forEach((foot, i) => {
      const [x, z] = this.#home(i, at.x, at.z, at.facing);
      Object.assign(foot, { x, z, y: at.heightAt(x, z), swing: 0, lifted: false });
    });
    this.#last = { x: at.x, z: at.z, facing: at.facing };
    this.#turning = 0;
  }

  /** Moves the feet along with the body. */
  update(at: Footfall): void {
    const last = this.#last;
    if (!last || Math.hypot(at.x - last.x, at.z - last.z) > PLACED) {
      this.place(at);
      return;
    }
    if (at.seconds <= 0) return;
    const turned = Math.atan2(Math.sin(at.facing - last.facing), Math.cos(at.facing - last.facing));
    this.#turning += (turned / at.seconds - this.#turning) * Math.min(1, at.seconds * 12);
    this.#last = { x: at.x, z: at.z, facing: at.facing };
    if (at.speed > STANDS) this.#go(at);
    else this.#settle(at);
  }

  /** Where foot `i` belongs when the body is somewhere. */
  #home(i: number, x: number, z: number, facing: number): [number, number] {
    const [side, ahead] = this.#dog.homes[i] ?? [0, 0];
    const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
    return [x + sin * ahead + cos * side, z + cos * ahead - sin * side];
  }

  #go(at: Footfall): void {
    const { shoulder } = this.#dog;
    this.gait = gaitFor(at.speed, shoulder, this.gait);
    const { stride, grounded, lift, lands } = GAITS[this.gait];
    const takes = (stride * shoulder) / at.speed;
    this.stride = (this.stride + at.seconds / takes) % 1;
    this.feet.forEach((foot, i) => {
      const phase = (this.stride - (lands[i] ?? 0) + 1) % 1;
      const swing = phase < grounded ? 1 : (phase - grounded) / (1 - grounded);
      const [homeX, homeZ] = this.#home(i, at.x, at.z, at.facing);
      if (!foot.lifted) {
        const stretched = Math.hypot(foot.x - homeX, foot.z - homeZ) > STRETCH * shoulder;
        if (phase < grounded && !stretched) return;
        this.#lift(foot, i);
      }
      const before = foot.swing;
      // A foot that is out of step hurries or dawdles until it is in step.
      const pace = 1 + (swing - before) * HURRY.gain;
      const share = at.seconds / ((1 - grounded) * takes);
      foot.swing = Math.min(1, before + share * Math.min(HURRY.most, Math.max(HURRY.least, pace)));
      // Where the body will be when the foot comes down, and half its time on the ground beyond.
      const left = (1 - foot.swing) * (1 - grounded) * takes + (grounded * takes) / 2;
      const turn = Math.max(-MOST_TURN, Math.min(MOST_TURN, this.#turning * left));
      const way = at.facing + turn / 2;
      const [x, z] = this.#home(
        i,
        at.x + Math.sin(way) * at.speed * left,
        at.z + Math.cos(way) * at.speed * left,
        at.facing + turn,
      );
      this.#swing(foot, i, before, [x, z], lift, at);
      const far = Math.hypot(foot.x - homeX, foot.z - homeZ);
      if (far > REACHES * shoulder) {
        foot.x = homeX + ((foot.x - homeX) * REACHES * shoulder) / far;
        foot.z = homeZ + ((foot.z - homeZ) * REACHES * shoulder) / far;
      }
    });
  }

  #settle(at: Footfall): void {
    const homes = this.feet.map((_, i) => this.#home(i, at.x, at.z, at.facing));
    const astray = this.feet.map((foot, i) => {
      const [x, z] = homes[i] ?? [foot.x, foot.z];
      return foot.lifted ? 0 : Math.hypot(foot.x - x, foot.z - z);
    });
    // The foot that is most out of place goes next, and the one across from it may go along.
    const worst = astray.indexOf(Math.max(...astray));
    const others = this.feet.some((foot, i) => foot.lifted && i !== FEET - 1 - worst);
    const next = this.feet[worst];
    if (next && !others && (astray[worst] ?? 0) > this.#dog.shoulder * SLACK) {
      this.#lift(next, worst);
    }
    this.feet.forEach((foot, i) => {
      if (!foot.lifted) return;
      const before = foot.swing;
      foot.swing = Math.min(1, before + at.seconds / SHUFFLE);
      this.#swing(foot, i, before, homes[i] ?? [foot.x, foot.z], GAITS.walk.lift * 0.7, at);
    });
  }

  #lift(foot: Foot, i: number): void {
    foot.lifted = true;
    foot.swing = 0;
    this.#from[i] = foot.y;
  }

  /**
   * Moves a lifted foot on toward where it goes. It covers a share of what is
   * left, not of the whole way, so that it bends its path without a jerk when
   * the dog turns or changes its speed.
   */
  #swing(
    foot: Foot,
    i: number,
    before: number,
    [x, z]: readonly [number, number],
    lift: number,
    at: Footfall,
  ): void {
    const [was, is] = [travel(before), travel(foot.swing)];
    const share = was < 1 ? (is - was) / (1 - was) : 1;
    const way = Math.hypot(x - foot.x, z - foot.z) * share;
    const most = (FASTEST.still + at.speed * FASTEST.moving) * at.seconds;
    const goes = way > most ? (share * most) / way : share;
    foot.x += (x - foot.x) * goes;
    foot.z += (z - foot.z) * goes;
    const from = this.#from[i] ?? 0;
    foot.y =
      from +
      (at.heightAt(foot.x, foot.z) - from) * is +
      arc(foot.swing) * lift * this.#dog.shoulder;
    if (foot.swing < 1) return;
    foot.lifted = false;
    foot.swing = 0;
    foot.y = at.heightAt(foot.x, foot.z);
  }
}
