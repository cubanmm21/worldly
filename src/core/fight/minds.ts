/**
 * Minds: what a fighter decides who is not the player. A decision samples
 * places they can reach and things to do from there, and scores them with the
 * same functions that show the player their odds. Nobody knows more than their
 * side has seen: an enemy out of sight is where they were last seen.
 *
 * A decision never uses the dice of the fight, so it cannot know what they will
 * bring; its own small doubts come from a separate, equally repeatable draw.
 *
 * All scores are in points of health: what a plan is expected to take from the
 * enemy, less what it is expected to cost.
 *
 * Depends on: dice.ts, rng.ts, and every rule of this folder.
 */
import { Dice } from '../dice';
import { seedRng } from '../rng';
import type { Ability } from './abilities';
import { abilityOf, planCharge, problemWithStance, shoveOdds, whirlTargets } from './acting';
import type { FightAction } from './acting';
import { apart, isDeep, toward, type Spot } from './field';
import {
  carriesLight,
  currentFighter,
  fighterOf,
  has,
  isAble,
  standing,
  weaponOf,
  type Bout,
  type Fighter,
} from './fight';
import { isBurning, over } from './ground';
import { isFree, planMove, reachOf, stepToward, type Reach } from './moving';
import { strikeOdds } from './odds';
import { predictPush, pushDamage } from './pushing';
import { fireWorth, hearsDrum, helpFriend, likes, roleOf } from './roles';
import { ARM_REACH, hinderOdds, mends, planBurst, problemWithMending } from './tricks';
import { ESCAPE_DISTANCE, isAtEdge } from './turns';

/** The most enemies that anyone thinks about: the nearest. */
const MOST_ENEMIES = 7;
/** The most places looked at besides those next to an enemy. */
const PLACES = 36;
/** The most places looked at around each enemy in reach. */
const PLACES_AROUND = 14;
/** The best places, for which the way there is worked out too. */
const FINALISTS = 6;
/** Places looked at between two pauses. */
const AT_ONCE = 12;

/** What matters, in points of health. */
const WORTH = {
  /** Bringing someone down, times the chance of it. */
  kill: 8,
  /** Going for someone who is already hurt, times the share of health they lost. */
  wounded: 3,
  /** Keeping people away from the leader. */
  leader: 3,
  /** Putting someone into deep water, or on their back. */
  splash: 6,
  prone: 3,
  /** Keeping someone who fights hand to hand where they are, if they cannot reach anyone. */
  pinned: 5,
  /** Going near fire, for those who fear it. */
  fire: -7,
  /** Standing where a shove would send them over a ledge or into water. */
  ledge: -4,
  /** Each point of stamina, which may be needed later. */
  stamina: 0.25,
  /** Each metre walked, so that nobody wanders for nothing. */
  metre: -0.05,
} as const;
/** The share of the harm a place may bring that counts against it: from afar, and close by. */
const CAUTION = { ranged: 0.6, melee: 0.35 } as const;
/** How much doubt the least cunning adds, in points. */
const DOUBT = 8;
/** How many more blows are struck while a weak spot is known, about. */
const MARKED_BLOWS = 2;
/** A trick must be worth this much, or being on guard is better. */
const WORTH_A_TRICK = 1;
/** The share of an enemy's blow that goes wrong when they are blinded. */
const BLIND_SHARE = 0.5;
/** The share of an enemy's blow that is avoided by walking away from them while they lie. */
const PRONE_SHARE = 0.7;
/** The share of a blow that counts against staying where an enemy can come. */
const STAYING_SHARE = 0.5;
/** Metres one must still have to get away from someone who lies on the ground. */
const GETAWAY = 5;
/** A place must be better by this much before someone moves only to be safer. */
const WORTH_MOVING = 1.5;
/** An enemy this near makes an archer think of their knife, and makes fleeing hard, in metres. */
const CLOSE = 2.5;

