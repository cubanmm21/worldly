/**
 * Everything one could point at, as a list: every enemy in reach with the odds,
 * how to walk up to the others, friends to help, and the eight directions. With
 * it a fight can be played by keyboard alone, and with a screen reader.
 *
 * Each entry holds an action that core allows (or says why not); choosing it
 * does the same as a click in the world.
 *
 * Depends on: actions.ts, names.ts, pointer.ts, view.ts (types); core/fight.
 */
import {
  aimedAt,
  currentFighter,
  hinderOdds,
  jumpLength,
  mends,
  planBurst,
  planCharge,
  planMove,
  problemWith,
  reachOf,
  shoveOdds,
  steadyChance,
  strikeOdds,
  type Bout,
  type FightAction,
  type Fighter,
  type Reach,
  type Spot,
} from '../../core/fight';
import { DIRECTIONS, metresBetween, spotToward } from './actions';
import { inlineName, sentence, type Names } from './names';
import { caughtInWords, damageShown, metresShown, shoveLeads } from './pointer';
import type { Aim } from './view';

/** One thing to choose. */
export interface Choice {
  readonly id: string;
  /** Whom or where, e.g. "Bandit 2" or "North". */
  readonly title: string;
  /** What to expect, e.g. "62% to hit, 4 to 6 damage". */
  readonly detail: string;
  /** Undefined if it cannot be done; `detail` says why. */
  readonly action: FightAction | undefined;
  /** Whom it is about, to turn the view to them. */
  readonly fighterId: string | undefined;
}

/** Squares this near to a direction count as lying in it (a cosine). */
const IN_LINE = 0.85;

/** What can be chosen with an aim. */
export function choicesFor(bout: Bout, aim: Aim, names: Names): Choice[] {
  const who = currentFighter(bout.fight);
  const others = bout.fight.fighters
    .filter((f) => f.id !== who.id && (f.state === 'standing' || f.state === 'downed'))
    .sort((a, b) => metresBetween(who, a) - metresBetween(who, b));
  const enemies = others.filter((f) => f.side !== who.side);
  const friends = others.filter((f) => f.side === who.side);

  /** An entry about someone: the action if it is allowed, or why it is not. */
  const about = (f: Fighter, action: FightAction, detail: () => string): Choice => {
    const problem = problemWith(bout, action);
    return {
      id: f.id,
      title: names.get(f.id)?.title ?? f.name,
      detail: problem ?? detail(),
      action: problem === undefined ? action : undefined,
      fighterId: f.id,
    };
  };
  const struck = (f: Fighter, hand: 'main' | 'off'): string => {
    const odds = strikeOdds(bout, { attacker: who, target: f, hand });
    return `${String(odds.chance)}% to hit, ${damageShown(odds)}`;
  };

  switch (aim.kind) {
    case 'go': {
      const reach = reachOf(bout, who);
      return [
        ...enemies.map((f) => {
          const strike = about(f, { type: 'attack', targetId: f.id }, () => struck(f, 'main'));
          if (strike.action) return strike;
          const walk = who.action ? walkUpTo(bout, who, f, reach, names) : undefined;
          return walk ?? strike;
        }),
        ...DIRECTIONS.flatMap((way) => walkToward(bout, who, way, reach, names)),
      ];
    }
    case 'off-hand':
      return enemies.map((f) =>
        about(f, { type: 'attack', targetId: f.id, hand: 'off' }, () => struck(f, 'off')),
      );
    case 'shove':
      return enemies.map((f) =>
        about(f, { type: 'shove', targetId: f.id }, () => {
          const odds = shoveOdds(bout, who, f);
          return `${String(odds.chance)}% to shove. ${shoveLeads(odds, names).join(' ')}`;
        }),
      );
    case 'ability': {
      const { abilityId } = aim;
      const ability = bout.content.abilities[abilityId];
      if (!ability) return [];
      switch (aimedAt(ability)) {
        case 'friend':
          return [who, ...friends].map((f) =>
            about(
              f,
              { type: 'ability', abilityId, targetId: f.id },
              () =>
                `${String(f.health)} of ${String(f.maxHealth)} health. Gives back up to ${String(mends(who, ability))}.`,
            ),
          );
        case 'spot':
          return enemies.map((f) => {
            const to = { x: f.x, z: f.z };
            return about(f, { type: 'ability', abilityId, to }, () =>
              caughtInWords(planBurst(bout, who, ability, to).caught, names).join(' '),
            );
          });
        case 'enemy':
          return enemies.map((f) =>
            about(f, { type: 'ability', abilityId, targetId: f.id }, () => {
              if (ability.does === 'hinder') {
                return `${String(hinderOdds(bout, who, ability, f).chance)}% to work`;
              }
              const odds = strikeOdds(bout, { attacker: who, target: f, ability });
              return `${String(odds.chance)}% to hit, ${damageShown(odds)}`;
            }),
          );
        default:
      }
      return enemies.map((f) =>
        about(f, { type: 'ability', abilityId, to: { x: f.x, z: f.z } }, () => {
          const { odds, target } = planCharge(bout, who, f);
          if (!odds || !target) return 'Too far to reach them, but it brings you closer.';
          const first =
            target.id === f.id ? '' : `${sentence(inlineName(names, target.id))} is first: `;
          return `${first}${String(odds.chance)}% to hit, ${damageShown(odds)}`;
        }),
      );
    }
    case 'jump':
      return DIRECTIONS.flatMap((way): Choice[] => {
        for (const share of [0.98, 0.75, 0.5]) {
          const metres = jumpLength(who) * share;
          const action: FightAction = { type: 'jump', to: spotToward(who, way, metres) };
          if (problemWith(bout, action) === undefined) return [direction(way.name, metres, action)];
        }
        return [];
      });
    case 'give':
      return friends.map((f) =>
        about(
          f,
          { type: 'give', targetId: f.id },
          () => `${String(f.health)} of ${String(f.maxHealth)} health`,
        ),
      );
    case 'steady':
      return friends.map((f) => {
        const bandage = who.bandages > 0;
        return about(f, { type: 'steady', targetId: f.id, bandage }, () =>
          bandage
            ? 'With a bandage. It never fails.'
            : `${String(steadyChance(who))}% by skill alone`,
        );
      });
    case 'drag': {
      const lying = friends.find((f) => f.state === 'downed');
      if (!lying) return [];
      const near = about(lying, { type: 'drag', targetId: lying.id, to: who }, () => '');
      const ways = DIRECTIONS.flatMap((way): Choice[] => {
        for (const metres of [4, 3, 2, 1]) {
          const to = spotToward(who, way, metres);
          const action: FightAction = { type: 'drag', targetId: lying.id, to };
          if (problemWith(bout, action) === undefined) return [direction(way.name, metres, action)];
        }
        return [];
      });
      return ways.length > 0 ? ways : near.action ? [] : [near];
    }
  }
}

