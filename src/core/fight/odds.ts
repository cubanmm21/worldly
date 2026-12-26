/**
 * The odds of a blow: whether it is possible, the chance that it lands, the
 * damage it does, and the reasons, in words. The player's screen, the dice, and
 * the minds of enemies all use `strikeOdds`, so what is shown is what happens.
 *
 * Depends on: abilities.ts, field.ts, fight.ts, gear.ts of this folder; land.ts (type of
 * water, through field.ts).
 */
import type { Ability } from './abilities';
import type { Foil } from './events';
import { apart, footing, isDeep, toward, viewBetween, type Spot } from './field';
import {
  carriesLight,
  currentFighter,
  has,
  isAble,
  standing,
  gripOf,
  weaponOf,
  otherSide,
  type Bout,
  type Fighter,
} from './fight';
import { defenceHeld, type Weapon } from './gear';

/** The chance to hit when skill and defence are equal, in percent. */
const EVEN_CHANCE = 75;
/** What each point of skill or defence is worth, in percent. */
const PER_POINT = 3;
/** Everyone's defence before Grace, shields, and parrying. */
const BASE_DEFENCE = 2;
/** No blow is surer or more hopeless than this, in percent. */
export const SUREST = 95;
/** See `SUREST`. */
export const LEAST = 5;

/** What a situation adds to the chance, in percent. */
const SITUATION = {
  halfCover: -20,
  highGround: 10,
  lowGround: -10,
  farShot: -15,
  crowded: -20,
  hasty: -30,
  flanked: 10,
  dark: -20,
  guarding: -12,
  proneClose: 15,
  proneFar: -15,
  stunned: 15,
  downed: 40,
  swimming: -20,
  marked: 15,
  read: -20,
  blinded: -40,
  unseeing: 15,
} as const;

/** Being this much higher counts as high ground, in metres. */
export const HIGH_GROUND = 2;
/** High ground makes a shot reach this many times as far. */
const HIGH_GROUND_RANGE = 1.25;
/** Nobody strikes someone standing this much higher or lower, in metres. */
const CLIMB_REACH = 1.7;
/** An enemy this near spoils a shot, in metres. */
const CROWDING = 2;
/** Whoever has walked more than this share of a turn's movement shoots in haste. */
const HASTY = 0.5;
/** At night, whoever is farther than this is harder to hit, in metres. */
const DARK_NEAR = 6;
/** At night, whoever is farther than this cannot be seen, unless they are lit. */
export const DARK_SIGHT = 16;
/** Two fighters flank a third if the directions to them are at least this far apart (a cosine). */
const FLANK_ANGLE = -0.5;

/** How much damage varies, up and down, as a share. */
const SPREAD = 0.2;
/** One hit in twenty is critical, in percent. */
const CRITICAL_CHANCE = 5;
/** The same against someone whose weak spot is known. */
const MARKED_CRITICAL = 25;
/** What a critical hit does, as a share of an ordinary one. It also ignores armour. */
const CRITICAL_FACTOR = 1.5;
/** An off hand strikes without the strength of skill behind it. */
const OFF_HAND_SKILL = 0;

/** One reason why a chance is what it is. */
export interface Reason {
  /** What kind of reason it is, for an icon. */
  readonly id:
    | 'skill'
    | 'defence'
    | 'shield'
    | 'parry'
    | 'guard'
    | 'cover'
    | 'height'
    | 'far'
    | 'crowded'
    | 'hasty'
    | 'flanked'
    | 'dark'
    | 'prone'
    | 'stunned'
    | 'downed'
    | 'swimming'
    | 'marked'
    | 'read'
    | 'blinded'
    | 'unseeing'
    | 'aim'
    | 'strength'
    | 'training';
  /** In words, for the player. */
  readonly text: string;
  /** What it adds to the chance, or takes from it, in percent. */
  readonly amount: number;
}

/** What to expect of a blow. */
export interface Odds {
  /** Why it cannot be done at all, as a sentence; undefined if it can. */
  readonly problem: string | undefined;
  /** The chance to hit, in percent. 0 if it cannot be done. */
  readonly chance: number;
  /** Where the chance starts. `base` plus all the amounts is the chance, before its limits. */
  readonly base: number;
  readonly reasons: readonly Reason[];
  /** The damage of an ordinary hit, after armour. */
  readonly least: number;
  readonly most: number;
  /** How many hits in a hundred are critical. */
  readonly criticalChance: number;
  /** The damage of a critical hit, before it is rolled within the same spread. */
  readonly critical: { readonly least: number; readonly most: number };
  /** Average damage, with misses and critical hits counted. */
  readonly expected: number;
  readonly weapon: Weapon | undefined;
}

