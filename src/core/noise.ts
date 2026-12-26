/**
 * Smooth noise: a random landscape of values with no seams or repeats, used
 * to shape the land. It is gradient noise ("Perlin noise") built only from
 * exact arithmetic, so a seed gives the same hills on every machine.
 *
 * Depends on: rng.ts.
 */
import { nextUint32, seedRng } from './rng';

/** Eight directions, evenly spread. 0.7071 is half the square root of 2. */
const GRADIENT_X = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071];
const GRADIENT_Y = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
/** Brings the result to about -1 to 1. */
const SCALE = 1.5;

/** A smooth value from about -1 to 1 for any point. */
export type Noise = (x: number, y: number) => number;

/** Creates noise from a seed text. The same text always gives the same noise. */
export function createNoise(seed: string): Noise {
  const salt = nextUint32(seedRng(seed))[0];

  /** The slope at a grid corner, applied to the way from there to the point. */
  const corner = (ix: number, iy: number, dx: number, dy: number): number => {
    // Mixes the corner's position and the salt into three well-spread bits.
    let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ salt;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    const g = (h >>> 27) & 7;
    // Safe: g is 0 to 7.
    return (GRADIENT_X[g] as number) * dx + (GRADIENT_Y[g] as number) * dy;
  };

  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    // Perlin's fade curve, which hides the grid.
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const top = corner(ix, iy, fx, fy) * (1 - u) + corner(ix + 1, iy, fx - 1, fy) * u;
    const bottom =
      corner(ix, iy + 1, fx, fy - 1) * (1 - u) + corner(ix + 1, iy + 1, fx - 1, fy - 1) * u;
    return (top * (1 - v) + bottom * v) * SCALE;
  };
}

/**
 * Layered noise: each octave is twice as fine and half as strong as the one
 * before, like hills with bumps on them. From about -1 to 1.
 */
export function layered(noise: Noise, x: number, y: number, octaves: number): number {
  let sum = 0;
  let strength = 0.5;
  let scale = 1;
  for (let i = 0; i < octaves; i++) {
    // The shift keeps the octaves from lining up at the origin.
    sum += noise(x * scale + i * 17.3, y * scale - i * 9.1) * strength;
    strength *= 0.5;
    scale *= 2;
  }
  return sum;
}

/** Layered noise with sharp crests, like mountain ridges. From 0 to about 1. */
export function ridged(noise: Noise, x: number, y: number, octaves: number): number {
  let sum = 0;
  let strength = 0.55;
  let scale = 1;
  let previous = 1;
  for (let i = 0; i < octaves; i++) {
    const crest = Math.max(0, 1 - Math.abs(noise(x * scale + i * 31.7, y * scale + i * 11.9)));
    // Finer ridges grow only on top of bigger ones, leaving valleys smooth.
    const value = crest * crest * previous;
    sum += value * strength;
    previous = value;
    strength *= 0.5;
    scale *= 2.1;
  }
  return sum;
}

/** 0 below `from`, 1 above `to`, and a smooth curve between. `from` may be the larger. */
export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
