/**
 * The draft: what the World room does to a layout's handwork before it is
 * saved. Every act takes the handwork and gives a new one, so that undoing is
 * only going back to the one before. Nothing here draws or saves.
 *
 * Something of the layout that is changed twice stays one entry, and none if
 * it is put back. What chance left beside a building cannot be moved as such:
 * it is removed there, and a new thing stands in the new place. The same goes
 * for what grew by chance: it is cut down, and planted anew.
 *
 * Depends on: core (handwork, layout), items.ts.
 */
import type { Handwork, Target } from '../../../core/handwork';
import { isSameTarget } from '../../../core/handwork';
import type { BuildingUse, FixtureKind } from '../../../core/townPlan';
import { degreesOf, rounded, type At, type Item, type OwnList, type Ref } from './items';

/** The radius cleared to take away one thing that grew by chance, in metres. */
const CUT = 0.5;
/** How many acts can be undone. */
const MOST_PAST = 500;
/** How small and large plants and clearings may be, as in the schema. */
const SCALES = [0.3, 3] as const;
const RADII = [0.5, 200] as const;

/** What can be changed about an item. Not everything has everything. */
export interface Change {
  readonly at?: At;
  readonly faces?: At;
  readonly variety?: number;
  /** Width and depth. Only for new buildings and fields. For a clearing, twice the radius. */
  readonly size?: At;
  readonly floors?: number;
  readonly scale?: number;
}

/** The handwork after an act, and what is picked then. */
export interface Edit {
  readonly work: Handwork;
  readonly ref?: Ref;
}

const clamp = (n: number, [least, most]: readonly [number, number]): number =>
  Math.min(most, Math.max(least, n));
const place = ([east, north]: At): At => [rounded(east), rounded(north)];
/** A way as a vector of length 1 with three digits. */
function direction([east, north]: At): At {
  const length = Math.hypot(east, north) || 1;
  const digits = (n: number): number => Math.round((n / length) * 1000) / 1000 + 0;
  return [digits(east), digits(north)];
}
const isNear = (a: At, b: At, within: number): boolean =>
  Math.abs(a[0] - b[0]) < within && Math.abs(a[1] - b[1]) < within;

/** An entry for one of the handwork's own lists, made from an item. */
function entryOf(work: Handwork, item: Item, taken: readonly string[]): Edit {
  const { kind, what, size, variety } = item;
  const [at, faces] = [place(item.at), direction(item.faces)];
  const added = (own: OwnList, next: Handwork): Edit => ({
    work: next,
    ref: { own, index: next[own].length - 1 },
  });
  if (kind === 'building') {
    const use = what as BuildingUse;
    const id = newId(use, [...taken, ...work.buildings.map((b) => b.id)]);
    const building = { id, use, at, faces, size, floors: item.floors ?? 1, variety };
    return added('buildings', { ...work, buildings: [...work.buildings, building] });
  }
  if (kind === 'thing') {
    const thing = { kind: what as FixtureKind, at, faces, variety };
    return added('things', { ...work, things: [...work.things, thing] });
  }
  if (kind === 'field') {
    const field = { at, faces, size, variety, ...(item.scorched && { scorched: item.scorched }) };
    return added('fields', { ...work, fields: [...work.fields, field] });
  }
  if (kind === 'plant') {
    const scale = rounded(clamp(item.scale ?? 1, SCALES));
    const plant = { species: what, at, turn: degreesOf(item.faces), size: scale, variety };
    return added('plants', { ...work, plants: [...work.plants, plant] });
  }
  if (kind === 'clearing') {
    const clearing = { at, radius: rounded(clamp(size[0] / 2, RADII)) };
    return added('cleared', { ...work, cleared: [...work.cleared, clearing] });
  }
  throw new Error('A whole camp cannot be put down anew.');
}

/** An ID that no building has yet. */
function newId(use: string, taken: readonly string[]): string {
  for (let n = 1; ; n++) if (!taken.includes(`${use}-by-hand-${n}`)) return `${use}-by-hand-${n}`;
}

/**
 * Puts something new down, on the map of the village. `taken` are the IDs of
 * the layout's own buildings.
 */
export function add(work: Handwork, item: Item, taken: readonly string[]): Edit {
  return entryOf(work, item, taken);
}

