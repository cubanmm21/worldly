/**
 * Tricks: abilities that are not a blow. Hindering puts a condition on an enemy,
 * or on everyone around a spot, by a skill against Grace; mending gives health
 * back. The player's screen, the dice, and the minds of enemies all ask the same
 * functions, so what is shown is what happens.
 *
 * Depends on: abilities.ts, conditions.ts, field.ts, fight.ts, odds.ts, turns.ts,
 * and wounds.ts of this folder.
 */
import type { Ability } from './abilities';
import { UNTIL_TURNS_END } from './conditions';
import { apart, viewBetween, type Spot } from './field';
import { has, type Bout, type Fighter, type Fray } from './fight';
import { LEAST, sees, SUREST, type Reason } from './odds';
import { face } from './turns';
import { gain, heal } from './wounds';

/** How near someone must be to be helped, shoved, or dragged, in metres. */
export const ARM_REACH = 1.6;
/** What each point of skill above the Grace of the target adds, in percent. */
const PER_POINT = 4;
/** How high above the ground something thrown at a spot must be seen, in metres. */
const THROWN_AT = 0.6;

/** What to expect of hindering someone. */
export interface HinderOdds {
  /** Why it cannot be done, as a sentence; undefined if it can. */
  readonly problem: string | undefined;
  readonly chance: number;
  readonly base: number;
  readonly reasons: readonly Reason[];
}

/** The chance that hindering works on someone, wherever they are. */
function chanceOn({ fight }: Bout, who: Fighter, ability: Ability, target: Fighter): HinderOdds {
  const { test } = ability;
  if (!test) return { problem: undefined, chance: 100, base: 100, reasons: [] };
  const reasons: Reason[] = [
    { id: 'skill', text: 'Your skill', amount: who.bonuses[test.skill] * PER_POINT },
    {
      id: 'defence',
      text: 'Quickness of the target',
      amount: -target.attributes.grace * PER_POINT,
    },
  ];
  if (fight.dark && test.dark) {
    reasons.push({ id: 'dark', text: 'Bright in the dark', amount: test.dark });
  }
  const raw = reasons.reduce((sum, r) => sum + r.amount, test.base);
  return {
    problem: undefined,
    chance: Math.max(LEAST, Math.min(SUREST, raw)),
    base: test.base,
    reasons: reasons.filter((r) => r.amount !== 0),
  };
}

/** The odds of hindering one enemy. `from` weighs it up as if one stood there. */
export function hinderOdds(
  bout: Bout,
  who: Fighter,
  ability: Ability,
  target: Fighter,
  from: Spot = who,
): HinderOdds {
  const cannot = (problem: string): HinderOdds => ({ problem, chance: 0, base: 0, reasons: [] });
  if (target.state !== 'standing') return cannot('They are down already.');
  if (apart(from, target) > ability.metres + target.radius) return cannot('Too far away.');
  if (!sees(bout, from === who ? who : { ...who, x: from.x, z: from.z }, target)) {
    return cannot('You cannot see them.');
  }
  if (ability.gives && has(target, ability.gives.condition)) return cannot('That is done already.');
  return chanceOn(bout, who, ability, target);
}

/** Someone who would be caught by what falls on a spot, and how likely. */
export interface Caught {
  readonly fighter: Fighter;
  readonly odds: HinderOdds;
}

/** Whom something thrown at a spot would catch, friends too, or why it cannot be. */
export function planBurst(
  bout: Bout,
  who: Fighter,
  ability: Ability,
  spot: Spot,
): { readonly problem: string | undefined; readonly caught: readonly Caught[] } {
  const { radius = 0 } = ability;
  const cannot = (problem: string) => ({ problem, caught: [] });
  if (!bout.field.holds(spot.x, spot.z)) return cannot('That is outside the fight.');
  if (apart(who, spot) > ability.metres) return cannot('Too far away.');
  if (viewBetween(bout.field, who, who.height, spot, THROWN_AT).cover === 'full') {
    return cannot('Something is in the way.');
  }
  const caught = bout.fight.fighters
    .filter((f) => f.state === 'standing' && apart(f, spot) <= radius)
    .map((fighter) => ({ fighter, odds: chanceOn(bout, who, ability, fighter) }));
  return caught.some((c) => c.fighter.side !== who.side)
    ? { problem: undefined, caught }
    : cannot('No enemy is there.');
}

/** Hinders whoever is aimed at. Everyone gets a roll of their own. */
export function hinder(fray: Fray, who: Fighter, ability: Ability, at: Fighter | Spot): void {
  const { gives } = ability;
  if (!gives) return;
  const caught: readonly Caught[] =
    'id' in at
      ? [{ fighter: at, odds: hinderOdds(fray, who, ability, at) }]
      : planBurst(fray, who, ability, at).caught;
  face(who, at);
  for (const { fighter, odds } of caught) {
    if (fray.dice.int(1, 100) > odds.chance) {
      fray.events.push({ type: 'resisted', who: fighter.id, by: who.id, ability: ability.id });
      continue;
    }
    // One's own turn, which is about to end, does not count.
    const own = fighter.id === who.id && UNTIL_TURNS_END.some((c) => c === gives.condition);
    gain(fray, fighter, gives.condition, gives.turns + (own ? 1 : 0));
  }
}

/** The health an ability gives back at most. */
export function mends(who: Fighter, { heals }: Ability): number {
  return heals ? heals.health + Math.max(0, who.bonuses[heals.skill]) : 0;
}

/** Why someone cannot be mended, as a sentence, or undefined. */
export function problemWithMending(
  who: Fighter,
  ability: Ability,
  target: Fighter,
): string | undefined {
  if (target.side !== who.side) return 'That is no friend.';
  if (target.state !== 'standing') return 'They need steadying first.';
  if (target.id !== who.id && apart(who, target) > ability.metres) return 'Too far away.';
  if (ability.heals?.bandage && who.bandages < 1) return 'No bandages are left.';
  return target.health >= target.maxHealth ? 'Not hurt.' : undefined;
}

/** Gives health back to someone. */
export function mend(fray: Fray, who: Fighter, ability: Ability, target: Fighter): void {
  if (ability.heals?.bandage) who.bandages -= 1;
  face(who, target);
  heal(fray, target, who, mends(who, ability), ability.id);
}
