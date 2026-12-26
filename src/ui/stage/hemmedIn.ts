/**
 * Keeps houses out of the picture where the hero is hemmed in by them, as in a
 * narrow lane. A few times a second it asks how much of what matters (the hero,
 * the ground beside them, and the way ahead) lies behind a building, from here
 * and from other places the camera could be. If it is much, the camera comes
 * nearer and looks down more steeply, and, only while the hero walks, swings
 * round to look along the lane.
 *
 * It never works against the player: it leaves the camera alone for a while
 * after they have moved it, does not turn it while the hero stands, and the way
 * a held key leads does not change while it turns. What still hides the hero is
 * cut open by the shader (`reveal` in look.ts). The reasons are in
 * docs/design/ashfield.md, "The camera in the lanes".
 *
 * Depends on: core/townPlan.ts (types).
 */
import type { Building } from '../../core/townPlan';

/** How often it looks for a better place, in seconds. */
const EVERY = 0.2;
/** Buildings farther than this from the hero are left out, in metres. */
const NEAR = 48;
/** Above this distance the camera sees over everything, in metres. */
export const HEMMED_BELOW = 45;
/** How much nearer the camera comes at most, as a share of its distance, and how much steeper, in radians. */
export const COMES = { nearer: 0.3, steeper: 0.42 } as const;
/** The ways it may turn, from where it is, in radians. */
const TURNS = [0, 15, 30, 45, 60, 75, 90].flatMap((degrees) => {
  const turn = (degrees * Math.PI) / 180;
  return turn === 0 ? [0] : [turn, -turn];
});
/** What a view costs: what is hidden (1 is everything), a turn of a radian squared, coming nearer, and looking the hero in the face. */
const COSTS = { hidden: 1, turn: 0.11, nearer: 0.42, face: 0.08 } as const;
/** With less than this hidden all is well, and only a view that is better by so much is worth a turn. */
const WELL = 0.22;
const BETTER = 0.08;
/** Seconds after the player's own hand in which the camera does not turn by itself. */
const HANDS_OFF = 6;
/** How fast it turns at most, in radians a second, how strongly it is drawn, and how gently it starts and stops, per second. */
const SWING = { most: 0.62, drawn: 1.3, gentle: 2.2 } as const;
/** How quickly it comes nearer, and goes back, per second. It gathers speed and slows down again. */
const COMING = { in: 3, out: 1.6 } as const;
/** It goes back out only after this many seconds of a free view, so that it does not breathe between houses. */
const LINGERS = 1.6;
/** How high a floor is, and what a roof adds, in metres: near its eaves, and in the middle half of it. */
const FLOOR = 2.9;
const ROOF = { eaves: 1, ridge: 3.2 } as const;
const TOP_OF_WALL = 3.4;
/** What should be seen: how far to the side and ahead of the hero, how high, in metres, and how much it matters. */
const MATTERS = [
  { aside: 0, ahead: 0, up: 1.1, weight: 0.4 },
  { aside: 0, ahead: 0, up: 0.2, weight: 0.12 },
  { aside: 1.5, ahead: 0, up: 0.5, weight: 0.12 },
  { aside: -1.5, ahead: 0, up: 0.5, weight: 0.12 },
  { aside: 0, ahead: 4, up: 0.6, weight: 0.24 },
] as const;

/** A building, or its roof, as a block that hides what is behind it. */
export interface Standing {
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
  /** Half its width and depth. */
  readonly wide: number;
  readonly deep: number;
  readonly base: number;
  readonly top: number;
}

/** What a plan's buildings are to the camera: a block for the house, and a smaller and higher one for its roof. */
export const standingOf = (
  buildings: readonly Building[],
  heightAt: (x: number, z: number) => number,
): Standing[] =>
  buildings.flatMap(({ x, z, faceX, faceZ, width, depth, floors, use }) => {
    const base = heightAt(x, z);
    const block = (share: number, high: number): Standing => ({
      ...{ x, z, faceX, faceZ, base },
      wide: (width / 2) * share,
      deep: (depth / 2) * share,
      top: base + high,
    });
    if (use === 'wall') return [block(1, TOP_OF_WALL)];
    const eaves = floors * FLOOR;
    return [block(1, eaves + ROOF.eaves), block(0.5, eaves + ROOF.ridge)];
  });

