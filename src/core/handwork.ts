/**
 * Handwork: what was changed by hand in a fixed layout or a site, kept apart
 * from the layout itself (src/content/data/handwork.json). The layout is the first
 * full version, which may be improved at any time; the handwork is a layer on
 * top, applied when the game data is loaded. So neither undoes the other.
 * It is written by the world editor; see docs/design/editor.md.
 *
 * The result of applying it is a layout like any other, so nothing that uses
 * layouts needs to know that there is such a thing.
 *
 * Depends on: schema.ts (Zod), ids.ts, layout.ts, townPlan.ts (kinds).
 */
import { idSchema } from './ids';
import {
  atSchema,
  clearedSchema,
  facesSchema,
  layoutSchema,
  nameAt,
  plantSchema,
  varietyOf,
  varietySchema,
  type Layout,
} from './layout';
import { z } from './schema';
import { FIXTURE_KINDS } from './townPlan';

/**
 * The seed of the template world: the one that the editor opens, and that
 * handcrafted land is made in, so that it is always the same place. Handwork
 * is measured from the middle of its settlement, so it holds in every other
 * world too. Chosen among some 7,000 for the land of the Prologue: plains
 * and hills, the sea on one side, and only the Realm's own settlements near.
 */
export const TEMPLATE_SEED = 'worldly-template-3838';

/** How far apart two places may be and still be the same one, in metres. */
const SAME = 0.06;

/** Schema for naming one thing of a layout. */
export const targetSchema = z
  .union([
    z.strictObject({ building: idSchema }),
    z.strictObject({ camp: idSchema }),
    z.strictObject({ field: atSchema.describe('Where the layout puts it.') }),
    z.strictObject({
      thing: z.enum(FIXTURE_KINDS),
      was: atSchema.describe('Where the layout puts it. One of a row counts as itself.'),
      in: idSchema.optional().describe('The camp it belongs to. It is measured there.'),
    }),
    z.strictObject({ beside: idSchema.describe('What chance left beside this building.') }),
  ])
  .describe('One thing of the layout below. What has no ID is known by its first place.');
/** Names one thing of a layout. */
export type Target = z.infer<typeof targetSchema>;

const { buildings, fields, things } = layoutSchema.shape;

/** Schema for what was changed by hand in one layout. */
export const handworkSchema = z
  .strictObject({
    id: idSchema.describe('The layout or site it belongs to.'),
    moved: z
      .array(
        z.strictObject({
          target: targetSchema,
          at: atSchema,
          faces: facesSchema,
          variety: varietySchema.optional(),
        }),
      )
      .describe('Things of the layout that stand elsewhere, or look another way, now.'),
    removed: z.array(targetSchema).describe('Things of the layout that are gone.'),
    buildings: z.array(buildings.element).describe('New buildings.'),
    fields: fields.describe('New fields.'),
    things: things.describe('New small things.'),
    plants: z.array(plantSchema).describe('New trees, bushes, and rocks.'),
    cleared: z.array(clearedSchema).describe('Where what grows by itself was cut down.'),
  })
  .describe('What was changed by hand in one layout.');
/** What was changed by hand in one layout. */
export type Handwork = z.infer<typeof handworkSchema>;

/** Nothing changed yet. */
export const noHandwork = (id: string): Handwork => ({
  id,
  moved: [],
  removed: [],
  buildings: [],
  fields: [],
  things: [],
  plants: [],
  cleared: [],
});

type Thing = Layout['things'][number];
type At = Thing['at'];

const isSame = (a: At, b: At): boolean => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 < SAME * SAME;

/** Whether two targets are the same thing. */
export function isSameTarget(a: Target, b: Target): boolean {
  if ('building' in a) return 'building' in b && a.building === b.building;
  if ('camp' in a) return 'camp' in b && a.camp === b.camp;
  if ('beside' in a) return 'beside' in b && a.beside === b.beside;
  if ('field' in a) return 'field' in b && isSame(a.field, b.field);
  return 'thing' in b && a.thing === b.thing && a.in === b.in && isSame(a.was, b.was);
}

/** What handwork can be applied to: a layout, or a site, which has no camps. */
export type Handmade = Pick<Layout, 'id' | 'buildings' | 'fields' | 'things' | 'plants' | 'cleared'> &
  Partial<Pick<Layout, 'camps' | 'checkpoint' | 'hidden'>>;

/**
 * A layout or site with its handwork applied. `lost` holds the targets that the layout
 * no longer has, because it was changed below: whoever changed it decides what
 * becomes of them.
 */
export function applyHandwork<T extends Handmade>(
  layout: T,
  work: Handwork,
): { readonly layout: T; readonly lost: readonly Target[] } {
  const found = new Set<Target>();
  const changes = [...work.moved.map((m) => m.target), ...work.removed];
  /** Changes one thing as the handwork says. Nothing if it was removed. */
  const change = <T extends { at: At; faces: At }>(target: Target, thing: T): T[] => {
    for (const t of changes) if (isSameTarget(t, target)) found.add(t);
    if (work.removed.some((t) => isSameTarget(t, target))) return [];
    const move = work.moved.find((m) => isSameTarget(m.target, target));
    if (!move) return [thing];
    const { at, faces, variety } = move;
    return [{ ...thing, at, faces, ...(variety !== undefined && { variety }) }];
  };
  /** The things of a list one by one, each with the look it has where the layout puts it. */
  const changeThings = (list: readonly Thing[], camp?: string): Thing[] =>
    list.flatMap(({ count = 1, step = [0, 0], ...one }) =>
      Array.from({ length: count }, (_, i): Thing => {
        const at: At = [one.at[0] + step[0] * i, one.at[1] + step[1] * i];
        const variety = one.variety ?? varietyOf(layout.id, nameAt(one.kind, at));
        return { ...one, at, variety };
      }).flatMap((t) =>
        change({ thing: t.kind, was: t.at, ...(camp !== undefined && { in: camp }) }, t),
      ),
    );
  const bared = work.removed.flatMap((t) => ('beside' in t ? [t] : []));
  const { camps, checkpoint, hidden } = layout;
  /** A camp that is always there, with its things as the handwork has them. */
  const changeCamp = <C extends { camp: { id: string; things: Thing[] } }>(part: C): C => ({
    ...part,
    camp: { ...part.camp, things: changeThings(part.camp.things, part.camp.id) },
  });
  const next: T = {
    ...layout,
    buildings: [
      ...layout.buildings.flatMap((b) => change({ building: b.id }, b)),
      ...work.buildings,
    ].map((b) => {
      const mine = bared.filter((t) => t.beside === b.id);
      for (const t of mine) found.add(t);
      return mine.length > 0 ? { ...b, bare: true } : b;
    }),
    fields: [
      ...layout.fields.flatMap((f) => {
        const variety = f.variety ?? varietyOf(layout.id, nameAt('field', f.at));
        return change({ field: f.at }, { ...f, variety });
      }),
      ...work.fields,
    ],
    things: [...changeThings(layout.things), ...work.things],
    ...(camps && {
      camps: camps.flatMap((c) =>
        change({ camp: c.id }, { ...c, things: changeThings(c.things, c.id) }),
      ),
    }),
    ...(checkpoint && { checkpoint: changeCamp(checkpoint) }),
    ...(hidden && { hidden: changeCamp(hidden) }),
    plants: [...(layout.plants ?? []), ...work.plants],
    cleared: [...(layout.cleared ?? []), ...work.cleared],
  };
  return { layout: next, lost: changes.filter((t) => !found.has(t)) };
}
