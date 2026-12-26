/**
 * Tests for each rule of a fight by itself, on small made-up battlefields.
 *
 * Depends on: vitest, the rules of this folder, robots.testing.ts and
 * sketch.testing.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { emptyOutfit, startingOutfit } from '../appearance';
import { seedRng } from '../rng';
import { testContent } from '../testFixtures';
import { act, planCharge, problemWith, shoveOdds, whirlTargets, type FightAction } from './acting';
import { abilitiesOf, type Ability } from './abilities';
import type { ConditionId } from './conditions';
import type { FightEvent } from './events';
import type { Battlefield, Spot } from './field';
import {
  brokenFightReference,
  currentFighter,
  fighterOf,
  fightSchema,
  has,
  type Bout,
  type Fight,
  type Fighter,
} from './fight';
import { foeFighter } from './fighters';
import { armourWorn, gripsOf } from './gear';
import { planMove, reachOf } from './moving';
import { foilOf, sees, strikeOdds } from './odds';
import { fallDamage, predictPush } from './pushing';
import { heroFighter } from './robots.testing';
import { sketch } from './sketch.testing';
import { planBurst } from './tricks';
import { beginFight, chanceUnnoticed } from './turns';
import { aftermath, riseChance } from './wounds';

const OPEN = sketch(['....................']);
const at = (x: number, z: number) => ({ x, z });

/** A fight in which it is the first fighter's turn, and nothing has happened yet. */
function arrange(field: Battlefield, fighters: Fighter[], dark = false, seed = 'rules'): Bout {
  const { fight } = beginFight(
    { rng: seedRng(seed), centre: at(10, 1), dark, fighters },
    field,
    testContent,
  );
  const order = fighters.map((f) => f.id);
  const rest = fight.fighters.map((f, i) => ({
    ...f,
    ...fighters[i],
    ...(i === 0 ? { movement: f.speed, action: true, quick: true } : {}),
  }));
  return { fight: { ...fight, order, turn: 0, fighters: rest }, field, content: testContent };
}

const hero = (x: number, z: number, more: Partial<Fighter> = {}): Fighter => ({
  ...heroFighter('fighter', at(x, z), 1, 6),
  ...more,
});
const archer = (x: number, z: number, more: Partial<Fighter> = {}): Fighter => ({
  ...heroFighter('ranger', at(x, z)),
  ...more,
});
const foe = (x: number, z: number, more: Partial<Fighter> = {}, kind = 'bandit'): Fighter => ({
  ...foeFighter(testContent, kind, 'foe', at(x, z)),
  ...more,
});

/** Does something, and gives back the new bout with what happened. */
function go(bout: Bout, action: FightAction): Bout & { events: FightEvent[] } {
  const { fight, events } = act(bout.fight, bout.field, bout.content, action);
  return { ...bout, fight, events };
}

/** The same with dice that make something happen: tries seeds until `wanted` holds. */
function luckily(
  bout: Bout,
  action: FightAction,
  wanted: (events: FightEvent[]) => boolean,
): Bout & { events: FightEvent[] } {
  for (let i = 0; i < 400; i++) {
    const rolled = { ...bout, fight: { ...bout.fight, rng: seedRng(`luck-${i}`) } };
    const result = go(rolled, action);
    if (wanted(result.events)) return result;
  }
  throw new Error('It never happens.');
}

const happened = (type: FightEvent['type']) => (events: FightEvent[]) =>
  events.some((e) => e.type === type);
const types = (events: readonly FightEvent[]): string[] => events.map((e) => e.type);
/** The amount a reason adds, or 0. */
const amount = (bout: Bout, id: string, from = 0, to = 1): number =>
  strikeOdds(bout, {
    attacker: bout.fight.fighters[from] as Fighter,
    target: bout.fight.fighters[to] as Fighter,
  }).reasons.find((r) => r.id === id)?.amount ?? 0;

describe('gear', () => {
  it('is worth what the pieces of an outfit are worth', () => {
    const knight = startingOutfit('knight', 'aldermark');
    expect(armourWorn(knight, testContent)).toEqual({ armour: 7, weight: 37.4 });
    expect(armourWorn(emptyOutfit(), testContent)).toEqual({ armour: 0, weight: 0 });
    expect(gripsOf(knight, testContent)).toEqual([{ main: 'longsword', off: 'heaterShield' }]);
  });

  it('gives bows both hands, and draws a knife from the belt', () => {
    expect(gripsOf(startingOutfit('ranger', 'aldermark'), testContent)).toEqual([
      { main: 'bow', off: null },
      { main: 'knife', off: null },
    ]);
    expect(gripsOf(startingOutfit('outrider', 'oruun'), testContent)).toEqual([
      { main: 'bow', off: null },
      { main: 'sabre', off: null },
    ]);
    expect(gripsOf(startingOutfit('reaver', 'skerrin'), testContent)[0]).toEqual({
      main: 'axe',
      off: 'axe',
    });
    expect(gripsOf(emptyOutfit(), testContent)).toEqual([{ main: null, off: null }]);
  });
});

