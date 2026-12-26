/**
 * The paintings trees and rocks wear: clusters of leaves, sprays of needles,
 * bark, stone, and moss. Each function returns a painter for one 64 by 64
 * cell of the atlas. To repaint a leaf, change only its painter.
 *
 * Depends on: pixels.ts, random.ts, atlas.ts.
 */
import { mix, rgb, shade, tilingNoise, type Painting, type Rgb } from '../pixels';
import { sequence } from '../random';
import type { Painter } from './atlas';

/** Five shades of one colour, darkest first. */
export type Shades = readonly [string, string, string, string, string];

/** Pixels along each side of a cell. */
export const CELL = 64;

/** The outline of a single leaf. */
type LeafForm = 'round' | 'slim' | 'star' | 'petal';

/** Paints one small leaf: lit along one edge, dark along the other. */
function leaf(
  p: Painting,
  x: number,
  y: number,
  length: number,
  width: number,
  angle: number,
  form: LeafForm,
  shades: readonly Rgb[],
  light: number,
): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const reach = Math.ceil(length);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const px = Math.round(x) + dx;
      const py = Math.round(y) + dy;
      // One clear pixel is kept all round, so neighbours on the sheet never show.
      if (px < 1 || py < 1 || px > CELL - 2 || py > CELL - 2) continue;
      const along = dx * c + dy * s;
      const across = -dx * s + dy * c;
      let edge = (along / length) ** 2 + (across / width) ** 2;
      if (form === 'star') {
        const a = Math.atan2(across, along);
        edge = (dx * dx + dy * dy) / (length * (0.55 + 0.45 * Math.abs(Math.cos(a * 2.5)))) ** 2;
      }
      if (edge > 1) continue;
      const lit = light + (dy > 0 ? 0.16 : -0.14) + (edge > 0.55 && dy < 0 ? -0.12 : 0);
      p.set(px, py, shade(shades, lit));
    }
  }
}

/** How a cluster of leaves is painted. */
interface ClusterOptions {
  readonly shades: Shades;
  readonly count: number;
  readonly length: number;
  readonly width: number;
  readonly form?: LeafForm;
  /** Squashes the cluster: below 1 it is flatter. */
  readonly flat?: number;
  /** A second set of shades for some of the leaves, and how many, from 0 to 1. */
  readonly accent?: Shades;
  readonly accents?: number;
}

/** A ragged round bunch of leaves: dark behind, light on top. */
export function cluster(seed: number, options: ClusterOptions): Painter {
  return (p) => {
    const next = sequence(seed);
    const shades = options.shades.map(rgb);
    const accent = (options.accent ?? options.shades).map(rgb);
    const middle = CELL / 2;
    const reach = middle - options.length - 1;
    // A few lobes make the outline uneven.
    const lobes = Array.from({ length: 6 }, () => 0.72 + next() * 0.32);
    for (let i = 0; i < options.count; i++) {
      const t = i / options.count;
      const angle = next() * Math.PI * 2;
      const lobe = lobes[Math.floor((angle / (Math.PI * 2)) * 6)] ?? 1;
      const away = Math.sqrt(next()) * reach * lobe;
      const x = middle + Math.cos(angle) * away;
      const y = middle + Math.sin(angle) * away * (options.flat ?? 1);
      const light = 0.08 + t * 0.52 + ((y - middle) / CELL) * 0.5 + next() * 0.18;
      const set = next() < (options.accents ?? 0) ? accent : shades;
      const size = 0.75 + next() * 0.5;
      leaf(
        p,
        x,
        y,
        options.length * size,
        options.width * size,
        next() * Math.PI * 2,
        options.form ?? 'round',
        set,
        light,
      );
    }
  };
}