/** Whether an item can be put down a second time. */
export const canCopy = ({ kind }: Item): boolean => kind !== 'camp';

/** Moves, turns, or otherwise changes an item. */
export function change(work: Handwork, item: Item, by: Change): Edit {
  const { ref } = item;
  const next: Item = { ...item, ...by };
  if ('own' in ref) {
    // Made anew from what it is now, and put where it was in its list.
    const own = work[ref.own];
    const without = { ...work, [ref.own]: own.filter((_, i) => i !== ref.index) };
    const made = entryOf(without, next, []);
    const entry = made.work[ref.own].at(-1) as object;
    const id = item.id !== undefined ? { id: item.id } : {};
    const list = own.map((old, i) => (i === ref.index ? { ...entry, ...id } : old));
    return { work: { ...work, [ref.own]: list }, ref };
  }
  if ('grown' in ref || 'beside' in ref.target) return entryOf(remove(work, item).work, next, []);

  const { target } = ref;
  const [at, faces] = [place(next.at), direction(next.faces)];
  const { first } = item;
  const looksNew = first === undefined || next.variety !== first.variety;
  const isBack =
    first !== undefined &&
    !looksNew &&
    isNear(at, first.at, 0.006) &&
    isNear(faces, direction(first.faces), 0.002);
  const entry = { target, at, faces, ...(looksNew && { variety: next.variety }) };
  const index = work.moved.findIndex((m) => isSameTarget(m.target, target));
  const moved = isBack
    ? work.moved.filter((_, i) => i !== index)
    : index < 0
      ? [...work.moved, entry]
      : work.moved.map((old, i) => (i === index ? entry : old));
  return { work: { ...work, moved }, ref };
}

/** Takes an item away. */
export function remove(work: Handwork, item: Item): Edit {
  const { ref } = item;
  if ('own' in ref) {
    return { work: { ...work, [ref.own]: work[ref.own].filter((_, i) => i !== ref.index) } };
  }
  if ('grown' in ref) {
    return { work: { ...work, cleared: [...work.cleared, { at: place(ref.grown), radius: CUT }] } };
  }
  const { target } = ref;
  const belongs = (t: Target): boolean =>
    isSameTarget(t, target) || ('camp' in target && 'thing' in t && t.in === target.camp);
  // With a camp go the changes to its things, which would not be found any more.
  const moved = work.moved.filter((m) => !belongs(m.target));
  const removed = [...work.removed.filter((t) => !belongs(t)), target];
  return { work: { ...work, moved, removed } };
}

/** The handwork as it was at one moment, and what was picked. */
export interface Moment {
  readonly work: Handwork;
  readonly ref?: Ref | undefined;
}

/** Everything that was done since the room was opened. */
export interface History {
  readonly past: readonly Moment[];
  readonly now: Moment;
  readonly future: readonly Moment[];
  /** What the last act was part of, such as one key held down. */
  readonly gesture?: string | undefined;
}

/** A history in which nothing was done yet. */
export const begin = (work: Handwork): History => ({ past: [], now: { work }, future: [] });

/**
 * Notes an act. Acts of the same gesture one after the other are undone
 * together, as one.
 */
export function did(history: History, now: Moment, gesture?: string): History {
  if (now.work === history.now.work) return { ...history, now };
  const goesOn = gesture !== undefined && gesture === history.gesture;
  const past = goesOn ? history.past : [...history.past, history.now].slice(-MOST_PAST);
  return { past, now, future: [], gesture };
}

/** Goes back one act. The same history if there is none. */
export function undo({ past, now, future }: History): History {
  const before = past.at(-1);
  if (!before) return { past, now, future };
  return { past: past.slice(0, -1), now: before, future: [now, ...future] };
}

/** Does again what was undone last. The same history if there is nothing. */
export function redo({ past, now, future }: History): History {
  const [after, ...rest] = future;
  if (!after) return { past, now, future };
  return { past: [...past, now], now: after, future: rest };
}

/** How many changes a handwork holds. */
export function countOf(work: Handwork): number {
  const { moved, removed, buildings, fields, things, plants, cleared } = work;
  return [moved, removed, buildings, fields, things, plants, cleared].reduce(
    (sum, list) => sum + list.length,
    0,
  );
}
