/**
 * Acting: everything a fighter can do on their turn, whether it is allowed now,
 * and doing it. `act` is the only way a fight goes on: it takes a state and an
 * action and returns the next state and what happened, without touching the old
 * one.
 *
 * To add an action: a line in `FightAction`, a case in `problemWith`, and a case
 * in `perform`. To add an ability of a kind that exists: only data, and an icon.
 *
 * Depends on: character.ts (tests), dice.ts; every other rule of this folder.
 */
import { chanceOfSuccess, rollTest } from '../character';
import { Dice } from '../dice';
import type { Ability } from './abilities';
import type { FightEvent, Manner } from './events';
import {
  apart,
  footing,
  isDeep,
  strideCost,
  toward,
  viewBetween,
  type Battlefield,
  type Spot,
} from './field';
import {
  currentFighter,
  fighterOf,
  gripOf,
  has,
  isAble,
  otherSide,
  standing,
  weaponOf,
  type Bout,
  type Fight,
  type FightContent,
  type Fighter,
  type Fray,
} from './fight';
import { BURNING, kindle, leadsThroughFire, over, problemWithUse, trampled, use } from './ground';
import { isFree, openingsOn, planMove, type Opening } from './moving';
import { foilOf, LEAST, strikeOdds, SUREST, type Odds, type Reason } from './odds';
import { fallDamage, predictPush, push, type PushResult } from './pushing';
import { checkEnding, endTurn, escape, face, finish, isAtEdge, type Step } from './turns';
import { ARM_REACH, hinder, hinderOdds, mend, planBurst, problemWithMending } from './tricks';
import {
  BLEEDING,
  DRAUGHT_HEALS,
  gain,
  harm,
  hasten,
  heal,
  lose,
  STEADY_DIFFICULTY,
  wound,
} from './wounds';

/** The chance to shove an equal, in percent. */
const SHOVE_CHANCE = 65;
/** What each point of Might above theirs adds. */
const SHOVE_PER_POINT = 7;
/** What the Fighter's training in it adds. */
const SHOVE_TRAINING = 15;
/** What being on guard takes off. */
const SHOVE_GUARDED = -10;
/** How far anyone can shove an equal, and the most without training, in metres. */
const SHOVE_METRES = { equal: 1.5, perPoint: 0.5, least: 1, most: 2 } as const;
/** A shove may go this far to either side of straight away (a cosine). */
const SHOVE_CONE = 0.5;
/** How far anyone can jump, in metres, and what each point of Might adds. */
const JUMP = { base: 3, perMight: 0.2, up: 1 } as const;
/** Nothing taller than this can be jumped over, in metres. */
const JUMP_OVER = 1.2;
/** A jump takes this much off a fall, in metres: they meant to land there. */
const JUMP_SAVES = 1;
/** Dragging someone costs this many times the distance. */
const DRAG_FACTOR = 2;
/** How far behind someone the one they drag lies, in metres. */
const DRAG_BEHIND = 0.8;
/** An ability that needs a steady stand needs this share of a turn's movement. */
const STILL_SHARE = 0.5;
/** Whoever charges stops this near to a body, in metres. */
const CONTACT = 0.1;

/** Everything a fighter can do. The one whose turn it is does it. */
export type FightAction =
  /** Walks somewhere, by the best way. */
  | { readonly type: 'move'; readonly to: Spot }
  /** Strikes or shoots. The off hand does it as a quick action. */
  | { readonly type: 'attack'; readonly targetId: string; readonly hand?: 'main' | 'off' }
  /** Shoves someone away, or toward a spot roughly behind them. */
  | { readonly type: 'shove'; readonly targetId: string; readonly toward?: Spot }
  /** Uses an ability of the class. `to` is where a charge goes, or where something falls. */
  | {
      readonly type: 'ability';
      readonly abilityId: string;
      readonly to?: Spot;
      readonly targetId?: string;
    }
  /** Moves as far again this turn, instead of doing anything else. */
  | { readonly type: 'run' }
  /** The same, to get out of the fight. */
  | { readonly type: 'flee' }
  | { readonly type: 'guard' }
  | { readonly type: 'jump'; readonly to: Spot }
  /** Takes something else in hand: the next grip, or a certain one. */
  | { readonly type: 'switch'; readonly grip: number }
  /** Drinks a draught. */
  | { readonly type: 'drink' }
  /** Gives a draught to a friend, who gets up if they were down. */
  | { readonly type: 'give'; readonly targetId: string }
  /** Stops a friend from bleeding, with a bandage or by skill alone. */
  | { readonly type: 'steady'; readonly targetId: string; readonly bandage: boolean }
  /** Drags a downed friend along. */
  | { readonly type: 'drag'; readonly targetId: string; readonly to: Spot }
  /** Does what can be done with a thing nearby: drags it to safety, or opens it. */
  | { readonly type: 'use'; readonly propId: string }
  /** Beats the drum, so that none of their side runs. Only drummers can. */
  | { readonly type: 'drum' }
  | { readonly type: 'yield' }
  | { readonly type: 'end' };

