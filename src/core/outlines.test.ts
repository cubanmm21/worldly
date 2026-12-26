/**
 * Tests for outlines.ts: distances to circles, boxes, and bands, and numbers
 * read along a line.
 *
 * Depends on: vitest, outlines.ts.
 */
import { describe, expect, it } from 'vitest';
import { around, nearOutline, valueAlong, type Outline } from './outlines';

const away = (outline: Outline, east: number, north: number): number =>
  nearOutline(outline, east, north).away;

describe('how far a spot is from an outline', () => {
  it('is measured to the edge, and negative inside', () => {
    const circle = { at: [10, 0], radius: 4 } as const;
    expect(away(circle, 10, 0)).toBe(-4);
    expect(away(circle, 10, 7)).toBe(3);
    const box = { at: [0, 0], faces: [0, 2], size: [10, 4] } as const;
    expect(away(box, 0, 0)).toBe(-2);
    expect(away(box, 8, 0)).toBe(3);
    expect(away(box, 8, 6)).toBe(5);
    // Turned a quarter, its width runs north.
    expect(away({ ...box, faces: [1, 0] }, 0, 8)).toBe(3);
  });

  it('ends a band flat, so that another can join on', () => {
    const band = {
      line: [
        [0, 0],
        [0, 10],
        [10, 10],
      ],
      width: 4,
    } as const;
    expect(away(band, 0, 5)).toBe(-2);
    expect(away(band, 5, 5)).toBe(3);
    // Just inside its first end, and just outside.
    expect(away(band, 0, 0.5)).toBeCloseTo(-0.5);
    expect(away(band, 1, -0.5)).toBeCloseTo(0.5);
    expect(nearOutline(band, 0, 5).along).toBe(0.5);
    expect(nearOutline(band, 5, 10).along).toBe(1.5);
  });

  it('lies within the circle around it', () => {
    const band = {
      line: [
        [0, 0],
        [30, 10],
        [40, -20],
      ],
      width: 6,
    } as const;
    const { at, radius } = around(band);
    for (let i = 0; i < 400; i++) {
      const [east, north] = [(i % 20) * 4 - 20, Math.floor(i / 20) * 4 - 45];
      if (away(band, east, north) > 0) continue;
      expect((east - at[0]) ** 2 + (north - at[1]) ** 2).toBeLessThanOrEqual(radius ** 2);
    }
  });
});

it('reads one number, or one for each point of a line', () => {
  expect(valueAlong(3, 7)).toBe(3);
  expect(valueAlong([0, 2, 10], 0.5)).toBe(1);
  expect(valueAlong([0, 2, 10], 1.25)).toBe(4);
  expect(valueAlong([0, 2, 10], 2)).toBe(10);
});