describe('beginning', () => {
  it('orders everyone by Grace and a die, and lets an unnoticed side act first', () => {
    const fighters = [hero(5, 0.5), foe(12, 0.5), foe(14, 0.5, { id: 'other' })];
    for (let i = 0; i < 20; i++) {
      const { fight, events } = beginFight(
        { rng: seedRng(`${i}`), centre: at(10, 0), dark: false, fighters, unnoticed: 'foes' },
        OPEN,
        testContent,
      );
      expect(fight.order[2]).toBe('player');
      expect(events[0]).toMatchObject({ type: 'began', first: 'foes' });
      expect(currentFighter(fight)).toMatchObject({ action: true, quick: true, movement: 9 });
    }
  });

  it('makes going unnoticed easier by night, under trees, and from above', () => {
    const [us, them] = [[archer(0, 0)], [foe(9, 0)]];
    const plain = chanceUnnoticed(us, them, { dark: false, trees: false, above: 0 });
    expect(chanceUnnoticed(us, them, { dark: true, trees: true, above: 3 })).toBeGreaterThan(plain);
  });

  it('needs someone on both sides', () => {
    const alone = { rng: seedRng('a'), centre: at(0, 0), dark: false, fighters: [hero(1, 1)] };
    expect(() => beginFight(alone, OPEN, testContent)).toThrow(/foes/);
  });
});

describe('moving', () => {
  it('spends metres, and twice as many through a ford', () => {
    const field = sketch(Array.from({ length: 12 }, () => '....~~..............'));
    const bout = arrange(field, [hero(1, 5.5), foe(19, 5.5)]);
    const { fight, events } = go(bout, { type: 'move', to: at(7, 5.5) });
    // Six metres, two of them (to the half metre) through the water.
    const left = fighterOf(fight, 'player').movement;
    expect(left).toBeGreaterThan(0.4);
    expect(left).toBeLessThan(1.6);
    expect(events[0]).toMatchObject({
      type: 'moved',
      manner: 'walk',
      way: [at(1, 5.5), at(7, 5.5)],
    });
    expect(problemWith({ ...bout, fight }, { type: 'move', to: at(12, 5.5) })).toBe(
      'Too far for this turn.',
    );
  });

  it('goes around walls, and never through enemies', () => {
    const wall = sketch(['......', '..#...', '..#...', '..#...', '......']);
    const bout = arrange(wall, [hero(1.5, 2.5), foe(18, 2.5)]);
    const plan = planMove(bout, bout.fight.fighters[0] as Fighter, at(3.5, 2.5));
    expect(plan.problem).toBeUndefined();
    expect(plan.way.length).toBeGreaterThan(1);
    expect(plan.cost).toBeGreaterThan(4);
    const lane = sketch(['######', '......', '######']);
    const shut = arrange(lane, [hero(0.5, 1.5), foe(3, 1.5)]);
    const reach = reachOf(shut, shut.fight.fighters[0] as Fighter);
    expect(reach.spots.filter((s) => s.z > 1 && s.z < 2).every((s) => s.x < 3)).toBe(true);
  });

  it('lets an enemy strike whoever leaves their reach, once a round', () => {
    const bout = arrange(OPEN, [hero(5, 0.5, { health: 40 }), foe(6.2, 0.5)]);
    const plan = planMove(bout, bout.fight.fighters[0] as Fighter, at(1, 0.5));
    expect(plan.openings).toMatchObject([{ by: 'foe', why: 'leaving' }]);
    const first = go(bout, { type: 'move', to: at(1, 0.5) });
    expect(
      first.events.some((e) => (e.type === 'struck' || e.type === 'missed') && e.opening),
    ).toBe(true);
    expect(fighterOf(first.fight, 'foe').reaction).toBe(false);
    // Circling within reach is free, and so is leaving an archer.
    expect(planMove(bout, bout.fight.fighters[0] as Fighter, at(6.2, 1.9)).openings).toEqual([]);
    const shot = arrange(OPEN, [hero(5, 0.5), foe(6.2, 0.5, {}, 'bandit-archer')]);
    expect(planMove(shot, shot.fight.fighters[0] as Fighter, at(1, 0.5)).openings).toEqual([]);
  });

  it('jumps over water and down from ledges, but not over houses', () => {
    const field = sketch(['33..==..#...........']);
    const bout = arrange(field, [hero(1.5, 0.5), foe(18, 0.5)]);
    expect(problemWith(bout, { type: 'move', to: at(3, 0.5) })).toBeDefined();
    const down = go(bout, { type: 'jump', to: at(3, 0.5) });
    expect(types(down.events).slice(0, 2)).toEqual(['moved', 'hurt']);
    expect(problemWith(down, { type: 'jump', to: at(6.5, 0.5) })).toBe('No quick action is left.');
    const far = arrange(field, [hero(3.5, 0.5), foe(18, 0.5)]);
    expect(problemWith(far, { type: 'jump', to: at(6.5, 0.5) })).toBeUndefined();
    const house = arrange(field, [hero(7.5, 0.5), foe(18, 0.5)]);
    expect(problemWith(house, { type: 'jump', to: at(9.5, 0.5) })).toBe('Something is in the way.');
  });

  it('runs as far again, instead of acting', () => {
    const ran = go(arrange(OPEN, [hero(1, 0.5), foe(19, 0.5)]), { type: 'run' });
    expect(currentFighter(ran.fight)).toMatchObject({ movement: 18, action: false, quick: true });
  });
});

