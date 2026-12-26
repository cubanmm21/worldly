/**
 * Looks: people as they are seen, by ID: face, build, clothes, gear, and how
 * they stand. Named people of the story and the plain soldiers of the camps
 * are looks in src/content/data/looks.json. A resident, a post, or a cutscene
 * names one, so that somebody looks the same wherever they are met.
 *
 * Depends on: schema.ts (Zod), appearance.ts, ids.ts.
 */
import { appearanceSchema, emptyOutfit, OUTFIT_SLOTS, wornSchema, type Outfit } from './appearance';
import { idSchema } from './ids';
import { z } from './schema';

/** Ways of standing about: how somebody carries themselves when nothing is asked of them. */
export const MANNERS = ['ease', 'attention', 'hilt', 'behind', 'folded'] as const;
/** A way of standing about. */
export type Manner = (typeof MANNERS)[number];

/** Schema for how somebody stands about. */
export const mannerSchema = z
  .enum(MANNERS)
  .describe(
    'How they stand: at "ease", at "attention", with a hand on the "hilt", with the hands "behind" them, or with "folded" arms.',
  );

/** Schema for one look. */
export const lookSchema = z
  .strictObject({
    id: idSchema.describe('Unique look ID.'),
    note: z.string().min(1).max(200).describe('Who this is, for whoever edits the file.'),
    appearance: appearanceSchema,
    outfit: z
      .partialRecord(z.enum(OUTFIT_SLOTS), wornSchema)
      .describe('What they wear and hold. Slots left out are empty.'),
    manner: mannerSchema.optional().describe('How they stand about. At ease if left out.'),
  })
  .describe('How one person, or one kind of soldier, looks.');
/** How one person, or one kind of soldier, looks. */
export type PersonLook = z.infer<typeof lookSchema>;

/** Everything a look wears and holds, with nothing in the slots it leaves out. */
export const outfitOf = ({ outfit }: Pick<PersonLook, 'outfit'>): Outfit => ({
  ...emptyOutfit(),
  ...outfit,
});
