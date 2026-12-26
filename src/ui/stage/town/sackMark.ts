/**
 * The mark stencilled on Ashfield's grain sacks: an ear of wheat over the name
 * of the village. It is a skin of its own, drawn on sacking. The tint of the
 * coat dyes the cloth and, a little, the ink.
 *
 * Depends on: pixels.ts, random.ts.
 */
import { rgb, type Painting } from '../pixels';
import { hash } from '../random';

/** Rows of the letters, five high and three wide, top row first. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  S: ['###', '#..', '###', '..#', '###'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  F: ['###', '#..', '##.', '#..', '#..'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  E: ['###', '#..', '##.', '#..', '###'],
  L: ['#..', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
};
const EAR = [
  '....#....',
  '...###...',
  '.#..#..#.',
  '.##.#.##.',
  '..#####..',
  '.#..#..#.',
  '.##.#.##.',
  '..#####..',
  '....#....',
  '....#....',
  '....#....',
];
const NAME = 'ASHFIELD';

/** Where the mark is in its skin, in pixels: x, y, width, height. */
export const SACK_MARK: readonly [number, number, number, number] = [0, 0, 36, 30];

/** Paints the mark into its skin. */
export function paintSackMark(p: Painting): void {
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const weave = 0.86 + ((x + y) % 2) * 0.05 + hash(x, y, 12) * 0.09;
      p.set(x, y, [255 * weave, 252 * weave, 244 * weave], 128);
    }
  }
  const ink = rgb('#3d2c22');
  const put = (rows: readonly string[], left: number, top: number): void => {
    rows.forEach((row, down) => {
      [...row].forEach((dot, across) => {
        // The stencil did not take everywhere.
        if (dot === '#' && hash(left + across, top - down, 7) > 0.05)
          p.set(left + across, top - down, ink, 128);
      });
    });
  };
  put(EAR, 14, 27);
  [...NAME].forEach((letter, i) => put(LETTERS[letter] ?? [], 2 + i * 4, 12));
}
