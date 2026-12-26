/**
 * Aiming: what a click would do, and what to expect of it. Everything comes
 * from the functions that the rules themselves use, so what the player sees is
 * what happens. Pure: the stage draws the result, the controls describe it.
 *
 * Depends on: core/fight, ui/fight/view.ts (types).
 */
import {
  currentFighter,
  planCharge,
  planMove,
  problemWith,
  shoveOdds,
  strikeOdds,
  type Bout,
  type FightAction,
  type Fighter,
  type MovePlan,
  type Reach,
  type Spot,
} from '../../../core/fight';
import type { Aim, Preview } from '../../fight/view';

/** What the pointer is on. */
export interface Pointed {
  readonly spot: Spot;
  readonly targetId: string | undefined;
  /** In pixels from the corner of the picture. */
  readonly at: { readonly x: number; readonly y: number };
}

/** What a click would do, and what to draw on the ground for it. */
export interface Aimed {
  readonly preview: Preview;
  /** Everything it takes, in order: walking up to someone comes before the blow. */
  readonly actions: readonly FightAction[];
  /** The way to walk, with the start first. Empty if nobody walks. */
  readonly way: readonly Spot[];
  /** Where someone would be sent, or land. */
  readonly sent: { readonly from: Spot; readonly to: Spot } | undefined;
}

const NOTHING: Omit<Preview, 'at' | 'targetId'> = {
  action: undefined,
  problem: undefined,
  odds: undefined,
  shove: undefined,
  cost: undefined,
  openings: [],
};
/** Clicks nearer than this to where someone stands do not make them walk, in metres. */
const HERE = 0.4;

/** Works out what a click would do. `reach` is where the one whose turn it is can get to. */
export function aimAt(bout: Bout, aim: Aim, { spot, targetId, at }: Pointed, reach: Reach): Aimed {
  const me = currentFighter(bout.fight);
  const target = bout.fight.fighters.find((f) => f.id === targetId);
  const done = (
    preview: Partial<Preview>,
    more: Partial<Pick<Aimed, 'actions' | 'way' | 'sent'>> = {},
  ): Aimed => ({
    preview: { ...NOTHING, at, targetId, ...preview },
    actions: preview.action && !preview.problem ? [preview.action] : [],
    way: [],
    sent: undefined,
    ...more,
  });
  /** An action that is done from here, or not at all. */
  const simply = (action: FightAction, preview: Partial<Preview> = {}): Aimed =>
    done({ ...preview, action, problem: problemWith(bout, action) });
  const names = (plan: MovePlan): string[] => [
    ...new Set(
      plan.openings.map((o) => bout.fight.fighters.find((f) => f.id === o.by)?.name ?? ''),
    ),
  ];

  /** Does something to someone, after walking up to them if that is what it takes. */
  const reachFor = (
    action: FightAction,
    look: (from: Spot) => Pick<Preview, 'odds' | 'shove'>,
  ): Aimed => {
    const here = look(me);
    const problem = problemWith(bout, action);
    const sentBy = (seen: Pick<Preview, 'shove'>): Aimed['sent'] =>
      seen.shove?.result && target
        ? { from: { x: target.x, z: target.z }, to: seen.shove.result.end }
        : undefined;
    if (problem === undefined) return done({ ...here, action }, { sent: sentBy(here) });
    const ready = action.type === 'attack' && action.hand === 'off' ? me.quick : me.action;
    const isOutOfReach = (here.odds ?? here.shove)?.problem !== undefined;
    if (!ready || !isOutOfReach) return done({ ...here, action, problem });
    for (const from of reach.spots) {
      const seen = look(from);
      if ((seen.odds ?? seen.shove)?.problem !== undefined) continue;
      const plan = planMove(bout, me, from, reach);
      if (plan.problem !== undefined) continue;
      const to = { x: from.x, z: from.z };
      return done(
        { ...seen, action, cost: plan.cost, openings: names(plan) },
        { actions: [{ type: 'move', to }, action], way: [me, ...plan.way], sent: sentBy(seen) },
      );
    }
    return done({ ...here, action, problem });
  };
  const strike = (victim: Fighter, hand: 'main' | 'off'): Aimed =>
    reachFor({ type: 'attack', targetId: victim.id, hand }, (from) => ({
      odds: strikeOdds(bout, { attacker: me, target: victim, hand, from }),
      shove: undefined,
    }));

  const enemy = target && target.side !== me.side ? target : undefined;
  const friend = target && target.side === me.side && target.id !== me.id ? target : undefined;
  switch (aim.kind) {
    case 'go': {
      if (enemy) return strike(enemy, 'main');
      if (Math.hypot(spot.x - me.x, spot.z - me.z) < HERE) return done({});
      const plan = planMove(bout, me, spot, reach);
      const { problem, cost } = plan;
      return done(
        { action: { type: 'move', to: spot }, problem, cost, openings: names(plan) },
        { way: plan.way.length > 0 ? [me, ...plan.way] : [] },
      );
    }
    case 'off-hand':
      return enemy ? strike(enemy, 'off') : done({ problem: 'Choose an enemy.' });
    case 'shove':
      if (!enemy) return done({ problem: 'Choose an enemy.' });
      return reachFor({ type: 'shove', targetId: enemy.id }, (from) => ({
        odds: undefined,
        shove: shoveOdds(bout, me, enemy, undefined, from),
      }));
    case 'jump':
      return {
        ...simply({ type: 'jump', to: spot }),
        sent: { from: { x: me.x, z: me.z }, to: spot },
      };
    case 'ability': {
      const ability = bout.content.abilities[aim.abilityId];
      if (ability?.does !== 'charge') {
        return simply({ type: 'ability', abilityId: aim.abilityId, ...(targetId && { targetId }) });
      }
      const to = enemy ? { x: enemy.x, z: enemy.z } : spot;
      const plan = planCharge(bout, me, to);
      return {
        ...simply({ type: 'ability', abilityId: aim.abilityId, to }, { odds: plan.odds }),
        sent: { from: { x: me.x, z: me.z }, to: plan.stop },
      };
    }
    case 'give':
    case 'steady': {
      if (!friend) return done({ problem: 'Choose a friend.' });
      return simply(
        aim.kind === 'give'
          ? { type: 'give', targetId: friend.id }
          : { type: 'steady', targetId: friend.id, bandage: me.bandages > 0 },
      );
    }
    case 'drag': {
      const fallen = bout.fight.fighters.find(
        (f) => f.side === me.side && f.state === 'downed' && Math.hypot(f.x - me.x, f.z - me.z) < 3,
      );
      if (!fallen) return done({ problem: 'Nobody lies near enough to drag.' });
      return simply({ type: 'drag', targetId: fallen.id, to: spot });
    }
  }
}
