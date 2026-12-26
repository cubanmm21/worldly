/**
 * Caves: rooms and passages under a roof of rock. The world has one height at
 * every spot, so a cave is a hollow open to the sky, with walls that nobody
 * can climb, and the roof is laid over it afterwards: the stage draws it and
 * takes it away around the hero. Above every cave the ground is raised to a
 * crag too steep to climb, so nobody can walk over the roof.
 * See docs/design/open-world.md, "Caves".
 *
 * A cave belongs to a site (sites.ts) and is measured on the same map.
 *
 * Depends on: schema.ts (Zod), ids.ts, noise.ts, outlines.ts.
 */
import { idSchema } from './ids';
import { createNoise, smoothstep, type Noise } from './noise';
import {
  around,
  bandFields,
  boxFields,
  circleFields,
  nearOutline,
  stray,
  valueAlong,
  type MapSpot,
  type Outline,
} from './outlines';
import { z } from './schema';

/** Metres past the edge where the drawn wall begins to rise, and where it is at its full height. */
const WALL = [0.3, 0.75] as const;
/** The same for the sides of an open cutting. */
const BANK = [0, 1.3] as const;
/** Nobody can stand within this many metres of a roofed part, on the outside. */
const RING = 1;
/** Rock over the highest part of a ceiling, and the least height of the crag above the land. */
const ROOF_THICKNESS = 1.3;
const LEAST_CRAG = 2.6;
/** The crag has its full height until this far past the edge, then falls this steeply. */
const CRAG_REACH = 1.8;
const CRAG_SLOPE = 2.2;
/** How uneven its top is, in metres. */
const CRAG_ROUGH = 0.9;
/** The tallest a crag can be, in metres. */
const CRAG_MOST = 26;
/** Daylight reaches this far in from an open part, in metres. */
const DAYLIGHT = 9;
/** How much lower a ceiling is at its walls, as a part of its height, and how far in it rises. */
const ARCH = { low: 0.34, over: 2.4 } as const;
/** What a part is like if its data does not say. */
const USUAL = { height: 3.4, dark: 0.92, rough: 0.35 } as const;

const floor = z.number().min(-40).max(40);
const common = {
  id: idSchema.describe('Unique in the cave.'),
  height: z
    .number()
    .min(2.2)
    .max(20)
    .optional()
    .describe('From floor to ceiling, in metres. 3.4 if left out.'),
  dark: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe('0 is daylight, 1 pitch black. 0.92 if left out.'),
};
const roomFloor = floor.describe('Its height above the level of the site, in metres.');

/** Schema for a cave. */
export const caveSchema = z
  .strictObject({
    rooms: z
      .array(
        z.union([
          z.strictObject({ ...common, ...circleFields, floor: roomFloor }),
          z.strictObject({ ...common, ...boxFields, floor: roomFloor }),
        ]),
      )
      .min(1)
      .describe('Round rooms (`radius`) and rooms with corners (`faces` and `size`).'),
    passages: z
      .array(
        z.strictObject({
          ...common,
          ...bandFields,
          floor: z
            .union([floor, z.array(floor).min(2).max(60)])
            .describe('Its height above the level of the site: one, or one for each point.'),
          open: z
            .literal(true)
            .optional()
            .describe('No roof: a cutting that leads to the mouth from outside.'),
        }),
      )
      .min(1)
      .describe(
        'Ways between rooms. Let each end lie inside a room, or on the end of an open one: there is the mouth.',
      ),
    rough: z
      .number()
      .min(0)
      .max(1.5)
      .optional()
      .describe('How uneven the walls are, in metres. 0.35 if left out; 0 for masonry.'),
  })
  .describe('Rooms and passages under a hill.');
/** The data of a cave. */
export type CaveData = z.infer<typeof caveSchema>;

/** What a cave is like at a spot. Heights are above the sea. */
export interface Hollow {
  /** Metres to the edge of the nearest part with a roof; negative inside. */
  readonly roofed: number;
  /** The same for the parts open to the sky. */
  readonly open: number;
  readonly floor: number;
  /** The highest the ceiling is around here. */
  readonly tall: number;
  /** From 0 to 1. */
  readonly dark: number;
  /** Rock added to the crag here, for its uneven top. */
  readonly rugged: number;
}

interface Part {
  readonly outline: Outline;
  readonly floor: number | readonly number[];
  readonly height: number;
  readonly dark: number;
  readonly isOpen: boolean;
}

/** A cave in its place. Asked with spots on the map of the region. */
export class Cave {
  /** A circle on the map that holds everything the cave changes. */
  readonly at: MapSpot;
  readonly radius: number;
  readonly #parts: readonly Part[];
  readonly #level: number;
  readonly #rough: number;
  readonly #noise: Noise;