describe('the odds of a blow', () => {
  it('follow the design, with every reason adding up to the chance', () => {
    const bout = arrange(OPEN, [hero(5, 0.5), foe(6.5, 0.5)]);
    const [me, them] = bout.fight.fighters as [Fighter, Fighter];
    const odds = strikeOdds(bout, { attacker: me, target: them });
    const defence = them.attributes.grace + 2;
    expect(odds.chance).toBe(Math.min(95, 75 + 3 * (me.bonuses.melee - defence)));
    expect(odds.reasons.reduce((sum, r) => sum + r.amount, odds.base)).toBe(
      75 + 3 * (me.bonuses.melee - defence),
    );
    const power = 6 + Math.floor(me.bonuses.melee / 2);
    // A spear ignores one point of armour, and a jerkin is worth one.
    expect(odds.least).toBe(Math.round(power * 0.8));
    expect(odds.most).toBe(Math.round(power * 1.2));
    expect(odds.critical.most).toBe(Math.round(power * 1.2 * 1.5));
  });

  it('know shields, parrying, guarding, and lying down', () => {
    const plain = arrange(OPEN, [foe(5, 0.5), hero(6.4, 0.5)]);
    expect(amount(plain, 'shield')).toBe(-9);
    const guarded = arrange(OPEN, [
      foe(5, 0.5),
      hero(6.4, 0.5, { conditions: [{ id: 'guarding', turns: 1 }] }),
    ]);
    expect(amount(guarded, 'guard')).toBeLessThan(0);
    const prone = [{ id: 'prone', turns: 1 }] as Fighter['conditions'];
    expect(
      amount(arrange(OPEN, [hero(5, 0.5), foe(6.4, 0.5, { conditions: prone })]), 'prone'),
    ).toBe(15);
    expect(
      amount(arrange(OPEN, [archer(5, 0.5), foe(15, 0.5, { conditions: prone })]), 'prone'),
    ).toBe(-15);
  });

  it('know cover: half behind a barrel, none to be had behind a house', () => {
    const field = sketch(['.........o..........', '.........#..........']);
    expect(amount(arrange(field, [archer(1, 0.5), foe(10.5, 0.5)]), 'cover')).toBe(-20);
    const hidden = arrange(field, [archer(1, 1.5), foe(11, 1.5)]);
    const [me, them] = hidden.fight.fighters as [Fighter, Fighter];
    const odds = strikeOdds(hidden, { attacker: me, target: them });
    expect(odds).toMatchObject({ chance: 0, problem: 'Hidden behind a house.' });
    expect(sees(hidden, me, them)).toBe(false);
  });

  it('know height, distance, and an enemy too near to shoot', () => {
    const field = sketch(['444.................']);
    expect(amount(arrange(field, [archer(2.8, 0.5), foe(12, 0.5)]), 'height')).toBe(10);
    expect(amount(arrange(field, [archer(12, 0.5), foe(2.8, 0.5)]), 'height')).toBe(-10);
    const far = [archer(-6, 0.5), foe(14, 0.5)];
    expect(amount(arrange(OPEN, far), 'far')).toBe(-15);
    // From high ground the same shot is not a long one.
    const hill = sketch(['4...................'.padStart(20, '4')]);
    expect(amount(arrange(hill, [archer(0.8, 0.5), foe(20.5, 0.5)]), 'far')).toBe(0);
    expect(amount(arrange(OPEN, [archer(5, 0.5), foe(6.5, 0.5)]), 'crowded')).toBe(-20);
  });

  it('know the dark, and who carries a light in it', () => {
    const night = (x: number, more: Partial<Fighter> = {}, field = OPEN): Bout =>
      arrange(field, [archer(1, 0.5), foe(x, 0.5, more)], true);
    expect(amount(night(5), 'dark')).toBe(0);
    expect(amount(night(12), 'dark')).toBe(-20);
    expect(amount(night(12, { grips: [{ main: 'torch', off: null }] }), 'dark')).toBe(0);
    expect(amount(night(12, {}, sketch(['...........*........'])), 'dark')).toBe(0);
    const lost = night(19);
    const [me, them] = lost.fight.fighters as [Fighter, Fighter];
    expect(strikeOdds(lost, { attacker: me, target: them }).problem).toMatch(/dark/);
  });

  it('know when someone is flanked', () => {
    const friend = (x: number): Fighter => ({ ...hero(x, 0.5), id: 'friend', hero: false });
    expect(amount(arrange(OPEN, [hero(5, 0.5), foe(6.5, 0.5), friend(8)]), 'flanked')).toBe(10);
    expect(amount(arrange(OPEN, [hero(5, 0.5), foe(6.5, 0.5), friend(4.2)]), 'flanked')).toBe(0);
  });

  it('are what the dice do', () => {
    const bout = arrange(OPEN, [hero(5, 0.5), foe(6.5, 0.5, { health: 900, maxHealth: 900 })]);
    const [me, them] = bout.fight.fighters as [Fighter, Fighter];
    const odds = strikeOdds(bout, { attacker: me, target: them });
    let hits = 0;
    let damage = 0;
    let criticals = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const rolled = { ...bout, fight: { ...bout.fight, rng: seedRng(`odds-${i}`) } };
      const blow = go(rolled, { type: 'attack', targetId: 'foe' }).events[0];
      if (blow?.type !== 'struck') continue;
      hits += 1;
      damage += blow.damage;
      if (blow.critical) criticals += 1;
    }
    expect(Math.abs((hits / N) * 100 - odds.chance)).toBeLessThan(3);
    expect(Math.abs(damage / N - odds.expected)).toBeLessThan(0.4);
    expect(criticals / hits).toBeGreaterThan(0.03);
    expect(criticals / hits).toBeLessThan(0.07);
  });

  it('say what turned a blow aside', () => {
    const bout = arrange(OPEN, [foe(5, 0.5), hero(6.4, 0.5)]);
    const [them, me] = bout.fight.fighters as [Fighter, Fighter];
    const odds = strikeOdds(bout, { attacker: them, target: me });
    expect(foilOf(odds, odds.chance + 1)).toBe('shield');
    expect(foilOf(odds, odds.chance + 9)).toBe('shield');
    expect(foilOf(odds, odds.chance + 10)).toBe('dodge');
  });
});