/** What decides whether someone stays: how fear is counted, in points of nerve. */
const FEAR = {
  /** For all of one's health lost. */
  wounds: 75,
  /** For a side with nothing left against one that is whole. */
  outmatched: 45,
  /** Below this share of health someone gives up rather than runs. */
  yields: 0.35,
  /** The most that chance adds. */
  chance: 20,
  /** What a leader who still stands is worth to the others. */
  leader: 20,
} as const;

/** How a mind works. Members of the party who are played by a mind never lose heart. */
interface Temper {
  readonly nerve: number;
  readonly cunning: number;
  readonly fearsFire: boolean;
  readonly canYield: boolean;
}
const STEADFAST: Temper = { nerve: 1000, cunning: 100, fearsFire: false, canYield: false };

/** What to do somewhere, and what it is worth. */
interface Deed {
  readonly action: FightAction | undefined;
  readonly value: number;
}
const NOTHING: Deed = { action: undefined, value: 0 };

/** A place, what to do there, and what both are worth. */
interface Option extends Deed {
  readonly place: Spot;
  readonly cost: number;
}

/**
 * Decides what the fighter whose turn it is does next: one or more actions, to
 * be done in order. When one of them turns out not to be allowed, because an
 * enemy was not where they were last seen or a blow on the way changed things,
 * or when all are done and the turn is not over, ask again.
 *
 * It pauses often, so that a decision can be spread over several frames.
 */
export function* decide(given: Bout): Generator<void, FightAction[], void> {
  const { fight } = given;
  const bout: Bout = { ...given, field: over(given.field, fight, given.content.props) };
  const me = currentFighter(fight);
  const temper = temperOf(bout, me);
  const dice = new Dice(seedRng(`mind:${fight.rng.join(':')}`));
  const all = knownEnemies(bout, me);
  // In a crowd only those nearby are worth a thought.
  const enemies =
    all.length > MOST_ENEMIES
      ? all.sort((a, b) => apart(a, me) - apart(b, me)).slice(0, MOST_ENEMIES)
      : all;
  const end: FightAction = { type: 'end' };
  if (enemies.length === 0) return [end];

  if (has(me, 'fleeing')) {
    const away = wayOut(bout, me, enemies);
    return away ? [{ type: 'move', to: away }, end] : [end];
  }
  if (fight.battle?.rout && me.side === 'foes') {
    return me.action && !has(me, 'pinned') ? [{ type: 'flee' }] : rest(me);
  }
  if (me.quick && me.draughts > 0 && me.health < me.maxHealth / 2) return [{ type: 'drink' }];
  if (me.quick && me.health < me.maxHealth / 2) {
    const wind = readyFor(bout, me).find((a) => a.does === 'mend' && a.takes === 'quick');
    if (wind && !problemWithMending(me, wind, me)) {
      return [{ type: 'ability', abilityId: wind.id }];
    }
  }
  if (!me.action) return yield* afterwards(bout, me, enemies);

  if (!has(me, 'pinned') && losesHeart(bout, me, all, temper, dice)) {
    const cornered = enemies.some((e) => apart(e, me) <= CLOSE);
    if (temper.canYield && cornered && me.health <= me.maxHealth * FEAR.yields) {
      return [{ type: 'yield' }];
    }
    return [{ type: 'flee' }];
  }

  const isAlone = !enemies.some((e) => apart(e, me) <= CLOSE);
  if (roleOf(bout, me) === 'drummer' && isAlone) return [{ type: 'drum' }, ...rest(me)];

  const insight = markWorthMaking(bout, me, enemies) ?? blindingWorthDoing(bout, me, enemies);
  if (insight) return [insight];

  const reach = reachOf(bout, me);
  yield;
  const help = helpFriend(bout, me, reach);
  if (help) return help;
  // What is in hand first; something else only if that gets them nowhere.
  let best = yield* bestOption(bout, me, enemies, reach, temper, dice);
  let grip = me.grip;
  const crowded = enemies.some((e) => apart(e, me) <= CLOSE);
  if (me.quick && me.grips.length > 1 && (!best?.action || (crowded && isShooter(bout, me)))) {
    for (let g = 0; g < me.grips.length; g++) {
      if (g === me.grip) continue;
      const other: Fighter = { ...me, grip: g };
      const option = yield* bestOption(bout, other, enemies, reach, temper, dice);
      if (option?.action && option.value > (best?.action ? best.value : -Infinity)) {
        [best, grip] = [option, g];
      }
    }
  }
  let hands: FightAction[] = grip === me.grip ? [] : [{ type: 'switch', grip }];
  // Would it be better still if nobody could strike at them on the way?
  const slip = readyFor(bout, me).find((a) => a.gives?.condition === 'nimble');
  if (slip && crowded && hands.length === 0) {
    const nimble = { ...me, conditions: [...me.conditions, { id: 'nimble' as const, turns: 1 }] };
    const option = yield* bestOption(bout, nimble, enemies, reach, temper, dice);
    if (option?.action && option.value > (best?.action ? best.value : -Infinity) + WORTH_A_TRICK) {
      best = option;
      hands = [{ type: 'ability', abilityId: slip.id }];
    }
  }
  if (best?.action) {
    const { place, action } = best;
    return apart(place, me) < 0.01
      ? [...hands, action]
      : [...hands, { type: 'move', to: { x: place.x, z: place.z } }, action];
  }
  return yield* comeCloser(bout, me, enemies, reach, best);
}

