/**
 * Tests for characters: creation rules, test odds, and growth.
 *
 * Depends on: vitest, character.ts, dice.ts, rng.ts, content/gameData.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import {
  chanceOfSuccess,
  characterSchema,
  createCharacter,
  gainXp,
  maxHealth,
  PLAYER_ID,
  practise,
  problemWithChoices,
  randomPoints,
  randomTraits,
  rollTest,
  skillBonus,
  type CharacterChoices,
} from './character';
import { randomAppearance } from './appearance';
import { Dice } from './dice';
import { seedRng } from './rng';

const choices: CharacterChoices = {
  id: PLAYER_ID,
  name: 'Hoshino Ren',
  cultureId: 'kaihara',
  classId: 'scholar',
  backgroundId: 'novice',
  appearance: randomAppearance(new Dice(seedRng('looks')), 'kaihara'),
  traits: ['patient', 'curious'],
  points: { might: 2, grace: 1, grit: 1, wits: 1, will: 1, charm: 0 },
};

describe('createCharacter', () => {
  it('adds up class, background, and points', () => {
    const c = createCharacter(gameData, choices);
    characterSchema.parse(c);
    expect(c.attributes).toEqual({ might: 5, grace: 4, grit: 4, wits: 5, will: 4, charm: 3 });
    expect(c.skills.lore.rank).toBe(3); // 2 from Scholar, 1 from Lapsed novice
    expect(c.health).toBe(maxHealth(c));
    // Lore: rank 3 + Wits 5 + Curious 1.
    expect(skillBonus(gameData, c, 'lore')).toBe(9);
  });

  it('refuses choices that break a rule', () => {
    const problem = (change: Partial<CharacterChoices>) =>
      problemWithChoices(gameData, { ...choices, ...change });
    expect(problem({})).toBeUndefined();
    expect(problem({ classId: 'samurai' })).toMatch(/master/);
    expect(problem({ traits: ['brave', 'cautious'] })).toMatch(/contradict/);
    expect(problem({ traits: ['brave', 'brave'] })).toMatch(/different/);
    expect(problem({ points: { ...choices.points, might: 3 } })).toMatch(/exactly/);
    expect(problem({ points: { ...choices.points, might: 4, will: -1 } })).toMatch(/lowered/);
    expect(
      problem({ points: { might: 4, grace: 2, grit: 0, wits: 0, will: 0, charm: 0 } }),
    ).toMatch(/above/);
    expect(() => createCharacter(gameData, { ...choices, traits: [] })).toThrow(RangeError);
  });

  it('makes valid random points and traits', () => {
    const dice = new Dice(seedRng('random'));
    for (let i = 0; i < 200; i++) {
      const points = randomPoints(dice, 'might');
      const traits = randomTraits(dice, gameData);
      expect(problemWithChoices(gameData, { ...choices, points, traits })).toBeUndefined();
    }
  });
});

describe('tests', () => {
  it('rolls with the odds it shows', () => {
    const dice = new Dice(seedRng('odds'));
    for (const [bonus, difficulty] of [
      [5, 15],
      [0, 25],
      [12, 10],
    ] as const) {
      let wins = 0;
      for (let i = 0; i < 4000; i++) if (rollTest(dice, bonus, difficulty)) wins++;
      expect(Math.abs(wins / 40 - chanceOfSuccess(bonus, difficulty))).toBeLessThan(2.5);
    }
  });

  it('never shows certainty', () => {
    expect(chanceOfSuccess(5, 15)).toBe(55);
    expect(chanceOfSuccess(-5, 40)).toBe(5);
    expect(chanceOfSuccess(30, 10)).toBe(95);
  });
});

describe('growth', () => {
  it('raises a skill when its progress is full', () => {
    const c = createCharacter(gameData, choices);
    expect(practise(c, 'stealth', 3)).toBe(false);
    expect(practise(c, 'stealth', 2)).toBe(true);
    expect(c.skills.stealth).toEqual({ rank: 1, progress: 1 });
  });

  it('gains levels, health, and the main attribute', () => {
    const c = createCharacter(gameData, choices);
    const health = c.health;
    expect(gainXp(gameData, c, 320)).toBe(2); // 100 + 200, with 20 left over
    expect(c.level).toBe(3);
    expect(c.xp).toBe(20);
    expect(c.attributes.wits).toBe(6);
    expect(c.health).toBe(health + 8);
  });
});