describe('shoving', () => {
  const near = (field: Battlefield, x: number): Bout =>
    arrange(field, [hero(x, 0.5), foe(x + 1.2, 0.5)]);
  const worked = (events: FightEvent[]): boolean =>
    events.some((e) => e.type === 'shoved' && e.worked);

  it('moves someone up to four metres with training, and two without', () => {
    const bout = near(OPEN, 5);
    const [me, them] = bout.fight.fighters as [Fighter, Fighter];
    const trained = shoveOdds(bout, me, them);
    const raw = shoveOdds(bout, { ...me, abilities: [] }, them);
    expect(trained.metres).toBeGreaterThan(2);
    expect(trained.metres).toBeLessThanOrEqual(4);
    expect(raw.metres).toBeLessThanOrEqual(2);
    expect(raw.chance).toBeLessThan(trained.chance);
    const done = luckily(bout, { type: 'shove', targetId: 'foe' }, worked);
    expect(types(done.events).slice(0, 2)).toEqual(['shoved', 'pushed']);
    expect(fighterOf(done.fight, 'foe').x).toBeCloseTo(6.2 + trained.metres);
    expect(currentFighter(done.fight)).toMatchObject({ action: false, stamina: me.stamina - 1 });
  });

  it('into a wall hurts, and into someone else hurts both', () => {
    const wall = luckily(
      near(sketch(['.......#............']), 5),
      { type: 'shove', targetId: 'foe' },
      worked,
    );
    expect(wall.events.find((e) => e.type === 'collided')).toMatchObject({
      into: { kind: 'thing', thing: 'house' },
    });
    expect(fighterOf(wall.fight, 'foe').health).toBeLessThan(34);
    const crowd = arrange(OPEN, [hero(5, 0.5), foe(6.2, 0.5), foe(7.4, 0.5, { id: 'other' })]);
    const both = luckily(crowd, { type: 'shove', targetId: 'foe' }, worked);
    for (const id of ['foe', 'other']) expect(fighterOf(both.fight, id).health).toBeLessThan(34);
  });

  it('off a ledge hurts by the height, and lands them on their back', () => {
    const cliff = sketch(['5555555.............']);
    const bout = near(cliff, 5);
    const [me, them] = bout.fight.fighters as [Fighter, Fighter];
    const seen = shoveOdds(bout, me, them).result;
    expect(seen).toMatchObject({ fall: { height: 5 }, fallDamage: fallDamage(5) });
    const done = luckily(bout, { type: 'shove', targetId: 'foe' }, worked);
    expect(types(done.events)).toEqual(['shoved', 'pushed', 'fell', 'hurt', 'condition']);
    const fallen = fighterOf(done.fight, 'foe');
    expect(fallen).toMatchObject({ x: seen?.end.x, health: 34 - fallDamage(5) });
    expect(has(fallen, 'prone')).toBe(true);
  });

  it('into deep water makes them swim, which armour makes harder', () => {
    const river = sketch(['.......=====........']);
    const done = luckily(near(river, 5), { type: 'shove', targetId: 'foe' }, worked);
    expect(types(done.events)).toContain('splashed');
    expect(fighterOf(done.fight, 'foe').health).toBe(34);
    let under = 0;
    for (let i = 0; i < 60; i++) {
      const heavy = arrange(river, [hero(3, 0.5), foe(9, 0.5, { weight: 40 })], false, `s${i}`);
      const { events } = go(
        { ...heavy, fight: { ...heavy.fight, rng: seedRng(`w${i}`) } },
        { type: 'end' },
      );
      if (events.some((e) => e.type === 'hurt' && e.cause === 'water')) under += 1;
    }
    expect(under).toBeGreaterThan(30);
  });

  it('only goes away from whoever shoves, and stops at a slope too steep', () => {
    const bout = near(OPEN, 5);
    expect(problemWith(bout, { type: 'shove', targetId: 'foe', toward: at(1, 0.5) })).toBe(
      'Only away from yourself.',
    );
    const step = sketch(['.......3............']);
    const [, them] = near(step, 5).fight.fighters as [Fighter, Fighter];
    expect(predictPush(near(step, 5), them, at(1, 0), 3).collision?.into.kind).toBe('slope');
  });
});

