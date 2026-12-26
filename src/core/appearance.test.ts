/**
 * Tests for appearances and outfits (appearance.ts).
 *
 * Depends on: vitest, appearance.ts, dice.ts, rng.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  appearanceSchema,
  outfitSchema,
  randomAppearance,
  startingOutfit,
  townsfolkOutfit,
} from './appearance';
import { Dice } from './dice';
import { seedRng } from './rng';

const CULTURES = ['aldermark', 'skerrin', 'kaihara', 'valdoro', 'qasiri', 'oruun', 'unknown'];

describe('randomAppearance', () => {
  it('always fits the schema', () => {
    const dice = new Dice(seedRng('faces'));
    for (const culture of CULTURES) {
      for (let i = 0; i < 50; i++) appearanceSchema.parse(randomAppearance(dice, culture));
    }
  });

  it('gives the same person for the same seed', () => {
    const make = () => randomAppearance(new Dice(seedRng('one')), 'skerrin');
    expect(make()).toEqual(make());
  });
});

describe('outfits', () => {
  it('always fit the schema', () => {
    const dice = new Dice(seedRng('clothes'));
    for (const culture of CULTURES) {
      for (const id of ['fighter', 'ranger', 'scholar', 'knight', 'samurai', 'nobody']) {
        outfitSchema.parse(startingOutfit(id, culture));
      }
      for (let i = 0; i < 50; i++) outfitSchema.parse(townsfolkOutfit(dice, culture));
    }
  });

  it('treat names that every object has as unknown ones', () => {
    // Names come from save files, so they can be anything.
    for (const name of ['constructor', 'toString', '__proto__']) {
      expect(startingOutfit(name, name)).toEqual(startingOutfit('nobody', 'unknown'));
    }
  });

  it('dresses each class in its own way', () => {
    expect(startingOutfit('ranger', 'aldermark').offHand?.piece).toBe('bow');
    expect(startingOutfit('scholar', 'aldermark').body?.piece).toBe('longCoat');
  });
});
