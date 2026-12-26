/**
 * Tests for races: who lives where, and how they look.
 *
 * Depends on: vitest, race.ts, appearance.ts, content/gameData.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { appearanceSchema, randomAppearance } from './appearance';
import { Dice } from './dice';
import { racesOf, randomRace } from './race';
import { seedRng } from './rng';

describe('races', () => {
  it('gives every homeland humans, Elfin, and one people of its own', () => {
    for (const { id } of Object.values(gameData.cultures)) {
      const races = racesOf(gameData.races, id);
      expect(races.map((r) => r.id).slice(0, 2)).toEqual(['human', 'elfin']);
      expect(races).toHaveLength(3);
      expect(races[2]?.cultureId).toBe(id);
    }
  });

  it('makes people who look like their race', () => {
    const dice = new Dice(seedRng('peoples'));
    for (const race of Object.values(gameData.races)) {
      for (let i = 0; i < 60; i++) {
        const person = randomAppearance(dice, race.cultureId ?? 'aldermark', race.looks);
        appearanceSchema.parse(person);
        expect(person.height).toBeGreaterThanOrEqual(race.looks.height[0]);
        expect(person.height).toBeLessThanOrEqual(race.looks.height[1]);
        expect(person.ears).toBe(race.looks.ears);
        if (race.looks.skins.length > 0) expect(race.looks.skins).toContain(person.skin);
      }
    }
  });

  it('meets mostly humans, and nobody from another homeland', () => {
    const dice = new Dice(seedRng('streets'));
    const met = Array.from({ length: 400 }, () => randomRace(dice, gameData.races, 'skerrin').id);
    expect(met.filter((id) => id === 'human').length).toBeGreaterThan(180);
    expect(new Set(met)).toEqual(new Set(['human', 'elfin', 'hrimborn']));
  });
});