describe('the Fighter', () => {
  it('whirls through everyone in reach', () => {
    const others = [foe(6.5, 0.5), foe(4, 2, { id: 'b' }), foe(12, 0.5, { id: 'c' })];
    const bout = arrange(OPEN, [hero(5, 0.5), ...others]);
    expect(whirlTargets(bout, bout.fight.fighters[0] as Fighter).map((f) => f.id)).toEqual([
      'foe',
      'b',
    ]);
    const { events, fight } = go(bout, { type: 'ability', abilityId: 'whirl' });
    const blows = events.filter((e) => e.type === 'struck' || e.type === 'missed');
    expect(blows).toHaveLength(2);
    expect(blows.every((b) => b.ability === 'whirl')).toBe(true);
    expect(currentFighter(fight).stamina).toBe(currentFighter(bout.fight).stamina - 3);
  });

  it('charges, and carries the first one hit along', () => {
    const bout = arrange(OPEN, [hero(2, 0.5), foe(6, 0.5), foe(18, 0.5, { id: 'b' })]);
    const plan = planCharge(bout, bout.fight.fighters[0] as Fighter, at(12, 0.5));
    expect(plan.target?.id).toBe('foe');
    const done = luckily(
      bout,
      { type: 'ability', abilityId: 'charge', to: at(12, 0.5) },
      happened('pushed'),
    );
    expect(types(done.events).slice(0, 5)).toEqual([
      'ability',
      'moved',
      'struck',
      'pushed',
      'moved',
    ]);
    expect(done.events[4]?.together).toBe(true);
    const [me, them] = done.fight.fighters as [Fighter, Fighter];
    expect(me.x).toBeGreaterThan(6);
    expect(them.x).toBeGreaterThan(9);
    expect(me.movement).toBe(9);
  });

  it('holds the line: whoever comes into reach is struck and stopped', () => {
    const lane = sketch(['....................', '####################']);
    const bout = arrange(lane, [hero(8, 0.5), foe(14, 0.5)]);
    const held = go(go(bout, { type: 'ability', abilityId: 'hold-the-line' }), { type: 'end' });
    expect(currentFighter(held.fight).id).toBe('foe');
    const run = go(held, { type: 'move', to: at(6, 0.5) });
    expect(types(run.events)).toContain('stopped');
    const stopped = fighterOf(run.fight, 'foe');
    expect(stopped.x).toBeGreaterThan(10);
    expect(stopped.movement).toBe(0);
  });

  it('cannot use what costs more stamina than is left, or was not learned', () => {
    const tired = arrange(OPEN, [hero(5, 0.5, { stamina: 1 }), foe(6.5, 0.5)]);
    expect(problemWith(tired, { type: 'ability', abilityId: 'whirl' })).toBe('Too tired for that.');
    const novice = arrange(OPEN, [heroFighter('fighter', at(5, 0.5)), foe(6.5, 0.5)]);
    expect(problemWith(novice, { type: 'ability', abilityId: 'whirl' })).toBe('Not learned yet.');
  });
});

