/**
 * Keeps unsaved work in the browser, so that a closed page or a crash loses
 * nothing. What is kept is checked before it is used, like any saved file.
 *
 * Depends on: core/handwork.ts.
 */
import { handworkSchema, type Handwork } from '../../../core/handwork';
import { z } from '../../../core/schema';

/** What is kept: the draft, and the saved handwork that it was begun from. */
const keptSchema = z.strictObject({ from: handworkSchema, work: handworkSchema });
/** Unsaved work found in the browser. */
export interface Kept {
  readonly work: Handwork;
  /** Whether the saved file has changed since, for example by someone else's work. */
  readonly isBehind: boolean;
}

/** The part of the browser's storage that is used. */
export type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const keyOf = (id: string): string => `worldly-editor:handwork:${id}`;

/** Whether two handworks hold the same. */
export const isSameWork = (a: Handwork, b: Handwork): boolean =>
  a === b || JSON.stringify(handworkSchema.parse(a)) === JSON.stringify(handworkSchema.parse(b));

/** Keeps a draft, or forgets it once it is the same as what is saved. False if the browser refuses. */
export function keep(shelf: Shelf, saved: Handwork, work: Handwork): boolean {
  try {
    if (isSameWork(saved, work)) shelf.removeItem(keyOf(saved.id));
    else shelf.setItem(keyOf(saved.id), JSON.stringify({ from: saved, work }));
    return true;
  } catch {
    return false;
  }
}

/** The unsaved work kept for a layout, if there is any that can be used. */
export function findKept(shelf: Shelf, saved: Handwork): Kept | undefined {
  try {
    const text = shelf.getItem(keyOf(saved.id));
    if (text === null) return undefined;
    const kept = keptSchema.safeParse(JSON.parse(text));
    if (!kept.success || kept.data.work.id !== saved.id) return undefined;
    const { from, work } = kept.data;
    if (isSameWork(saved, work)) return undefined;
    return { work, isBehind: !isSameWork(from, saved) };
  } catch {
    return undefined;
  }
}