/** The class ability of a kind that a fighter has, if any. */
export function abilityOf(
  content: FightContent,
  fighter: Fighter,
  does: Ability['does'],
): Ability | undefined {
  return fighter.abilities.map((id) => content.abilities[id]).find((a) => a?.does === does);
}

/** What to expect of a shove. */
export interface ShoveOdds {
  readonly problem: string | undefined;
  readonly chance: number;
  readonly base: number;
  readonly reasons: readonly Reason[];
  /** The way it goes, as a unit vector, and how far. */
  readonly direction: Spot;
  readonly metres: number;
  /** Where it would send them. Undefined if it cannot be done. */
  readonly result: PushResult | undefined;
}

/** Whether a fighter shoves with training: they know how, and have the stamina. */
function trainedShove(content: FightContent, who: Fighter): Ability | undefined {
  const ability = abilityOf(content, who, 'shove');
  return ability && who.stamina >= ability.stamina ? ability : undefined;
}

/** The odds of a shove, and where it leads: into things, off ledges, into water. */
export function shoveOdds(
  bout: Bout,
  who: Fighter,
  target: Fighter,
  aim?: Spot,
  from: Spot = who,
): ShoveOdds {
  const cannot = (problem: string): ShoveOdds => ({
    problem,
    chance: 0,
    base: 0,
    reasons: [],
    direction: { x: 0, z: 0 },
    metres: 0,
    result: undefined,
  });
  if (target.state !== 'standing' && target.state !== 'downed') return cannot('They are gone.');
  if (apart(from, target) > ARM_REACH + target.radius) return cannot('Too far away.');
  if (Math.abs(footing(bout.field, from.x, from.z) - footing(bout.field, target.x, target.z)) > 1) {
    return cannot('Not from this height.');
  }
  const view = viewBetween(bout.field, from, who.height, target, target.height);
  if (view.cover === 'full') return cannot('Something is between you.');
  const away = toward(from, target);
  const direction = aim ? toward(target, aim) : away;
  if (away.x * direction.x + away.z * direction.z < SHOVE_CONE) {
    return cannot('Only away from yourself.');
  }
  const training = trainedShove(bout.content, who);
  const resisting = Math.max(target.attributes.might, target.attributes.grace);
  const stronger = who.attributes.might - resisting;
  const reasons: Reason[] = [
    { id: 'strength', text: 'Might against Might or Grace', amount: stronger * SHOVE_PER_POINT },
  ];
  if (training) reasons.push({ id: 'training', text: 'Trained at this', amount: SHOVE_TRAINING });
  if (has(target, 'guarding'))
    reasons.push({ id: 'guard', text: 'On guard', amount: SHOVE_GUARDED });
  const raw = reasons.reduce((sum, r) => sum + r.amount, SHOVE_CHANCE);
  const least = SHOVE_METRES.least;
  const usual = SHOVE_METRES.equal + stronger * SHOVE_METRES.perPoint;
  const metres = training
    ? Math.max(least, Math.min(training.metres, usual + training.metres / 2))
    : Math.max(least, Math.min(SHOVE_METRES.most, usual));
  return {
    problem: undefined,
    chance: Math.max(LEAST, Math.min(SUREST, raw)),
    base: SHOVE_CHANCE,
    reasons: reasons.filter((r) => r.amount !== 0),
    direction,
    metres,
    result: predictPush(bout, target, direction, metres, [who.id]),
  };
}

/** The farthest a fighter can jump, in metres. */
export function jumpLength(who: Fighter): number {
  return JUMP.base + who.attributes.might * JUMP.perMight;
}

/** Why a jump cannot be done, or undefined. */
function problemWithJump(bout: Bout, who: Fighter, to: Spot): string | undefined {
  const { field } = bout;
  if (has(who, 'pinned')) return PINNED;
  const length = apart(who, to);
  if (length > jumpLength(who) + 1e-6) return 'Too far to jump.';
  if (length < 0.1) return 'Jump where?';
  if (isDeep(field, who)) return 'Not while swimming.';
  if (!field.holds(to.x, to.z)) return 'That is outside the fight.';
  if (field.standsAt(to.x, to.z)?.solid || !isFree(bout, who, to)) return 'There is no room there.';
  if (isDeep(field, to)) return 'The water is too deep there.';
  const start = footing(field, who.x, who.z);
  if (footing(field, to.x, to.z) - start > JUMP.up) return 'Too high to jump.';
  const steps = Math.ceil(length / 0.25);
  for (let i = 1; i < steps; i++) {
    const x = who.x + ((to.x - who.x) * i) / steps;
    const z = who.z + ((to.z - who.z) * i) / steps;
    const top = field.heightAt(x, z) + (field.standsAt(x, z)?.top ?? 0);
    if (top - start > JUMP_OVER) return 'Something is in the way.';
  }
  return undefined;
}