/** The abilities someone could pay for now. */
function readyFor({ content }: Bout, me: Fighter): Ability[] {
  return me.abilities.flatMap((id) => {
    const ability = content.abilities[id];
    return ability && me[ability.takes] && me.stamina >= ability.stamina ? [ability] : [];
  });
}

/** Reading the enemy whom it helps most to know, if it is worth it. */
function markWorthMaking(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
): FightAction | undefined {
  const reading = readyFor(bout, me).find(
    (a) => a.does === 'hinder' && a.takes === 'quick' && a.gives?.condition === 'marked',
  );
  if (!reading) return undefined;
  const reach = me.speed + (weaponOf(bout.content, me)?.reach ?? 0);
  let best: { readonly id: string; readonly value: number } | undefined;
  for (const enemy of enemies) {
    const away = apart(me, enemy);
    if (isLost(bout, enemy) || (!isShooter(bout, me) && away > reach)) continue;
    if (hinderOdds(bout, me, reading, enemy).problem) continue;
    // As if both stood where a blow can be struck.
    const from = isShooter(bout, me) ? me : { x: enemy.x + 1, z: enemy.z };
    const known: Fighter = { ...enemy, conditions: [{ id: 'marked', turns: 1 }] };
    const now = strikeOdds(bout, { attacker: me, target: enemy, from }).expected;
    const then = strikeOdds(bout, { attacker: me, target: known, from }).expected;
    // Whoever is nearly down needs no study.
    const blows = Math.min(MARKED_BLOWS, enemy.health / Math.max(1, then));
    const value = (then - now) * blows - away * 0.1;
    if (value > (best?.value ?? WORTH_A_TRICK)) best = { id: enemy.id, value };
  }
  return best && { type: 'ability', abilityId: reading.id, targetId: best.id };
}

/** Blinding the enemy beside whom it is most dangerous to stand, if it is worth it. */
function blindingWorthDoing(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
): FightAction | undefined {
  const blinding = readyFor(bout, me).find(
    (a) => a.does === 'hinder' && a.takes === 'quick' && a.gives?.condition === 'blinded',
  );
  if (!blinding) return undefined;
  let best: { readonly id: string; readonly value: number } | undefined;
  for (const enemy of enemies) {
    if (isLost(bout, enemy)) continue;
    const odds = hinderOdds(bout, me, blinding, enemy);
    if (odds.problem) continue;
    const value = harmFrom(bout, enemy, me) * BLIND_SHARE * (odds.chance / 100);
    if (value > (best?.value ?? WORTH_A_TRICK)) best = { id: enemy.id, value };
  }
  return best && { type: 'ability', abilityId: blinding.id, targetId: best.id };
}