/** Where the hero and the camera are. */
export interface Moment {
  readonly seconds: number;
  /** Where the hero stands, and the way they face, in radians. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
  readonly walks: boolean;
  /** From where the camera looks, and how steeply, in radians, and from how far, if nothing were in the way. */
  readonly yaw: number;
  readonly tilt: number;
  readonly distance: number;
  /** Seconds since the player last moved the camera. */
  readonly untouched: number;
}

/** What the camera should do. */
export interface Eased {
  /** How far it turns in this frame, in radians. */
  readonly turn: number;
  /** How far it has come nearer, 0 to 1. See `COMES`. */
  readonly nearer: number;
}

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Whether a line from one point to another passes through a building. */
export function isHidden(
  [x, y, z]: readonly [number, number, number],
  [tx, ty, tz]: readonly [number, number, number],
  b: Standing,
): boolean {
  // In the building's own frame it is a box around the middle: find where the line is within all three pairs of sides.
  const [px, pz, dx, dz] = [x - b.x, z - b.z, tx - x, tz - z];
  let [from, to] = [0, 1];
  for (const [start, way, low, high] of [
    [px * b.faceZ - pz * b.faceX, dx * b.faceZ - dz * b.faceX, -b.wide, b.wide],
    [px * b.faceX + pz * b.faceZ, dx * b.faceX + dz * b.faceZ, -b.deep, b.deep],
    [y, ty - y, b.base - 1, b.top],
  ] as const) {
    if (Math.abs(way) < 1e-6) {
      if (start < low || start > high) return false;
      continue;
    }
    const [one, two] = [(low - start) / way, (high - start) / way];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
    if (from >= to) return false;
  }
  return true;
}

/** How much of what matters lies behind buildings, from 0 to 1, with the camera at a place. */
export function hiddenFrom(
  { x, y, z, facing, distance, tilt }: Moment,
  yaw: number,
  nearer: number,
  standing: readonly Standing[],
): number {
  const far = distance * (1 - COMES.nearer * nearer);
  const steep = tilt + COMES.steeper * nearer;
  const flat = Math.cos(steep) * far;
  const camera = [
    x + Math.sin(yaw) * flat,
    y + 1 + Math.sin(steep) * far,
    z + Math.cos(yaw) * flat,
  ] as const;
  let hidden = 0;
  for (const { aside, ahead, up, weight } of MATTERS) {
    const spot = [
      x + Math.cos(yaw) * aside + Math.sin(facing) * ahead,
      y + up,
      z - Math.sin(yaw) * aside + Math.cos(facing) * ahead,
    ] as const;
    if (standing.some((b) => isHidden(spot, camera, b))) hidden += weight;
  }
  return hidden;
}

/** Whether somebody is in a building. */
const isIn = (x: number, z: number, b: Standing): boolean =>
  Math.abs((x - b.x) * b.faceZ - (z - b.z) * b.faceX) < b.wide &&
  Math.abs((x - b.x) * b.faceX + (z - b.z) * b.faceZ) < b.deep;

/** Watches over the view of the hero among houses. */
export class HemmedIn {
  #wait = 0;
  /** Where the camera should look from, if it should turn, and how near it should be. */
  #yaw: number | undefined;
  #nearerGoal = 0;
  /** Seconds for which it could have been farther out. */
  #could = 0;
  #nearer = 0;
  /** How fast it is coming nearer, per second. */
  #pace = 0;
  #speed = 0;
  /** How far it has turned by itself since the player began to hold the keys they hold. */
  #turned = 0;
  #held = '';

