/**
 * The region: the part of the template world that the story plays in
 * (src/content/data/region.json). It holds the edge, beyond which the hero
 * cannot go for now, and the ways drawn by hand between places that the world
 * has no road to, what grows on parts of the land (stretches.ts), and where
 * bands may be met by chance (haunts.ts), and grounds that are closed for a while.
 * The rules of the edge and of closed grounds are in edge.ts,
 * and the ways are laid by land.ts. See docs/design/open-world.md, "The region".
 *
 * Depends on: schema.ts (Zod), conditions.ts, haunts.ts, ids.ts, outlines.ts, roadPaths.ts (kinds),
 * stretches.ts.
 */
import { conditionSchema } from './conditions';
import { hauntSchema, quietSchema } from './haunts';
import { idSchema } from './ids';
import { mapSpotSchema } from './outlines';
import { WAY_KINDS } from './roadPaths';
import { z } from './schema';
import { stretchSchema } from './stretches';

/** Schema for a way drawn by hand. */
export const waySchema = z
  .strictObject({
    id: idSchema.describe('Unique ID of the way.'),
    kind: z
      .enum(WAY_KINDS)
      .describe('How worn it is: a "road" is widest, a "path" only a trodden line.'),
    line: z
      .array(mapSpotSchema)
      .min(2)
      .max(100)
      .describe('Points along it: [east, north] of the first village. Its corners are rounded.'),
  })
  .describe('A way drawn by hand. It has no bridges: where it meets water, it fords it.');

/** Schema for grounds that nobody sets foot on for a while. */
const closedSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, also among regions.'),
    ring: z
      .array(mapSpotSchema)
      .min(3)
      .max(60)
      .describe('Its corners, in order around it, as [east, north] of the first village.'),
    when: z.array(conditionSchema).min(1).describe('Only while all of these hold.'),
    by: idSchema
      .optional()
      .describe('Who says the lines, by the ID of a resident who is there. The hero if left out.'),
    lines: z
      .array(z.string().min(1).max(90))
      .min(1)
      .describe('What is said when the hero turns back: about ten words each.'),
  })
  .describe('Grounds that the story keeps the hero out of for a while.');

/** Schema for a region. */
export const regionSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, such as the part of the story it belongs to.'),
    ring: z
      .array(mapSpotSchema)
      .min(3)
      .max(200)
      .describe(
        'The edge: its corners, in order around the region, as [east, north] of the first village.',
      ),
    liftedBy: idSchema.describe('The flag that takes the edge away for good.'),
    lines: z
      .array(z.string().min(1).max(90))
      .min(1)
      .describe('What the hero may say on turning back at the edge: about ten words each.'),
    closed: z
      .array(closedSchema)
      .max(20)
      .default([])
      .describe('Grounds within the region that the hero turns back from.'),
    ways: z.array(waySchema).max(40),
    stretches: z
      .array(stretchSchema)
      .max(60)
      .describe('Parts of the land whose growth was chosen by hand, one over another.'),
    haunts: z.array(hauntSchema).max(20).describe('Where bands may be met by chance, and which.'),
    quiet: quietSchema,
  })
  .describe('A part of the template world made by hand, and how far the hero can go in it.');
/** A part of the template world made by hand. */
export type Region = z.infer<typeof regionSchema>;
/** Grounds that the story keeps the hero out of for a while. */
export type ClosedGround = z.infer<typeof closedSchema>;
