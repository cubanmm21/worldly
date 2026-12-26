/**
 * Turns: beginning a fight, whose turn it is and what it brings, and how a
 * fight ends. A fight always ends: if nobody is hurt for long enough, both
 * sides draw off.
 *
 * Depends on: character.ts (tests), dice.ts, rng.ts (type); battle.ts, ground.ts, conditions.ts, field.ts, fight.ts,
 * odds.ts, wounds.ts of this folder.
 */
import { chanceOfSuccess, rollTest } from '../character';
import { Dice } from '../dice';
import type { RngState } from '../rng';
import { UNTIL_TURNS_END } from './conditions';
import { advance } from './battle';
import type { BattleState } from './battleData';
import type { FightEvent } from './events';
import { apart, isDeep, toward, type Battlefield, type Spot } from './field';
import {
  currentFighter,
  has,
  isPlayed,
  otherSide,
  SIDES,
  standing,
  type Fight,
  type FightContent,
  type Fighter,
  type Fray,
  type Side,
} from './fight';
import { bareGround, burnOn, BURNING, isBurning, over, type Ground } from './ground';
import { HIGH_GROUND, sees } from './odds';
import { roomNear } from './pushing';
import { BLEEDING, harm, hasten, lose, mayRise, tryToRise } from './wounds';

/** Initiative is Grace and a die with this many sides. */
const INITIATIVE_DIE = 10;
/** Added to the initiative of a side that was not noticed: all of them act first. */
const UNNOTICED_BONUS = 100;
/** Rounds without anyone being hurt after which both sides draw off. */
const QUIET_ROUNDS = 8;
/** Whoever flees is away when every enemy is at least this far, in metres. */
export const ESCAPE_DISTANCE = 16;
/** Whoever flees and comes this near to the edge of the battlefield is away at once, in metres. */
const EDGE = 1.5;
/** Staying above deep water is an Athletics test against this, and more for armour. */
const SWIM_DIFFICULTY = 8;
/** Every so many kilograms make it harder by one. */
const WEIGHT_PER_DIFFICULTY = 3;
/** Damage from going under. */
const DROWNING_DAMAGE = 5;
/** Getting up takes this share of a turn's movement. */
const GETTING_UP = 0.5;
/** Noticing someone who comes on quietly, before anything makes it harder or easier. */
const NOTICE_DIFFICULTY = 13;
/** Whoever fights this near is heard, even around a corner or in the dark, in metres. */
const HEARING = 10;
/** What makes it harder to notice them: less for them to reach. */
const NOTICE = { dark: -5, trees: -3, above: -3 } as const;

/** What a fight begins with. */
export interface FightStart {
  /** The dice of the game. `Fight.rng` goes back to the game afterwards. */
  readonly rng: RngState;
  /** The middle of the battlefield. */
  readonly centre: Spot;
  readonly dark: boolean;
  /** Everyone in it, from fighters.ts. At least one for each side. */
  readonly fighters: readonly Fighter[];
  /** The side that was not noticed, if any. */
  readonly unnoticed?: Side | undefined;
  /** The battle that it is part of, and the things on its ground (`openBattle`). */
  readonly battle?: BattleState | undefined;
  readonly ground?: Ground | undefined;
}

/** A fight after something happened, and what happened. */
export interface Step {
  readonly fight: Fight;
  readonly events: FightEvent[];
}

/**
 * The chance, in percent, that a side comes upon another without being noticed:
 * a Stealth test by its clumsiest member, easier by night, under trees, and from
 * above.
 */
export function chanceUnnoticed(
  comers: readonly Fighter[],
  watchers: readonly Fighter[],
  how: { readonly dark: boolean; readonly trees: boolean; readonly above: number },
): number {
  const stealth = Math.min(...comers.map((f) => f.bonuses.stealth));
  const watch = Math.max(...watchers.map((f) => f.attributes.wits));
  const difficulty =
    NOTICE_DIFFICULTY +
    watch +
    (how.dark ? NOTICE.dark : 0) +
    (how.trees ? NOTICE.trees : 0) +
    (how.above >= HIGH_GROUND ? NOTICE.above : 0);
  return chanceOfSuccess(stealth, difficulty);
}

