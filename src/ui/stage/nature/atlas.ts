/**
 * An atlas: many small paintings on one sheet, so that things wearing
 * different ones can still be drawn together.
 *
 * Depends on: three.js (through pixels.ts), pixels.ts.
 */
import type { DataTexture } from 'three';
import { Painting, type Rgb } from '../pixels';

/** Where one painting lies on the sheet, in texture coordinates from 0 to 1. */
export interface Sprite {
  readonly u: number;
  readonly v: number;
  readonly width: number;
  readonly height: number;
}

/** A small painting that knows its own size, given to painters. */
export type Painter = (canvas: Painting) => void;

/** A sheet of paintings, filled from the bottom row up. */
export class Atlas {
  readonly sheet: Painting;
  readonly #cell: number;
  #next = 0;

  /** A sheet of `columns` by `rows` square cells, each `cell` pixels wide. */
  constructor(columns: number, rows: number, cell: number) {
    this.sheet = new Painting(columns * cell, rows * cell);
    this.#cell = cell;
  }

  /**
   * Paints the next free cell. Clear pixels take on the painting's average
   * colour, so no dark edges appear when it is seen from far away.
   */
  add(paint: Painter): Sprite {
    const cell = this.#cell;
    const { sheet } = this;
    const columns = sheet.width / cell;
    const column = this.#next % columns;
    const row = Math.floor(this.#next / columns);
    if ((row + 1) * cell > sheet.height) throw new Error('The atlas is full.');
    this.#next++;

    const canvas = new Painting(cell, cell);
    paint(canvas);
    const average = averageColour(canvas);
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        const i = (y * cell + x) * 4;
        const alpha = canvas.data[i + 3] as number;
        const colour: Rgb =
          alpha === 0
            ? average
            : [
                canvas.data[i] as number,
                canvas.data[i + 1] as number,
                canvas.data[i + 2] as number,
              ];
        sheet.set(column * cell + x, row * cell + y, colour, alpha);
      }
    }
    return {
      u: (column * cell) / sheet.width,
      v: (row * cell) / sheet.height,
      width: cell / sheet.width,
      height: cell / sheet.height,
    };
  }

  /** The finished sheet as a texture. */
  toTexture(): DataTexture {
    return this.sheet.toTexture();
  }
}

/** The average colour of the solid pixels. */
function averageColour({ data }: Painting): Rgb {
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    count++;
    for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (data[i + c] as number);
  }
  const n = Math.max(1, count);
  return [(sum[0] as number) / n, (sum[1] as number) / n, (sum[2] as number) / n];
}