/** What an enemy is expected to do to someone in one turn, when nothing keeps them from it. */
function harmFrom(bout: Bout, enemy: Fighter, target: Fighter): number {
  const from = isShooter(bout, enemy) ? enemy : { x: target.x + 1, z: target.z };
  return strikeOdds(bout, { attacker: enemy, target, from }).expected;
}

/**
 * What it is worth to leave an enemy with a condition, to someone who has some
 * metres left to walk afterwards.
 */
function worthOf(
  bout: Bout,
  me: Fighter,
  enemy: Fighter,
  gives: NonNullable<Ability['gives']>,
  left: number,
): number {
  if (has(enemy, gives.condition)) return 0;
  switch (gives.condition) {
    case 'prone':
      // It keeps them from striking back only if there is somewhere to go.
      return isShooter(bout, enemy) || left < GETAWAY
        ? WORTH.prone
        : harmFrom(bout, enemy, me) * PRONE_SHARE;
    case 'blinded':
      return harmFrom(bout, enemy, me) * BLIND_SHARE * gives.turns;
    case 'pinned':
      // Whoever shoots, or is near enough to strike, loses little by standing still.
      return isShooter(bout, enemy) || apart(enemy, me) <= CLOSE ? 0 : WORTH.pinned;
    default:
      return 0;
  }
}

/**
 * What it costs to stay at a place after acting there, instead of drawing back:
 * whoever fights hand to hand comes and strikes. Whoever is there already does
 * so in any case.
 */
function stayingAt(bout: Bout, me: Fighter, place: Spot, enemies: readonly Fighter[]): number {
  let sum = 0;
  for (const enemy of enemies) {
    const away = apart(enemy, place);
    if (isShooter(bout, enemy) || away <= CLOSE || away > metresToStrike(bout, enemy)) continue;
    sum += harmFrom(bout, enemy, me) * STAYING_SHARE;
  }
  return sum;
}

/** How far off someone can be and still be struck by an enemy on their next turn. */
function metresToStrike(bout: Bout, enemy: Fighter): number {
  const metres = has(enemy, 'pinned') ? 0 : enemy.speed * (has(enemy, 'prone') ? 0.5 : 1);
  return metres + (weaponOf(bout.content, enemy)?.reach ?? 0);
}

/** The temper of a fighter. */
function temperOf({ content }: Bout, me: Fighter): Temper {
  const foe = me.foeId === null ? undefined : content.foes[me.foeId];
  if (foe && me.ally) return { ...STEADFAST, cunning: foe.cunning };
  return foe ? { ...foe, canYield: foe.kind === 'person' } : STEADFAST;
}

/** The enemies this side knows of, each where they were last seen. */
function knownEnemies({ fight }: Bout, me: Fighter): Fighter[] {
  return fight.known[me.side].flatMap((known) => {
    const enemy = fight.fighters.find((f) => f.id === known.id);
    return enemy?.state === 'standing' ? [{ ...enemy, x: known.x, z: known.z }] : [];
  });
}

/**
 * Whether an enemy may have moved since they were last seen. Such a one can be
 * looked for, but not planned against.
 */
function isLost({ fight }: Bout, enemy: Fighter): boolean {
  return apart(fighterOf(fight, enemy.id), enemy) > 0.01;
}

/** Whether someone fights from afar with what they hold. */
function isShooter({ content }: Bout, who: Fighter): boolean {
  return Boolean(weaponOf(content, who)?.range);
}