/** A blow to weigh up. */
export interface Blow {
  readonly attacker: Fighter;
  readonly target: Fighter;
  readonly hand?: 'main' | 'off';
  /** Weighs it up as if the attacker stood here. */
  readonly from?: Spot;
  /** Weighs it up as if the target stood here. */
  readonly at?: Spot;
  /** The ability it is part of, with its aim and its share of ordinary damage. */
  readonly ability?: Pick<Ability, 'damage' | 'aim' | 'seesPast'>;
}

/** The bonus someone fights with, using the better of two attributes for a light weapon. */
export function skillWith(fighter: Fighter, weapon: Weapon): number {
  const { might, grace } = fighter.attributes;
  const quicker = weapon.skill === 'melee' && weapon.graceful ? Math.max(0, grace - might) : 0;
  return fighter.bonuses[weapon.skill] + quicker;
}

/** Whether a fighter is lit at night, by a lamp or by what they carry. */
function isLitUp(bout: Bout, target: Fighter, at: Spot): boolean {
  return bout.field.isLit(at.x, at.z) || carriesLight(bout.content, target);
}

/** Whether one fighter can see another. */
export function sees(bout: Bout, viewer: Fighter, target: Fighter): boolean {
  if (bout.fight.dark && apart(viewer, target) > DARK_SIGHT && !isLitUp(bout, target, target)) {
    return false;
  }
  return viewBetween(bout.field, viewer, viewer.height, target, target.height).cover !== 'full';
}

/** Whether a friend of the attacker stands on the other side of the target, ready to strike. */
function isFlanked(bout: Bout, attacker: Fighter, from: Spot, at: Spot): boolean {
  const mine = toward(at, from);
  return bout.fight.fighters.some((friend) => {
    if (friend.side !== attacker.side || friend.id === attacker.id || !isAble(friend)) return false;
    const weapon = weaponOf(bout.content, friend);
    if (!weapon || weapon.range !== null || apart(friend, at) > weapon.reach) return false;
    const theirs = toward(at, friend);
    return mine.x * theirs.x + mine.z * theirs.z <= FLANK_ANGLE;
  });
}

/**
 * Whether someone shoots in haste from a spot: they have gone too far this turn
 * to stand and draw in peace. Asked of whoever's turn it is; of others nobody
 * knows how far they will go.
 */
function isHasty({ fight }: Bout, who: Fighter, from: Spot): boolean {
  if (currentFighter(fight).id !== who.id || has(who, 'pinned')) return false;
  return who.movement - apart(who, from) < who.speed * HASTY - 1e-6;
}

/** Odds for something that cannot be done. */
function impossible(problem: string, weapon?: Weapon): Odds {
  return {
    problem,
    chance: 0,
    base: 0,
    reasons: [],
    least: 0,
    most: 0,
    criticalChance: 0,
    critical: { least: 0, most: 0 },
    expected: 0,
    weapon,
  };
}

/** Damage after armour: at least 1. */
function through(damage: number, armour: number): number {
  return Math.max(1, Math.round(damage) - armour);
}