/** Where a charge goes, whom it hits, and with what odds. */
export interface ChargePlan {
  readonly problem: string | undefined;
  /** Where the run ends if nothing is hit, or just before whoever is. */
  readonly stop: Spot;
  readonly target: Fighter | undefined;
  readonly odds: Odds | undefined;
  /** How far the one who is hit is carried, in metres. */
  readonly carry: number;
}

/** Works out a charge toward a spot: straight ahead, up to its length, into the first enemy. */
export function planCharge(bout: Bout, who: Fighter, to: Spot): ChargePlan {
  const ability = abilityOf(bout.content, who, 'charge');
  const here = { x: who.x, z: who.z };
  const cannot = (problem: string): ChargePlan => ({
    problem,
    stop: here,
    target: undefined,
    odds: undefined,
    carry: 0,
  });
  if (!ability) return cannot('Not learned yet.');
  if (weaponOf(bout.content, who)?.range) return cannot('Not with a bow in hand.');
  if (isDeep(bout.field, who)) return cannot('Not while swimming.');
  if (has(who, 'pinned')) return cannot(PINNED);
  if (apart(who, to) < 0.5) return cannot('Charge where?');
  const direction = toward(who, to);
  let stop: Spot = here;
  for (let run = 0.25; run <= ability.metres; run += 0.25) {
    const next = { x: who.x + direction.x * run, z: who.z + direction.z * run };
    const met = bout.fight.fighters.find(
      (f) =>
        f.id !== who.id &&
        f.state === 'standing' &&
        apart(f, next) < f.radius + who.radius + CONTACT &&
        apart(f, next) < apart(f, stop),
    );
    if (met) {
      if (met.side === who.side) return cannot(`${met.name} is in the way.`);
      const odds = strikeOdds(bout, {
        attacker: who,
        target: met,
        from: stop,
        ability,
      });
      if (odds.problem) return cannot(odds.problem);
      return { problem: undefined, stop, target: met, odds, carry: ability.metres - run };
    }
    if (strideCost(bout.field, stop, next) === Infinity) break;
    stop = next;
  }
  return apart(stop, here) < 0.5
    ? cannot('Something is in the way.')
    : { problem: undefined, stop, target: undefined, odds: undefined, carry: 0 };
}

/** Everyone a whirl would strike. */
export function whirlTargets(bout: Bout, who: Fighter): Fighter[] {
  return standing(bout.fight, otherSide(who.side)).filter(
    (target) => !strikeOdds(bout, { attacker: who, target }).problem,
  );
}

/** Why an ability cannot be used now, or undefined. */
function problemWithAbility(
  bout: Bout,
  who: Fighter,
  action: Extract<FightAction, { type: 'ability' }>,
): string | undefined {
  const ability = who.abilities.includes(action.abilityId)
    ? bout.content.abilities[action.abilityId]
    : undefined;
  if (!ability) return 'Not learned yet.';
  if (who.stamina < ability.stamina) return 'Too tired for that.';
  switch (ability.does) {
    case 'shove':
      return action.targetId === undefined
        ? 'Shove whom?'
        : shoveOdds(bout, who, fighterOf(bout.fight, action.targetId), action.to).problem;
    case 'whirl':
      if (weaponOf(bout.content, who)?.range) return 'Not with a bow in hand.';
      return whirlTargets(bout, who).length === 0 ? 'Nobody is in reach.' : undefined;
    case 'charge':
      return action.to ? planCharge(bout, who, action.to).problem : 'Charge where?';
    case 'stance':
      if (ability.gives && has(who, ability.gives.condition)) return 'That is done already.';
      // Nobody holds a line with a bow.
      return ability.gives?.condition === 'holding' && weaponOf(bout.content, who)?.range
        ? 'Not with a bow in hand.'
        : undefined;
    case 'strike': {
      if (action.targetId === undefined) return 'Strike whom?';
      const problem = problemWithStance(bout, who, ability);
      if (problem !== undefined) return problem;
      const target = fighterOf(bout.fight, action.targetId);
      return strikeOdds(bout, { attacker: who, target, ability }).problem;
    }
    case 'hinder':
      if (ability.radius !== undefined) {
        return action.to ? planBurst(bout, who, ability, action.to).problem : 'Where?';
      }
      return action.targetId === undefined
        ? 'Whom?'
        : hinderOdds(bout, who, ability, fighterOf(bout.fight, action.targetId)).problem;
    case 'mend':
      return problemWithMending(who, ability, fighterOf(bout.fight, action.targetId ?? who.id));
  }
}