/** Whether someone has had enough. */
function losesHeart(
  { fight, field, content }: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
  temper: Temper,
  dice: Dice,
): boolean {
  if (temper === STEADFAST || me.ally || hearsDrum({ fight, field, content }, me)) return false;
  const lost = 1 - me.health / me.maxHealth;
  const mine = standing(fight, me.side);
  const strength = (list: readonly Fighter[]): number => list.reduce((sum, f) => sum + f.health, 0);
  const balance = strength(mine) / Math.max(1, strength(enemies));
  const fear =
    lost * FEAR.wounds +
    Math.max(0, 1 - balance) * FEAR.outmatched +
    dice.int(0, FEAR.chance) -
    FEAR.chance / 2;
  const led = mine.some(
    (f) => f.id !== me.id && f.foeId !== null && (content.foes[f.foeId]?.leader ?? false),
  );
  return fear > temper.nerve + (led ? FEAR.leader : 0);
}

/** The best place in reach to run to: away from everyone, and off the field if possible. */
function wayOut(bout: Bout, me: Fighter, enemies: readonly Fighter[]): Spot | undefined {
  const goal = me.side === 'foes' ? bout.fight.battle?.rout : null;
  const farFrom = (spot: Spot): number => Math.min(...enemies.map((e) => apart(e, spot)));
  let best: { spot: Spot; score: number } | undefined;
  for (const spot of reachOf(bout, me).spots) {
    if (!isFree(bout, me, spot)) continue;
    const distance = farFrom(spot);
    const score =
      Math.min(distance, ESCAPE_DISTANCE + 2) +
      (isAtEdge(bout, spot) ? ESCAPE_DISTANCE : 0) -
      // A broken band runs one way, whoever stands in it.
      (goal ? apart(goal, spot) * 2 : 0);
    if (score > (best?.score ?? -Infinity)) best = { spot, score };
  }
  return best && apart(best.spot, me) > 0.1 ? { x: best.spot.x, z: best.spot.z } : undefined;
}

/** Places worth looking at: here, around every enemy, and some spread over the rest. */
function placesFor(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
  reach: Reach,
): { x: number; z: number; cost: number }[] {
  const weapon = weaponOf(bout.content, me);
  const picked = new Set(reach.spots.slice(0, 1));
  const fits = (s: Spot): boolean => isFree(bout, me, s) && !isDeep(bout.field, s);
  if (weapon && !weapon.range) {
    for (const enemy of enemies) {
      const around = reach.spots.filter((s) => apart(s, enemy) <= weapon.reach && fits(s));
      const every = Math.max(1, Math.ceil(around.length / PLACES_AROUND));
      around.forEach((s, i) => i % every === 0 && picked.add(s));
    }
  }
  // Those who shoot gain the most from a choice of places.
  const spread = weapon?.range ? PLACES : PLACES / 3;
  const every = Math.max(1, Math.floor(reach.spots.length / spread));
  for (let i = every - 1; i < reach.spots.length; i += every) {
    const spot = reach.spots[i];
    if (spot && fits(spot)) picked.add(spot);
  }
  return [...picked];
}

/** The best place to go and thing to do, as far as this mind can tell. */
function* bestOption(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
  reach: Reach,
  temper: Temper,
  dice: Dice,
): Generator<void, Option | undefined, void> {
  const danger = dangerFor(bout, me, enemies);
  const liked = likes(bout, me, enemies);
  const options: Option[] = [];
  let looked = 0;
  for (const place of placesFor(bout, me, enemies, reach)) {
    if (++looked % AT_ONCE === 0) yield;
    const deed = bestDeed(bout, me, place, enemies, place.cost);
    let value = deed.value - danger(place) + liked(place) + place.cost * WORTH.metre;
    if (
      temper.fearsFire &&
      enemies.some((e) => carriesLight(bout.content, e) && apart(e, place) < 3)
    ) {
      value += WORTH.fire;
    }
    options.push({ ...deed, value, place, cost: place.cost });
  }
  // Acting beats hiding: a place where nothing can be done is only a last resort.
  const acting = options.filter((o) => o.action);
  const field = (acting.length > 0 ? acting : options).sort((a, b) => b.value - a.value);
  let best: Option | undefined;
  for (const option of field.slice(0, FINALISTS)) {
    let { value } = option;
    if (option.cost > 0) {
      const plan = planMove(bout, me, option.place, reach);
      if (plan.problem) continue;
      if (plan.burns) value += WORTH.fire;
      for (const { by, at } of plan.openings) {
        const enemy = enemies.find((e) => e.id === by);
        if (enemy) value -= strikeOdds(bout, { attacker: enemy, target: me, at }).expected;
      }
    }
    if (couldBeShovedOff(bout, me, option.place, enemies)) value += WORTH.ledge;
    value += (dice.int(0, 100) / 100) * DOUBT * (1 - temper.cunning / 100);
    if (value > (best?.value ?? -Infinity)) best = { ...option, value };
  }
  return best;
}

