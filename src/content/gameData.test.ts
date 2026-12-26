/**
 * Tests for the game data files: they load, link to each other, and follow
 * the design (every culture has one regional class), and broken files are
 * refused.
 *
 * Depends on: vitest, gameData.ts, core/character.ts.
 */
import { describe, expect, it } from 'vitest';
import { backgroundSchema, startingClasses } from '../core/character';
import { brokenLinks, gameData, loadTable } from './gameData';

describe('the real game data', () => {
  it('gives every culture a regional class, and every base class somewhere to grow', () => {
    const classes = Object.values(gameData.classes);
    for (const culture of Object.values(gameData.cultures)) {
      expect(classes.some((c) => c.cultureId === culture.id)).toBe(true);
    }
    for (const base of startingClasses(gameData)) {
      expect(classes.some((c) => c.from?.includes(base.id))).toBe(true);
    }
  });

  it('has no repeated names within a culture', () => {
    for (const c of Object.values(gameData.cultures)) {
      for (const list of [c.givenNames, c.familyNames, c.placeStarts, c.placeEnds]) {
        expect(new Set(list).size).toBe(list.length);
      }
    }
  });
});

describe('checks', () => {
  const entry = { id: 'miller', name: 'Miller', description: 'Flour.', skills: {}, silver: 1 };

  it('refuses entries that do not match, and repeated IDs', () => {
    const load = (...entries: unknown[]) =>
      loadTable('backgrounds', backgroundSchema, { backgrounds: entries });
    expect(load(entry)).toEqual({ miller: entry });
    expect(() => load({ ...entry, silver: -1 })).toThrow(/has problems/);
    expect(() => load(entry, entry)).toThrow(/two entries/);
  });

  it('finds links to things that do not exist', () => {
    const knight = gameData.classes['knight'];
    if (!knight) throw new Error('No knight.');
    const broken = {
      ...gameData,
      classes: { ...gameData.classes, knight: { ...knight, cultureId: 'atlantis' } },
    };
    expect(brokenLinks(broken)).toEqual(['Class "knight" names "atlantis", which does not exist.']);
  });
});
