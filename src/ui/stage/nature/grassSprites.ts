/**
 * The paintings of small plants: grass, flowers, ferns, reeds, and mushrooms.
 * Grey pixels take on the colour of the ground when drawn; coloured ones keep
 * their own. To change a flower, change only its painter.
 *
 * Depends on: pixels.ts, random.ts, atlas.ts.
 */
import { rgb, shade, type Painting, type Rgb } from '../pixels';
import { sequence } from '../random';
import { Atlas, type Painter } from './atlas';

/** Pixels along each side of a cell. */
const CELL = 32;
/** Cells across and up the sheet. */
export const GRASS_COLUMNS = 8;
export const GRASS_ROWS = 4;

const GREYS = ['#565656', '#7c7c7c', '#a0a0a0', '#c4c4c4', '#ececec'].map(rgb);

/** Paints a curved blade from the ground up. */
function blade(
  p: Painting,
  x: number,
  height: number,
  curve: number,
  width: number,
  colours: readonly Rgb[],
  light: number,
): void {
  for (let y = 0; y < height; y++) {
    const t = y / height;
    const at = x + curve * t * t;
    const wide = Math.max(1, Math.round(width * (1 - t * 0.8)));
    for (let k = 0; k < wide; k++) {
      const px = Math.round(at + k);
      if (px < 1 || px > CELL - 2) continue;
      p.set(px, y, shade(colours, light + t * 0.35 + (k === 0 ? 0.08 : 0)));
    }
  }
}

/** A tuft of grass. */
function tuft(seed: number, blades: number, tall: number, curl: number, width: number): Painter {
  return (p) => {
    const next = sequence(seed);
    for (let i = 0; i < blades; i++) {
      const x = 3 + next() * (CELL - 7);
      const lean = (x - CELL / 2) / CELL;
      const height = tall * (0.45 + next() * 0.55) * (1 - Math.abs(lean) * 0.5);
      blade(
        p,
        x,
        height,
        lean * curl + (next() - 0.5) * curl * 0.7,
        width,
        GREYS,
        0.1 + (i / blades) * 0.5,
      );
    }
  };
}

/** Grass with seed heads. */
function seeded(seed: number, stems: number, head: readonly string[]): Painter {
  const colours = head.map(rgb);
  return (p) => {
    tuft(seed, 15, 20, 9, 1.5)(p);
    const next = sequence(seed + 9);
    for (let i = 0; i < stems; i++) {
      const x = 5 + next() * 22;
      const height = 22 + next() * 7;
      const curve = (next() - 0.5) * 7;
      blade(p, x, height, curve, 1, colours, 0.1);
      for (let k = 0; k < 7; k++) {
        const y = height - k;
        const px = x + curve * (y / height) ** 2;
        p.set(px, y, shade(colours, 0.9 - k * 0.09));
        if (k > 0 && k < 6) p.set(px + (k % 2 === 0 ? 1 : -1), y, shade(colours, 0.55));
      }
    }
  };
}

/** Flowers on thin stems among a little grass. */
function flowers(
  seed: number,
  count: number,
  petals: readonly [string, string],
  heart: string,
  form: 'daisy' | 'cup' | 'spike' | 'puff',
): Painter {
  const [dark, bright] = [rgb(petals[0]), rgb(petals[1])];
  const middle = rgb(heart);
  const stem = ['#3d5a26', '#5b7f35'].map(rgb);
  return (p) => {
    tuft(seed, 9, 13, 8, 1.4)(p);
    const next = sequence(seed + 5);
    for (let i = 0; i < count; i++) {
      const x = Math.round(5 + ((i + next() * 0.8) / count) * 23);
      const height = Math.round(13 + next() * 12);
      for (let y = 0; y < height; y++) p.set(x, y, stem[y % 3 === 0 ? 1 : 0] ?? middle);
      if (height > 14) p.set(x + 1, Math.round(height * 0.5), stem[1] ?? middle);
      if (form === 'spike') {
        for (let k = 0; k < 8; k++) {
          const y = height - k + 2;
          p.set(x, y, k % 2 === 0 ? bright : dark);
          if (k > 1) p.set(x + (k % 2 === 0 ? 1 : -1), y, k % 3 === 0 ? bright : dark);
        }
      } else if (form === 'cup') {
        p.rect(x - 1, height, 3, 2, bright);
        p.rect(x - 1, height, 1, 1, dark);
        p.set(x + 1, height + 2, bright);
        p.set(x - 1, height + 2, bright);
        p.set(x, height + 1, middle);
      } else if (form === 'puff') {
        p.rect(x - 1, height - 1, 3, 3, bright);
        p.set(x, height + 2, bright);
        p.set(x - 1, height - 1, dark);
        p.set(x + 1, height - 1, dark);
      } else {
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          p.set(x + dx, height + dy, dy < 0 ? dark : bright);
          p.set(x + dx * 2, height + dy * 2, dy < 0 ? dark : bright);
        }
        p.set(x, height, middle);
      }
    }
  };
}

/** Fern leaves arching out from one root. */
function fern(seed: number): Painter {
  const colours = ['#2f4526', '#41592f', '#576f3c', '#72884e', '#8fa265'].map(rgb);
  return (p) => {
    const next = sequence(seed);
    for (let i = 0; i < 7; i++) {
      const side = (i / 6) * 2 - 1;
      const reach = side * (12 + next() * 3);
      const rise = 25 - Math.abs(side) * 9 + next() * 3;
      for (let s = 0; s < 26; s++) {
        const t = s / 26;
        const x = CELL / 2 + reach * t;
        const y = rise * Math.sin(t * (1.65 + Math.abs(side) * 0.6));
        const leaf = Math.round((1 - t) * 3.4 * Math.min(1, t * 6));
        for (let k = -leaf; k <= leaf; k++) {
          if (s % 2 === 1 && k !== 0) continue;
          const px = x + (Math.abs(side) > 0.6 ? 0 : k);
          const py = y + (Math.abs(side) > 0.6 ? k : -Math.abs(k) * 0.4);
          if (px < 1 || px > CELL - 2 || py < 0 || py > CELL - 2) continue;
          p.set(px, py, shade(colours, 0.15 + t * 0.35 + (k > 0 ? 0.25 : 0) + next() * 0.15));
        }
      }
    }
  };
}

