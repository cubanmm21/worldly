/**
 * The words beside the pointer: what a click would do, how likely it is, and
 * why; and where to put them, so that they stay on the screen and never lie
 * over whoever is pointed at.
 *
 * Depends on: view.ts (types), names.ts, tell.ts (counting); core/fight.
 */
import {
  currentFighter,
  steadyChance,
  type Bout,
  type Caught,
  type Odds,
  type Reason,
  type ShoveOdds,
} from '../../core/fight';
import { inlineName, sentence, type Names } from './names';
import { count } from './tell';
import type { Preview } from './view';

/** What stands beside the pointer. */
export interface Pointed {
  /** What it is about: whoever is pointed at, or what a click does. */
  readonly title: string | undefined;
  /** The chance, in percent, and of what. */
  readonly chance: { readonly percent: number; readonly of: string } | undefined;
  /** e.g. "4 to 6 damage". */
  readonly damage: string | undefined;
  readonly reasons: readonly Reason[];
  /** What it leads to, as sentences. */
  readonly leads: readonly string[];
  /** Metres of movement, e.g. "3.5 m". */
  readonly metres: string | undefined;
  /** What to beware of, as sentences. */
  readonly warnings: readonly string[];
  readonly problem: string | undefined;
}

/** A number of metres, e.g. "3.5 m". Never rounded down, so that it is never too good to be true. */
export function metresShown(metres: number): string {
  const tenths = Math.ceil(metres * 10 - 1e-6) / 10;
  return `${String(tenths)} m`;
}

/** The damage of an ordinary hit, e.g. "4 to 6 damage". */
export function damageShown({ least, most }: Pick<Odds, 'least' | 'most'>): string {
  return `${least === most ? String(least) : `${String(least)} to ${String(most)}`} damage`;
}