/**
 * Why an ability that is a blow cannot be used with what is in hand, or after
 * moving so far, or undefined. `movement` is what is left when it is used.
 */
export function problemWithStance(
  bout: Bout,
  who: Fighter,
  ability: Ability,
  movement = who.movement,
): string | undefined {
  const shoots = Boolean(weaponOf(bout.content, who)?.range);
  if (ability.weapon === 'bow' && !shoots) return 'Only with a bow in hand.';
  if (ability.weapon === 'arms' && shoots) return 'Not with a bow in hand.';
  // Whoever is pinned stands still enough.
  if (ability.still && movement < who.speed * STILL_SHARE && !has(who, 'pinned')) {
    return 'You have moved too far for that.';
  }
  return undefined;
}

/**
 * Why the fighter whose turn it is cannot do something now, as a sentence for
 * the player, or undefined if they can.
 */
export function problemWith(bout: Bout, action: FightAction): string | undefined {
  const { fight, content } = bout;
  if (fight.ending) return 'The fight is over.';
  const who = currentFighter(fight);
  const friend = (id: string): Fighter | undefined => {
    const found = fight.fighters.find((f) => f.id === id);
    return found?.side === who.side && found.id !== who.id ? found : undefined;
  };
  const enemy = (id: string): Fighter | undefined =>
    fight.fighters.find((f) => f.id === id && f.side !== who.side);
  const needs = { action: 'You have already acted.', quick: 'No quick action is left.' } as const;

  switch (action.type) {
    case 'end':
      return undefined;
    case 'move':
      return planMove(bout, who, action.to).problem;
    case 'attack': {
      const off = action.hand === 'off';
      if (off ? !who.quick : !who.action) return off ? needs.quick : needs.action;
      const target = enemy(action.targetId);
      if (!target) return 'There is no such enemy.';
      return strikeOdds(bout, { attacker: who, target, hand: action.hand ?? 'main' }).problem;
    }
    case 'shove': {
      if (!who.action) return needs.action;
      const target = enemy(action.targetId);
      return target
        ? shoveOdds(bout, who, target, action.toward).problem
        : 'There is no such enemy.';
    }
    case 'ability': {
      const ability = content.abilities[action.abilityId];
      const takes = ability?.takes ?? 'action';
      if (!who[takes]) return needs[takes];
      const { targetId } = action;
      if (targetId !== undefined) {
        if (ability?.does === 'mend') {
          if (targetId !== who.id && !friend(targetId)) return 'There is no such friend.';
        } else if (!enemy(targetId)) return 'There is no such enemy.';
      }
      return problemWithAbility(bout, who, action);
    }
    case 'run':
    case 'flee':
      if (has(who, 'pinned')) return PINNED;
      return who.action ? undefined : needs.action;
    case 'guard':
      if (has(who, 'guarding')) return 'Already on guard.';
      return who.quick ? undefined : needs.quick;
    case 'jump':
      return who.quick ? problemWithJump(bout, who, action.to) : needs.quick;
    case 'switch':
      if (!who.quick) return needs.quick;
      return action.grip !== who.grip && who.grips[action.grip]
        ? undefined
        : 'Nothing else to hold.';
    case 'drink':
      if (!who.quick) return needs.quick;
      if (who.draughts < 1) return 'No draughts are left.';
      return who.health >= who.maxHealth ? 'Not hurt.' : undefined;
    case 'give': {
      if (!who.action) return needs.action;
      if (who.draughts < 1) return 'No draughts are left.';
      const target = friend(action.targetId);
      if (!target || (target.state !== 'standing' && target.state !== 'downed')) {
        return 'There is no such friend.';
      }
      if (apart(who, target) > ARM_REACH) return 'Too far away.';
      return target.health >= target.maxHealth ? 'Not hurt.' : undefined;
    }
    case 'steady': {
      if (!who.action) return needs.action;
      if (action.bandage && who.bandages < 1) return 'No bandages are left.';
      const target = friend(action.targetId);
      if (!target) return 'There is no such friend.';
      if (apart(who, target) > ARM_REACH) return 'Too far away.';
      const bleeds =
        (target.state === 'downed' && !target.steadied) ||
        (target.state === 'standing' && has(target, 'bleeding'));
      return bleeds ? undefined : 'They are not bleeding.';
    }
    case 'drag': {
      if (!who.quick) return needs.quick;
      const target = friend(action.targetId);
      if (target?.state !== 'downed') return 'There is no such friend.';
      if (apart(who, target) > ARM_REACH) return 'Too far away.';
      const plan = planMove(bout, who, action.to);
      if (plan.problem) return plan.problem;
      return plan.cost * DRAG_FACTOR > who.movement ? 'Too far to drag someone.' : undefined;
    }
    case 'use':
      return who.action
        ? problemWithUse(fight, content.props, who, action.propId, ARM_REACH)
        : needs.action;
    case 'drum':
      if (!who.action) return needs.action;
      return who.foeId !== null && content.foes[who.foeId]?.role === 'drummer'
        ? undefined
        : 'There is no drum.';
    case 'yield':
      // Beasts take no prisoners.
      return standing(fight, otherSide(who.side)).some(
        (f) => f.foeId !== null && content.foes[f.foeId]?.kind !== 'person',
      )
        ? 'They would not understand.'
        : undefined;
  }
}