describe('the other classes', () => {
  const learned = (
    classId: 'ranger' | 'scholar' | 'wanderer',
    x: number,
    z: number,
    more: Partial<Fighter> = {},
  ): Fighter => ({ ...heroFighter(classId, at(x, z), 1, 6), ...more });
  const use = (abilityId: string, more: { targetId?: string; to?: Spot } = {}): FightAction => ({
    type: 'ability',
    abilityId,
    ...more,
  });
  const gains = (condition: ConditionId) => (events: FightEvent[]) =>
    events.some((e) => e.type === 'condition' && e.condition === condition && e.gained);
  const target = ({ fight }: Bout): Fighter => fighterOf(fight, 'foe');

  it('have three or four abilities each, the first at rank 1', () => {
    for (const classId of ['fighter', 'ranger', 'scholar', 'wanderer']) {
      const ranks = abilitiesOf(testContent.abilities, classId, 6).map((a) => a.rank);
      expect(ranks.length).toBeGreaterThanOrEqual(3);
      expect(ranks[0]).toBe(1);
    }
  });

  it('the Ranger aims with care only after standing still, past half cover', () => {
    const field = sketch(['.........o..........']);
    const bout = arrange(field, [learned('ranger', 1, 0.5), foe(10.5, 0.5)]);
    const ability = testContent.abilities['careful-aim'] as Ability;
    const [who, enemy] = bout.fight.fighters as [Fighter, Fighter];
    const usual = strikeOdds(bout, { attacker: who, target: enemy });
    const careful = strikeOdds(bout, { attacker: who, target: enemy, ability });
    expect(usual.reasons.some((r) => r.id === 'cover')).toBe(true);
    expect(careful.reasons.some((r) => r.id === 'cover')).toBe(false);
    expect(careful.expected).toBeGreaterThan(usual.expected);
    const after = go(bout, use('careful-aim', { targetId: 'foe' }));
    expect(currentFighter(after.fight).movement).toBe(0);
    who.movement = who.speed * 0.4;
    expect(problemWith(bout, use('careful-aim', { targetId: 'foe' }))).toBeDefined();
  });

  it('whoever shoots after a long walk shoots in haste', () => {
    const bout = arrange(OPEN, [archer(2, 1), foe(16, 1)]);
    expect(amount(bout, 'hasty')).toBe(0);
    (bout.fight.fighters[0] as Fighter).movement = 1;
    expect(amount(bout, 'hasty')).toBeLessThan(0);
    // Nobody knows how far someone will go whose turn it is not.
    const other = arrange(OPEN, [
      hero(16, 1),
      archer(2, 1, { id: 'foe', side: 'foes', movement: 0 }),
    ]);
    expect(amount(other, 'hasty', 1, 0)).toBe(0);
  });

  it('the Ranger slips out of reach, but not past a held line', () => {
    const start = arrange(OPEN, [learned('ranger', 5, 1), foe(6.2, 1)]);
    const away = { type: 'move', to: at(1, 1) } as const;
    expect(planMove(start, currentFighter(start.fight), away.to).openings).toHaveLength(1);
    const light = go(start, use('slip-away'));
    expect(currentFighter(light.fight).action).toBe(true);
    expect(planMove(light, currentFighter(light.fight), away.to).openings).toHaveLength(0);
    (light.fight.fighters[1] as Fighter).conditions = [{ id: 'holding', turns: 1 }];
    expect(planMove(light, currentFighter(light.fight), away.to).openings).toHaveLength(1);
  });

  it('the Ranger pins someone, who then cannot walk, run, or jump for one turn', () => {
    const bout = arrange(OPEN, [learned('ranger', 1, 1), foe(16, 1)]);
    const pinned = luckily(bout, use('pinning-shot', { targetId: 'foe' }), gains('pinned'));
    const theirs = go(pinned, { type: 'end' });
    expect(currentFighter(theirs.fight).id).toBe('foe');
    expect(currentFighter(theirs.fight).movement).toBe(0);
    expect(problemWith(theirs, { type: 'run' })).toBeDefined();
    expect(has(target(go(theirs, { type: 'end' })), 'pinned')).toBe(false);
  });

  it('the Scholar finds the weak spot, which counts for everyone, both ways', () => {
    const plate = foe(6, 1, { armour: 4 });
    const bout = arrange(OPEN, [learned('scholar', 5, 1), plate]);
    const before = strikeOdds(bout, {
      attacker: bout.fight.fighters[0] as Fighter,
      target: target(bout),
    });
    const marked = go(bout, use('weak-spot', { targetId: 'foe' }));
    const me = currentFighter(marked.fight);
    expect(me.action).toBe(true);
    const after = strikeOdds(marked, { attacker: me, target: target(marked) });
    expect(after.chance).toBeGreaterThan(before.chance);
    expect(after.least).toBeGreaterThan(before.least);
    expect(after.criticalChance).toBeGreaterThan(before.criticalChance);
    expect(amount(marked, 'read', 1, 0)).toBeLessThan(0);
    expect(problemWith(marked, use('weak-spot', { targetId: 'foe' }))).toBeDefined();
  });

  it('the Scholar dresses wounds with a bandage, their own or a friend’s', () => {
    const friend = hero(5.8, 1, { id: 'friend', hero: false, health: 9 });
    friend.conditions = [{ id: 'bleeding', turns: 3 }];
    const bout = arrange(OPEN, [learned('scholar', 5, 1, { health: 12 }), foe(16, 1), friend]);
    const helped = go(bout, use('dress-wounds', { targetId: 'friend' }));
    const mended = fighterOf(helped.fight, 'friend');
    expect(mended.health).toBeGreaterThan(9 + 7);
    expect(has(mended, 'bleeding')).toBe(false);
    expect(currentFighter(helped.fight).bandages).toBe(0);
    const alone = go(bout, use('dress-wounds'));
    expect(currentFighter(alone.fight).health).toBeGreaterThan(12);
    expect(problemWith(helped, use('dress-wounds'))).toBeDefined();
  });

  it('the Scholar’s powder and frost catch friends too, better by night', () => {
    const friend = hero(12.5, 1, { id: 'friend', hero: false });
    const fighters = (): Fighter[] => [learned('scholar', 5, 1), foe(12, 1), friend];
    const powder = testContent.abilities['flash-powder'] as Ability;
    const chances = [false, true].map((dark) => {
      const bout = arrange(OPEN, fighters(), dark);
      const plan = planBurst(bout, currentFighter(bout.fight), powder, at(12, 1));
      expect(plan.caught.map((c) => c.fighter.id).sort()).toEqual(['foe', 'friend']);
      return plan.caught[0]?.odds.chance ?? 0;
    });
    expect(chances[1]).toBeGreaterThan(chances[0] ?? 100);
    const bout = arrange(OPEN, fighters());
    // On nobody, or too far, it is not thrown.
    expect(problemWith(bout, use('flash-powder', { to: at(7, 1) }))).toBeDefined();
    expect(problemWith(bout, use('flash-powder', { to: at(18, 1) }))).toBeDefined();
    const down = luckily(bout, use('rime', { to: at(12, 1) }), gains('prone'));
    expect(types(down.events)[0]).toBe('ability');
  });

  it('the Wanderer kicks dirt: the blinded strike badly and let one go', () => {
    const bout = arrange(OPEN, [learned('wanderer', 5, 1), foe(6.2, 1)]);
    const kick = use('kick-dirt', { targetId: 'foe' });
    const blind = luckily(bout, kick, gains('blinded'));
    expect(amount(blind, 'blinded', 1, 0)).toBeLessThan(0);
    expect(amount(blind, 'unseeing')).toBeGreaterThan(0);
    expect(planMove(blind, currentFighter(blind.fight), at(1, 1)).openings).toHaveLength(0);
    // It lasts through their next turn, and no longer.
    const theirs = go(blind, { type: 'end' });
    expect(has(target(theirs), 'blinded')).toBe(true);
    expect(has(target(go(theirs, { type: 'end' })), 'blinded')).toBe(false);
    const failed = luckily(bout, kick, happened('resisted'));
    expect(has(target(failed), 'blinded')).toBe(false);
  });

  it('the Wanderer trips someone, and walks away from them', () => {
    const bout = arrange(OPEN, [learned('wanderer', 5, 1), foe(6.2, 1)]);
    const down = luckily(bout, use('trip', { targetId: 'foe' }), gains('prone'));
    expect(planMove(down, currentFighter(down.fight), at(1, 1)).openings).toHaveLength(0);
    // Not with a bow.
    const bow = arrange(OPEN, [
      learned('wanderer', 5, 1, { grips: [{ main: 'bow', off: null }] }),
      foe(6.2, 1),
    ]);
    expect(problemWith(bow, use('trip', { targetId: 'foe' }))).toBeDefined();
  });

  it('the Wanderer finds a second wind, and still acts', () => {
    const bout = arrange(OPEN, [learned('wanderer', 5, 1, { health: 10 }), foe(16, 1)]);
    const after = go(bout, use('second-wind'));
    const me = currentFighter(after.fight);
    expect(me.health).toBeGreaterThan(10);
    expect(me.action).toBe(true);
    expect(after.events.find((e) => e.type === 'healed')).toMatchObject({ ability: 'second-wind' });
  });
});

