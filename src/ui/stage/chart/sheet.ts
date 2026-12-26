/**
 * The sheet of parchment that the world map is drawn on: how large it is
 * around the world, in metres.
 *
 * Depends on: core/land.ts (the size of the world).
 */
import { LAND_HEIGHT, LAND_WIDTH } from '../../../core/land';

/** Bare parchment around the world, where the beasts live, in metres. */
export const MARGIN = 1150;

/** A part of the map, in metres. */
export interface Area {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
}

/** How far the view goes past what has been explored, in metres. */
const BEYOND = 2000;

/** The part of the sheet that may be looked at, given the box around all that is explored. */
export function openArea({ x, z, width, height }: Area): Area {
  const left = Math.max(SHEET.x, x - BEYOND);
  const top = Math.max(SHEET.z, z - BEYOND);
  return {
    x: left,
    z: top,
    width: Math.min(SHEET.x + SHEET.width, x + width + BEYOND) - left,
    height: Math.min(SHEET.z + SHEET.height, z + height + BEYOND) - top,
  };
}

/** The whole sheet. */
export const SHEET = {
  x: -MARGIN,
  z: -MARGIN,
  width: LAND_WIDTH + MARGIN * 2,
  height: LAND_HEIGHT + MARGIN * 2,
} as const;
