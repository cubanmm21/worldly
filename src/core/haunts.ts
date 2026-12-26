/**
 * Haunts: where bands may be met by chance while the edge of the region holds
 * (region.ts). Elsewhere in the world a band may turn up anywhere. Here the
 * story has its people and places, so wolves keep to their wood and bandits to
 * their road, and while the region is quiet nothing turns up at all. See
 * docs/design/open-world.md, "The wild land".
 *
 * Depends on: schema.ts (Zod), conditions.ts, edge.ts (which regions hold), geometry.ts, ids.ts,
 * land.ts, outlines.ts; content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { edgesOf } from './edge';
import { isInside } from './geometry';
import { idSchema } from './ids';
import { landOf } from './land';
import { mapSpotSchema } from './outlines';
import { z } from './schema';
import type { GameState } from './state';

/** Schema for one haunt. */
export const hauntSchema = z
  .strictObject({
    id: idSchema.describe('Unique in the region.'),
    within: z
      .array(mapSpotSchema)
      .min(3)
      .max(40)
      .describe('Its corners, in order, as [east, north] of the first village.'),
    bands: z.array(idSchema).min(1).describe('The kinds of band met there, by ID.'),
    when: z.array(conditionSchema).min(1).optional().describe('Only while all of these hold.'),
  })
  .describe('A part of the region where bands may be met by chance.');
/** A part of the region where bands may be met by chance. */
export type Haunt = z.infer<typeof hauntSchema>;

/** Schema for when nothing at all turns up by chance in a region. */
export const quietSchema = z
  .array(conditionSchema)
  .min(1)
  .describe('While all of these hold, nothing and nobody turns up by chance in the region.');

/** What may turn up by chance: nothing, or people and bands. Of `bands`, any kind if undefined. */
export type Chances =
  | { readonly quiet: true }
  | { readonly quiet: false; readonly bands: readonly string[] | undefined };

/** What may turn up by chance at a spot now. */
export function chancesAt(
  state: GameState,
  content: GameContent,
  spot: { readonly x: number; readonly z: number },
): Chances {
  const regions = edgesOf(state, content);
  if (regions.length === 0) return { quiet: false, bands: undefined };
  const [x, y] = landOf(state).offMap(spot);
  const bands: string[] = [];
  for (const { ring, quiet, haunts } of regions) {
    if (!isInside({ x, y }, corners(ring))) continue;
    if (allHold(quiet, state, content)) return { quiet: true };
    for (const haunt of haunts) {
      if (isInside({ x, y }, corners(haunt.within)) && allHold(haunt.when, state, content)) {
        bands.push(...haunt.bands);
      }
    }
  }
  return { quiet: false, bands };
}

const corners = (ring: readonly (readonly [number, number])[]): { x: number; y: number }[] =>
  ring.map(([x, y]) => ({ x, y }));