/** Everything to know about a blow before it is struck. */
export function strikeOdds(bout: Bout, blow: Blow): Odds {
  const { field, content, fight } = bout;
  const { attacker, target, hand = 'main', ability } = blow;
  const from = blow.from ?? attacker;
  const at = blow.at ?? target;
  const weapon = weaponOf(content, attacker, hand);
  if (!weapon) return impossible('There is no weapon in that hand.');
  if (target.state !== 'standing' && target.state !== 'downed') {
    return impossible('They are out of the fight.', weapon);
  }

  const distance = apart(from, at);
  const above = footing(field, from.x, from.z) - footing(field, at.x, at.z);
  const ranged = weapon.range !== null;
  const reasons: Reason[] = [];
  /** Notes a reason, unless it changes nothing. */
  const because = (id: Reason['id'], text: string, amount: number): void => {
    if (amount !== 0) reasons.push({ id, text, amount });
  };

  if (weapon.range) {
    const farther = above >= HIGH_GROUND ? HIGH_GROUND_RANGE : 1;
    if (distance > weapon.range.far * farther) return impossible('Too far away.', weapon);
    if (isDeep(field, from)) return impossible('Not while swimming.', weapon);
    if (distance > weapon.range.good * farther) because('far', 'Long shot', SITUATION.farShot);
  } else {
    if (distance > weapon.reach + 0.01) return impossible('Out of reach.', weapon);
    if (Math.abs(above) > CLIMB_REACH) {
      return impossible(above > 0 ? 'Too far below.' : 'Too far above.', weapon);
    }
  }
  const view = viewBetween(field, from, attacker.height, at, target.height);
  if (view.cover === 'full') {
    return impossible(
      view.behind ? `Hidden behind ${view.behind.name}.` : 'Hidden by the lie of the land.',
      weapon,
    );
  }
  if (fight.dark && distance > DARK_NEAR && !isLitUp(bout, target, at)) {
    if (distance > DARK_SIGHT) return impossible('Too dark to see them.', weapon);
    because('dark', 'Darkness', SITUATION.dark);
  }

  const skill = skillWith(attacker, weapon);
  because('skill', `Skill with ${weapon.skill === 'melee' ? 'arms' : 'a bow'}`, skill * PER_POINT);
  if (ability?.aim) because('aim', ability.aim > 0 ? 'Careful aim' : 'Hard to do', ability.aim);
  because(
    'defence',
    'Quickness of the target',
    -(target.attributes.grace + BASE_DEFENCE) * PER_POINT,
  );
  if (target.state === 'standing') {
    const { shield, parry } = defenceHeld(gripOf(target), content);
    if (shield) because('shield', shield.name, -shield.defence * PER_POINT);
    if (!ranged) because('parry', 'A weapon that parries', -parry * PER_POINT);
    if (has(target, 'guarding')) because('guard', 'On guard', SITUATION.guarding);
    if (has(target, 'marked')) because('marked', 'Weak spot known', SITUATION.marked);
    if (has(target, 'blinded')) because('unseeing', 'They cannot see', SITUATION.unseeing);
    if (has(target, 'stunned')) because('stunned', 'Stunned', SITUATION.stunned);
    if (has(target, 'prone')) {
      because('prone', 'Knocked down', ranged ? SITUATION.proneFar : SITUATION.proneClose);
    }
  } else {
    because('downed', 'Lying helpless', SITUATION.downed);
  }
  if (ranged) {
    if (view.cover === 'half' && !ability?.seesPast) {
      because(
        'cover',
        view.behind ? `Half behind ${view.behind.name}` : 'Half hidden by the ground',
        SITUATION.halfCover,
      );
    }
    if (above >= HIGH_GROUND) because('height', 'High ground', SITUATION.highGround);
    if (-above >= HIGH_GROUND) because('height', 'Shooting uphill', SITUATION.lowGround);
    const near = standing(fight, otherSide(attacker.side)).some(
      (enemy) => isAble(enemy) && apart(enemy, from) <= CROWDING,
    );
    if (isHasty(bout, attacker, from)) {
      because('hasty', 'In haste, after so long a walk', SITUATION.hasty);
    }
    if (near) because('crowded', 'An enemy at arm’s length', SITUATION.crowded);
  } else if (isFlanked(bout, attacker, from, at)) {
    because('flanked', 'Flanked', SITUATION.flanked);
  }
  if (isDeep(field, from)) because('swimming', 'Swimming', SITUATION.swimming);
  if (has(attacker, 'marked')) because('read', 'Their blows are known', SITUATION.read);
  if (has(attacker, 'blinded')) because('blinded', 'Blinded', SITUATION.blinded);

  const raw = reasons.reduce((sum, r) => sum + r.amount, EVEN_CHANCE);
  const chance = Math.max(LEAST, Math.min(SUREST, raw));

  const strength = Math.floor(skill / 2) * (hand === 'off' ? OFF_HAND_SKILL : 1);
  const damage = (weapon.power + strength) * (ability?.damage ?? 1);
  const armour = has(target, 'marked') ? 0 : Math.max(0, target.armour - weapon.pierce);
  const least = through(damage * (1 - SPREAD), armour);
  const most = through(damage * (1 + SPREAD), armour);
  const critical = {
    least: through(damage * (1 - SPREAD) * CRITICAL_FACTOR, 0),
    most: through(damage * (1 + SPREAD) * CRITICAL_FACTOR, 0),
  };
  const criticalChance = has(target, 'marked') ? MARKED_CRITICAL : CRITICAL_CHANCE;
  const usual = (least + most) / 2;
  const best = (critical.least + critical.most) / 2;
  return {
    problem: undefined,
    chance,
    base: EVEN_CHANCE,
    reasons,
    least,
    most,
    criticalChance,
    critical,
    expected: (chance / 100) * (usual + ((best - usual) * criticalChance) / 100),
    weapon,
  };
}

/** Which reasons can turn a blow aside, in the order they are tried, and how it looks. */
const FOILS: Readonly<Partial<Record<Reason['id'], Foil>>> = {
  cover: 'cover',
  shield: 'shield',
  guard: 'guard',
  parry: 'parry',
  blinded: 'blind',
  dark: 'dark',
  far: 'far',
};

/**
 * What kept a missed blow from landing: the reason without which that same
 * roll would have hit. A shield worth 9% turns aside 9 blows in 100.
 */
export function foilOf(odds: Odds, roll: number): Foil {
  let chance = odds.chance;
  for (const [id, foil] of Object.entries(FOILS)) {
    const amount = odds.reasons.find((r) => r.id === id)?.amount ?? 0;
    if (amount >= 0) continue;
    chance -= amount;
    if (roll <= chance) return foil;
  }
  return 'dodge';
}