/** The most telling reasons first. */
function sorted(reasons: readonly Reason[]): Reason[] {
  return [...reasons].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

/** Where a shove leads, as sentences: what they run into, fall off, or land in. */
export function shoveLeads(shove: ShoveOdds, names: Names): string[] {
  const { result } = shove;
  if (!result) return [];
  const leads: string[] = [];
  const { collision, fall, splash } = result;
  if (fall) {
    const harm = result.fallDamage > 0 && !splash ? `: ${String(result.fallDamage)} damage` : '';
    leads.push(`Off a ledge, ${count(Math.max(1, Math.round(fall.height)), 'metre')} down${harm}.`);
  }
  if (splash) leads.push('Into deep water.');
  if (collision) {
    const { into } = collision;
    const what =
      into.kind === 'thing'
        ? into.name
        : into.kind === 'fighter'
          ? inlineName(names, into.id)
          : 'the slope';
    leads.push(
      into.kind === 'fighter'
        ? `Into ${what}: ${String(result.collisionDamage)} damage to both.`
        : `Into ${what}: ${String(result.collisionDamage)} damage.`,
    );
  }
  if (leads.length === 0) leads.push(`${metresShown(shove.metres)} back.`);
  return leads;
}

/** Whom something that falls on a spot would catch, as sentences: the enemies first. */
export function caughtInWords(caught: readonly Caught[], names: Names): string[] {
  return [...caught]
    .sort((a, b) => Number(a.fighter.side === 'party') - Number(b.fighter.side === 'party'))
    .map(({ fighter, odds }) => {
      const who = sentence(inlineName(names, fighter.id));
      const friend = fighter.side === 'party' ? ', on your side' : '';
      return `${who}${friend}: ${String(odds.chance)}%.`;
    });
}

/** The words for what is pointed at, or undefined if there is nothing to say. */
export function pointedAt(preview: Preview, bout: Bout, names: Names): Pointed | undefined {
  const words = wordsFor(preview, bout, names);
  const { title, chance, leads, metres, warnings, problem } = words;
  const says = title ?? chance ?? metres ?? problem;
  return says === undefined && leads.length + warnings.length === 0 ? undefined : words;
}

function wordsFor(preview: Preview, bout: Bout, names: Names): Pointed {
  const { action, odds, shove, hinder, caught, mends, problem, targetId, cost } = preview;
  const title = targetId === undefined ? undefined : names.get(targetId)?.title;
  const shown = {
    title,
    chance: undefined,
    damage: undefined,
    reasons: [],
    leads: [],
    metres: cost === undefined || cost < 0.05 ? undefined : metresShown(cost),
    // Two who are only called "Bandit" would give the same sentence twice.
    warnings: [...new Set(preview.openings)].map(
      (who) => `${sentence(spokenOf(who, bout, names))} gets to strike.`,
    ),
    problem,
  } satisfies Pointed;
  // Nobody strikes at someone who stays where they are.
  if (problem !== undefined) return { ...shown, warnings: [] };
  if (odds) {
    return {
      ...shown,
      chance: { percent: odds.chance, of: 'to hit' },
      damage: damageShown(odds),
      reasons: sorted(odds.reasons),
    };
  }
  if (shove) {
    return {
      ...shown,
      chance: { percent: shove.chance, of: 'to shove' },
      reasons: sorted(shove.reasons),
      leads: shoveLeads(shove, names),
    };
  }
  if (hinder?.chance === 100) return { ...shown, leads: ['Always works.'] };
  if (hinder) {
    return {
      ...shown,
      chance: { percent: hinder.chance, of: 'to work' },
      reasons: sorted(hinder.reasons),
    };
  }
  if (caught) return { ...shown, title: undefined, leads: caughtInWords(caught, names) };
  if (mends !== undefined)
    return { ...shown, leads: [`Gives back up to ${String(mends)} health.`] };
  switch (action?.type) {
    case 'steady':
      return action.bandage
        ? { ...shown, leads: ['With a bandage. It never fails.'] }
        : {
            ...shown,
            chance: {
              percent: steadyChance(currentFighter(bout.fight)),
              of: 'to stop the bleeding',
            },
          };
    case 'give':
      return { ...shown, leads: ['Give them a draught.'] };
    case 'drag':
      return { ...shown, leads: ['Drag them here.'] };
    case 'jump':
      return { ...shown, leads: ['Jump here.'] };
    case 'ability':
      return { ...shown, leads: ['Charge this way. Nobody is on it.'] };
    default:
      return shown;
  }
}

/** Someone's name in a sentence, found by their id or by what they are called. */
function spokenOf(who: string, { fight }: Bout, names: Names): string {
  if (names.has(who)) return inlineName(names, who);
  const called = fight.fighters.filter((f) => f.name === who || names.get(f.id)?.title === who);
  const [only] = called;
  return only && called.length === 1 ? inlineName(names, only.id) : who;
}

/** A width and a height, in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** How far the words keep from the pointer, so that whoever is under it stays in view. */
const CLEAR = { side: 44, above: 96, below: 40 } as const;
/** How far they keep from the edge of the screen. */
const MARGIN = 8;

/**
 * Where to put a box beside the pointer: to the right if there is room, else to
 * the left, else above, else below. Always within the screen.
 */
export function placeBeside(
  at: { readonly x: number; readonly y: number },
  box: Size,
  screen: Size,
): { x: number; y: number } {
  const within = (value: number, room: number): number =>
    Math.max(MARGIN, Math.min(room - MARGIN, value));
  const x = within(at.x - box.width / 2, screen.width - box.width);
  const y = within(at.y - box.height / 2, screen.height - box.height);
  const right = at.x + CLEAR.side;
  if (right + box.width + MARGIN <= screen.width) return { x: Math.max(MARGIN, right), y };
  const left = at.x - CLEAR.side - box.width;
  if (left >= MARGIN) return { x: Math.min(left, screen.width - box.width - MARGIN), y };
  const above = at.y - CLEAR.above - box.height;
  if (above >= MARGIN) return { x, y: above };
  return { x, y: within(at.y + CLEAR.below, screen.height - box.height) };
}