describe('going down', () => {
  const down: Partial<Fighter> = { state: 'downed', health: 0, conditions: [], lastHurt: 'cut' };
  const friend = (more: Partial<Fighter>): Fighter => ({
    ...archer(6, 0.5),
    id: 'friend',
    ...more,
  });

  it('leaves someone three turns to live, and a blow takes one of them', () => {
    let bout: Bout = arrange(OPEN, [hero(1, 0.5), friend(down), foe(19, 0.5)]);
    const left: number[] = [];
    for (let i = 0; i < 6 && fighterOf(bout.fight, 'friend').state === 'downed'; i++) {
      const next = go(bout, { type: 'end' });
      for (const e of next.events) if (e.type === 'bled') left.push(e.turnsLeft);
      bout = next;
    }
    expect(left).toEqual([2, 1, 0]);
    expect(fighterOf(bout.fight, 'friend').state).toBe('dead');

    const struck = arrange(OPEN, [foe(5, 0.5), friend({ ...down }), hero(19, 0.5)]);
    const hit = luckily(struck, { type: 'attack', targetId: 'friend' }, happened('struck'));
    expect(fighterOf(hit.fight, 'friend').bleedTurns).toBeLessThan(3);
  });

  it('is stopped by a bandage, and undone by a draught', () => {
    const bout = arrange(OPEN, [hero(5, 0.5), friend(down), foe(19, 0.5)]);
    const steadied = go(bout, { type: 'steady', targetId: 'friend', bandage: true });
    expect(fighterOf(steadied.fight, 'friend')).toMatchObject({ steadied: true, state: 'downed' });
    expect(currentFighter(steadied.fight).bandages).toBe(0);
    const later = go(steadied, { type: 'end' });
    expect(fighterOf(later.fight, 'friend').bleedTurns).toBe(3);
    const healed = go(bout, { type: 'give', targetId: 'friend' });
    expect(types(healed.events)).toEqual(['healed', 'rose']);
    expect(fighterOf(healed.fight, 'friend')).toMatchObject({ state: 'standing', health: 14 });
  });

  it('lets a friend drag them along, at twice the cost', () => {
    const bout = arrange(OPEN, [hero(5, 0.5), friend(down), foe(19, 0.5)]);
    const { fight, events } = go(bout, { type: 'drag', targetId: 'friend', to: at(2, 0.5) });
    expect(currentFighter(fight).movement).toBeCloseTo(3);
    expect(fighterOf(fight, 'friend').x).toBeCloseTo(2.8);
    expect(events[1]).toMatchObject({ type: 'pushed', who: 'friend', together: true });
  });

  it('gives a hero alone one chance to rise', () => {
    const fallen = hero(5, 0.5, { ...down });
    expect(riseChance(fallen)).toBeGreaterThan(20);
    let rose = 0;
    for (let i = 0; i < 100; i++) {
      const start = arrange(OPEN, [foe(19, 0.5), hero(5, 0.5)], false, `r${i}`);
      const { fight } = start;
      const [a, b] = fight.fighters as [Fighter, Fighter];
      const lying: Fight = {
        ...fight,
        rng: seedRng(`rise-${i}`),
        fighters: [a, { ...b, ...down, conditions: [] }],
      };
      const next = go({ ...start, fight: lying }, { type: 'end' });
      if (happened('rose')(next.events)) {
        rose += 1;
        expect(fighterOf(next.fight, 'player')).toMatchObject({ rose: true, state: 'standing' });
      } else {
        expect(next.fight.ending).toEqual({ kind: 'lost', robbed: true });
      }
    }
    expect(Math.abs(rose - riseChance(fallen))).toBeLessThan(15);
  });

  it('kills beasts at once', () => {
    const wolf = arrange(OPEN, [hero(5, 0.5), foe(6.5, 0.5, { health: 1 }, 'wolf')]);
    const done = luckily(wolf, { type: 'attack', targetId: 'foe' }, happened('struck'));
    expect(types(done.events)).toEqual(['struck', 'died', 'ended']);
  });
});

