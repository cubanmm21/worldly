/**
 * Tests for what enemies decide: with the ground, with what they can see, and
 * when they have had enough.
 *
 * Depends on: vitest, minds.ts, turns.ts, robots.testing.ts,
 * sketch.testing.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { seedRng } from '../rng';
import { testContent } from '../testFixtures';
import type { FightAction } from './acting';
import { apart, viewBetween, type Battlefield } from './field';
import type { Bout, Fighter } from './fight';
import { foeFighter } from './fighters';
import { decide } from './minds';
import { heroFighter } from './robots.testing';
import { sketch } from './sketch.testing';
import { beginFight } from './turns';

const at = (x: number, z: number) => ({ x, z });
const foe = (kind: string, x: number, z: number, more: Partial<Fighter> = {}): Fighter => ({
  ...foeFighter(testContent, kind, 'foe', at(x, z)),
  ...more,
});
const hero = (x: number, z: number, more: Partial<Fighter> = {}): Fighter => ({
  ...heroFighter('fighter', at(x, z)),
  ...more,
});

/** What the first fighter decides, for a number of different doubts. */
function decisions(
  field: Battlefield,
  fighters: Fighter[],
  dark = false,
  times = 20,
): FightAction[][] {
  const start = { rng: seedRng('minds'), centre: at(10, 5), dark, fighters };
  const { fight } = beginFight(start, field, testContent);
  return Array.from({ length: times }, (_, i) => {
    const bout: Bout = {
      fight: {
        ...fight,
        rng: seedRng(`doubt-${i}`),
        order: fighters.map((f) => f.id),
        turn: 0,
        fighters: fight.fighters.map((f, n) => ({
          ...f,
          ...fighters[n],
          ...(n === 0 ? { movement: f.speed, action: true, quick: true } : {}),
        })),
      },
      field,
      content: testContent,
    };
    const deciding = decide(bout);
    let step = deciding.next();
    while (!step.done) step = deciding.next();
    return step.value;
  });
}

/** How many of the plans hold an action of a type. */
const count = (plans: FightAction[][], type: FightAction['type']): number =>
  plans.filter((p) => p.some((a) => a.type === type)).length;

