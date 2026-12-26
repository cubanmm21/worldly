/**
 * Numbers in chalk, drawn by hand on a door. They are laid with `Mason.chalk`,
 * so a town can show them or not without being built anew.
 *
 * Depends on: mason.ts, random.ts.
 */
import { hash } from '../random';
import type { Coat, Mason } from './mason';

/** A stroke as points across and up a digit, each from 0 to 1. */
type Stroke = readonly (readonly [number, number])[];

/** How a clerk in a hurry writes each digit. */
const DIGITS: readonly (readonly Stroke[])[] = [
  [
    [
      [0.55, 1],
      [0.12, 0.72],
      [0.1, 0.28],
      [0.45, 0],
      [0.88, 0.25],
      [0.9, 0.7],
      [0.5, 1],
    ],
  ],
  [
    [
      [0.25, 0.75],
      [0.55, 1],
      [0.5, 0],
    ],
  ],
  [
    [
      [0.1, 0.78],
      [0.4, 1],
      [0.8, 0.85],
      [0.75, 0.55],
      [0.08, 0.02],
      [0.92, 0.04],
    ],
  ],
  [
    [
      [0.12, 0.92],
      [0.6, 1],
      [0.82, 0.76],
      [0.4, 0.54],
      [0.86, 0.3],
      [0.55, 0.02],
      [0.08, 0.1],
    ],
  ],
  [
    [
      [0.6, 1],
      [0.08, 0.36],
      [0.95, 0.36],
    ],
    [
      [0.7, 0.66],
      [0.66, 0],
    ],
  ],
  [
    [
      [0.2, 0.98],
      [0.14, 0.56],
      [0.62, 0.6],
      [0.88, 0.3],
      [0.55, 0.02],
      [0.08, 0.1],
    ],
    [
      [0.2, 0.98],
      [0.86, 0.97],
    ],
  ],
  [
    [
      [0.72, 0.98],
      [0.2, 0.56],
      [0.14, 0.2],
      [0.5, 0],
      [0.86, 0.22],
      [0.6, 0.48],
      [0.18, 0.36],
    ],
  ],
  [
    [
      [0.08, 0.96],
      [0.92, 0.98],
      [0.36, 0],
    ],
    [
      [0.32, 0.5],
      [0.8, 0.54],
    ],
  ],
  [
    [
      [0.5, 0.55],
      [0.16, 0.78],
      [0.5, 1],
      [0.84, 0.78],
      [0.5, 0.55],
      [0.1, 0.24],
      [0.5, 0],
      [0.9, 0.24],
      [0.5, 0.55],
    ],
  ],
  [
    [
      [0.84, 0.74],
      [0.46, 0.5],
      [0.14, 0.74],
      [0.48, 1],
      [0.84, 0.78],
      [0.62, 0],
    ],
  ],
];

const CHALK: Coat = { skin: 'plain', tint: '#f4f0e4' };
/** The size of a digit, the room it takes, and the breadth of a stroke, in metres. */
const [WIDE, TALL, ROOM, BROAD] = [0.17, 0.3, 0.24, 0.036] as const;

/**
 * Writes a number with its middle at x, y on the current wall, `z` out from it. `always`
 * makes it part of what it is written on, instead of coming with all other numbers.
 */
export function chalkNumber(
  m: Mason,
  number: number,
  x: number,
  y: number,
  z: number,
  always = false,
): void {
  const digits = [...String(number)].map(Number);
  // No two were written with quite the same hand.
  const lean = (hash(number, 3) - 0.5) * 0.16;
  const write = (build: () => void): void => (always ? m.detail(build) : m.chalk(build));
  write(() => {
    m.placed(
      x,
      y,
      z,
      [Math.cos(lean), Math.sin(lean), 0],
      [-Math.sin(lean), Math.cos(lean), 0],
      () => {
        const line = (a: readonly [number, number], b: readonly [number, number]): void => {
          const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
          const [nx, ny] = [(-dy * BROAD) / 2, (dx * BROAD) / 2];
          const [ex, ey] = [dx * BROAD * 0.35, dy * BROAD * 0.35];
          m.quad(
            [a[0] - ex - nx, a[1] - ey - ny, 0],
            [b[0] + ex - nx, b[1] + ey - ny, 0],
            [b[0] + ex + nx, b[1] + ey + ny, 0],
            [a[0] - ex + nx, a[1] - ey + ny, 0],
            CHALK,
          );
        };
        digits.forEach((digit, i) => {
          const left = (i - digits.length / 2) * ROOM + (ROOM - WIDE) / 2;
          for (const stroke of DIGITS[digit] ?? []) {
            stroke.forEach((p, k) => {
              const q = stroke[k + 1];
              if (!q) return;
              const at = ([u, v]: readonly [number, number]): readonly [number, number] => [
                left + u * WIDE,
                (v - 0.5) * TALL,
              ];
              line(at(p), at(q));
            });
          }
        });
        // A line under it: this one is done.
        line([-0.2, -TALL * 0.78], [0.21, -TALL * 0.72]);
      },
    );
  });
}