/** Begins a fight, up to the first decision of the first fighter. */
export function beginFight(start: FightStart, land: Battlefield, content: FightContent): Step {
  for (const side of SIDES) {
    if (!start.fighters.some((f) => f.side === side && f.state === 'standing')) {
      throw new Error(`Nobody stands on the side "${side}".`);
    }
  }
  const dice = new Dice(start.rng);
  const fighters = structuredClone(start.fighters) as Fighter[];
  const order = fighters
    .map((f) => ({
      id: f.id,
      initiative:
        f.attributes.grace +
        dice.int(1, INITIATIVE_DIE) +
        (f.side === start.unnoticed ? UNNOTICED_BONUS : 0),
    }))
    .sort((a, b) => b.initiative - a.initiative);
  const fight: Fight = {
    rng: start.rng,
    centre: { x: start.centre.x, z: start.centre.z },
    dark: start.dark,
    round: 1,
    order: order.map((o) => o.id),
    turn: 0,
    fighters,
    known: { party: [], foes: [] },
    ground: structuredClone(start.ground ?? bareGround()),
    battle: start.battle ? structuredClone(start.battle) : null,
    quietRounds: 0,
    hurtThisRound: false,
    ending: null,
  };
  const field = over(land, fight, content.props);
  // Nobody begins inside a wall or on top of someone else.
  for (const f of fighters) Object.assign(f, roomNear({ fight, field, content }, f, f));
  // Everyone knows at first where their enemies are: that is why there is a fight.
  for (const side of SIDES) {
    fight.known[side] = fighters
      .filter((f) => f.side !== side)
      .map(({ id, x, z }) => ({ id, x, z }));
    // They face the middle of the other side.
    const enemies = fighters.filter((f) => f.side !== side);
    const middle = {
      x: enemies.reduce((sum, f) => sum + f.x, 0) / enemies.length,
      z: enemies.reduce((sum, f) => sum + f.z, 0) / enemies.length,
    };
    for (const f of fighters) if (f.side === side) face(f, middle);
  }
  const events: FightEvent[] = [{ type: 'began', order, first: start.unnoticed ?? null }];
  const fray: Fray = { fight, field, content, dice, events };
  startTurn(fray);
  finish(fray);
  return { fight, events };
}

/** Turns someone to face a spot. */
export function face(who: Fighter, spot: Spot): void {
  if (apart(who, spot) < 1e-6) return;
  const direction = toward(who, spot);
  who.faceX = direction.x;
  who.faceZ = direction.z;
}

/** Puts the dice back and remembers who has been seen or heard. Every step ends with this. */
export function finish(fray: Fray): void {
  const { fight, dice } = fray;
  fight.rng = dice.state;
  if (fight.ending) return;
  for (const side of SIDES) {
    const watchers = standing(fight, side);
    fight.known[side] = fight.known[side].flatMap((known) => {
      const enemy = fight.fighters.find((f) => f.id === known.id);
      if (!enemy || (enemy.state !== 'standing' && enemy.state !== 'downed')) return [];
      return watchers.some((w) => apart(w, enemy) <= HEARING || sees(fray, w, enemy))
        ? [{ id: enemy.id, x: enemy.x, z: enemy.z }]
        : [known];
    });
  }
}

/** Ends the turn under way and begins the next one that needs a decision. */
export function endTurn(fray: Fray): void {
  if (fray.fight.ending) return;
  nextInOrder(fray);
  startTurn(fray);
}

/** Moves on to the next in the order, and to the next round after the last. */
function nextInOrder(fray: Fray): void {
  const { fight, events, content } = fray;
  const who = currentFighter(fight);
  const isThere = who.state === 'standing' || who.state === 'downed';
  if (isThere && isBurning(fight.ground, content.props, who)) {
    harm(fray, who, BURNING.standing, 'burn', null);
  }
  for (const id of UNTIL_TURNS_END) {
    const condition = who.conditions.find((c) => c.id === id);
    if (!condition) continue;
    if (condition.turns > 1) condition.turns -= 1;
    else lose(fray, who, id);
  }
  fight.turn += 1;
  if (fight.turn < fight.order.length) return;
  fight.turn = 0;
  fight.round += 1;
  fight.quietRounds = fight.hurtThisRound ? 0 : fight.quietRounds + 1;
  fight.hurtThisRound = false;
  events.push({ type: 'round', round: fight.round });
  burnOn(fray);
}

/** Begins turns until someone can decide something, or the fight is over. */
function startTurn(fray: Fray): void {
  while (!checkEnding(fray)) {
    if (beginOwnTurn(fray, currentFighter(fray.fight))) return;
    nextInOrder(fray);
  }
}

