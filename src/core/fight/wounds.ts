/**
 * Wounds: losing health, going down, bleeding out, being steadied and healed,
 * and what is left when the fight is over.
 *
 * Depends on: dice.ts, character.ts (tests); conditions.ts, fight.ts, injuries.ts
 * of this folder.
 */
import { chanceOfSuccess, rollTest } from '../character';
import { Dice } from '../dice';
import type { RngState } from '../rng';
import type { ConditionId } from './conditions';
import { BLEED_TURNS, has, isPlayed, type Bout, type Fighter, type Fray } from './fight';
import { drawInjury, type Cause } from './injuries';

/** Health that a healing draught gives back. */
export const DRAUGHT_HEALS = 14;
/** What steadying someone without a bandage is a Medicine test against. */
export const STEADY_DIFFICULTY = 13;
/** What rising alone is a test against: d20 + twice Will. */
export const RISE_DIFFICULTY = 18;
/** The share of full health a hero rises with. */
const RISE_HEALTH = 0.3;
/** Health lost at the start of each turn while bleeding, and for how many turns. */
export const BLEEDING = { damage: 2, turns: 3 } as const;
/** The share of experience for an enemy that got away. */
const ESCAPED_XP = 0.5;

/** Gives someone a condition, or makes it last longer. */
export function gain(fray: Fray, who: Fighter, id: ConditionId, turns: number): void {
  if (who.state !== 'standing') return;
  const already = who.conditions.find((c) => c.id === id);
  if (already) {
    already.turns = Math.max(already.turns, turns);
    return;
  }
  who.conditions.push({ id, turns });
  fray.events.push({ type: 'condition', who: who.id, condition: id, gained: true });
}

/** Ends a condition, if it holds. */
export function lose(fray: Fray, who: Fighter, id: ConditionId): void {
  if (!has(who, id)) return;
  who.conditions = who.conditions.filter((c) => c.id !== id);
  fray.events.push({ type: 'condition', who: who.id, condition: id, gained: false });
}

/** Takes health away for any reason but a blow, and tells of it. */
export function harm(
  fray: Fray,
  who: Fighter,
  damage: number,
  cause: Cause,
  by: string | null,
): void {
  if (damage <= 0 || who.state === 'dead') return;
  const wasDowned = who.state === 'downed';
  const health = Math.max(0, who.health - damage);
  fray.events.push({
    type: 'hurt',
    who: who.id,
    at: { x: who.x, z: who.z },
    cause,
    damage,
    healthLeft: health,
  });
  wound(fray, who, damage, cause, by);
  if (wasDowned) hasten(fray, who, 1);
}

/** Takes health away without telling of it, for a blow that has been told of already. */
export function wound(
  fray: Fray,
  who: Fighter,
  damage: number,
  cause: Cause,
  by: string | null,
): void {
  who.lastHurt = cause;
  fray.fight.hurtThisRound = true;
  who.health = Math.max(0, who.health - damage);
  if (who.health > 0 || who.state !== 'standing') return;
  who.conditions = [];
  Object.assign(who, { movement: 0, action: false, quick: false, reaction: false });
  if (who.beast) {
    die(fray, who);
    return;
  }
  who.state = 'downed';
  who.steadied = who.kept;
  who.bleedTurns = BLEED_TURNS;
  fray.events.push({ type: 'downed', who: who.id, at: { x: who.x, z: who.z }, by });
}

/** Brings a downed one closer to death, and undoes the work of whoever steadied them. */
export function hasten(fray: Fray, who: Fighter, turns: number): void {
  if (who.state !== 'downed' || who.kept) return;
  who.steadied = false;
  who.bleedTurns = Math.max(0, who.bleedTurns - turns);
  fray.events.push({ type: 'bled', who: who.id, turnsLeft: who.bleedTurns });
  if (who.bleedTurns === 0) die(fray, who);
}

/** The end of someone. */
export function die(fray: Fray, who: Fighter): void {
  who.state = 'dead';
  who.health = 0;
  who.conditions = [];
  fray.events.push({ type: 'died', who: who.id, at: { x: who.x, z: who.z } });
}

/** Gives health back, by a draught or an ability. A downed one gets to their feet. */
export function heal(
  fray: Fray,
  who: Fighter,
  by: Fighter,
  amount: number,
  ability: string | null = null,
): void {
  const before = who.health;
  who.health = Math.min(who.maxHealth, who.health + amount);
  fray.events.push({
    type: 'healed',
    who: who.id,
    by: by.id,
    ability,
    amount: who.health - before,
    healthLeft: who.health,
  });
  lose(fray, who, 'bleeding');
  if (who.state === 'downed') stand(fray, who, false);
}