/** What each enemy is expected to do to someone who stands at a place, by the enemy's own odds. */
function dangerFor(bout: Bout, me: Fighter, enemies: readonly Fighter[]): (place: Spot) => number {
  const threats = enemies.filter(isAble).map((enemy) => {
    const shoots = isShooter(bout, enemy);
    // Up close it hardly matters where: as if they already stood here.
    const beside = { x: me.x + 1, z: me.z };
    const blow = shoots
      ? 0
      : strikeOdds(bout, { attacker: enemy, target: me, from: beside, at: me }).expected;
    return { enemy, shoots, blow, near: metresToStrike(bout, enemy) };
  });
  return (place) => {
    let sum = 0;
    for (const { enemy, shoots, blow, near } of threats) {
      if (shoots) {
        sum +=
          strikeOdds(bout, { attacker: enemy, target: me, at: place }).expected * CAUTION.ranged;
      } else if (apart(enemy, place) <= near) sum += blow * CAUTION.melee;
    }
    return sum;
  };
}

/** Whether an enemy near a place could shove someone there over a ledge or into deep water. */
function couldBeShovedOff(
  bout: Bout,
  me: Fighter,
  place: Spot,
  enemies: readonly Fighter[],
): boolean {
  return enemies.some((enemy) => {
    if (apart(enemy, place) > enemy.speed) return false;
    const { fall, splash } = predictPush(
      bout,
      { ...me, x: place.x, z: place.z },
      toward(enemy, place),
      2,
      [enemy.id],
    );
    return splash || (fall?.height ?? 0) > 1.5;
  });
}