/** Does something with the fighter whose turn it is. Throws if it is not allowed. */
export function act(
  fight: Fight,
  land: Battlefield,
  content: FightContent,
  action: FightAction,
): Step {
  const problem = problemWith({ fight, field: over(land, fight, content.props), content }, action);
  if (problem !== undefined) throw new Error(problem);
  const draft = structuredClone(fight);
  const events: FightEvent[] = [];
  const field = over(land, draft, content.props);
  const fray: Fray = { fight: draft, field, content, dice: new Dice(fight.rng), events };
  const who = currentFighter(draft);
  perform(fray, who, action);
  if (!checkEnding(fray) && (action.type === 'end' || !isAble(who))) endTurn(fray);
  finish(fray);
  return { fight: draft, events };
}

/** Goes on with a battle after the conversation that it waited for. */
export function resume(fight: Fight, land: Battlefield, content: FightContent): Step {
  const draft = structuredClone(fight);
  if (draft.battle) draft.battle.scene = null;
  const events: FightEvent[] = [];
  const field = over(land, draft, content.props);
  const fray: Fray = { fight: draft, field, content, dice: new Dice(fight.rng), events };
  if (!checkEnding(fray) && !isAble(currentFighter(draft))) endTurn(fray);
  finish(fray);
  return { fight: draft, events };
}

/** Why whoever is pinned cannot do something. */
const PINNED = 'You are pinned to the spot.';

/** The rules of each action. */
function perform(fray: Fray, who: Fighter, action: FightAction): void {
  const { fight, content, events, dice } = fray;
  switch (action.type) {
    case 'end':
      return;
    case 'move': {
      const plan = planMove(fray, who, action.to);
      walkAlong(fray, who, plan.way, plan.openings, has(who, 'fleeing') ? 'run' : 'walk', 1);
      return;
    }
    case 'attack':
      if (action.hand === 'off') who.quick = false;
      else who.action = false;
      strike(fray, who, fighterOf(fight, action.targetId), { hand: action.hand ?? 'main' });
      return;
    case 'shove':
      who.action = false;
      shove(fray, who, fighterOf(fight, action.targetId), action.toward);
      return;
    case 'ability': {
      // Safe: `problemWith` found the ability.
      const ability = content.abilities[action.abilityId] as Ability;
      who[ability.takes] = false;
      performAbility(fray, who, ability, action);
      return;
    }
    case 'run':
    case 'flee':
      who.action = false;
      who.movement += who.speed;
      if (action.type === 'flee') {
        gain(fray, who, 'fleeing', 1);
        leaveIfAtEdge(fray, who);
      }
      return;
    case 'guard':
      who.quick = false;
      gain(fray, who, 'guarding', 1);
      return;
    case 'jump':
      who.quick = false;
      jump(fray, who, action.to);
      return;
    case 'switch': {
      who.quick = false;
      who.grip = action.grip;
      events.push({ type: 'switched', who: who.id, grip: who.grip, ...gripOf(who) });
      return;
    }
    case 'drink':
      who.quick = false;
      who.draughts -= 1;
      heal(fray, who, who, DRAUGHT_HEALS);
      return;
    case 'give': {
      const target = fighterOf(fight, action.targetId);
      who.action = false;
      who.draughts -= 1;
      face(who, target);
      // Nobody gets up into someone who stands over them.
      if (target.state === 'downed') Object.assign(target, spotToRise(fray, target));
      heal(fray, target, who, DRAUGHT_HEALS);
      return;
    }
    case 'steady': {
      const target = fighterOf(fight, action.targetId);
      who.action = false;
      if (action.bandage) who.bandages -= 1;
      face(who, target);
      const worked = action.bandage || rollTest(dice, who.bonuses.medicine, STEADY_DIFFICULTY);
      events.push({
        type: 'steadied',
        who: target.id,
        by: who.id,
        bandage: action.bandage,
        worked,
      });
      if (!worked) return;
      if (target.state === 'downed') target.steadied = true;
      lose(fray, target, 'bleeding');
      return;
    }
    case 'drag': {
      const target = fighterOf(fight, action.targetId);
      who.quick = false;
      const plan = planMove(fray, who, action.to);
      walkAlong(fray, who, plan.way, plan.openings, 'drag', DRAG_FACTOR, target);
      return;
    }
    case 'use': {
      who.action = false;
      const prop = fight.ground.props.find((p) => p.id === action.propId);
      if (prop) face(who, prop);
      const ways = use(fray, who, action.propId);
      if (ways.length === 0) return;
      events.push({ type: 'stampede', ways: ways.map((way) => [...way]) });
      for (const { fighter, damage } of trampled(fray, ways, who)) {
        harm(fray, fighter, damage, 'collision', null);
        gain(fray, fighter, 'prone', 1);
      }
      return;
    }
    case 'drum':
      who.action = false;
      events.push({ type: 'drummed', who: who.id });
      gain(fray, who, 'drumming', 1);
      return;
    case 'yield':
      who.state = 'yielded';
      who.conditions = [];
      events.push({ type: 'yielded', who: who.id, at: { x: who.x, z: who.z } });
  }
}

