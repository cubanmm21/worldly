/**
 * The map's camera: which part of the world is in view, and how it moves.
 * There is one map and one set of coordinates, so zooming is only a change of
 * `width`, from a few streets to the whole world. MapView decides what to
 * draw at each width; `fade` helps detail come and go smoothly.
 *
 * Depends on: core/world.ts (the map's size), Svelte 5 runes, and the
 * browser's animation frames.
 */
import { MAP_HEIGHT, MAP_WIDTH } from '../core/world';

/** The view's height as a part of its width. */
export const ASPECT = 0.8;
/** The narrowest view, in map units. */
export const MIN_WIDTH = 60;
/** The widest view: the whole world. */
export const MAX_WIDTH = MAP_WIDTH;
/** How long a glide to a new spot takes, in milliseconds. */
const GLIDE_MS = 600;

/**
 * How visible a detail is at a width: 1 while the view is narrower than
 * `full`, 0 once it is wider than `gone`, and in between a smooth fade. Give
 * `full` greater than `gone` for things that appear when zoomed out.
 */
export function fade(width: number, full: number, gone: number): number {
  const t = Math.max(0, Math.min(1, (width - full) / (gone - full)));
  return 1 - t * t * (3 - 2 * t);
}

/** Keeps a value between two limits. */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** The part of the map in view. */
export class Camera {
  /** The middle of the view. */
  x = $state(0);
  y = $state(0);
  /** How many map units the view spans from side to side. */
  width = $state(MAX_WIDTH);
  /** The view as an SVG viewBox. */
  readonly viewBox = $derived(
    [
      this.x - this.width / 2,
      this.y - (this.width * ASPECT) / 2,
      this.width,
      this.width * ASPECT,
    ].join(' '),
  );
  /** Cancels the glide under way, if any. */
  #frame = 0;

  constructor(x: number, y: number, width: number) {
    this.#set(x, y, width);
  }

  /** Moves the view by some map units. */
  pan(dx: number, dy: number): void {
    this.stop();
    this.#set(this.x + dx, this.y + dy, this.width);
  }

  /**
   * Zooms by a factor (below 1 looks closer) while the map point (`atX`,
   * `atY`) stays where it is on the screen.
   */
  zoom(factor: number, atX = this.x, atY = this.y): void {
    this.stop();
    const width = clamp(this.width * factor, MIN_WIDTH, MAX_WIDTH);
    const scale = width / this.width;
    this.#set(atX + (this.x - atX) * scale, atY + (this.y - atY) * scale, width);
  }

  /** Glides to a spot, or jumps there if the player prefers less motion. */
  glideTo(x: number, y: number, width = this.width): void {
    this.stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#set(x, y, width);
      return;
    }
    const from = { x: this.x, y: this.y, width: this.width };
    const started = performance.now();
    const step = (now: number): void => {
      const t = clamp((now - started) / GLIDE_MS, 0, 1);
      const eased = 1 - (1 - t) ** 3;
      this.#set(
        from.x + (x - from.x) * eased,
        from.y + (y - from.y) * eased,
        // Zooming is a multiplication, so it eases by ratio, not by distance.
        from.width * (width / from.width) ** eased,
      );
      if (t < 1) this.#frame = requestAnimationFrame(step);
    };
    this.#frame = requestAnimationFrame(step);
  }

  /** Stops gliding. */
  stop(): void {
    cancelAnimationFrame(this.#frame);
  }

  /** Sets the view, keeping it on the map. */
  #set(x: number, y: number, width: number): void {
    this.width = clamp(width, MIN_WIDTH, MAX_WIDTH);
    const halfWidth = this.width / 2;
    const halfHeight = (this.width * ASPECT) / 2;
    this.x = clamp(x, halfWidth, MAP_WIDTH - halfWidth);
    this.y =
      halfHeight * 2 >= MAP_HEIGHT ? MAP_HEIGHT / 2 : clamp(y, halfHeight, MAP_HEIGHT - halfHeight);
  }
}
