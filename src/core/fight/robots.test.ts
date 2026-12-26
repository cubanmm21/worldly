/**
 * Whole fights played by robots: they always end, never reach an invalid state,
 * survive a save and load at every step, repeat exactly from the same seed, and
 * come out as the design wants.
 *
 * Depends on: vitest, robots.testing.ts, minds.ts, landField.ts, turns.ts,
 * land.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { decide } from './minds';
import {
  clearing,
  EARLY_CLASSES,
  heroFighter,
  isRecommended,
  meeting,
  playFight,
  varied,
  type EarlyClass,
  type Played,
} from './robots.testing';
import { landOf } from '../land';
import { seedRng } from '../rng';
import { newTestGame, testContent } from '../testFixtures';
import { foeFighter } from './fighters';
import { fieldOnLand } from './landField';
import { beginFight } from './turns';

/** Every kind of enemy, in groups that could turn up together. */
const GROUPS = [
  ['bandit', 'bandit-archer'],
  ['bandit-captain', 'bandit-spearman', 'bandit-archer'],
  ['wolf', 'old-wolf', 'wolf'],
  ['scrattling', 'scrattling', 'scrattling-slinger', 'scrattling'],
] as const;
const SPOT = { x: 0, z: 0 };
/** Who plays at random, in turn. */
const PARTIES: readonly (readonly EarlyClass[])[] = [
  ['fighter'],
  ['ranger', 'scholar'],
  ['wanderer', 'fighter'],
];

/** Heroes of some classes, who know every ability of theirs. */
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
      const heroes = party(PARTIES[i % 3] ?? ['fighter']);
      // Safe: the remainder is an index of GROUPS.
      const begun = meeting(`random-${i}`, field, heroes, GROUPS[i % 4] as readonly string[]);
      const { fight } = playFight(begun, field, 'random', { reload: i % 2 === 0 });
      endings.add(fight.ending?.kind ?? 'none');
    }
    expect(endings).not.toContain('none');
    expect(endings.size).toBeGreaterThan(2);
  }, 180_000);

  it('play with minds on both sides, by day and by night, on hard ground', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const field = i % 2 ? varied() : clearing();
      const heroes = party(i % 3 ? ['wanderer', 'ranger', 'scholar'] : ['scholar', 'fighter']);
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

  it('fight on the real land too: in a village, by a bridge, and in the wild', () => {
    const game = newTestGame('ashen-crown');
    const land = landOf(game);
    const home = land.towns.find((t) => t.settlement.id === game.world.startId);
    const bridge = land.roads.flatMap((r) => r.points).find((p) => p.bridge);
    if (!home || !bridge) throw new Error('This world has changed; choose another seed.');
    for (const centre of [home, bridge, { x: home.x + 260, z: home.z + 90 }]) {
      const field = fieldOnLand(land, centre);
      const fighters = [
        ...party(['fighter', 'ranger']).map((f, i) => ({ ...f, x: centre.x - 6, z: centre.z + i })),
        ...['bandit', 'bandit-archer', 'bandit-spearman'].map((kind, i) =>
          foeFighter(testContent, kind, `foe-${i}`, { x: centre.x + 6, z: centre.z + i }),
        ),
      ];
      const start = { rng: seedRng('land'), centre, dark: true, fighters };
      const played = playFight(beginFight(start, field, testContent), field, 'minds');
      expect(played.events.some((e) => e.type === 'struck')).toBe(true);
    }
  }, 30_000);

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
    // Wide enough for the luck of so few fights; `npm run fights` measures closely.
    for (const c of EARLY_CLASSES) {
      const one = record(c, ['bandit']);
      const two = record(c, ['bandit', 'bandit-archer']);
      const three = record(c, ['bandit', 'bandit-archer', 'bandit-spearman']);
      expect(one.wins, c).toBeGreaterThan(82);
      expect(two.wins, c).toBeGreaterThan(22);
      expect(two.wins, c).toBeLessThan(75);
      expect(three.wins, c).toBeLessThan(25);
      for (const { rounds } of [one, two, three]) {
        expect(rounds, c).toBeGreaterThan(3);
        expect(rounds, c).toBeLessThan(9.5);
      }
    }
  }, 90_000);
});