describe('a mind', () => {
  const open = sketch(['....................']);

  it('walks up to someone in reach of its turn and strikes', () => {
    for (const plan of decisions(open, [foe('bandit', 12, 0.5), hero(5, 0.5)])) {
      expect(plan.map((a) => a.type)).toEqual(['move', 'attack']);
    }
  });

  it('shoves whoever stands at the edge of a cliff', () => {
    const cliff = sketch(Array.from({ length: 10 }, () => '66666666............'));
    const plans = decisions(cliff, [foe('bandit', 5.6, 5), hero(7, 5)]);
    expect(count(plans, 'shove')).toBeGreaterThan(15);
  });

  it('goes to the far side of someone a friend is fighting', () => {
    const friend = { ...foe('bandit', 9, 5), id: 'friend' };
    const plans = decisions(open, [foe('bandit', 7, 10), hero(10.4, 5), friend]);
    const flanking = plans.filter((p) => p.some((a) => a.type === 'move' && a.to.x > 10.4));
    expect(flanking.length).toBeGreaterThan(14);
  });

  it('shoots from behind something when it can', () => {
    const field = sketch([
      '....................',
      '....................',
      '..............o.....',
      '....................',
      '..............o.....',
      '....................',
      '....................',
      '....................',
    ]);
    const enemy = { ...heroFighter('ranger', at(1, 4)) };
    // Near enough to get there without shooting in haste.
    const plans = decisions(field, [foe('bandit-archer', 13, 4), enemy], false, 40);
    let covered = 0;
    for (const plan of plans) {
      const move = plan.find((a) => a.type === 'move');
      if (move?.type !== 'move') continue;
      const view = viewBetween(field, enemy, enemy.height, move.to, 1.75);
      if (view.cover === 'half') covered += 1;
    }
    expect(count(plans, 'attack')).toBe(40);
    expect(covered).toBeGreaterThan(24);
  });

  it('uses what its class has taught it, when there is a reason to', () => {
    const uses = (
      classId: 'ranger' | 'scholar' | 'wanderer',
      x: number,
      enemy: number,
      more = {},
    ) =>
      decisions(open, [
        { ...heroFighter(classId, at(x, 0.5), 0, 6), ...more },
        foe('bandit', enemy, 0.5),
      ]).flatMap((plan) => plan.flatMap((a) => (a.type === 'ability' ? [a.abilityId] : [])));
    expect(uses('ranger', 2, 22)).toContain('careful-aim');
    expect(uses('scholar', 8, 9.2)).toContain('weak-spot');
    expect(uses('scholar', 2, 34, { health: 8 })).toContain('dress-wounds');
    expect(uses('wanderer', 8, 9.2)).toContain('kick-dirt');
    expect(uses('wanderer', 2, 34, { health: 8 })).toContain('second-wind');
    // Nobody mends what is whole.
    expect(uses('scholar', 2, 34)).not.toContain('dress-wounds');
  });

  it('knows only what its side has seen', () => {
    const field = sketch([
      ...Array.from({ length: 4 }, () => '.........#..........'),
      ...Array.from({ length: 4 }, () => '.........#..........'),
    ]);
    // The hero has moved behind the wall since anyone last saw them.
    const start = {
      rng: seedRng('seen'),
      centre: at(10, 5),
      dark: false,
      fighters: [foe('bandit-archer', 18, 1), hero(1, 1)],
    };
    const { fight } = beginFight(start, field, testContent);
    const bout: Bout = {
      fight: { ...fight, order: ['foe', 'player'], turn: 0 },
      field,
      content: testContent,
    };
    const plan = (x: number): FightAction[] => {
      const moved = structuredClone(bout.fight);
      Object.assign(moved.fighters[1] as Fighter, { x, z: 6 });
      Object.assign(moved.fighters[0] as Fighter, { movement: 9, action: true, quick: true });
      const deciding = decide({ ...bout, fight: moved });
      let step = deciding.next();
      while (!step.done) step = deciding.next();
      return step.value;
    };
    expect(plan(2)).toEqual(plan(5));
    expect(plan(2).some((a) => a.type === 'attack')).toBe(false);
  });

  it('runs or gives up when it is losing, sooner without a leader', () => {
    const hurt = { health: 9 };
    const quits = (plans: FightAction[][]): number => count(plans, 'flee') + count(plans, 'yield');
    const alone = decisions(open, [foe('bandit', 12, 0.5, hurt), hero(11, 0.5)], false, 60);
    expect(quits(alone)).toBeGreaterThan(40);
    expect(count(alone, 'yield')).toBeGreaterThan(0);
    const captain = { ...foe('bandit-captain', 16, 0.5), id: 'captain' };
    const led = decisions(open, [foe('bandit', 12, 0.5, hurt), hero(11, 0.5), captain], false, 60);
    expect(quits(led)).toBeLessThan(quits(alone));
    // Beasts run, but never yield.
    const wolf = decisions(open, [foe('wolf', 12, 0.5, { health: 3 }), hero(11, 0.5)], false, 60);
    expect(count(wolf, 'flee')).toBeGreaterThan(30);
    expect(count(wolf, 'yield')).toBe(0);
  });

  it('of a beast would rather not go near fire', () => {
    /** How often a wolf goes for the hero, with something in hand, and not for their friend. */
    const bitten = (main: string): number => {
      const bright = { ...hero(5, 3, { grips: [{ main, off: null }] }) };
      const other = { ...hero(5, 9), id: 'friend', hero: false };
      const plans = decisions(open, [foe('wolf', 12, 6), bright, other], false, 40);
      return plans.filter((p) => p.some((a) => a.type === 'attack' && a.targetId === 'player'))
        .length;
    };
    expect(bitten('knife')).toBeGreaterThan(25);
    expect(bitten('torch')).toBeLessThan(16);
  });

  it('comes around a house, not into it', () => {
    const field = sketch([
      '....................',
      '........####........',
      '........####........',
      '........####........',
      '....................',
    ]);
    for (const plan of decisions(field, [foe('bandit', 13, 2.5), hero(1, 2.5)])) {
      expect(['move', 'run']).toContain(plan[0]?.type);
      for (const a of plan) {
        if (a.type !== 'move') continue;
        expect(field.standsAt(a.to.x, a.to.z)).toBeUndefined();
        expect(apart(a.to, at(13, 2.5))).toBeGreaterThan(1);
      }
    }
  });
});