/** Tall reeds, some with brown heads. */
function reeds(seed: number, heads: number): Painter {
  const colours = ['#3f4e29', '#556536', '#6c7c44', '#869255', '#a2a96a'].map(rgb);
  const brown = ['#4a2c18', '#6f4424', '#8f5d33'].map(rgb);
  return (p) => {
    const next = sequence(seed);
    for (let i = 0; i < 15; i++) {
      const x = 3 + next() * 25;
      blade(p, x, 17 + next() * 13, (next() - 0.5) * 8, 1.6, colours, 0.05 + (i / 15) * 0.5);
    }
    for (let i = 0; i < heads; i++) {
      const x = Math.round(5 + ((i + next()) / heads) * 22);
      const height = 24 + Math.round(next() * 6);
      for (let y = 0; y < height; y++) p.set(x, y, shade(colours, 0.35));
      for (let k = 0; k < 6; k++) {
        p.set(x, height - k - 1, shade(brown, 0.5));
        p.set(x + 1, height - k - 1, shade(brown, 0.8));
      }
    }
  };
}

/** A few mushrooms in the grass. */
function mushrooms(seed: number, cap: readonly [string, string]): Painter {
  return (p) => {
    tuft(seed, 6, 7, 6, 1.2)(p);
    const next = sequence(seed + 3);
    for (let i = 0; i < 4; i++) {
      const x = Math.round(6 + i * 6 + next() * 2);
      const height = Math.round(4 + next() * 6);
      const wide = 2 + Math.round(next() * 1.4);
      p.rect(x, 0, 2, height, rgb('#dccaa0'));
      p.rect(x - wide + 1, height, wide * 2, 2, rgb(cap[0]));
      p.rect(x - wide + 2, height + 2, wide * 2 - 2, 1, rgb(cap[1]));
      p.set(x, height + 1, rgb('#f0dfb8'));
    }
  };
}

/** Low round leaves, such as clover and ivy. */
function leafy(seed: number, colours: readonly string[]): Painter {
  const shades = colours.map(rgb);
  return (p) => {
    const next = sequence(seed);
    for (let i = 0; i < 46; i++) {
      const x = 3 + next() * 25;
      const y = next() * next() * 15;
      const light = 0.05 + (i / 46) * 0.5 + (y / 15) * 0.35;
      p.rect(x, y, 3, 2, shade(shades, light));
      p.set(x + 1, y + 2, shade(shades, light + 0.2));
    }
  };
}

/** The small plants, in the order they are painted on the sheet. */
const PAINTERS = {
  grassA: tuft(1, 24, 27, 9, 1.8),
  grassB: tuft(2, 20, 30, 13, 1.7),
  grassC: tuft(3, 28, 22, 8, 1.6),
  sedge: tuft(4, 22, 31, 20, 1.6),
  steppeA: seeded(5, 6, ['#6e5c33', '#877242', '#a08a54', '#b7a069', '#cdb780']),
  steppeB: seeded(6, 9, ['#6a5933', '#826e40', '#9a8450', '#b19a62', '#c6b079']),
  meadow: seeded(7, 4, ['#5c6635', '#717b40', '#88904e', '#9ea35e', '#b3b570']),
  fern: fern(8),
  fernB: fern(9),
  reeds: reeds(10, 0),
  cattail: reeds(11, 4),
  daisy: flowers(12, 5, ['#d9cfa0', '#fff3c4'], '#e8a820', 'daisy'),
  poppy: flowers(13, 4, ['#a52618', '#dd4526'], '#3a1a16', 'cup'),
  cornflower: flowers(14, 5, ['#34489c', '#5f7ad0'], '#2c2c68', 'daisy'),
  buttercup: flowers(15, 6, ['#c98f14', '#f4c832'], '#d99a18', 'cup'),
  lavender: flowers(16, 6, ['#6a4a94', '#9a74c4'], '#6a4a94', 'spike'),
  foxglove: flowers(17, 3, ['#9c3f74', '#cf6fa0'], '#9c3f74', 'spike'),
  cotton: flowers(18, 5, ['#cbbd90', '#f6ebc0'], '#d8caa0', 'puff'),
  redCap: mushrooms(19, ['#a63a20', '#c9562c']),
  brownCap: mushrooms(20, ['#80552f', '#a87642']),
  clover: leafy(21, ['#33482a', '#465d33', '#5c7440', '#768c50', '#92a566']),
  litter: leafy(22, ['#5a3a1c', '#7d5226', '#a06c30', '#bf883e', '#d6a656']),
  heather: flowers(23, 8, ['#7c4668', '#a8648c'], '#7c4668', 'spike'),
} as const;

/** The name of a small plant. */
export type SmallPlant = keyof typeof PAINTERS;

/** The number of each small plant's painting on the sheet. */
export const SMALL_PLANTS = Object.fromEntries(
  Object.keys(PAINTERS).map((name, i) => [name, i]),
) as Readonly<Record<SmallPlant, number>>;

/** Paints the sheet of small plants. */
export function paintSmallPlants(): Atlas {
  const atlas = new Atlas(GRASS_COLUMNS, GRASS_ROWS, CELL);
  for (const painter of Object.values(PAINTERS)) atlas.add(painter);
  return atlas;
}
