/**
 * Fog of war: which parts of the world the player has seen. The world is
 * divided into squares, and each is one bit: seen or not. What a place was
 * like when it was last seen is kept by the hour (`lastSeen` in the state).
 *
 * Depends on: schema.ts (Zod); world.ts.
 */
import { z } from './schema';
import { MAP_HEIGHT, MAP_WIDTH } from './world';

/** Side of one square, in metres. */
export const FOG_CELL = 40;
/** Squares across the world. The world map's units are 10 metres. */
export const FOG_COLUMNS = (MAP_WIDTH * 10) / FOG_CELL;
/** Squares down the world. */
export const FOG_ROWS = (MAP_HEIGHT * 10) / FOG_CELL;
/** How far the player sees, in metres. */
export const SIGHT = 110;
/** Bits stored in one number. */
const BITS = 32;

/** Schema for the squares seen, 32 to a number, row by row from the top left. */
export const exploredSchema = z
  .array(z.int().min(0).max(0xffff_ffff))
  .length((FOG_COLUMNS * FOG_ROWS) / BITS)
  .describe('Which squares of the world have been seen, 32 to a number.');

/** A world nobody has seen any of. */
export function unexplored(): number[] {
  return new Array<number>((FOG_COLUMNS * FOG_ROWS) / BITS).fill(0);
}

/** Whether a square has been seen. */
export function isSeen(explored: readonly number[], column: number, row: number): boolean {
  if (column < 0 || row < 0 || column >= FOG_COLUMNS || row >= FOG_ROWS) return false;
  const index = row * FOG_COLUMNS + column;
  return (((explored[Math.floor(index / BITS)] ?? 0) >>> (index % BITS)) & 1) === 1;
}

/** Marks every square within `radius` metres of a spot as seen. Changes `explored`. */
export function clearFog(explored: number[], x: number, z: number, radius = SIGHT): void {
  const reach = Math.ceil(radius / FOG_CELL);
  const column = Math.floor(x / FOG_CELL);
  const row = Math.floor(z / FOG_CELL);
  for (let r = row - reach; r <= row + reach; r++) {
    for (let c = column - reach; c <= column + reach; c++) {
      if (c < 0 || r < 0 || c >= FOG_COLUMNS || r >= FOG_ROWS) continue;
      const dx = (c + 0.5) * FOG_CELL - x;
      const dz = (r + 0.5) * FOG_CELL - z;
      if (dx * dx + dz * dz > radius * radius) continue;
      const index = r * FOG_COLUMNS + c;
      const word = Math.floor(index / BITS);
      explored[word] = ((explored[word] ?? 0) | (1 << (index % BITS))) >>> 0;
    }
  }
}
