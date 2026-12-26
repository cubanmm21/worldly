/**
 * Tests that the map looks up only land that has been explored, and the
 * squares that touch it, in small helpings.
 *
 * Depends on: vitest, survey.ts, core (fog, land).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearFog, FOG_CELL, FOG_COLUMNS, FOG_ROWS, unexplored } from '../../../core/fog';
import type { Land } from '../../../core/land';
import { Survey } from './survey';

/** Flat land that writes down which squares were looked up, in order. */
function fakeLand(): { land: Land; asked: Set<string> } {
  const asked = new Set<string>();
  const land = {
    groundAt: (x: number, z: number) => {
      asked.add(`${String(Math.floor(x / FOG_CELL))},${String(Math.floor(z / FOG_CELL))}`);
      return { height: 4, road: 100, terrain: [0, 1, 0, 0, 0, 0], wild: [] };
    },
    townAt: () => undefined,
  };
  // The survey uses nothing else of the land.
  return { land: land as unknown as Land, asked };
}

/** Explores single squares, given as column and row. */
function explore(...squares: readonly (readonly [number, number])[]): number[] {
  const explored = unexplored();
  for (const [column, row] of squares) {
    clearFog(explored, (column + 0.5) * FOG_CELL, (row + 0.5) * FOG_CELL, 1);
  }
  return explored;
}

/** Whether the middle of a square is on the map. */
const drawn = (survey: Survey, column: number, row: number): boolean =>
  survey.at((column + 0.5) * FOG_CELL, (row + 0.5) * FOG_CELL)[3] === 255;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the survey', () => {
  it('looks up explored squares and those that touch them, and no others', () => {
    const { land, asked } = fakeLand();
    const survey = new Survey(land);
    survey.note(explore([50, 40]), 0, 0);
    expect(survey.left).toBe(9);
    survey.work(Infinity);
    expect(survey.left).toBe(0);
    expect(asked.size).toBe(9);
    for (let row = 37; row <= 43; row++) {
      for (let column = 47; column <= 53; column++) {
        const touches = Math.abs(column - 50) <= 1 && Math.abs(row - 40) <= 1;
        expect(drawn(survey, column, row)).toBe(touches);
      }
    }
  });

  it('stays inside the world at its corners', () => {
    const survey = new Survey(fakeLand().land);
    survey.note(explore([0, 0], [FOG_COLUMNS - 1, FOG_ROWS - 1]), 0, 0);
    expect(survey.left).toBe(8);
    survey.work(Infinity);
    expect(drawn(survey, 0, 0)).toBe(true);
    expect(drawn(survey, FOG_COLUMNS - 1, FOG_ROWS - 1)).toBe(true);
    expect(drawn(survey, FOG_COLUMNS - 1, 0)).toBe(false);
  });

  it('knows what is explored, but not the squares that only touch it', () => {
    const survey = new Survey(fakeLand().land);
    survey.note(explore([50, 40], [60, 45]), 0, 0);
    expect(survey.knows(50.5 * FOG_CELL, 40.5 * FOG_CELL)).toBe(true);
    expect(survey.knows(51.5 * FOG_CELL, 40.5 * FOG_CELL)).toBe(false);
    expect(survey.knows(-1, 40.5 * FOG_CELL)).toBe(false);
    expect(survey.knows(FOG_COLUMNS * FOG_CELL, 0)).toBe(false);
    expect(survey.reach).toEqual({
      x: 50 * FOG_CELL,
      z: 40 * FOG_CELL,
      width: 11 * FOG_CELL,
      height: 6 * FOG_CELL,
    });
  });

  it('adds nothing when the same is noted twice, and only the new part of more', () => {
    const { land, asked } = fakeLand();
    const survey = new Survey(land);
    survey.note(explore([50, 40]), 0, 0);
    survey.note(explore([50, 40]), 0, 0);
    expect(survey.left).toBe(9);
    survey.work(Infinity);
    asked.clear();
    survey.note(explore([50, 40]), 0, 0);
    expect(survey.left).toBe(0);
    survey.note(explore([50, 40], [51, 40]), 0, 0);
    expect(survey.left).toBe(3);
    survey.work(Infinity);
    expect([...asked].sort()).toEqual(['52,39', '52,40', '52,41']);
  });

  it('stops at its deadline, and looks up the nearest squares first', () => {
    const { land, asked } = fakeLand();
    const survey = new Survey(land);
    survey.note(explore([50, 40], [80, 40]), 80.5 * FOG_CELL, 40.5 * FOG_CELL);
    // A clock that moves on by one each time it is read.
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now++);
    survey.work(0);
    expect(survey.left).toBe(18);
    now = 0;
    survey.work(9);
    expect(survey.left).toBe(9);
    expect([...asked][0]).toBe('80,40');
    expect(drawn(survey, 81, 41)).toBe(true);
    expect(drawn(survey, 50, 40)).toBe(false);
  });
});
