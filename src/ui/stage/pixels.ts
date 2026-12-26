/**
 * Pixel painting: makes the pixel-art textures of the 3D world in code, so
 * no image files are needed. Paint into a `Painting` pixel by pixel, then
 * turn it into a texture. Textures stay sharp up close (see STYLE.md).
 *
 * Depends on: three.js, random.ts.
 */
import {
  LinearMipmapLinearFilter,
  NearestFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  DataTexture,
} from 'three';
import { hash } from './random';

/** A colour as red, green, and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** Reads a colour such as "#e8d5a8". */
export function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour between two others; `t` runs from 0 (all `a`) to 1 (all `b`). */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** A small picture, painted pixel by pixel. (0, 0) is the bottom left, as in 3D texturing. */
export class Painting {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
  }

  /** Paints one pixel. Positions wrap around the edges, so pictures can tile. */
  set(x: number, y: number, colour: Rgb, alpha = 255): void {
    const px = ((Math.floor(x) % this.width) + this.width) % this.width;
    const py = ((Math.floor(y) % this.height) + this.height) % this.height;
    const i = (py * this.width + px) * 4;
    this.data[i] = colour[0];
    this.data[i + 1] = colour[1];
    this.data[i + 2] = colour[2];
    this.data[i + 3] = alpha;
  }

  /** Paints a block of pixels. */
  rect(x: number, y: number, width: number, height: number, colour: Rgb, alpha = 255): void {
    for (let dy = 0; dy < height; dy++) {
      for (let dx = 0; dx < width; dx++) this.set(x + dx, y + dy, colour, alpha);
    }
  }

  /** Paints every pixel from a rule. */
  fill(colourAt: (x: number, y: number) => Rgb): void {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) this.set(x, y, colourAt(x, y));
    }
  }

  /**
   * The picture as a texture that tiles, sharp up close and smooth far away.
   * With `plain`, its numbers are not colours, and are left as they are.
   */
  toTexture(plain = false): DataTexture {
    const texture = new DataTexture(this.data, this.width, this.height);
    texture.colorSpace = plain ? NoColorSpace : SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = NearestFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }
}

/**
 * Smooth noise that tiles: repeats every `period` cells in both directions.
 * From 0 to 1. Good for blotches of colour in a painting.
 */
export function tilingNoise(x: number, y: number, period: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const at = (cx: number, cy: number): number =>
    hash(((cx % period) + period) % period, ((cy % period) + period) % period, salt);
  const top = at(ix, iy) * (1 - u) + at(ix + 1, iy) * u;
  const bottom = at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

/** Picks from a list of shades, darkest first, by a value from 0 to 1. */
export function shade(shades: readonly Rgb[], value: number): Rgb {
  const i = Math.max(0, Math.min(shades.length - 1, Math.floor(value * shades.length)));
  // Safe: the index is clamped to the list, and no caller passes an empty one.
  return shades[i] as Rgb;
}
