/**
 * Tests for the game data files: they load, link to each other, and follow
 * the design (every culture has one regional class), and broken files are
 * refused.
 *
 * Depends on: vitest, gameData.ts, core/character.ts, core/remarks.ts,
 * core/text.ts.
 */
import { describe, expect, it } from 'vitest';
import { backgroundSchema, starterClasses } from '../core/character';
import { greetingTo, REMARK_MOMENTS, SIGHTS, type Remark } from '../core/remarks';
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

describe('the remarks', () => {
  const all = Object.values(gameData.remarks);

  it('has nobody say the same words twice', () => {
    const texts = all.map((r) => r.text.toLowerCase());
    expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
  });

  it('has something for every moment, every sight, and every kind of hero', () => {
    for (const moment of REMARK_MOMENTS) expect(all.some((r) => r.moment === moment)).toBe(true);
    for (const sight of SIGHTS) {
      expect(all.some((r) => r.sight === sight && !r.who)).toBe(true);
    }
    const voiced = (kind: 'background' | 'race' | 'trait', id: string) =>
      all.some((r) => r.who?.[kind] === id);
    for (const id of Object.keys(gameData.backgrounds)) expect(voiced('background', id)).toBe(true);
    for (const id of Object.keys(gameData.traits)) expect(voiced('trait', id)).toBe(true);
    for (const id of Object.keys(gameData.races)) expect(voiced('race', id)).toBe(true);
    for (const id of Object.keys(gameData.races).filter((r) => r !== 'human')) {
      expect(greetingTo(gameData, 'race', id)).toBeDefined();
    }
    for (const id of Object.keys(gameData.traits)) {
      expect(greetingTo(gameData, 'trait', id)).toBeDefined();
    }
  });

  it('refuses lines that are too long, unknown names, and fields that do not fit', () => {
    const problems = (change: Partial<Remark>) =>
      brokenLinks({
        ...gameData,
        remarks: { a: { id: 'a', text: 'Well.', by: ['hero'], moment: 'quiet', ...change } },
      });
    expect(problems({})).toEqual([]);
    for (const [change, words] of [
      [{ text: 'one two three four five six seven eight nine ten eleven' }, /longer than 10/],
      [{ text: 'Hello, {nobody}.' }, /placeholder \{nobody\}/],
      [{ who: { background: 'astronaut' } }, /"astronaut", which does not exist/],
      [{ who: { trait: 'x' } }, /"x"/],
      [{ when: [{ localCulture: 'atlantis' }] }, /"atlantis"/],
      [{ moment: 'dog', dog: { id: 'rex' } }, /"rex"/],
      [{ dog: { id: 'noxus' } }, /"dog" at another moment/],
      [{ moment: 'sight' }, /"sight"/],
      [{ moment: 'chat', by: ['folk'] }, /"answer"/],
      [{ from: 5 }, /"until"/],
      [{ by: ['folk'], who: { race: 'human' } }, /nobody knows/],
    ] as [Partial<Remark>, RegExp][]) {
      expect(problems(change).join()).toMatch(words);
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