/** The best thing to do from a place that costs some movement to get to. */
function bestDeed(
  bout: Bout,
  me: Fighter,
  place: Spot,
  enemies: readonly Fighter[],
  cost: number,
): Deed {
  const here = cost === 0;
  let best = NOTHING;
  const consider = (action: FightAction, value: number): void => {
    if (value > best.value) best = { action, value };
  };
  const leader = standing(bout.fight, me.side).find(
    (f) => f.id !== me.id && f.foeId !== null && bout.content.foes[f.foeId]?.leader,
  );
  /** What it is worth to do an amount of damage to someone, with a chance. */
  const worth = (enemy: Fighter, expected: number, chance: number, most: number): number => {
    const share = most > 0 ? Math.min(1, most / Math.max(1, enemy.health)) : 0;
    return (
      Math.min(expected, enemy.health) +
      (share >= 1 ? (WORTH.kill * chance) / 100 : 0) +
      (1 - enemy.health / enemy.maxHealth) * WORTH.wounded +
      (leader && apart(enemy, leader) <= CLOSE ? WORTH.leader : 0)
    );
  };
  const ready = readyFor(bout, me).filter((a) => a.takes === 'action');
  const left = me.movement - cost;
  const blows = ready.filter((a) => a.does === 'strike' && !problemWithStance(bout, me, a, left));
  for (const enemy of enemies) {
    if (isLost(bout, enemy)) continue;
    const odds = strikeOdds(bout, { attacker: me, target: enemy, from: place });
    if (!odds.problem) {
      consider(
        { type: 'attack', targetId: enemy.id },
        worth(enemy, odds.expected, odds.chance, (odds.least + odds.most) / 2) +
          fireWorth(bout, me, enemy),
      );
    }
    for (const ability of blows) {
      const tried = strikeOdds(bout, { attacker: me, target: enemy, from: place, ability });
      if (tried.problem) continue;
      const most = (tried.least + tried.most) / 2;
      // Whoever goes down of it has no use for the rest.
      const after =
        ability.gives && most < enemy.health ? worthOf(bout, me, enemy, ability.gives, left) : 0;
      consider(
        { type: 'ability', abilityId: ability.id, targetId: enemy.id },
        worth(enemy, tried.expected, tried.chance, most) +
          (after * tried.chance) / 100 -
          ability.stamina * WORTH.stamina -
          (ability.still ? stayingAt(bout, me, place, enemies) : 0),
      );
    }
    if (apart(place, enemy) <= ARM_REACH + enemy.radius) {
      const shove = shoveOdds(bout, me, enemy, undefined, place);
      if (shove.result) {
        const damage = pushDamage(shove.result);
        const { splash, fall } = shove.result;
        const extra = (splash ? WORTH.splash : 0) + ((fall?.height ?? 0) >= 2 ? WORTH.prone : 0);
        // A shove that only makes room is worth nothing to a mind.
        if (damage + extra > 0) {
          consider(
            { type: 'shove', targetId: enemy.id },
            worth(enemy, ((damage + extra) * shove.chance) / 100, shove.chance, damage),
          );
        }
      }
    }
    if (here && abilityOf(bout.content, me, 'charge')) {
      const charge = planCharge(bout, me, enemy);
      const ability = abilityOf(bout.content, me, 'charge');
      if (ability && me.stamina >= ability.stamina && charge.odds && charge.target) {
        consider(
          { type: 'ability', abilityId: ability.id, to: { x: enemy.x, z: enemy.z } },
          worth(charge.target, charge.odds.expected, charge.odds.chance, charge.odds.least) + 1,
        );
      }
    }
  }
  const whirl = here ? abilityOf(bout.content, me, 'whirl') : undefined;
  if (whirl && me.stamina >= whirl.stamina && !isShooter(bout, me)) {
    let sum = 0;
    for (const target of whirlTargets(bout, me)) {
      const odds = strikeOdds(bout, { attacker: me, target, ability: whirl });
      sum += worth(target, odds.expected, odds.chance, odds.least);
    }
    if (sum > 0) consider({ type: 'ability', abilityId: whirl.id }, sum);
  }
  for (const ability of here ? ready : []) {
    const { gives } = ability;
    if (ability.does === 'hinder' && ability.radius !== undefined && gives) {
      for (const enemy of enemies) {
        if (isLost(bout, enemy)) continue;
        const to = { x: enemy.x, z: enemy.z };
        const { problem, caught } = planBurst(bout, me, ability, to);
        if (problem) continue;
        let sum = 0;
        for (const { fighter, odds } of caught) {
          const isFriend = fighter.side === me.side;
          // For a friend it is as bad as it is good for an enemy.
          const value = worthOf(bout, me, fighter, gives, left) * (isFriend ? -1 : 1);
          sum += (value * odds.chance) / 100;
        }
        consider({ type: 'ability', abilityId: ability.id, to }, sum);
      }
    }
    if (ability.does === 'mend') {
      for (const friend of standing(bout.fight, me.side)) {
        if (problemWithMending(me, ability, friend)) continue;
        const gained = Math.min(mends(me, ability), friend.maxHealth - friend.health);
        // Health is worth more to whoever has little left.
        const need = 1 - friend.health / friend.maxHealth;
        const value = gained * need;
        consider({ type: 'ability', abilityId: ability.id, targetId: friend.id }, value);
      }
    }
  }
  return best;
}

