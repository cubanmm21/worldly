/**
 * Dressings: things that stand at a site only while the story says so. Fires
 * that burn high until a fight and low after it, a roof that has come down,
 * graves. Each names a site, its conditions, and its things, in
 * src/content/data/dressings.json. The stage raises and removes them.
 *
 * The land never changes with the story, so nothing in a dressing blocks the
 * way: what does (the poles of a shelter, the stones of a hearth) belongs to
 * the site itself, and the dressing brings what is on it.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, layout.ts, townPlan.ts;
 * content.ts, land.ts, and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import type { Land } from './land';
import { placeThings, thingSchema } from './layout';
import { z } from './schema';
import type { GameState } from './state';
import { finished, SOLID_SIZES, type TownPlan } from './townPlan';

/** Schema for one dressing. */
export const dressingSchema = z
  .strictObject({
    id: idSchema.describe('Unique dressing ID, e.g. "hollow-graves".'),
    site: idSchema.describe('The site it belongs to.'),
    when: z.array(conditionSchema).min(1).describe('It is there while all of these hold.'),
    things: z
      .array(thingSchema)
      .min(1)
      .max(60)
      .refine(
        (things) => things.every((t) => !Object.hasOwn(SOLID_SIZES, t.kind)),
        'Nothing that blocks the way can be in a dressing. Put that part of it in the site.',
      )
      .describe('Things, measured on the map of the region as those of sites are.'),
  })
  .describe('Things that stand at a site only while the story says so.');
/** Things that stand at a site only while the story says so. */
export type Dressing = z.infer<typeof dressingSchema>;

/** The IDs of the dressings that are there now. */
export function dressingsNow(state: GameState, content: GameContent): string[] {
  return Object.values(content.dressings)
    .filter((d) => allHold(d.when, state, content))
    .map((d) => d.id);
}

/** What a dressing puts in its site, as a plan of its own. Undefined in a world without that site. */
export function dressingPlan(land: Land, dressing: Dressing): TownPlan | undefined {
  const placed = land.sites.all.find((s) => s.site.id === dressing.site);
  if (!placed) return undefined;
  return finished({
    ...placed.plan,
    ...{ streets: [], buildings: [], fields: [], spots: [], camps: [], plants: [], cleared: [] },
    fixtures: placeThings(dressing.id, land.home, dressing.things),
  });
}