/** An entry about a direction. */
function direction(name: string, metres: number, action: FightAction, warning = ''): Choice {
  return {
    id: name,
    title: name,
    detail: `${metresShown(metres)}${warning}`,
    action,
    fighterId: undefined,
  };
}

/** Who gets to strike on a way, as a sentence to add. */
function warningOf(bout: Bout, who: Fighter, to: Spot, reach: Reach, names: Names) {
  const plan = planMove(bout, who, to, reach);
  const strikers = [...new Set(plan.openings.map((o) => o.by))];
  const warning = strikers
    .map((id) => ` ${sentence(inlineName(names, id))} gets to strike.`)
    .join('');
  return { plan, warning: warning && `.${warning}` };
}

/** Walking to the nearest square from which an enemy could be struck, or as near as it gets. */
function walkUpTo(
  bout: Bout,
  who: Fighter,
  target: Fighter,
  reach: Reach,
  names: Names,
): Choice | undefined {
  // The nearest squares come first.
  const spots = reach.spots.filter((s) => s.cost > 0);
  const there = spots.find(
    (from) =>
      strikeOdds(bout, { attacker: who, target, from }).problem === undefined &&
      planMove(bout, who, from, reach).problem === undefined,
  );
  const now = metresBetween(who, target);
  const nearest = [...spots].sort((a, b) => metresBetween(a, target) - metresBetween(b, target))[0];
  const spot =
    there ?? (nearest && metresBetween(nearest, target) < now - 0.5 ? nearest : undefined);
  if (!spot) return undefined;
  const { plan, warning } = warningOf(bout, who, spot, reach, names);
  if (plan.problem !== undefined) return undefined;
  return {
    id: target.id,
    title: names.get(target.id)?.title ?? target.name,
    detail: `Walk ${there ? 'up to' : 'toward'} them, ${metresShown(plan.cost)}${warning}`,
    action: { type: 'move', to: { x: spot.x, z: spot.z } },
    fighterId: target.id,
  };
}

/** Walking as far as possible in a direction. */
function walkToward(
  bout: Bout,
  who: Fighter,
  way: (typeof DIRECTIONS)[number],
  reach: Reach,
  names: Names,
): Choice[] {
  let far: Spot | undefined;
  let best = 0.9;
  for (const spot of reach.spots) {
    const metres = metresBetween(who, spot);
    const along = (spot.x - who.x) * way.x + (spot.z - who.z) * way.z;
    if (along <= best || along < metres * IN_LINE) continue;
    if (planMove(bout, who, spot, reach).problem !== undefined) continue;
    [far, best] = [spot, along];
  }
  if (!far) return [];
  const { plan, warning } = warningOf(bout, who, far, reach, names);
  const action: FightAction = { type: 'move', to: { x: far.x, z: far.z } };
  return [direction(way.name, plan.cost, action, warning)];
}
