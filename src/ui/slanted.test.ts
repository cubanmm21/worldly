/**
 * Tests that stars become slanted letters, and only where a writer meant it.
 *
 * Depends on: vitest, slanted.ts.
 */
import { describe, expect, it } from 'vitest';
import { cutAt, lettersIn, piecesOf, plainWords } from './slanted';

describe('stress', () => {
  it('is what stands between two stars', () => {
    expect(piecesOf('He is *not* here, *nor there*.')).toEqual([
      { text: 'He is ', slanted: false },
      { text: 'not', slanted: true },
      { text: ' here, ', slanted: false },
      { text: 'nor there', slanted: true },
      { text: '.', slanted: false },
    ]);
    expect(plainWords('He is *not* here.')).toBe('He is not here.');
  });

  it('leaves other stars, and anything that looks like a page, as they are', () => {
    for (const text of [
      'One * two * three',
      'A lone *star',
      '**',
      '<b>bold</b> & <img src=x>',
      '',
    ]) {
      expect(
        piecesOf(text)
          .map((p) => p.text)
          .join(''),
      ).toBe(text);
      expect(piecesOf(text).some((p) => p.slanted)).toBe(false);
    }
  });

  it('can be told letter by letter', () => {
    const pieces = piecesOf('I *do* know');
    expect(lettersIn(pieces)).toBe(9);
    expect(cutAt(pieces, 3)).toEqual({
      said: [
        { text: 'I ', slanted: false },
        { text: 'd', slanted: true },
      ],
      rest: [
        { text: 'o', slanted: true },
        { text: ' know', slanted: false },
      ],
    });
    expect(cutAt(pieces, Infinity).rest).toEqual([]);
    expect(cutAt(pieces, -4).said).toEqual([]);
  });
});