/** A flat spray of needles, growing from the bottom edge to the top. */
export function needleSpray(seed: number, colours: Shades, twig: string, density = 1): Painter {
  return (p) => {
    const next = sequence(seed);
    const shades = colours.map(rgb);
    const wood = rgb(twig);
    const middle = CELL / 2;
    const line = (x: number, y: number, angle: number, length: number, light: number): void => {
      for (let i = 0; i < length; i++) {
        const px = Math.round(x + Math.sin(angle) * i);
        const py = Math.round(y + Math.cos(angle) * i);
        if (px < 1 || py < 1 || px > CELL - 2 || py > CELL - 2) continue;
        p.set(px, py, shade(shades, light + (i / length) * 0.32));
      }
    };
    // Side twigs, longest near the foot, each carrying needles both ways.
    for (let y = 2; y < CELL - 8; y += 3.4 / density) {
      const t = y / CELL;
      const span = (1 - t) ** 0.75 * (middle - 5) * (0.75 + next() * 0.35);
      for (const side of [-1, 1]) {
        const lean = side * (0.95 + next() * 0.25);
        for (let d = 0; d < span; d += 1.5) {
          const x = middle + Math.sin(lean) * d;
          const ty = y + Math.cos(lean) * d;
          const light = 0.05 + (d / span) * 0.38 + next() * 0.22;
          line(x, ty, lean - 0.75, 3 + next() * 3, light);
          line(x, ty, lean + 0.75, 3 + next() * 3, light);
        }
      }
    }
    for (let y = 1; y < CELL - 10; y++) p.set(middle, y, wood);
    line(middle, CELL - 14, 0, 11, 0.6);
    line(middle, CELL - 14, 0.5, 8, 0.6);
    line(middle, CELL - 14, -0.5, 8, 0.6);
  };
}

/** Bursts of long needles, as pines carry at the ends of their twigs. */
export function needleTufts(seed: number, colours: Shades): Painter {
  return (p) => {
    const next = sequence(seed);
    const shades = colours.map(rgb);
    for (let i = 0; i < 40; i++) {
      const angle = next() * Math.PI * 2;
      const away = Math.sqrt(next()) * 23;
      const x = CELL / 2 + Math.cos(angle) * away;
      const y = CELL / 2 + Math.sin(angle) * away * 0.8;
      const light = 0.02 + (i / 40) * 0.42 + ((y - 32) / CELL) * 0.4;
      for (let n = 0; n < 15; n++) {
        const way = next() * Math.PI * 2;
        const length = 4 + next() * 4;
        for (let d = 0; d < length; d++) {
          const px = Math.round(x + Math.cos(way) * d);
          const py = Math.round(y + Math.sin(way) * d);
          if (px < 1 || py < 1 || px > CELL - 2 || py > CELL - 2) continue;
          p.set(px, py, shade(shades, light + (d / length) * 0.35 + Math.sin(way) * 0.1));
        }
      }
    }
  };
}

/** Thin twigs hanging from the top edge, with small leaves: a willow's curtain. */
export function curtain(seed: number, colours: Shades, strands: number, fill = 1): Painter {
  return (p) => {
    const next = sequence(seed);
    const shades = colours.map(rgb);
    for (let i = 0; i < strands; i++) {
      let x = 4 + ((i + next()) / strands) * (CELL - 8);
      const length = CELL * (0.5 + next() * 0.48);
      const base = 0.1 + (i % 3) * 0.17 + next() * 0.1;
      for (let d = 1; d < length; d++) {
        x += (next() - 0.5) * 0.5;
        const y = CELL - 1 - d;
        if (y < 1) break;
        const fade = d / length;
        const light = base + fade * 0.35;
        p.set(Math.max(1, Math.min(CELL - 2, x)), y, shade(shades, light));
        if (next() < 0.75 * fill) {
          const side = next() < 0.5 ? -1 : 1;
          for (let k = 1; k <= 2; k++) {
            const px = x + side * k;
            if (px > 1 && px < CELL - 2 && y - k > 1) p.set(px, y - k, shade(shades, light + 0.15));
          }
        }
      }
    }
  };
}

/** One long palm leaf, growing from the bottom edge to the top. */
export function frond(seed: number, colours: Shades): Painter {
  return (p) => {
    const next = sequence(seed);
    const shades = colours.map(rgb);
    const middle = CELL / 2;
    for (let y = 2; y < CELL - 3; y++) {
      const t = y / CELL;
      const span = Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) ** 0.6 * 24 + 3;
      if (y % 2 === 0) {
        for (const side of [-1, 1]) {
          const light = 0.2 + next() * 0.35 + (side > 0 ? 0.15 : 0);
          const long = span * (0.8 + next() * 0.25);
          for (let d = 0; d < long; d++) {
            const px = Math.round(middle + side * d);
            const py = Math.round(y + d * 0.55);
            if (px < 1 || px > CELL - 2 || py > CELL - 2) break;
            p.set(px, py, shade(shades, light + (d / long) * 0.25));
          }
        }
      }
      p.set(middle, y, shade(shades, 0.75));
      p.set(middle - 1, y, shade(shades, 0.4));
    }
  };
}

