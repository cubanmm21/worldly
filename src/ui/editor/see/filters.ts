/**
 * What the list of the Assets room shows, and in which order one goes through it.
 *
 * Depends on: catalogue.ts, editor/marks.ts (types).
 */
import type { Verdict } from '../marks';
import { fits, KINDS, type Asset } from './catalogue';

/** What the list is narrowed down to. */
export interface Filters {
  search: string;
  /** A kind, "group:" and the name of a group, or "all". */
  kind: string;
  mark: 'all' | 'none' | Verdict;
}

/** Whether an asset is on the list. `verdict` is what was thought of it, if anything. */
export function isListed(asset: Asset, filters: Filters, verdict: Verdict | undefined): boolean {
  const { search, kind, mark } = filters;
  const isKind =
    kind === 'all' || kind === asset.kind || kind === `group:${KINDS[asset.kind].group}`;
  const isMarked = mark === 'all' || (verdict ?? 'none') === mark;
  return isKind && isMarked && fits(asset, search);
}

/**
 * The asset `by` places further on the list, going round at the ends. The one that
 * is shown need not be on the list any more, as when it was marked just now: then
 * the next is whatever follows its old place in the whole catalogue.
 */
export function further(
  all: readonly Asset[],
  listed: ReadonlySet<Asset>,
  from: Asset,
  by: 1 | -1,
): Asset | undefined {
  const start = all.indexOf(from);
  for (let i = 1; i <= all.length; i++) {
    const next = all[(start + by * i + all.length * 2) % all.length];
    if (next && listed.has(next)) return next;
  }
  return undefined;
}
