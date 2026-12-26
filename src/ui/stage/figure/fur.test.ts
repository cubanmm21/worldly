/**
 * Tests for how fur and hair are painted: ragged edges end in whole clumps,
 * closed rings have no seam, and a coat keeps its markings.
 *
 * Depends on: vitest, paint.ts (types), and fur.ts.
 */
import { describe, expect, it } from 'vitest';
import { clumped, pelt, tresses } from './fur';
import type { Dab, Painter } from './paint';

const dab = (x: number, y: number, w: number, h: number): Dab => ({
  x,
  y,
  w,
  h,
  u: (x + 0.5) / w,
  v: (y + 0.5) / h,
});
/** How much of a row is painted, 0 to 1. */
function filled(painter: Painter, y: number, w: number, h: number): number {
  let count = 0;
  for (let x = 0; x < w; x++) if (painter(dab(x, y, w, h))) count++;
  return count / w;
}

describe('fur', () => {
  const edge = pelt({ colour: '#806040', long: 15, open: 13 });

  it('ends in ragged tips and is whole at its roots', () => {
    expect(filled(edge, 0, 120, 16)).toBeLessThan(0.5);
    expect(filled(edge, 0, 120, 16)).toBeLessThan(filled(edge, 6, 120, 16));
    expect(filled(edge, 14, 120, 16)).toBe(1);
  });

  it('goes around without a seam', () => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 120; x++) {
        const [here, around] = [
          edge.touch?.(dab(x, y, 120, 16)),
          edge.touch?.(dab(x + 120, y, 120, 16)),
        ];
        expect(around?.high).toBeCloseTo(here?.high ?? -1, 5);
      }
    }
  });

  it('keeps the markings and the holes of what it lies over', () => {
    const halves: Painter = ({ u }) => (u < 0.4 ? [200, 0, 0] : u < 0.6 ? null : [0, 0, 200]);
    const coat = clumped(halves, { long: 12, wide: 5, toward: 'end' });
    for (let y = 0; y < 30; y++) {
      const [left, middle, right] = [5, 50, 95].map((x) => coat(dab(x, y, 100, 30)));
      expect(left?.[0]).toBeGreaterThan(60);
      expect(left?.[2]).toBe(0);
      expect(middle).toBeNull();
      expect(right?.[2]).toBeGreaterThan(60);
    }
  });
});

describe('long hair', () => {
  it('thins out toward its ends', () => {
    const hair = tresses({ colour: '#403020', locks: 8, ragged: 20 });
    expect(filled(hair, 0, 90, 60)).toBeLessThan(0.5);
    expect(filled(hair, 30, 90, 60)).toBe(1);
  });
});
