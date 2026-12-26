/**
 * Robots that play whole fights: one that does anything it may, and one that
 * uses the minds of enemies for everyone. Tests use them to find fights that do
 * not end, states that cannot be saved, and numbers that make no sense for a
 * real player. Used only by *.test.ts files.
 *
 * When an action is added to fights, add it to `anyAction` too.
 *
 * Depends on: the rules of this folder; appearance.ts, character.ts, dice.ts,
 * rng.ts, testFixtures.ts.
 */
import { startingOutfit } from '../appearance';
import {
  createCharacter,
  recommendedClass,
  strengthsOf,
  takeFirstCalling,
  type Character,
} from '../character';
import { Dice } from '../dice';
import { seedRng } from '../rng';
import { testCharacter, testContent } from '../testFixtures';
import { act, problemWith, resume, type FightAction } from './acting';
import type { FightEvent } from './events';
import type { Battlefield, Spot } from './field';
import {
  brokenFightReference,
  currentFighter,
  fightSchema,
  isPlayed,
  type Bout,
  type Fight,
  type Fighter,
} from './fight';
import { characterFighter, foeFighter } from './fighters';
import { over } from './ground';
import { decide } from './minds';
import { reachOf } from './moving';
import { sketch } from './sketch.testing';
import { beginFight } from './turns';

/** More actions than any fight can take. Whoever needs more is going round in circles. */
const TOO_MANY = 3000;

/** How a new player might spend their points for each starter class. */
const POINTS = {
  fighter: { might: 3, grace: 1, grit: 3, wits: 0, will: 1, charm: 0 },
  ranger: { might: 1, grace: 3, grit: 2, wits: 0, will: 2, charm: 0 },
  scholar: { might: 1, grace: 1, grit: 2, wits: 3, will: 0, charm: 1 },
  wanderer: { might: 2, grace: 1, grit: 3, wits: 0, will: 2, charm: 0 },
} as const;
/** The classes a hero can have in the first hours. */
export type EarlyClass = keyof typeof POINTS;
/** See `EarlyClass`. */
export const EARLY_CLASSES = Object.keys(POINTS) as EarlyClass[];

/** A level 1 human of a class. */
export function newHero(classId: EarlyClass): Character {
  const hero = createCharacter(testContent, {
    ...testCharacter,
    id: 'player',
    points: POINTS[classId],
  });
  if (classId !== 'wanderer') takeFirstCalling(testContent, hero, classId);
  return hero;
}

/** Whether the game itself would recommend that class for those points. */
export function isRecommended(classId: EarlyClass): boolean {
  const human = testContent.races['human'];
  if (!human) throw new Error('There are no humans.');
  return recommendedClass(testContent, strengthsOf(human, POINTS[classId]))?.id === classId;
}

/** A hero of a class as a fighter, in the clothes and with the weapons of the class. */
export function heroFighter(classId: EarlyClass, spot: Spot, draughts = 1, rank = 1): Fighter {
  const outfit = startingOutfit(classId, 'aldermark');
  return characterFighter(
    testContent,
    newHero(classId),
    { outfit, draughts, bandages: 1, rank },
    spot,
    true,
  );
}

/** A clearing with a few things to stand behind: what a road through a wood offers. */
export function clearing(): Battlefield {
  return sketch(
    [
      '..............................',
      '....#.................#.......',
      '..............o...............',
      '.........................#....',
      '..o..............o............',
      '..............................',
      '........#.............o.......',
      '..............................',
      '.....................#........',
      '...o........o.................',
      '..............................',
      '......#............o.....#....',
      '..............................',
    ],
    30,
  );
}

/** A field with everything on it: a ledge, a river, a ford, a house, rubble, and barrels. */
export function varied(): Battlefield {
  return sketch(
    [
      '...........===......333333....',
      '....##.....===......333333....',
      '....##.....===..o...333333....',
      '...........~~~......3333333...',
      '..o........~~~........222.....',
      '...........===........111.....',
      '......:::..===..o.............',
      '......:::..===................',
      '...........===....o...##......',
      '...o.......===........##......',
      '...........===................',
    ],
    30,
  );
}

/** Begins a fight between a hero (and friends) and some enemies, 14 metres apart. */
export function meeting(
  seed: string,
  field: Battlefield,
  party: readonly Fighter[],
  foes: readonly string[],
  dark = false,
): { fight: Fight; events: FightEvent[] } {
  const fighters = [
    ...party.map((f, i) => ({ ...f, x: 7, z: 6.5 + i * 1.5 })),
    ...foes.map((id, i) =>
      foeFighter(testContent, id, `foe-${i + 1}`, {
        x: 21 + (i % 2) * 1.5,
        z: 6.5 + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 2.5,
      }),
    ),
  ];
  return beginFight(
    { rng: seedRng(`fight:${seed}`), centre: { x: 15, z: 6 }, dark, fighters },
    field,
    testContent,
  );
}