/** The chance to steady someone without a bandage, in percent. */
export function steadyChance(who: Fighter): number {
  return chanceOfSuccess(who.bonuses.medicine, STEADY_DIFFICULTY);
}

/** A spot beside a downed one with room to stand, or their own. */
function spotToRise(bout: Bout, who: Fighter): Spot {
  const { end } = predictPush(bout, who, { x: 0, z: 1 }, 0);
  return isFree(bout, who, end) ? end : besides(bout, who);
}

/** The first free spot around someone. */
function besides(bout: Bout, who: Fighter): Spot {
  for (const metres of [0.8, 1.4, 2]) {
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const spot = { x: who.x + dx * metres, z: who.z + dz * metres };
      if (isFree(bout, who, spot) && strideCost(bout.field, who, spot) < Infinity) return spot;
    }
  }
  return { x: who.x, z: who.z };
}

/** Someone who flees and stands at the edge of the battlefield is gone. */
function leaveIfAtEdge(fray: Fray, who: Fighter): void {
  if (who.state === 'standing' && has(who, 'fleeing') && isAtEdge(fray, who)) escape(fray, who);
}

/**
 * Walks a way, stopping for everyone who gets to strike along it. Movement is
 * paid for as it is used, so whoever is stopped keeps the rest, unless a held
 * line ends their walk.
 */
function walkAlong(
  fray: Fray,
  who: Fighter,
  way: readonly Spot[],
  openings: readonly Opening[],
  manner: Manner,
  factor: number,
  dragging?: Fighter,
): void {
  const corners = [...way];
  /** Goes as far as a spot on the way, or to its end. */
  const goTo = (spot: Spot | undefined): void => {
    const walked: Spot[] = [{ x: who.x, z: who.z }];
    let swims = isDeep(fray.field, who);
    const go = (to: Spot): void => {
      if (apart(who, to) < 1e-6) return;
      const cost = strideCost(fray.field, who, to);
      // Watched spots lie on lines that were checked, but rounding may differ by a hair.
      who.movement = Math.max(0, who.movement - (cost === Infinity ? 0 : cost) * factor);
      if (dragging) {
        const back = toward(to, who);
        const behind = { x: to.x + back.x * DRAG_BEHIND, z: to.z + back.z * DRAG_BEHIND };
        dragging.x = behind.x;
        dragging.z = behind.z;
      }
      face(who, to);
      who.x = to.x;
      who.z = to.z;
      swims ||= isDeep(fray.field, to);
      walked.push({ x: to.x, z: to.z });
    };
    while (corners.length > 0) {
      const corner = corners[0] as Spot; // Safe: the list is not empty.
      if (spot && isBetween(who, corner, spot)) {
        go(spot);
        break;
      }
      go(corner);
      corners.shift();
    }
    if (walked.length > 1) {
      fray.events.push({
        type: 'moved',
        who: who.id,
        way: walked,
        manner: swims ? 'swim' : manner,
      });
      if (dragging) {
        const trail = walked.slice(0, -1);
        fray.events.push({
          type: 'pushed',
          who: dragging.id,
          by: who.id,
          way: [...trail, { x: dragging.x, z: dragging.z }],
          together: true,
        });
      }
      const [start, ...rest] = walked;
      if (start && leadsThroughFire(fray.fight.ground, fray.content.props, start, rest)) {
        harm(fray, who, BURNING.crossing, 'burn', null);
      }
    }
  };
  for (const opening of openings) {
    goTo(opening.at);
    if (who.state !== 'standing') return;
    const enemy = fighterOf(fray.fight, opening.by);
    if (!isAble(enemy)) continue;
    if (opening.why === 'leaving') enemy.reaction = false;
    const hit = strike(fray, enemy, who, { opening: true });
    if (who.state !== 'standing') return;
    if (opening.why === 'line' || (hit && has(enemy, 'holding')) || has(who, 'prone')) {
      who.movement = 0;
      if (opening.why === 'line') {
        fray.events.push({
          type: 'stopped',
          who: who.id,
          by: enemy.id,
          at: { x: who.x, z: who.z },
        });
      }
      makeRoom(fray, who);
      return;
    }
  }
  goTo(undefined);
  leaveIfAtEdge(fray, who);
}

