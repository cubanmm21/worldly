/**
 * Whole fights played by robots: they always end, never reach an invalid state,
 * survive a save and load at every step, repeat exactly from the same seed, and
 * come out as the design wants.
 *
 * Depends on: vitest, robots.testing.ts, minds.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { act, problemWith } from './acting';
import { currentFighter, type Fight } from './fight';
import { decide } from './minds';
import {
  clearing,
  heroFighter,
  isRecommended,
  meeting,
  playFight,
  varied,
  type EarlyClass,
  type Played,
} from './robots.testing';
import { testContent } from '../testFixtures';

/** Every kind of enemy, in groups that could turn up together. */
const GROUPS = [
  ['bandit', 'bandit-archer'],
  ['bandit-captain', 'bandit-spearman', 'bandit-archer'],
  ['wolf', 'old-wolf', 'wolf'],
  ['scrattling', 'scrattling', 'scrattling-slinger', 'scrattling'],
] as const;
const SPOT = { x: 0, z: 0 };

/** Two heroes who know every ability of the Fighter, and one who only has a bow. */
function party(classes: readonly EarlyClass[]) {
  return classes.map((c, i) => ({
    ...heroFighter(c, SPOT, 1, 6),
    id: i === 0 ? 'player' : `friend-${i}`,
    hero: i === 0,
  }));
}

describe('robots', () => {
  it('play at random to an end, saving and loading at every step', () => {
    const endings = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const field = i % 2 ? varied() : clearing();
      const heroes = party(i % 3 ? ['fighter', 'ranger'] : ['fighter']);
      // Safe: the remainder is an index of GROUPS.
      const begun = meeting(`random-${i}`, field, heroes, GROUPS[i % 4] as readonly string[]);
      const { fight } = playFight(begun, field, 'random', { reload: i % 2 === 0 });
      endings.add(fight.ending?.kind ?? 'none');
    }
    expect(endings).not.toContain('none');
    expect(endings.size).toBeGreaterThan(2);
  }, 60_000);

  it('play with minds on both sides, by day and by night, on hard ground', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const field = i % 2 ? varied() : clearing();
      const heroes = party(i % 3 ? ['fighter', 'ranger', 'scholar'] : ['scholar', 'fighter']);
      const foes = GROUPS[i % 4] as readonly string[];
      const played = playFight(
        meeting(`minds-${i}`, field, heroes, foes, i % 5 === 0),
        field,
        'minds',
      );
      for (const e of played.events) seen.add(e.type);
    }
    // They use what the ground offers, and what they have learned.
    for (const type of ['moved', 'struck', 'missed', 'shoved', 'ability', 'downed', 'escaped']) {
      expect(seen).toContain(type);
    }
  }, 60_000);

  it('come to the same result from the same seed, with or without saving on the way', () => {
    const field = varied();
    const play = (reload: boolean, how: 'minds' | 'random'): Played =>
      playFight(meeting('same', field, party(['fighter', 'ranger']), GROUPS[1]), field, how, {
        reload,
      });
    for (const how of ['minds', 'random'] as const) {
      const first = play(false, how);
      expect(play(true, how).events).toEqual(first.events);
    }
    const other = meeting('other', field, party(['fighter', 'ranger']), GROUPS[1]);
    expect(playFight(other, field, 'minds').events).not.toEqual(play(false, 'minds').events);
  }, 60_000);

  it('never look at the dice of the fight or change it while they decide', () => {
    const field = clearing();
    const { fight } = meeting('pure', field, party(['fighter']), GROUPS[0]);
    const before = JSON.stringify(fight);
    const deciding = decide({ fight, field, content: testContent });
    while (!deciding.next().done);
    expect(JSON.stringify(fight)).toBe(before);
  });
});

describe('balance for a level 1 hero alone', () => {
  const field = clearing();
  const FIGHTS = 60;
  /** How often a class wins, in percent, and how many rounds it takes. */
  function record(classId: EarlyClass, foes: readonly string[]): { wins: number; rounds: number } {
    let wins = 0;
    let rounds = 0;
    for (let i = 0; i < FIGHTS; i++) {
      const begun = meeting(`b${i}`, field, [heroFighter(classId, SPOT, 0)], foes);
      const { fight } = playFight(begun, field, 'minds', { checks: false });
      if (fight.ending?.kind === 'won') wins += 1;
      rounds += fight.round;
    }
    return { wins: (wins / FIGHTS) * 100, rounds: rounds / FIGHTS };
  }

  it('is that of a hero the game itself would recommend', () => {
    for (const c of ['fighter', 'ranger', 'scholar'] as const) expect(isRecommended(c)).toBe(true);
  });

  it('beats one bandit nearly always, two about half the time, three rarely', () => {
    const classes = ['fighter', 'ranger', 'scholar'] as const;
    const average = (foes: readonly string[]): { wins: number; rounds: number } => {
      const all = classes.map((c) => record(c, foes));
      return {
        wins: all.reduce((sum, r) => sum + r.wins, 0) / all.length,
        rounds: all.reduce((sum, r) => sum + r.rounds, 0) / all.length,
      };
    };
    const one = average(['bandit']);
    const two = average(['bandit', 'bandit-archer']);
    const three = average(['bandit', 'bandit-archer', 'bandit-spearman']);
    expect(one.wins).toBeGreaterThan(80);
    expect(two.wins).toBeGreaterThan(35);
    expect(two.wins).toBeLessThan(70);
    expect(three.wins).toBeLessThan(25);
    for (const { rounds } of [one, two, three]) {
      expect(rounds).toBeGreaterThan(3);
      expect(rounds).toBeLessThan(7.5);
    }
  }, 60_000);
});

it('decides fast enough to be spread over a few frames', () => {
  const field = clearing();
  let fight: Fight = meeting('speed', field, party(['fighter', 'ranger']), [
    ...GROUPS[1],
    ...GROUPS[0],
  ]).fight;
  let spent = 0;
  let decisions = 0;
  while (!fight.ending && decisions < 60) {
    const bout = { fight, field, content: testContent };
    const start = performance.now();
    const deciding = decide(bout);
    let step = deciding.next();
    while (!step.done) step = deciding.next();
    spent += performance.now() - start;
    decisions += 1;
    const who = currentFighter(fight).id;
    for (const action of step.value) {
      if (fight.ending || currentFighter(fight).id !== who) break;
      if (problemWith({ fight, field, content: testContent }, action)) break;
      fight = act(fight, field, testContent, action).fight;
    }
  }
  // The budget is 10 ms; a busy computer running every test at once gets some room.
  expect(spent / decisions).toBeLessThan(20);
});