/** Nobody can be struck this turn: get nearer, or at least out of harm's way. */
function* comeCloser(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
  reach: Reach,
  safest: Option | undefined,
): Generator<void, FightAction[], void> {
  // Safe: there is at least one enemy, or `decide` would have ended the turn.
  if (has(me, 'pinned')) return rest(me);
  const nearest = [...enemies].sort((a, b) => apart(a, me) - apart(b, me))[0] as Fighter;
  const gap = apart(nearest, me) - (weaponOf(bout.content, me)?.reach ?? 0);
  // Running takes the whole turn, so only from too far away for next turn's walk.
  if (!isShooter(bout, me) && gap > me.movement + me.speed / 2) return [{ type: 'run' }];
  // Where a lost one was last seen there may be nobody: then the middle of it all.
  const goal = isLost(bout, nearest) && gap < 1 ? bout.fight.centre : nearest;
  const step = yield* stepToward(bout, me, goal, reach);
  const burns = step && isBurning(bout.fight.ground, bout.content.props, step);
  if (step && !burns && planMove(bout, me, step, reach).problem === undefined) {
    // Whoever comes around a corner may see someone, and still act.
    return isLost(bout, nearest)
      ? [{ type: 'move', to: step }]
      : [{ type: 'move', to: step }, ...rest(me)];
  }
  if (safest && safest.cost > 0) {
    return [{ type: 'move', to: { x: safest.place.x, z: safest.place.z } }, ...rest(me)];
  }
  return rest(me);
}

/** The end of a turn on which nothing more can be done. */
function rest(me: Fighter): FightAction[] {
  return me.quick && !has(me, 'guarding')
    ? [{ type: 'guard' }, { type: 'end' }]
    : [{ type: 'end' }];
}

/** The action is spent: strike with the other hand, go on, find cover, and be on guard. */
function* afterwards(
  bout: Bout,
  me: Fighter,
  enemies: readonly Fighter[],
): Generator<void, FightAction[], void> {
  const dirt = blindingWorthDoing(bout, me, enemies);
  if (dirt) return [dirt];
  if (me.quick && weaponOf(bout.content, me, 'off')) {
    const target = enemies
      .map((enemy) => ({
        enemy,
        odds: strikeOdds(bout, { attacker: me, target: enemy, hand: 'off' }),
      }))
      .filter(({ odds }) => !odds.problem)
      .sort((a, b) => b.odds.expected - a.odds.expected)[0];
    if (target) return [{ type: 'attack', targetId: target.enemy.id, hand: 'off' }];
  }
  if (me.movement < 1) return rest(me);
  const reach = reachOf(bout, me);
  yield;
  if (!enemies.some((e) => strikeOdds(bout, { attacker: me, target: e }).problem === undefined)) {
    // After running, or when the last one in reach is down: on to the next.
    if (!isShooter(bout, me)) {
      const nearest = [...enemies].sort((a, b) => apart(a, me) - apart(b, me))[0] as Fighter;
      const step = yield* stepToward(bout, me, nearest, reach);
      if (step && planMove(bout, me, step, reach).problem === undefined) {
        return [{ type: 'move', to: step }, ...rest(me)];
      }
    }
  }
  // Whoever fights hand to hand stays, unless somebody could be left lying.
  // Nobody stays in a fire.
  const isHot = isBurning(bout.fight.ground, bout.content.props, me);
  if (!isShooter(bout, me) && !isHot && !enemies.some((e) => has(e, 'prone'))) return rest(me);
  const harmAt = dangerFor(bout, me, enemies);
  const liked = likes(bout, me, enemies);
  const danger = (place: Spot): number => harmAt(place) - liked(place);
  const now = danger(me);
  let best: { place: Spot; value: number } | undefined;
  let looked = 0;
  for (const place of placesFor(bout, me, enemies, reach)) {
    if (++looked % AT_ONCE === 0) yield;
    const value = now - danger(place) + place.cost * WORTH.metre;
    if (value > Math.max(WORTH_MOVING, best?.value ?? 0)) best = { place, value };
  }
  if (best) {
    const plan = planMove(bout, me, best.place, reach);
    if (!plan.problem && plan.openings.length === 0) {
      return [{ type: 'move', to: { x: best.place.x, z: best.place.z } }, ...rest(me)];
    }
  }
  return rest(me);
}
