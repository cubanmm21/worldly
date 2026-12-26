/**
 * Insides: a building one can walk into. Its walls stand in the way instead of
 * its whole footprint, and what is in it is described like the things of a
 * camp. In the first village that is the elder's hall. See
 * docs/design/ashfield.md, "Inside the hall".
 *
 * An inside is written as a map of its own: `[right, forward]` in metres from
 * the middle of the building, with its front as north. This file holds the
 * shape of its walls; layout.ts reads the data and townPlan.ts asks what is in
 * the way.
 *
 * Depends on: townPlan.ts (types).
 */
import type { Box, Building, Spot } from './townPlan';

/** How thick the outer walls and the walls between rooms are, in metres. */
export const WALL = 0.4;
export const PARTITION = 0.24;
/** How far in front of a wall nobody can stand, outside and in. */
const KEEP_OUT = 0.25;
const KEEP_IN = 0.12;

/** A room, as a rectangle on the ground. */
export interface Room extends Box {
  readonly id: string;
}

/** What is within a building, in its place in the world. */
export interface Inside {
  /** How wide the way in is, in the middle of the front. */
  readonly door: number;
  /** Walls between rooms. */
  readonly partitions: readonly Box[];
  readonly rooms: readonly Room[];
}

/** A box in a building's own frame, put in the world: `right` and `forward` as on its map. */
function within(b: Box, right: number, forward: number, width: number, depth: number): Box {
  return {
    x: b.x + b.faceX * forward - b.faceZ * right,
    z: b.z + b.faceZ * forward + b.faceX * right,
    faceX: b.faceX,
    faceZ: b.faceZ,
    width,
    depth,
  };
}

/** Everything of a building's walls that nobody can walk through. */
export function wallsOf(b: Building & { readonly inside: Inside }): Box[] {
  const { width: w, depth: d, inside } = b;
  const thick = WALL + KEEP_OUT + KEEP_IN;
  // The middle of a wall that reaches farther out than in.
  const off = (WALL + KEEP_IN - KEEP_OUT) / 2;
  const beside = (w - inside.door) / 2 + KEEP_OUT;
  const at = (inside.door + beside) / 2;
  return [
    within(b, 0, -(d / 2 - off), w + 2 * KEEP_OUT, thick),
    within(b, w / 2 - off, 0, thick, d + 2 * KEEP_OUT),
    within(b, -(w / 2 - off), 0, thick, d + 2 * KEEP_OUT),
    within(b, at, d / 2 - off, beside, thick),
    within(b, -at, d / 2 - off, beside, thick),
    ...inside.partitions,
  ];
}

/** Whether a spot lies under the roof of a building. */
export function isWithin(b: Box, { x, z }: Spot): boolean {
  const [dx, dz] = [x - b.x, z - b.z];
  return (
    Math.abs(dx * b.faceX + dz * b.faceZ) < b.depth / 2 &&
    Math.abs(dx * b.faceZ - dz * b.faceX) < b.width / 2
  );
}
