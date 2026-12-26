/**
 * What the story counts, collects, and has the player read: counters (a bond
 * that grows, a clock with marks on the screen), evidence for the ledger of the
 * journal, and papers. How to write them is in docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, said.ts; content.ts and state.ts (types).
 */
import type { GameContent } from './content';
import { idSchema } from './ids';
import { deedSchema } from './said';
import { z } from './schema';
import type { GameState } from './state';

/** Schema for one counter. */
export const counterSchema = z
  .strictObject({
    id: idSchema.describe('Unique counter ID, e.g. "pace".'),
    name: z.string().min(1).max(40).describe('Its name. Shown only if its marks are.'),
    start: z.int().min(0).max(20).optional().describe('Where it begins. 0 if left out.'),
    most: z.int().min(1).max(20).describe('It never goes above this, nor below 0.'),
    shownIn: z
      .array(idSchema)
      .min(1)
      .optional()
      .describe('The chapters in which it is on the screen, one mark for each. Never if left out.'),
  })
  .describe('Something the story counts.');
/** Something the story counts. */
export type Counter = z.infer<typeof counterSchema>;

/** What a counter is at now. */
export function countOf(state: GameState, content: GameContent, counterId: string): number {
  const counter = Object.hasOwn(content.counters, counterId)
    ? content.counters[counterId]
    : undefined;
  const count = Object.hasOwn(state.counters, counterId) ? state.counters[counterId] : undefined;
  return Math.max(0, Math.min(counter?.most ?? 0, count ?? counter?.start ?? 0));
}

/** The counters whose marks are on the screen now. */
export function countersShown(
  state: GameState,
  content: GameContent,
): { readonly id: string; readonly name: string; readonly count: number; readonly most: number }[] {
  return Object.values(content.counters)
    .filter((c) => state.chapter !== null && c.shownIn?.includes(state.chapter))
    .map(({ id, name, most }) => ({ id, name, most, count: countOf(state, content, id) }));
}

const words = (max: number) => z.string().min(1).max(max);

/** Schema for one paper. */
export const paperSchema = z
  .strictObject({
    id: idSchema.describe('Unique paper ID, e.g. "the-tally".'),
    title: words(80).describe('What it is called in the journal.'),
    hand: z
      .enum(['official', 'handwritten'])
      .describe('Set in the type of the Crown, or written by hand.'),
    heading: words(120).optional().describe('The line at its top, if it has one.'),
    text: words(4000).optional().describe('What it says. A blank line begins a new paragraph.'),
    rows: z
      .array(z.array(z.string().max(120)).min(1).max(6))
      .min(1)
      .max(40)
      .optional()
      .describe('A table, as in a tally, before the text. The first row is its head.'),
    signed: words(160).optional().describe('What stands at the bottom right.'),
  })
  .refine((p) => p.text ?? p.rows, 'It needs "text" or "rows".')
  .describe('Something to read on paper.');
/** Something to read on paper. */
export type Paper = z.infer<typeof paperSchema>;

/** Schema for one piece of evidence. */
export const evidenceSchema = z
  .strictObject({
    id: idSchema.describe('Unique evidence ID, e.g. "the-raid-map".'),
    name: words(60).describe('What it is.'),
    proves: words(300).describe('What it proves, in the words of whoever keeps the ledger.'),
    from: words(120).describe('Who gave it, or where it lay.'),
    paperId: idSchema.optional().describe('The paper it is, if it can be read.'),
  })
  .describe('Something carried that proves something. It is in the ledger of the journal.');
/** Something carried that proves something. */
export type Evidence = z.infer<typeof evidenceSchema>;

/** Schema for the evidence and papers that were found, with who found them. */
export const keptSchema = z.record(idSchema, deedSchema);

/** Everything in the ledger, in the order it was found. */
export function ledgerOf(state: GameState, content: GameContent): Evidence[] {
  return Object.keys(state.evidence).flatMap((id) => content.evidence[id] ?? []);
}

/** Every paper that was read, in the order it was. */
export function papersOf(state: GameState, content: GameContent): Paper[] {
  return Object.keys(state.papers).flatMap((id) => content.papers[id] ?? []);
}
