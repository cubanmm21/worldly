/**
 * Marks: what the owner thinks of each asset, kept in marks.json next to this
 * file, so that whoever works on the game next knows what needs another look.
 *
 * Depends on: core/schema.ts (Zod), marks.json.
 */
import { z } from '../../core/schema';
import marksFile from './marks.json';

/** What can be thought of an asset. One without a mark has not been looked at. */
export const VERDICTS = ['good', 'rework'] as const;
/** What can be thought of an asset. */
export type Verdict = (typeof VERDICTS)[number];

const markSchema = z.strictObject({
  asset: z
    .string()
    .regex(/^[a-z-]+\/[a-z0-9-]+$/)
    .describe('The kind and ID of the asset, such as "weapon/longsword".'),
  verdict: z.enum(VERDICTS),
  note: z.string().max(1000).describe('What should change, in the words of whoever looked.'),
  on: z.iso.date().describe('The day it was marked.'),
});
/** What was thought of one asset. */
export type Mark = z.infer<typeof markSchema>;

/** Schema for marks.json. */
export const marksFileSchema = z.strictObject({ marks: z.array(markSchema) });

/** The marks as they were when the page was opened. */
export const savedMarks: readonly Mark[] = marksFileSchema.parse(marksFile).marks;
