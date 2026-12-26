/**
 * Tests for the game data files: they load, link to each other, and follow
 * the design (every culture has one regional class), and broken files are
 * refused.
 *
 * Depends on: vitest, gameData.ts, core/character.ts, core/text.ts.
 */
import { describe, expect, it } from 'vitest';
import { backgroundSchema, starterClasses } from '../core/character';
import { unknownPlaceholders } from '../core/text';
import { brokenLinks, gameData, hintLines, loadTable, openingLines } from './gameData';

describe('the real game data', () => {
  it('gives every culture a regional class, and every base class somewhere to grow', () => {
    const classes = Object.values(gameData.classes);
    for (const culture of Object.values(gameData.cultures)) {
      expect(classes.some((c) => c.cultureId === culture.id)).toBe(true);
    }
    for (const base of starterClasses(gameData)) {
      expect(classes.some((c) => c.from?.includes(base.id))).toBe(true);
    }
  });

  it('gives every past its own reason to come, with placeholders that exist', () => {
    const pasts = Object.values(gameData.backgrounds);
    expect(new Set(pasts.map((b) => b.errand)).size).toBe(pasts.length);
    expect(new Set(pasts.map((b) => b.seal)).size).toBe(pasts.length);
    for (const { id, errand, seal } of pasts) {
      expect(errand, id).toContain('{place}');
      expect(unknownPlaceholders(errand + seal), id).toEqual([]);
      expect(errand + seal, id).not.toMatch(/\{(errand|seal)\}/);
    }
  });

  it('only uses placeholders that exist in the opening and the hints', () => {
    for (const { id, text } of [...openingLines, ...hintLines]) {
      expect(unknownPlaceholders(text), id).toEqual([]);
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
  const entry = {
    id: 'miller',
    name: 'Miller',
    description: 'Flour.',
    skills: {},
    silver: 1,
    errand: 'E.',
    seal: 'S.',
  };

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