  /** `level` is that of its site, in metres above the sea. */
  constructor(siteId: string, data: CaveData, level: number) {
    const part = (p: CaveData['rooms'][number] | CaveData['passages'][number]): Part => ({
      outline: p,
      floor: p.floor,
      height: p.height ?? USUAL.height,
      dark: p.dark ?? USUAL.dark,
      isOpen: 'open' in p && p.open === true,
    });
    this.#parts = [...data.rooms.map(part), ...data.passages.map(part)];
    this.#level = level;
    this.#rough = data.rough ?? USUAL.rough;
    this.#noise = createNoise(`cave:${siteId}`);
    const circles = this.#parts.map((p) => around(p.outline));
    const middle = (axis: 0 | 1): number => {
      const ends = circles.flatMap((c) => [c.at[axis] - c.radius, c.at[axis] + c.radius]);
      return (Math.min(...ends) + Math.max(...ends)) / 2;
    };
    const [east, north] = [middle(0), middle(1)];
    this.at = [east, north];
    const reach = circles.map(
      ({ at, radius }) => Math.sqrt((at[0] - east) ** 2 + (at[1] - north) ** 2) + radius,
    );
    this.radius = Math.max(...reach) + CRAG_REACH + CRAG_MOST / CRAG_SLOPE + 1;
  }

  /** What the cave is like at a spot, or undefined if it changes nothing there. */
  near(east: number, north: number): Hollow | undefined {
    const [dx, dy] = [east - this.at[0], north - this.at[1]];
    if (dx * dx + dy * dy > this.radius * this.radius) return undefined;
    const wobble = stray(this.#noise, this.#rough, east, north);
    let [roofed, open] = [Infinity, Infinity];
    // Each part counts the more the closer it is, so floors run into each other smoothly.
    let [floor, floors, tall, dark, covers] = [0, 0, 0, 0, 0];
    for (const part of this.#parts) {
      const { away, along } = nearOutline(part.outline, east, north, wobble);
      if (part.isOpen) open = Math.min(open, away);
      else roofed = Math.min(roofed, away);
      const near = 1 / (Math.max(0, away) + 0.25);
      const weight = near * near * near;
      const own = valueAlong(part.floor, along);
      floor += own * weight;
      floors += weight;
      if (part.isOpen) continue;
      tall += (own + part.height) * weight;
      dark += part.dark * weight;
      covers += weight;
    }
    return {
      roofed,
      open,
      floor: this.#level + floor / floors,
      // A cave has at least one room, so something covers.
      tall: this.#level + tall / covers,
      dark: (dark / covers) * smoothstep(0, DAYLIGHT, open),
      rugged: (this.#noise(east / 3.7, north / 3.7) + 0.6) * CRAG_ROUGH,
    };
  }
}

/** The height of the crag's top, where the land would be `land` metres high. */
export function overCave({ roofed, tall, rugged }: Hollow, land: number): number {
  const full = Math.max(LEAST_CRAG, tall + ROOF_THICKNESS - land) + rugged;
  const past = Math.max(0, roofed - CRAG_REACH);
  return land + Math.max(0, Math.min(CRAG_MOST, full) - past * CRAG_SLOPE);
}

/** The height of the ground: the floor of the cave, its walls, and the crag around it. */
export function inCave(hollow: Hollow, land: number): number {
  const { roofed, open, floor } = hollow;
  const top = overCave(hollow, land);
  if (roofed >= WALL[1] && open >= BANK[1]) return top;
  const wall = Math.min(smoothstep(...WALL, roofed), smoothstep(...BANK, open));
  // A cutting only cuts: where the land falls away before it, the land stays.
  const bottom = roofed > 0 ? Math.min(floor, top) : floor;
  return bottom + (top - bottom) * wall;
}

/** The same with its roof on, as it looks from outside. */
export function onCave(hollow: Hollow, land: number): number {
  return hollow.roofed < WALL[1] && hollow.open >= 0
    ? overCave(hollow, land)
    : inCave(hollow, land);
}

/** Whether rock stands in the way at a spot. */
export function isRock({ roofed, open }: Hollow): boolean {
  return roofed < RING && Math.min(roofed, open) > 0;
}

/** Whether a spot has the roof over it. */
export function isRoofed({ roofed, open }: Hollow): boolean {
  return roofed < WALL[0] && open >= 0;
}

/** The height of the ceiling over a spot: highest in the middle. */
export function ceilingOf({ roofed, floor, tall }: Hollow): number {
  const high = 1 - ARCH.low * (1 - smoothstep(0, ARCH.over, -roofed));
  return floor + (tall - floor) * high;
}