describe('the end', () => {
  const lost: Partial<Fighter> = { state: 'downed', health: 0, conditions: [], lastHurt: 'fall' };

  it('comes when a side is down, and downed friends live with an injury', () => {
    const friend = { ...archer(3, 0.5), id: 'friend', ...lost, conditions: [] };
    const bout = arrange(OPEN, [hero(5, 0.5), friend, foe(6.5, 0.5, { health: 1 })]);
    const done = luckily(bout, { type: 'attack', targetId: 'foe' }, happened('struck'));
    expect(done.fight.ending).toEqual({ kind: 'won', robbed: false });
    expect(problemWith(done, { type: 'end' })).toBe('The fight is over.');
    const left = aftermath(done);
    expect(left.xp).toBe(30);
    expect(left.party[1]).toMatchObject({ id: 'friend', alive: true, health: 1 });
    const injury = testContent.injuries[left.party[1]?.injuryId ?? ''];
    expect(injury?.causes).toContain('fall');
  });

  it('is death for a party that loses to beasts, but not to robbers', () => {
    const after = (kind: string, robbed: boolean) => {
      const { fight } = arrange(OPEN, [foe(5, 0.5, {}, kind), hero(6.5, 0.5)]);
      Object.assign(fighterOf(fight, 'player'), lost);
      const ending = { kind: 'lost', robbed } as const;
      return aftermath({ fight: { ...fight, ending }, content: testContent }).party[0];
    };
    expect(after('wolf', false)).toEqual({ id: 'player', alive: false, health: 0, injuryId: null });
    expect(after('bandit', true)).toMatchObject({ alive: true, health: 1 });
  });

  it('comes by fleeing far enough, or by yielding to people', () => {
    const bout = arrange(sketch(['....................'], 12), [hero(3, 0.5), foe(15, 0.5)]);
    const fled = go(go(bout, { type: 'flee' }), { type: 'move', to: at(-0.9, 0.5) });
    expect(types(fled.events)).toEqual(['moved', 'escaped', 'ended']);
    expect(fled.fight.ending?.kind).toBe('fled');
    expect(go(bout, { type: 'yield' }).fight.ending?.kind).toBe('yielded');
    const wolf = arrange(OPEN, [hero(5, 0.5), foe(15, 0.5, {}, 'wolf')]);
    expect(problemWith(wolf, { type: 'yield' })).toBe('They would not understand.');
  });

  it('comes when nobody is hurt for a long time', () => {
    let bout: Bout = arrange(OPEN, [hero(1, 0.5), foe(19, 0.5)]);
    for (let i = 0; i < 30 && !bout.fight.ending; i++) bout = go(bout, { type: 'end' });
    expect(bout.fight.ending?.kind).toBe('parted');
  });
});

describe('a turn', () => {
  it('gives back stamina and actions, and ends what lasts until then', () => {
    const bout = arrange(OPEN, [hero(1, 0.5, { stamina: 2 }), foe(19, 0.5)]);
    let next: Bout = go(go(bout, { type: 'guard' }), { type: 'end' });
    expect(has(fighterOf(next.fight, 'player'), 'guarding')).toBe(true);
    next = go(next, { type: 'end' });
    expect(currentFighter(next.fight)).toMatchObject({ id: 'player', stamina: 3, quick: true });
    expect(has(currentFighter(next.fight), 'guarding')).toBe(false);
    expect(next.fight.round).toBe(2);
  });

  it('is lost when stunned, halved when getting up, and costs blood when bleeding', () => {
    const with_ = (id: 'stunned' | 'prone' | 'bleeding'): Bout & { events: FightEvent[] } =>
      go(arrange(OPEN, [hero(1, 0.5), foe(19, 0.5, { conditions: [{ id, turns: 2 }] })]), {
        type: 'end',
      });
    expect(with_('stunned').events).toContainEqual({
      type: 'turn-lost',
      who: 'foe',
      why: 'stunned',
    });
    expect(currentFighter(with_('stunned').fight).id).toBe('player');
    expect(currentFighter(with_('prone').fight).movement).toBe(4.5);
    expect(currentFighter(with_('bleeding').fight).health).toBe(32);
  });

  it('allows one action and one quick action, and a second weapon as the quick one', () => {
    const grips = [{ main: 'axe', off: 'axe' }];
    const bout = arrange(OPEN, [
      hero(5, 0.5, { grips }),
      foe(6.5, 0.5, { health: 900, maxHealth: 900 }),
    ]);
    const once = go(bout, { type: 'attack', targetId: 'foe' });
    expect(problemWith(once, { type: 'attack', targetId: 'foe' })).toBe('You have already acted.');
    const twice = go(once, { type: 'attack', targetId: 'foe', hand: 'off' });
    expect(twice.events[0]).toMatchObject({ hand: 'off', weapon: 'axe' });
    expect(problemWith(twice, { type: 'guard' })).toBe('No quick action is left.');
  });

  it('switches weapons, and drinks', () => {
    const bout = arrange(OPEN, [archer(5, 0.5, { health: 5 }), foe(15, 0.5)]);
    expect(go(bout, { type: 'switch', grip: 1 }).events[0]).toMatchObject({
      main: 'knife',
      off: null,
    });
    expect(go(bout, { type: 'drink' }).events[0]).toMatchObject({ type: 'healed', amount: 14 });
  });
});

describe('a saved fight', () => {
  const { fight } = arrange(OPEN, [hero(5, 0.5), foe(9, 0.5)]);

  it('reads back as it was, and nothing that breaks the rules does', () => {
    expect(fightSchema.parse(JSON.parse(JSON.stringify(fight)))).toEqual(fight);
    expect(fightSchema.safeParse({ ...fight, turn: 7 }).success).toBe(false);
    expect(fightSchema.safeParse({ ...fight, order: ['player', 'player'] }).success).toBe(false);
    expect(fightSchema.safeParse({ ...fight, cheat: true }).success).toBe(false);
  });

  it('says what this version of the game does not have', () => {
    expect(brokenFightReference(fight, testContent)).toBeUndefined();
    const [me, them] = fight.fighters as [Fighter, Fighter];
    const odd = { ...fight, fighters: [me, { ...them, foeId: 'dragon' }] };
    expect(brokenFightReference(odd, testContent)).toBe('the enemy "dragon"');
  });

  it('is never changed by an action, only followed by a new one', () => {
    const before = JSON.stringify(fight);
    act(fight, OPEN, testContent, { type: 'move', to: at(7, 0.5) });
    expect(JSON.stringify(fight)).toBe(before);
    expect(() => act(fight, OPEN, testContent, { type: 'move', to: at(17, 0.5) })).toThrow();
  });
});