/** Someone stopped where a friend stands steps aside. */
function makeRoom(fray: Fray, who: Fighter): void {
  if (!isFree(fray, who, who)) Object.assign(who, besides(fray, who));
}

/** Whether a spot lies on the straight line between two others. */
function isBetween(from: Spot, to: Spot, spot: Spot): boolean {
  return apart(from, spot) + apart(spot, to) <= apart(from, to) + 1e-6;
}

/** How a blow is struck. */
interface Manners {
  readonly hand?: 'main' | 'off';
  readonly opening?: boolean;
  readonly ability?: Ability;
}

/** Strikes someone: one roll, one event, and whatever comes of it. Returns whether it hit. */
function strike(fray: Fray, who: Fighter, target: Fighter, manners: Manners = {}): boolean {
  const { dice, events } = fray;
  const { hand = 'main', opening = false, ability } = manners;
  const odds = strikeOdds(fray, {
    attacker: who,
    target,
    hand,
    ...(ability ? { ability } : {}),
  });
  const { weapon } = odds;
  if (odds.problem !== undefined || !weapon) return false;
  face(who, target);
  const blow = {
    who: who.id,
    target: target.id,
    from: { x: who.x, z: who.z },
    at: { x: target.x, z: target.z },
    weapon: weapon.id,
    hand,
    ranged: weapon.range !== null,
    opening,
    ability: ability?.id ?? null,
    chance: odds.chance,
  };
  const roll = dice.int(1, 100);
  if (roll > odds.chance) {
    events.push({ type: 'missed', by: foilOf(odds, roll), ...blow });
    if (weapon.ignites) kindle(fray, besideMark(who, target));
    return false;
  }
  const critical = dice.chance(odds.criticalChance);
  const damage = critical
    ? dice.int(odds.critical.least, odds.critical.most)
    : dice.int(odds.least, odds.most);
  const wasDowned = target.state === 'downed';
  events.push({
    type: 'struck',
    critical,
    damage,
    healthLeft: Math.max(0, target.health - damage),
    ...blow,
  });
  wound(fray, target, damage, weapon.harm, who.id);
  if (weapon.ignites) kindle(fray, target);
  if (wasDowned) hasten(fray, target, critical ? 2 : 1);
  if (target.state === 'standing') {
    if (dice.chance(weapon.bleeds)) gain(fray, target, 'bleeding', BLEEDING.turns);
    if (dice.chance(weapon.topples)) gain(fray, target, 'prone', 1);
    if (critical && weapon.harm === 'crush') gain(fray, target, 'stunned', 1);
    if (ability?.does === 'strike' && ability.gives) {
      gain(fray, target, ability.gives.condition, ability.gives.turns);
    }
  }
  return true;
}

/** Where something lands that was thrown at someone and missed: a little past them. */
function besideMark(who: Spot, target: Spot): Spot {
  const way = toward(who, target);
  return { x: target.x + way.x * PAST - way.z, z: target.z + way.z * PAST + way.x };
}
/** How far past them, in metres. */
const PAST = 0.8;