/** Begins one fighter's turn. Returns whether they have anything to decide. */
function beginOwnTurn(fray: Fray, who: Fighter): boolean {
  const { events, field } = fray;
  if (who.state === 'downed') {
    if (mayRise(fray, who)) {
      tryToRise(fray, who);
    }
    if (who.state === 'downed') {
      if (!who.steadied) hasten(fray, who, 1);
      return false;
    }
  }
  if (who.state !== 'standing') return false;
  if (has(who, 'fleeing') && isAway(fray, who)) {
    escape(fray, who);
    return false;
  }
  for (const past of ['guarding', 'holding', 'fleeing', 'drumming'] as const) lose(fray, who, past);
  who.stamina = Math.min(who.maxStamina, who.stamina + 1);
  Object.assign(who, { movement: who.speed, action: true, quick: true, reaction: true });

  const bleeding = who.conditions.find((c) => c.id === 'bleeding');
  if (bleeding) {
    harm(fray, who, BLEEDING.damage, 'bleeding', null);
    bleeding.turns -= 1;
    if (bleeding.turns < 1) lose(fray, who, 'bleeding');
  }
  if (who.state === 'standing' && isDeep(field, who)) {
    const difficulty = SWIM_DIFFICULTY + Math.floor(who.weight / WEIGHT_PER_DIFFICULTY);
    if (!rollTest(fray.dice, who.bonuses.athletics, difficulty)) {
      harm(fray, who, DROWNING_DAMAGE, 'water', null);
    }
  }
  if (who.state !== 'standing') return false;
  if (has(who, 'stunned')) {
    lose(fray, who, 'stunned');
    Object.assign(who, { movement: 0, action: false, quick: false });
    events.push({ type: 'turn-lost', who: who.id, why: 'stunned' });
    return false;
  }
  events.push({ type: 'turn', who: who.id });
  if (has(who, 'prone')) {
    lose(fray, who, 'prone');
    who.movement *= GETTING_UP;
  }
  if (has(who, 'pinned')) who.movement = 0;
  return true;
}

/** Whether someone who flees is far enough from everyone who could follow. */
export function isAway(fray: Pick<Fray, 'fight' | 'field'>, who: Fighter): boolean {
  return (
    isAtEdge(fray, who) ||
    standing(fray.fight, otherSide(who.side)).every((e) => apart(e, who) >= ESCAPE_DISTANCE)
  );
}

/** Whether a spot lies at the edge of the battlefield, seen from its middle. */
export function isAtEdge({ fight, field }: Pick<Fray, 'fight' | 'field'>, spot: Spot): boolean {
  const out = toward(fight.centre, spot);
  return !field.holds(spot.x + out.x * EDGE, spot.z + out.z * EDGE);
}

/** Someone gets away. */
export function escape(fray: Fray, who: Fighter): void {
  who.state = 'escaped';
  who.conditions = [];
  fray.events.push({ type: 'escaped', who: who.id, at: { x: who.x, z: who.z } });
}

/** Ends the fight if it is decided. Returns whether it has ended. */
export function checkEnding(fray: Fray): boolean {
  const { fight, content, events } = fray;
  if (fight.ending) return true;
  // A battle ends when nothing more is to come of it.
  const goesOn = advance(fray);
  const party = fight.fighters.filter(isPlayed);
  const enemies = standing(fight, 'foes');
  // Whoever is down is not lost while friends still stand over them.
  const guarded = standing(fight, 'party').length > 0;
  const upright = party.some(
    (f) => f.state === 'standing' || mayRise(fray, f) || (guarded && f.state === 'downed'),
  );
  let kind: NonNullable<Fight['ending']>['kind'];
  if (!upright) {
    if (party.some((f) => f.state === 'escaped')) kind = 'fled';
    else kind = party.some((f) => f.state === 'yielded') ? 'yielded' : 'lost';
    // Everyone went down in the same moment: nobody is left to finish anyone off.
    if (enemies.length === 0) kind = 'won';
  } else if (goesOn) return false;
  else if (enemies.length === 0 || fight.battle) kind = 'won';
  else if (fight.quietRounds >= QUIET_ROUNDS) kind = 'parted';
  else return false;
  const robbed =
    kind === 'lost' &&
    !party.every((f) => f.kept) &&
    enemies.some((f) => f.foeId !== null && (content.foes[f.foeId]?.robs ?? false));
  const flag = kind === 'won' && fight.battle && content.battles[fight.battle.id]?.won;
  if (flag) fight.battle?.flags.push(flag);
  fight.ending = { kind, robbed };
  events.push({ type: 'ended', ending: { kind, robbed } });
  return true;
}
