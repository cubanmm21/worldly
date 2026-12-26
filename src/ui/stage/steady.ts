/**
 * Steady: keeps the game smooth when the graphics card cannot keep up, by
 * drawing with fewer pixels for as long as it must. It only ever changes how
 * sharp the picture is; every other setting is the player's own.
 *
 * Depends on: nothing.
 */

/** Frames that are looked at together. */
const WINDOW = 30;
/** A window is late if its frames take this many times longer than they should. */
const LATE = 1.25;
/** If the main thread takes more than this share of a frame, fewer pixels would not help. */
const BUSY = 0.7;
/** How much sharpness changes at a time. */
const STEP = 0.05;
/** Seconds on time before trying a sharper picture. It doubles each time that fails. */
const PATIENCE = 3;
const MOST_PATIENCE = 96;
/** Frames longer than this, in milliseconds, are hiccups such as loading, not a trend. */
const HICCUP = 150;

/** Decides how sharp the picture can be. */
export class Steady {
  /** The share of full sharpness to draw with, from the least allowed to 1. */
  share = 1;
  #frames = 0;
  #time = 0;
  #work = 0;
  #calm = 0;
  #patience = PATIENCE;
  /** Whether the last change was for a sharper picture, and so may have to be taken back. */
  #trying = false;

  /**
   * Call every frame, with how long it was since the last one, how much of
   * that the main thread worked, and how long it should be, in milliseconds.
   * Returns whether `share` changed.
   */
  note(frame: number, work: number, wanted: number, least: number): boolean {
    if (this.share < least || least >= 1) return this.#change(least >= 1 ? 1 : least);
    if (frame > HICCUP) {
      this.#frames = this.#time = this.#work = 0;
      return false;
    }
    this.#frames += 1;
    this.#time += frame;
    this.#work += work;
    if (this.#frames < WINDOW) return false;
    const usual = this.#time / this.#frames;
    const busy = this.#work / this.#frames;
    const passed = this.#time / 1000;
    this.#frames = this.#time = this.#work = 0;
    if (usual > wanted * LATE) {
      this.#calm = 0;
      if (busy > usual * BUSY) return false;
      if (this.#trying) this.#patience = Math.min(MOST_PATIENCE, this.#patience * 2);
      this.#trying = false;
      return this.#change(Math.max(least, this.share - STEP));
    }
    this.#calm += passed;
    if (this.share >= 1 || this.#calm < this.#patience) return false;
    this.#calm = 0;
    this.#trying = true;
    return this.#change(Math.min(1, this.share + STEP));
  }

  #change(share: number): boolean {
    if (Math.abs(share - this.share) < 0.001) return false;
    this.share = share;
    return true;
  }
}