/** Something the rules allow now, picked at random. */
function anyAction(fight: Fight, land: Battlefield, dice: Dice): FightAction {
  const field = over(land, fight, testContent.props);
  const bout = { fight, field, content: testContent };
  const who = currentFighter(fight);
  const others = fight.fighters.filter((f) => f.id !== who.id);
  const places = reachOf(bout, who).spots;
  const somewhere = (): Spot => {
    const { x, z } = dice.pick(places);
    return { x, z };
  };
  const tries: FightAction[] = [
    { type: 'move', to: somewhere() },
    { type: 'jump', to: { x: who.x + dice.int(-4, 4), z: who.z + dice.int(-4, 4) } },
    { type: 'run' },
    { type: 'guard' },
    { type: 'drum' },
    ...fight.ground.props.map((p): FightAction => ({ type: 'use', propId: p.id })),
    { type: 'drink' },
    { type: 'switch', grip: dice.int(0, 2) },
    ...others.flatMap((f): FightAction[] => [
      { type: 'attack', targetId: f.id },
      { type: 'attack', targetId: f.id },
      { type: 'attack', targetId: f.id, hand: 'off' },
      { type: 'shove', targetId: f.id },
      { type: 'give', targetId: f.id },
      { type: 'steady', targetId: f.id, bandage: dice.chance(50) },
      { type: 'drag', targetId: f.id, to: somewhere() },
      ...who.abilities.flatMap((abilityId): FightAction[] => [
        { type: 'ability', abilityId, to: { x: f.x, z: f.z } },
        { type: 'ability', abilityId, targetId: f.id },
      ]),
    ]),
    ...who.abilities.map((abilityId): FightAction => ({ type: 'ability', abilityId })),
    // Rarely, or every fight would be over at once.
    ...(dice.chance(3) ? [{ type: 'flee' } as const, { type: 'yield' } as const] : []),
  ];
  if (dice.chance(15)) return { type: 'end' };
  return dice.shuffle(tries).find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
}

/** A fight with its ground as it is now. */
function boutWith(fight: Fight, land: Battlefield): Bout {
  return { fight, field: over(land, fight, testContent.props), content: testContent };
}

/** What a robot fight came to. */
export interface Played {
  readonly fight: Fight;
  readonly events: readonly FightEvent[];
  readonly decisions: number;
}

/** Checks everything that must always hold. Throws if something does not. */
function check(fight: Fight, land: Battlefield): Fight {
  const field = over(land, fight, testContent.props);
  const saved = fightSchema.parse(JSON.parse(JSON.stringify(fight)));
  const missing = brokenFightReference(saved, testContent);
  if (missing) throw new Error(`Unknown: ${missing}`);
  for (const f of fight.fighters) {
    if (!field.holds(f.x, f.z)) throw new Error(`${f.id} is off the field.`);
    const isUp = f.state === 'standing';
    if (isUp && field.standsAt(f.x, f.z)?.solid) throw new Error(`${f.id} is inside something.`);
    if (
      (f.state === 'standing') !== f.health > 0 &&
      f.state !== 'yielded' &&
      f.state !== 'escaped'
    ) {
      throw new Error(`${f.id} is ${f.state} with ${f.health} health.`);
    }
    if (f.health > f.maxHealth) throw new Error(`${f.id} has too much health.`);
  }
  const up = fight.fighters.filter((f) => f.state === 'standing');
  for (const a of up) {
    for (const b of up) {
      const gap = Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
      if (a.id < b.id && gap < (a.radius + b.radius) * 0.5) {
        throw new Error(`${a.id} and ${b.id} stand in one place.`);
      }
    }
  }
  return saved;
}

/**
 * Plays a fight to its end. "clumsy" has those whom a player plays do anything they may, and
 * minds decide for the rest. "ordinary" has them do so with every third of their actions: a
 * player who has not learned the game. With `reload`, every step goes on from a saved and loaded state. */
export function playFight(
  begun: { fight: Fight; events: readonly FightEvent[] },
  field: Battlefield,
  how: 'minds' | 'random' | 'clumsy' | 'ordinary',
  { reload = false, checks = true } = {},
): Played {
  const dice = new Dice(seedRng(`robot:${begun.fight.rng.join()}`));
  const events = [...begun.events];
  let { fight } = begun;
  let decisions = 0;
  let plan: FightAction[] = [];
  for (let i = 0; !fight.ending; i++) {
    if (i > TOO_MANY) throw new Error('The fight does not end.');
    let action = plan.shift();
    const isRandom =
      how === 'random' ||
      ((how === 'clumsy' || (how === 'ordinary' && dice.chance(100 / 3))) &&
        isPlayed(currentFighter(fight)));
    if (isRandom) action = anyAction(fight, field, dice);
    else if (!action || problemWith(boutWith(fight, field), action)) {
      const deciding = decide(boutWith(fight, field));
      let step = deciding.next();
      while (!step.done) step = deciding.next();
      plan = step.value;
      decisions += 1;
      action = plan.shift();
      if (!action) throw new Error('A mind had no idea.');
    }
    const actor = currentFighter(fight).id;
    const next = act(fight, field, testContent, action);
    events.push(...next.events);
    // What is said in between has no part in the fight.
    fight = next.fight;
    while (fight.battle?.scene) {
      const after = resume(fight, field, testContent);
      events.push(...after.events);
      fight = after.fight;
    }
    // A plan belongs to one turn.
    if (!fight.ending && currentFighter(fight).id !== actor) plan = [];
    if (checks) {
      const saved = check(fight, field);
      if (reload) fight = saved;
    }
  }
  return { fight, events, decisions };
}