/** Puts a downed one back on their feet. */
function stand(fray: Fray, who: Fighter, alone: boolean): void {
  who.state = 'standing';
  who.steadied = false;
  who.bleedTurns = BLEED_TURNS;
  fray.events.push({
    type: 'rose',
    who: who.id,
    at: { x: who.x, z: who.z },
    alone,
    healthLeft: who.health,
  });
}

/** Puts a downed one back on their feet with a share of their health, by no one's doing. */
export function rise(fray: Fray, who: Fighter, share: number): void {
  who.health = Math.max(1, Math.round(who.maxHealth * share));
  stand(fray, who, false);
}

/** A moment to breathe for the party and their friends: health, stamina, and back on their feet. */
export function breathe(fray: Fray, share: number): void {
  const rested: { id: string; health: number; stamina: number }[] = [];
  for (const who of fray.fight.fighters) {
    if (who.side !== 'party') continue;
    if (who.state === 'downed') rise(fray, who, Math.max(share, LEAST_BREATH));
    else if (who.state === 'standing') {
      who.health = Math.min(who.maxHealth, who.health + Math.round(who.maxHealth * share));
      who.stamina = who.maxStamina;
      lose(fray, who, 'bleeding');
      rested.push({ id: who.id, health: who.health, stamina: who.stamina });
    }
  }
  fray.events.push({ type: 'breathed', rested });
}
/** The least share of health that a downed one gets up with in a quiet moment. */
const LEAST_BREATH = 0.25;

/** Whether the hero lies alone and may still rise once. */
export function mayRise(bout: Bout, who: Fighter): boolean {
  return (
    who.hero &&
    who.state === 'downed' &&
    !who.rose &&
    bout.fight.fighters.every((f) => f.side !== who.side || f.state !== 'standing')
  );
}

/** What a hero adds to the d20 when trying to rise. */
export function riseBonus(who: Fighter): number {
  return who.attributes.will * 2;
}

/** The chance that a hero alone rises, in percent. */
export function riseChance(who: Fighter): number {
  return chanceOfSuccess(riseBonus(who), RISE_DIFFICULTY);
}

/** A hero alone tries to rise. They get one chance in a fight. */
export function tryToRise(fray: Fray, who: Fighter): void {
  who.rose = true;
  if (!rollTest(fray.dice, riseBonus(who), RISE_DIFFICULTY)) return;
  who.health = Math.max(1, Math.round(who.maxHealth * RISE_HEALTH));
  stand(fray, who, true);
}

/** What became of one member of the party. */
export interface Survivor {
  readonly id: string;
  readonly alive: boolean;
  /** Health to go on with: at least 1 for the living. */
  readonly health: number;
  /** The injury they keep, if they went down and live. */
  readonly injuryId: string | null;
}

/** What a fight leaves behind. */
export interface Aftermath {
  readonly party: readonly Survivor[];
  /** Experience for the party. */
  readonly xp: number;
  /** Whether what the party carries is taken. What exactly is up to the caller. */
  readonly robbed: boolean;
  /** The dice, to go on with in the game. */
  readonly rng: RngState;
}

/**
 * What is left when a fight has ended. Downed ones live with an injury if the
 * fight was not lost, or was lost to robbers; otherwise they are dead for good.
 * Those whom nobody meant to kill (`kept`) only get up again.
 */
export function aftermath({ fight, content }: Pick<Bout, 'fight' | 'content'>): Aftermath {
  const { ending } = fight;
  if (!ending) throw new Error('The fight is not over.');
  const dice = new Dice(fight.rng);
  const spared = ending.kind !== 'lost' || ending.robbed;
  const party = fight.fighters.filter(isPlayed).map((f): Survivor => {
    if (f.state === 'dead' || (f.state === 'downed' && !spared && !f.kept)) {
      return { id: f.id, alive: false, health: 0, injuryId: null };
    }
    if (f.state !== 'downed') {
      return { id: f.id, alive: true, health: Math.max(1, f.health), injuryId: null };
    }
    if (f.kept) return { id: f.id, alive: true, health: 1, injuryId: null };
    const injury = drawInjury(dice, content.injuries, f.lastHurt ?? 'cut');
    return { id: f.id, alive: true, health: 1, injuryId: injury.id };
  });
  let xp = 0;
  for (const f of fight.fighters) {
    const foe = f.side === 'foes' && f.foeId !== null ? content.foes[f.foeId] : undefined;
    if (!foe || f.state === 'standing') continue;
    xp += f.state === 'escaped' ? Math.floor(foe.xp * ESCAPED_XP) : foe.xp;
  }
  return { party, xp, robbed: ending.robbed, rng: dice.state };
}