/** The kinds of bark. */
type BarkStyle = 'furrowed' | 'birch' | 'scaly' | 'ringed' | 'smooth';

/** Bark that joins up around a trunk and along it. */
export function bark(seed: number, style: BarkStyle, colours: Shades): Painter {
  return (p) => {
    const shades = colours.map(rgb);
    p.fill((x, y) => {
      const u = x / CELL;
      const v = y / CELL;
      const wave = tilingNoise(u * 4, v * 4, 4, seed) * 1.6;
      const grain = tilingNoise(u * 32, v * 32, 32, seed + 1);
      if (style === 'birch') {
        // White, with dark dashes across it.
        const dash = tilingNoise(u * 5, v * 32, 32, seed + 2);
        const dark = dash > 0.79 || (dash > 0.7 && grain > 0.6);
        return dark ? shade(shades, grain * 0.4) : shade(shades, 0.62 + grain * 0.4 - wave * 0.08);
      }
      if (style === 'ringed') {
        const ring = (v * 10 + Math.sin(u * Math.PI * 2) * 0.12 + 10) % 1;
        return shade(shades, ring < 0.2 ? 0.05 : 0.3 + ring * 0.45 + grain * 0.2);
      }
      if (style === 'scaly') {
        const row = Math.floor(v * 8);
        const plateX = (u * 6 + (row % 2) * 0.5 + wave * 0.4) % 1;
        const plateY = (v * 8) % 1;
        const gap = plateX < 0.16 || plateY < 0.18;
        return shade(shades, gap ? 0.05 + grain * 0.35 : 0.32 + plateY * 0.25 + grain * 0.4);
      }
      if (style === 'smooth') {
        return shade(shades, 0.25 + grain * 0.3 + tilingNoise(u * 4, v * 16, 16, seed + 3) * 0.35);
      }
      // Ridges run up the trunk and wander sideways.
      const ridge = Math.abs(((((u * 8 + wave) % 1) + 1) % 1) - 0.5) * 2;
      const broken = tilingNoise(u * 16, v * 8, 16, seed + 4);
      return shade(shades, ridge * 0.62 + grain * 0.22 + broken * 0.22 - 0.05);
    });
  };
}

/** Stone that repeats every half cell, with cracks, layers, and lichen. */
export function stone(seed: number, colours: Shades, lichen: string): Painter {
  return (p) => {
    const shades = colours.map(rgb);
    const spots = rgb(lichen);
    const rough = (x: number, y: number): number =>
      tilingNoise(x / 8, y / 5.33333, 4, seed) * 0.45 +
      tilingNoise(x / 4, y / 2.66667, 8, seed + 1) * 0.35 +
      tilingNoise(x / 2, y / 2, 16, seed + 2) * 0.2;
    p.fill((px, py) => {
      const x = px % 32;
      const y = py % 32;
      const here = rough(x, y);
      // Lit where the surface turns up, dark just under an edge.
      const step = here - rough(x, (y + 1) % 32);
      const colour = shade(shades, 0.27 + here * 0.5 + step * 1.9);
      const patch = tilingNoise(x / 8, y / 8, 4, seed + 7);
      return patch > 0.74 && tilingNoise(x, y, 32, seed + 8) > 0.45
        ? mix(colour, spots, 0.55)
        : colour;
    });
  };
}

/** The sawn or broken end of a log, ring inside ring. */
export function rings(seed: number, colours: Shades): Painter {
  return (p) => {
    const shades = colours.map(rgb);
    p.fill((x, y) => {
      const away = Math.sqrt((x - 32) ** 2 + (y - 30) ** 2);
      const wobble = tilingNoise(x / 8, y / 8, 8, seed) * 4;
      const ring = ((away + wobble) % 6) / 6;
      return shade(shades, away > 27 ? 0.1 : 0.45 + ring * 0.5);
    });
  };
}