  /** Works out what the camera does now. `standing` are the buildings around. */
  update(moment: Moment, standing: Iterable<Standing>): Eased {
    const { seconds, yaw, walks, untouched } = moment;
    this.#wait -= seconds;
    if (this.#wait <= 0) {
      this.#wait = EVERY;
      this.#choose(moment, standing);
    }
    if (untouched < HANDS_OFF) this.#yaw = undefined;
    const off = this.#yaw === undefined ? 0 : wrap(this.#yaw - yaw);
    if (Math.abs(off) < 0.02) this.#yaw = undefined;
    const wanted = walks ? Math.max(-SWING.most, Math.min(SWING.most, off * SWING.drawn)) : 0;
    // The player's hand stops it at once; otherwise it starts and stops gently.
    if (untouched === 0) this.#speed = 0;
    else this.#speed += (wanted - this.#speed) * (1 - Math.exp(-seconds * SWING.gentle));
    if (Math.abs(this.#speed) < 0.002) this.#speed = 0;
    const turn = this.#speed * seconds;
    this.#turned += turn;
    this.#ease(seconds, this.#nearerGoal);
    return { turn, nearer: this.#nearer };
  }

  /** A spring that does not swing past its goal: unlike a plain blend it also starts gently. */
  #ease(seconds: number, goal: number): void {
    const rate = goal > this.#nearer ? COMING.in : COMING.out;
    const off = this.#nearer - goal;
    const step = (this.#pace + rate * off) * seconds;
    const fades = Math.exp(-rate * seconds);
    this.#pace = (this.#pace - rate * step) * fades;
    this.#nearer = Math.max(0, Math.min(1, goal + (off + step) * fades));
  }

  /** Lets go of everything, for a view that is none of its business. */
  rest(seconds: number): number {
    this.#yaw = undefined;
    this.#speed = 0;
    this.#ease(seconds, 0);
    return this.#nearer;
  }

  /**
   * The direction that the keys go by: that of the camera, but without what it
   * has turned by itself since these keys were pressed. Whoever holds a key goes on straight.
   */
  heading(camera: number, { right, up }: { readonly right: number; readonly up: number }): number {
    const held = `${right} ${up}`;
    if (held !== this.#held) {
      this.#held = held;
      this.#turned = 0;
    }
    return camera - this.#turned;
  }

  /** Comes nearer at once, but goes back out only after a while. */
  #come(goal: number): void {
    this.#could = goal < this.#nearerGoal ? this.#could + EVERY : 0;
    if (goal >= this.#nearerGoal || this.#could >= LINGERS) this.#nearerGoal = goal;
  }

  #choose(moment: Moment, all: Iterable<Standing>): void {
    const { x, y, z, yaw, facing, distance } = moment;
    const standing: Standing[] = [];
    for (const b of all) {
      const isNear = Math.abs(b.x - x) < NEAR && Math.abs(b.z - z) < NEAR;
      // A house one stands in is cut open. What is over a cave hides nothing in it.
      if (isNear && b.base - y < 4 && !isIn(x, z, b)) standing.push(b);
    }
    if (distance > HEMMED_BELOW || standing.length === 0) {
      this.#come(0);
      this.#yaw = undefined;
      return;
    }
    const cost = (at: number, nearer: number): number => {
      const turn = wrap(at - yaw);
      return (
        COSTS.hidden * hiddenFrom(moment, at, nearer, standing) +
        COSTS.turn * turn * turn +
        COSTS.nearer * nearer +
        // From behind the hero one sees where they go.
        COSTS.face * (0.5 + 0.5 * Math.cos(at - facing))
      );
    };
    const isWell = hiddenFrom(moment, yaw, 0, standing) < WELL;
    // How near it comes suits the view there is now, so that it helps even if nothing may turn.
    this.#come(
      isWell
        ? 0
        : [0, 0.5, 1].reduce((best, n) => (cost(yaw, n) < cost(yaw, best) - 0.02 ? n : best), 0),
    );
    if (isWell && this.#yaw === undefined) return;
    const kept = this.#yaw ?? yaw;
    const least = (at: number): number => Math.min(cost(at, 0), cost(at, 0.5), cost(at, 1));
    let [best, bestCost] = [kept, least(kept) - BETTER];
    for (const turn of TURNS) {
      const now = least(yaw + turn);
      if (now < bestCost) [best, bestCost] = [yaw + turn, now];
    }
    this.#yaw = best === yaw ? undefined : best;
  }
}
