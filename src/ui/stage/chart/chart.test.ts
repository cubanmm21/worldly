/**
 * Tests where the beasts of the map are: the same for a seed, on the sheet,
 * and in every margin.
 *
 * Depends on: vitest, chart.ts, sheet.ts, core/land.ts (the size of the world).
 */
import { describe, expect, it } from 'vitest';
import { LAND_HEIGHT, LAND_WIDTH } from '../../../core/land';
import { placeBeasts } from './chart';
import { SHEET } from './sheet';

const SEEDS = [
  'ashen-crown',
  'iron-tide',
  'a',
  '',
  ...Array.from({ length: 40 }, (_, i) => `s${String(i)}`),
];

describe('the beasts of the map', () => {
  it('are the same for a seed, and others for other seeds', () => {
    expect(placeBeasts('ashen-crown')).toEqual(placeBeasts('ashen-crown'));
    expect(placeBeasts('ashen-crown')).not.toEqual(placeBeasts('iron-tide'));
  });

  it('are all on the sheet, with some in every margin', () => {
    for (const seed of SEEDS) {
      const beasts = placeBeasts(seed);
      for (const { x, z } of beasts) {
        expect(x).toBeGreaterThan(SHEET.x);
        expect(x).toBeLessThan(SHEET.x + SHEET.width);
        expect(z).toBeGreaterThan(SHEET.z);
        expect(z).toBeLessThan(SHEET.z + SHEET.height);
      }
      expect(beasts.some(({ x }) => x < 0)).toBe(true);
      expect(beasts.some(({ x }) => x > LAND_WIDTH)).toBe(true);
      expect(beasts.some(({ z }) => z < 0)).toBe(true);
      expect(beasts.some(({ z }) => z > LAND_HEIGHT)).toBe(true);
    }
  });

  it('never show the same twice in a row', () => {
    for (const seed of SEEDS) {
      const pictures = placeBeasts(seed).map((b) => b.picture);
      expect(pictures.some((p, i) => p === pictures[i - 1])).toBe(false);
    }
  });
});
