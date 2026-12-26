/**
 * An actor: anyone the stage can put into a fight, whatever they are made of.
 * People are `Figure`s, wolves are built like the dogs. The fight only knows
 * this file, so a new kind of enemy needs no change to how fights are played.
 *
 * Depends on: three.js (types), figure/poses.ts (type), core (grips).
 */
import type { Object3D } from 'three';

/**
 * What an actor can be told to do. Each kind of actor shows it its own way: a
 * wolf bites for "strike" and has nothing to block with, so it leaps aside.
 *
 * Kept up until told otherwise: ready, walk, run, guard, downed, dead, prone.
 * The rest play once and go back to `ready`.
 */
export const DEEDS = [
  'ready',
  'walk',
  'run',
  'guard',
  'prone',
  'downed',
  'dead',
  'strike',
  'strike-off',
  'shoot',
  'shove',
  'whirl',
  'charge',
  'jump',
  'drink',
  'help',
  'cast',
  'yield',
  'rise',
  'hurt',
  'stagger',
  'block',
  'parry',
  'dodge',
  'fall',
] as const;
/** The name of a deed. */
export type Deed = (typeof DEEDS)[number];

/** When things happen in a deed, in seconds from its beginning. */
export interface Timing {
  /** When it is over. */
  readonly lasts: number;
  /** When the blow lands, the arrow leaves, or the hand arrives. */
  readonly lands: number;
}

/** Someone in a fight, as the stage moves them. */
export interface Actor {
  /** Its place and the way it faces: `position`, and `rotation.y` (0 looks along +z). */
  readonly group: Object3D;
  /** Its speed over the ground while it walks or runs, in metres a second. */
  speed: number;
  /** Does something, blending from what it did before. Says when what happens. */
  do(deed: Deed, options?: DeedOptions): Timing;
  /** Moves it on by some seconds. */
  update(seconds: number): void;
  /** Frees what it uses. Take its group out of the scene as well. */
  dispose(): void;
}

/** How a deed is done. */
export interface DeedOptions {
  /** Which of the ways to do it, 0 and up, so that three blows in a row differ. */
  readonly variant?: number;
  /**
   * For being hit: where it came from, as the actor sees it, in radians. 0 is
   * from the front, positive from its left.
   */
  readonly from?: number;
  /** How hard, 0 to 1: a scratch barely shows, a critical hit throws someone back. */
  readonly force?: number;
  /** For the dead: they have lain there for a while, and are not to be seen falling. */
  readonly already?: boolean;
}
