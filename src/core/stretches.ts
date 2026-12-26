/**
 * Stretches: parts of the template world whose growth was chosen by hand
 * (`stretches` in src/content/data/region.json), such as a dry hill, a light
 * wood, or an old dark one. The kind of land around them decides how high the
 * ground lies; a stretch only says what grows there and how dim it is under
 * the trees. What each growth looks like is up to the stage
 * (src/ui/stage/nature/habitats.ts). See docs/design/open-world.md, "The wild land".
 *
 * Depends on: schema.ts (Zod), ids.ts, geometry.ts, noise.ts, outlines.ts,
 * layout.ts (the map of the region).
 */
import { distanceToEdge, isInside, type Point } from './geometry';
import { idSchema } from './ids';
import { offMap, type Frame } from './layout';
import { createNoise, smoothstep, type Noise } from './noise';
import { mapSpotSchema, stray } from './outlines';
import { z } from './schema';

/** What can grow on a stretch, besides what the kinds of land have by themselves. */
export const WILD_GROWTHS = [
  'pasture',
  'dry-hill',
  'light-wood',
  'high-wood',
  'old-wood',
  'dark-wood',
  'creek',
  'scorched',
] as const;
/** The growth of a stretch. */
export type WildGrowth = (typeof WILD_GROWTHS)[number];

/** Schema for one stretch. */
export const stretchSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID of the stretch.'),
    growth: z.enum(WILD_GROWTHS).describe('What grows on it.'),
    within: z
      .array(mapSpotSchema)
      .min(3)
      .max(60)
      .describe('Its outline: corners in order, as [east, north] of the first village.'),
    bank: z
      .number()
      .min(1)
      .max(120)
      .describe('Metres inside the outline over which it takes over from what lies around it.'),
    rough: z
      .number()
      .min(0)
      .max(12)
      .optional()
      .describe('How far its edge strays from the outline, in metres. 0 if left out.'),
    gloom: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        'How dim and misty it is under its trees, from 0, as outside, to 1. 0 if left out.',
      ),
  })
  .describe('A part of the land whose growth was chosen by hand. Later ones lie on earlier ones.');
/** A part of the land whose growth was chosen by hand. */
export type Stretch = z.infer<typeof stretchSchema>;

/** A growth and how much of a spot it has, from 0 to 1. */
export type Share = readonly [growth: WildGrowth, share: number];

/** What a spot outside every stretch has. The same list each time, so it costs nothing. */
const NONE: readonly Share[] = [];
/** Shares smaller than this are left out. */
const LEAST = 0.01;

/** A stretch made ready to be asked quickly. */
interface Ready {
  readonly stretch: Stretch;
  readonly corners: readonly Point[];
  readonly noise: Noise;
  readonly box: readonly [west: number, south: number, east: number, north: number];
}

/** Every stretch of a world. */
export class Stretches {
  readonly #frame: Frame;
  readonly #all: readonly Ready[];

  constructor(stretches: readonly Stretch[], frame: Frame) {
    this.#frame = frame;
    this.#all = stretches.map((stretch) => {
      const spare = stretch.rough ?? 0;
      const easts = stretch.within.map(([east]) => east);
      const norths = stretch.within.map(([, north]) => north);
      return {
        stretch,
        corners: stretch.within.map(([x, y]) => ({ x, y })),
        noise: createNoise(`stretch:${stretch.id}`),
        box: [
          Math.min(...easts) - spare,
          Math.min(...norths) - spare,
          Math.max(...easts) + spare,
          Math.max(...norths) + spare,
        ],
      };
    });
  }

  /**
   * What was chosen to grow at a spot. The shares add up to 1 at most; what is
   * left belongs to the kind of land.
   */
  at(x: number, z: number): readonly Share[] {
    let shares: Share[] | undefined;
    for (const { stretch, share } of this.#over(x, z)) {
      const under = (shares ?? []).map(([growth, own]): Share => [growth, own * (1 - share)]);
      shares = [...under.filter(([, own]) => own > LEAST), [stretch.growth, share]];
    }
    return shares ?? NONE;
  }

  /** How dim and misty a spot is, from 0 to 1. */
  gloomAt(x: number, z: number): number {
    let gloom = 0;
    for (const { stretch, share } of this.#over(x, z)) {
      gloom += ((stretch.gloom ?? 0) - gloom) * share;
    }
    return gloom;
  }

  *#over(x: number, z: number): Iterable<{ readonly stretch: Stretch; readonly share: number }> {
    if (this.#all.length === 0) return;
    const [east, north] = offMap(this.#frame, { x, z });
    for (const { stretch, corners, noise, box } of this.#all) {
      if (east < box[0] || north < box[1] || east > box[2] || north > box[3]) continue;
      const spot = { x: east, y: north };
      const away = distanceToEdge(spot, corners);
      const wobble = stray(noise, stretch.rough ?? 0, east / 3, north / 3);
      const inside = (isInside(spot, corners) ? away : -away) + wobble;
      const share = smoothstep(0, stretch.bank, inside);
      if (share > LEAST) yield { stretch, share };
    }
  }
}
