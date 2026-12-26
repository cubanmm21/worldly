/**
 * The survey: what the map knows of the land, as one small picture with a dot
 * for every 10 metres. Only land that the party has explored is ever looked
 * up (with the squares that touch it), nearest first, so a world that is wholly uncovered
 * costs no more in any one frame than a new one.
 *
 * Nothing of it is saved: the seed gives the same land every time.
 *
 * Depends on: three.js, core (land, fog, culture).
 */
import { DataTexture, LinearFilter, NearestFilter, RGBAFormat, UnsignedByteType } from 'three';
import { TERRAINS } from '../../../core/culture';
import { FOG_CELL, FOG_COLUMNS, FOG_ROWS, isSeen } from '../../../core/fog';
import { LAND_HEIGHT, LAND_WIDTH, type Land } from '../../../core/land';

/** Metres from one dot to the next, and dots along each side of a square of fog. */
export const DOT = 10;
const DOTS = FOG_CELL / DOT;
export const SURVEY_COLUMNS = LAND_WIDTH / DOT;
export const SURVEY_ROWS = LAND_HEIGHT / DOT;
/** Heights near the sea are kept to this many metres either way, and the greatest height of all. */
export const SHORE = 8;
export const PEAK = 160;
/** Marks a dot as too near a road or a settlement for trees and hills to be drawn on it. */
export const BUSY = 8;
/** How near that is, in metres. */
const ROADSIDE = 16;
/** Milliseconds between sending the picture to the graphics card while it grows. */
const SEND_EVERY = 200;

/**
 * Looks up the land. In the picture, red is the height near sea level, green
 * the height, blue the kind of land (plus `BUSY`), and alpha whether the dot
 * is known.
 */
export class Survey {
  readonly texture: DataTexture;
  readonly #land: Land;
  readonly #pixels = new Uint8Array(SURVEY_COLUMNS * SURVEY_ROWS * 4);
  readonly #known = new Uint8Array(FOG_COLUMNS * FOG_ROWS);
  /** Squares looked up, or waiting for it: the known ones, and those that touch them. */
  readonly #asked = new Uint8Array(FOG_COLUMNS * FOG_ROWS);
  /** The first and last explored column and row. */
  readonly #reach = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  /** Squares still to look up. The last is the next. */
  #waiting: number[] = [];
  #changed = false;
  #sent = 0;

  constructor(land: Land) {
    this.#land = land;
    this.texture = new DataTexture(
      this.#pixels,
      SURVEY_COLUMNS,
      SURVEY_ROWS,
      RGBAFormat,
      UnsignedByteType,
    );
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = NearestFilter;
    this.texture.needsUpdate = true;
  }

  /** How many squares are still to be looked up. */
  get left(): number {
    return this.#waiting.length;
  }

  /** The box around everything explored, in metres. Nothing is explored before the first `note`. */
  get reach(): { x: number; z: number; width: number; height: number } {
    const { left, right, top, bottom } = this.#reach;
    return {
      x: left * FOG_CELL,
      z: top * FOG_CELL,
      width: (right + 1 - left) * FOG_CELL,
      height: (bottom + 1 - top) * FOG_CELL,
    };
  }

  /** Whether a spot has been explored. */
  knows(x: number, z: number): boolean {
    const [column, row] = [Math.floor(x / FOG_CELL), Math.floor(z / FOG_CELL)];
    if (column < 0 || row < 0 || column >= FOG_COLUMNS || row >= FOG_ROWS) return false;
    return this.#known[row * FOG_COLUMNS + column] === 1;
  }

  /** Notes what has been explored since. Squares nearest to a spot are looked up first. */
  note(explored: readonly number[], x: number, z: number): void {
    for (let square = 0; square < this.#known.length; square++) {
      // Words of 32 squares that hold nothing are passed over at once.
      if (square % 32 === 0 && explored[square / 32] === 0) {
        square += 31;
        continue;
      }
      if (this.#known[square] !== 0) continue;
      const [column, row] = [square % FOG_COLUMNS, Math.floor(square / FOG_COLUMNS)];
      if (!isSeen(explored, column, row)) continue;
      this.#known[square] = 1;
      const reach = this.#reach;
      reach.left = Math.min(reach.left, column);
      reach.right = Math.max(reach.right, column);
      reach.top = Math.min(reach.top, row);
      reach.bottom = Math.max(reach.bottom, row);
      // With those around it, or its shores would be blurred with land that is not there.
      for (let j = Math.max(0, row - 1); j <= Math.min(FOG_ROWS - 1, row + 1); j++) {
        for (let i = Math.max(0, column - 1); i <= Math.min(FOG_COLUMNS - 1, column + 1); i++) {
          const near = j * FOG_COLUMNS + i;
          if (this.#asked[near] !== 0) continue;
          this.#asked[near] = 1;
          this.#waiting.push(near);
        }
      }
    }
    const away = (square: number): number =>
      Math.hypot(
        ((square % FOG_COLUMNS) + 0.5) * FOG_CELL - x,
        (Math.floor(square / FOG_COLUMNS) + 0.5) * FOG_CELL - z,
      );
    this.#waiting.sort((a, b) => away(b) - away(a));
  }

  /** Looks up squares until `deadline` (as `performance.now()` counts). */
  work(deadline: number): void {
    while (this.#waiting.length > 0 && performance.now() < deadline) {
      this.#look(this.#waiting.pop() as number);
      this.#changed = true;
    }
    if (!this.#changed) return;
    const now = performance.now();
    if (this.#waiting.length > 0 && now - this.#sent < SEND_EVERY) return;
    this.#sent = now;
    this.#changed = false;
    this.texture.needsUpdate = true;
  }

  /** What is known of a dot, for tests: red, green, blue, and alpha. */
  at(x: number, z: number): readonly number[] {
    const i = (Math.floor(z / DOT) * SURVEY_COLUMNS + Math.floor(x / DOT)) * 4;
    return [...this.#pixels.subarray(i, i + 4)];
  }

  dispose(): void {
    this.texture.dispose();
  }

  #look(square: number): void {
    const column = (square % FOG_COLUMNS) * DOTS;
    const row = Math.floor(square / FOG_COLUMNS) * DOTS;
    for (let j = row; j < row + DOTS; j++) {
      for (let i = column; i < column + DOTS; i++) {
        const [x, z] = [(i + 0.5) * DOT, (j + 0.5) * DOT];
        const { height, road, terrain } = this.#land.groundAt(x, z);
        const kind = terrain.indexOf(Math.max(...terrain));
        const busy = road < ROADSIDE || this.#land.townAt(x, z) !== undefined;
        const at = (j * SURVEY_COLUMNS + i) * 4;
        this.#pixels[at] = 128 + Math.max(-1, Math.min(1, height / SHORE)) * 127;
        this.#pixels[at + 1] = Math.max(0, Math.min(1, height / PEAK)) * 255;
        this.#pixels[at + 2] = Math.min(TERRAINS.length - 1, kind) + (busy ? BUSY : 0);
        this.#pixels[at + 3] = 255;
      }
    }
  }
}
