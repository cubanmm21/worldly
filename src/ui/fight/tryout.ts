/**
 * The rules side of trying out the controls of a fight on a flat map
 * (Tryout.svelte): what a click at a spot would do, and what the fight looks
 * like halfway through a list of events. For development only; the real game
 * has the 3D stage for both.
 *
 * Depends on: view.ts (types); core/fight.
 */
import {
  aimedAt,
  currentFighter,
  hinderOdds,
  mends,
  planBurst,
  planCharge,
  planMove,
  problemWith,
  shoveOdds,
  strikeOdds,
  type Bout,
  type Fight,
  type FightAction,
  type FightEvent,
  type Fighter,
  type Spot,
} from '../../core/fight';
import type { Aim, Preview } from './view';

/** How near to someone the pointer must be to mean them, in metres. */
const NEAR = 0.8;

/** What a click at a spot would do with an aim. */
export function previewAt(bout: Bout, aim: Aim, spot: Spot, at: Preview['at']): Preview {
  const who = currentFighter(bout.fight);
  const under = bout.fight.fighters.find(
    (f) =>
      f.id !== who.id &&
      (f.state === 'standing' || f.state === 'downed') &&
      (f.x - spot.x) ** 2 + (f.z - spot.z) ** 2 < NEAR ** 2,
  );
  const enemy = under?.side === who.side ? undefined : under;
  const show = (action: FightAction | undefined, more: Partial<Preview> = {}): Preview => {
    const problem = action ? problemWith(bout, action) : 'Point at someone.';
    return {
      at,
      action: problem === undefined ? action : undefined,
      problem,
      targetId: under?.id,
      odds: undefined,
      shove: undefined,
      cost: undefined,
      openings: [],
      ...more,
    };
  };
  const strike = (target: Fighter, hand: 'main' | 'off'): Preview =>
    show(
      { type: 'attack', targetId: target.id, hand },
      { odds: strikeOdds(bout, { attacker: who, target, hand }) },
    );
  const walk = (action: FightAction, factor: number): Preview => {
    const plan = planMove(bout, who, spot);
    const openings = [...new Set(plan.openings.map((o) => o.by))];
    return show(action, { cost: plan.way.length > 0 ? plan.cost * factor : undefined, openings });
  };
  switch (aim.kind) {
    case 'go':
      return enemy ? strike(enemy, 'main') : walk({ type: 'move', to: spot }, 1);
    case 'off-hand':
      return enemy ? strike(enemy, 'off') : show(undefined);
    case 'shove':
      return enemy
        ? show({ type: 'shove', targetId: enemy.id }, { shove: shoveOdds(bout, who, enemy) })
        : show(undefined);
    case 'jump':
      return show({ type: 'jump', to: spot });
    case 'ability': {
      const { abilityId } = aim;
      const ability = bout.content.abilities[abilityId];
      if (!ability) return show(undefined);
      switch (aimedAt(ability)) {
        case 'way': {
          const { odds, target } = planCharge(bout, who, spot);
          return show({ type: 'ability', abilityId, to: spot }, { odds, targetId: target?.id });
        }
        case 'spot': {
          const { caught } = planBurst(bout, who, ability, spot);
          return show({ type: 'ability', abilityId, to: spot }, { caught });
        }
        case 'friend': {
          const friend = under?.side === who.side ? under : who;
          return show(
            { type: 'ability', abilityId, targetId: friend.id },
            { mends: mends(who, ability), targetId: friend.id },
          );
        }
        default:
          if (!enemy) return show(undefined);
          return show(
            { type: 'ability', abilityId, targetId: enemy.id },
            ability.does === 'hinder'
              ? { hinder: hinderOdds(bout, who, ability, enemy) }
              : { odds: strikeOdds(bout, { attacker: who, target: enemy, ability }) },
          );
      }
    }
    case 'give':
      return show(under && { type: 'give', targetId: under.id });
    case 'steady':
      return show(under && { type: 'steady', targetId: under.id, bandage: who.bandages > 0 });
    case 'drag': {
      const down = bout.fight.fighters.find((f) => f.side === who.side && f.state === 'downed');
      return down ? walk({ type: 'drag', targetId: down.id, to: spot }, 2) : show(undefined);
    }
  }
}

/** A fight as it looks right after an event, for everything the controls show. */
export function after(fight: Fight, event: FightEvent): Fight {
  const next = structuredClone(fight);
  const change = (id: string, to: Partial<Fighter>): void => {
    const who = next.fighters.find((f) => f.id === id);
    if (who) Object.assign(who, to);
  };
  switch (event.type) {
    case 'round':
      next.round = event.round;
      break;
    case 'turn':
      next.turn = Math.max(0, next.order.indexOf(event.who));
      break;
    case 'moved':
    case 'pushed':
      change(event.who, { ...event.way.at(-1) });
      break;
    case 'fell':
      change(event.who, { ...event.at });
      break;
    case 'struck':
      change(event.target, { health: event.healthLeft });
      break;
    case 'hurt':
    case 'healed':
      change(event.who, { health: event.healthLeft });
      break;
    case 'rose':
      change(event.who, { health: event.healthLeft, state: 'standing' });
      break;
    case 'condition': {
      const { conditions = [] } = next.fighters.find((f) => f.id === event.who) ?? {};
      const others = conditions.filter((c) => c.id !== event.condition);
      const added = event.gained ? [{ id: event.condition, turns: 1 }] : [];
      change(event.who, { conditions: [...others, ...added] });
      break;
    }
    case 'downed':
      change(event.who, { state: 'downed', health: 0, conditions: [] });
      break;
    case 'bled':
      change(event.who, { bleedTurns: event.turnsLeft });
      break;
    case 'died':
      change(event.who, { state: 'dead' });
      break;
    case 'yielded':
      change(event.who, { state: 'yielded' });
      break;
    case 'escaped':
      change(event.who, { state: 'escaped' });
      break;
    default:
      break;
  }
  return next;
}