/** Shoves someone, with training if they have it and the stamina for it. */
function shove(fray: Fray, who: Fighter, target: Fighter, aim?: Spot): void {
  const odds = shoveOdds(fray, who, target, aim);
  who.stamina -= trainedShove(fray.content, who)?.stamina ?? 0;
  face(who, target);
  const worked = fray.dice.int(1, 100) <= odds.chance;
  fray.events.push({
    type: 'shoved',
    who: who.id,
    target: target.id,
    from: { x: who.x, z: who.z },
    at: { x: target.x, z: target.z },
    worked,
  });
  if (!worked) return;
  const wasDowned = target.state === 'downed';
  push(fray, target, who, odds.direction, odds.metres);
  if (wasDowned) hasten(fray, target, 1);
}

/** Uses an ability that `problemWith` allowed. */
function performAbility(
  fray: Fray,
  who: Fighter,
  ability: Ability,
  action: Extract<FightAction, { type: 'ability' }>,
): void {
  const { fight, events } = fray;
  if (ability.does === 'shove') {
    if (action.targetId !== undefined) {
      shove(fray, who, fighterOf(fight, action.targetId), action.to);
    }
    return;
  }
  who.stamina -= ability.stamina;
  const target = action.targetId === undefined ? undefined : fighterOf(fight, action.targetId);
  const to = target ?? action.to;
  events.push({
    type: 'ability',
    who: who.id,
    ability: ability.id,
    at: { x: who.x, z: who.z },
    ...(to && { to: { x: to.x, z: to.z } }),
  });
  switch (ability.does) {
    case 'stance':
      if (ability.gives) gain(fray, who, ability.gives.condition, ability.gives.turns);
      return;
    case 'strike':
      if (ability.still) who.movement = 0;
      if (target) strike(fray, who, target, { ability });
      return;
    case 'hinder':
      if (to) hinder(fray, who, ability, to);
      return;
    case 'mend':
      mend(fray, who, ability, target ?? who);
      return;
    case 'whirl':
      for (const struck of whirlTargets(fray, who)) {
        const hit = strike(fray, who, struck, { ability });
        if (hit && struck.state === 'standing') {
          push(fray, struck, who, toward(who, struck), ability.metres);
        }
      }
      return;
    case 'charge':
      if (action.to) charge(fray, who, ability, action.to);
  }
}

/** Runs ahead into the first enemy, and carries them along if the blow lands. */
function charge(fray: Fray, who: Fighter, ability: Ability, to: Spot): void {
  const plan = planCharge(fray, who, to);
  const way = [plan.stop];
  const direction = toward(who, to);
  walkAlong(fray, who, way, openingsOn(fray, who, way), 'charge', 0);
  const { target } = plan;
  if (!target || who.state !== 'standing' || apart(who, plan.stop) > 0.01) return;
  if (!strike(fray, who, target, { ability }) || target.state === 'dead') return;

  const before = fray.events.length;
  const from = { x: who.x, z: who.z };
  const { way: carried } = push(fray, target, who, direction, plan.carry);
  // The one who charges stays right behind, but goes over no edge.
  const travelled = apart(carried[0] ?? from, carried[carried.length - 1] ?? from);
  for (let run = 0.25; run <= travelled; run += 0.25) {
    const next = { x: from.x + direction.x * run, z: from.z + direction.z * run };
    if (strideCost(fray.field, who, next) === Infinity || !isFree(fray, who, next)) break;
    who.x = next.x;
    who.z = next.z;
  }
  if (apart(from, who) < 0.01) return;
  // Told right after the push, so that both play as one.
  const index = fray.events.findIndex((e, i) => i >= before && e.type === 'pushed');
  fray.events.splice(index + 1, 0, {
    type: 'moved',
    who: who.id,
    way: [from, { x: who.x, z: who.z }],
    manner: 'charge',
    together: true,
  });
}

/** Leaps somewhere. Whoever could reach the jumper before, and cannot after, gets to strike. */
function jump(fray: Fray, who: Fighter, to: Spot): void {
  for (const opening of openingsOn(fray, who, [to])) {
    const enemy = fighterOf(fray.fight, opening.by);
    if (strikeOdds(fray, { attacker: enemy, target: who }).problem) continue;
    if (opening.why === 'leaving') enemy.reaction = false;
    strike(fray, enemy, who, { opening: true });
    // Nobody jumps from their back.
    if (who.state !== 'standing' || has(who, 'prone')) return;
  }
  const from = { x: who.x, z: who.z };
  const drop = footing(fray.field, from.x, from.z) - footing(fray.field, to.x, to.z);
  face(who, to);
  who.x = to.x;
  who.z = to.z;
  fray.events.push({
    type: 'moved',
    who: who.id,
    way: [from, { x: to.x, z: to.z }],
    manner: 'jump',
  });
  harm(fray, who, fallDamage(drop - JUMP_SAVES), 'fall', null);
  leaveIfAtEdge(fray, who);
}
