/**
 * Tests for the UI's random values (seed.ts): readable seeds and save IDs
 * that are always valid.
 *
 * Depends on: vitest, seed.ts, platform/saveStore.ts (isValidSaveId).
 */
import { describe, expect, it } from 'vitest';
import { isValidSaveId } from '../platform/saveStore';
import { newSaveId, randomSeed, slugify, type RandomInts } from './seed';

/** A fixed "random" source that always returns the same values. */
const fixed =
  (...values: number[]): RandomInts =>
  (count) =>
    Uint32Array.from({ length: count }, (_, i) => values[i % values.length] ?? 0);

describe('randomSeed', () => {
  it('makes two words and a three-digit number', () => {
    expect(randomSeed(fixed(0, 0, 0))).toBe('amber-abbey-100');
    for (let i = 0; i < 50; i++) {
      expect(randomSeed()).toMatch(/^[a-z]+-[a-z]+-\d{3}$/);
    }
  });
});

describe('slugify', () => {
  it('keeps lowercase words joined by dashes', () => {
    expect(slugify('  Ada the Bold!  ')).toBe('ada-the-bold');
    expect(slugify('Élise O’Hara')).toBe('elise-o-hara');
  });

  it('falls back to "character" when nothing usable is left', () => {
    expect(slugify('???')).toBe('character');
    expect(slugify('王')).toBe('character');
  });

  it('limits the length without leaving a trailing dash', () => {
    const slug = slugify(`${'a'.repeat(39)} b`);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('newSaveId', () => {
  it('adds a four-character random suffix', () => {
    expect(newSaveId('Ada', fixed(10, 3, 5, 35))).toBe('ada-kdf9');
  });

  it('always gives a valid save ID', () => {
    for (const name of ['Ada', 'x'.repeat(40), '!!!', 'Zoë the Brave of the Northern Marches']) {
      expect(isValidSaveId(newSaveId(name))).toBe(true);
    }
  });
});
