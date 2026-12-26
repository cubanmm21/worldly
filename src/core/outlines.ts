/**
 * Outlines: how far a spot is from the edge of a circle, a box, or a band
 * along a line. Handmade ground (sites.ts) and caves (caves.ts) are described
 * with them. A distance is negative inside, 0 on the edge, and positive
 * outside, in metres. Spots are [east, north] on the map of the region: in
 * metres from the square of the first village, with its main road in as south.
 *
 * Depends on: schema.ts (Zod), noise.ts (a type).
 */
import type { Noise } from './noise';
import { z } from './schema';

/** How far the map of the region reaches from the first village, in metres. */
export const MAP_REACH = 2500;

const metres = z.number().min(-MAP_REACH).max(MAP_REACH);
/** Schema for a place on the map of the region. */
export const mapSpotSchema = z.tuple([metres, metres]);
/** A place on a map: [east, north]. */
export type MapSpot = readonly [east: number, north: number];

const length = z.number().min(0.5).max(600);
const middle = mapSpotSchema.describe('Its middle: [east, north] of the first village, in metres.');

/** The fields of a round outline. */
export const circleFields = { at: middle, radius: length };
/** The fields of an outline with four corners. */
export const boxFields = {
  at: middle,
  faces: mapSpotSchema.describe('The way its front looks, as [east, north]. Any length.'),
  size: z.tuple([length, length]).describe('Width along its front, and depth, in metres.'),
};
/** The fields of an outline along a line. */
export const bandFields = {
  line: z
    .array(mapSpotSchema)
    .min(2)
    .max(60)
    .describe('Points along its middle: [east, north] of the first village. Both ends are flat.'),
  width: length.describe('From one side to the other, in metres.'),
};

/** An outline of one of the three kinds. */
export type Outline =
  | { readonly at: MapSpot; readonly radius: number }
  | { readonly at: MapSpot; readonly faces: MapSpot; readonly size: MapSpot }
  | { readonly line: readonly MapSpot[]; readonly width: number };

/** Where a spot is, seen from an outline. */
export interface Near {
  /** Metres to its edge; negative inside. */
  readonly away: number;
  /** On a band: how far along its points, such as 1.5 halfway from the second to the third. */
  readonly along: number;
}

/**
 * How far a spot is from an outline. `wobble` metres are added at the sides,
 * for edges not drawn with a ruler. The flat ends of a band stay straight, so
 * that another band can join on.
 */
export function nearOutline(outline: Outline, east: number, north: number, wobble = 0): Near {
  if ('line' in outline) return nearBand(outline.line, outline.width / 2, east, north, wobble);
  const [dx, dy] = [east - outline.at[0], north - outline.at[1]];
  if ('radius' in outline) {
    return { away: Math.sqrt(dx * dx + dy * dy) - outline.radius + wobble, along: 0 };
  }
  const [fx, fy] = outline.faces;
  const long = Math.sqrt(fx * fx + fy * fy) || 1;
  const side = Math.abs(dx * fy - dy * fx) / long - outline.size[0] / 2 + wobble;
  const deep = Math.abs(dx * fx + dy * fy) / long - outline.size[1] / 2 + wobble;
  return { away: cornered(side, deep), along: 0 };
}

/** A circle that holds a whole outline. */
export function around(outline: Outline): { readonly at: MapSpot; readonly radius: number } {
  if ('radius' in outline) return outline;
  if ('size' in outline) {
    const [w, d] = outline.size;
    return { at: outline.at, radius: Math.sqrt(w * w + d * d) / 2 };
  }
  const easts = outline.line.map(([east]) => east);
  const norths = outline.line.map(([, north]) => north);
  const at: MapSpot = [
    (Math.min(...easts) + Math.max(...easts)) / 2,
    (Math.min(...norths) + Math.max(...norths)) / 2,
  ];
  const far = outline.line.map(([e, n]) => Math.sqrt((e - at[0]) ** 2 + (n - at[1]) ** 2));
  return { at, radius: Math.max(...far) + outline.width / 2 };
}

/** One number for all of a line, or one for each of its points, read at a place along it. */
export function valueAlong(values: number | readonly number[], along: number): number {
  if (typeof values === 'number') return values;
  const i = Math.max(0, Math.min(values.length - 1, Math.floor(along)));
  const from = values[i] ?? 0;
  return from + ((values[i + 1] ?? from) - from) * (along - i);
}

/** How far an uneven edge strays at a spot, in metres either way. */
export function stray(noise: Noise, rough: number, east: number, north: number): number {
  if (rough === 0) return 0;
  return rough * (noise(east / 5.3, north / 5.3) + 0.5 * noise(east / 1.9 + 7, north / 1.9 - 3));
}

/** The distance to a corner, from how far past each of its two sides a spot is. */
function cornered(a: number, b: number): number {
  const [x, y] = [Math.max(0, a), Math.max(0, b)];
  return Math.sqrt(x * x + y * y) + Math.min(0, Math.max(a, b));
}

function nearBand(
  line: readonly MapSpot[],
  half: number,
  east: number,
  north: number,
  wobble: number,
): Near {
  let best = Infinity;
  let along = 0;
  const last = line.length - 2;
  for (let i = 0; i <= last; i++) {
    // Safe: the loop ends before the last point.
    const [ax, ay] = line[i] as MapSpot;
    const [bx, by] = line[i + 1] as MapSpot;
    const [dx, dy] = [bx - ax, by - ay];
    const long = Math.sqrt(dx * dx + dy * dy) || 1;
    /** Metres along this piece, from its start. */
    const gone = ((east - ax) * dx + (north - ay) * dy) / long;
    const on = Math.max(0, Math.min(long, gone));
    // Past a flat end of the whole band, in metres; negative before it.
    const past = Math.max(i === 0 ? -gone : -Infinity, i === last ? gone - long : -Infinity);
    let away: number;
    if (past > 0) {
      const side = Math.abs((east - ax) * dy - (north - ay) * dx) / long - half + wobble;
      away = cornered(side, past);
    } else {
      const [ox, oy] = [east - ax - (dx * on) / long, north - ay - (dy * on) / long];
      away = Math.max(Math.sqrt(ox * ox + oy * oy) - half + wobble, past);
    }
    if (away < best) [best, along] = [away, i + on / long];
  }
  return { away: best, along };
}
