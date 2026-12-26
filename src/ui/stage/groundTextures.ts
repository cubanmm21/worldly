/**
 * The pixel-art textures of the ground, stacked in one array texture so the
 * ground can blend between them in a single draw.
 *
 * Depends on: three.js, pixels.ts, random.ts.
 */
import {
  DataArrayTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { mix, Painting, rgb, shade, tilingNoise, type Rgb } from './pixels';
import { hash } from './random';

/** Pixels along each side of one texture. */
const SIZE = 128;
/** Metres one texture covers. */
export const TILE_METRES = 7;

/** The layers, in order. The ground shader refers to them by number. */
export const LAYERS = [
  'grass',
  'dirt',
  'cobbles',
  'rock',
  'sand',
  'snow',
  'litter',
  'soil',
] as const;

type Painter = (painting: Painting) => void;

/** Blotches of a few shades: the base of most ground. */
function blotches(p: Painting, shades: readonly Rgb[], salt: number, grain = 0.35): void {
  p.fill((x, y) => {
    const broad = tilingNoise(x / 16, y / 16, 8, salt);
    const fine = tilingNoise(x / 4, y / 4, 32, salt + 1);
    return shade(
      shades,
      broad * 0.5 + fine * (0.5 - grain / 2) + hash(x, y, salt) * (grain / 2) + 0.02,
    );
  });
}

/** Scatters small marks. */
function scatter(
  p: Painting,
  count: number,
  salt: number,
  mark: (x: number, y: number, r: number) => void,
): void {
  for (let i = 0; i < count; i++) {
    mark(
      Math.floor(hash(i, 1, salt) * p.width),
      Math.floor(hash(i, 2, salt) * p.height),
      hash(i, 3, salt),
    );
  }
}

const PAINTERS: Readonly<Record<(typeof LAYERS)[number], Painter>> = {
  // Grey: the ground's own colour tints it.
  grass: (p) => {
    const greys = ['#686868', '#767676', '#808080', '#8a8a8a', '#969696'].map(rgb);
    blotches(p, greys, 11, 0.3);
    scatter(p, 900, 12, (x, y, r) => {
      const tone = rgb(r > 0.6 ? '#b0b0a0' : r > 0.3 ? '#9c9c94' : '#585c58');
      p.set(x, y, tone);
      p.set(x, y + 1, tone);
      if (r > 0.5) p.set(x + 1, y + 2, tone);
    });
  },
  dirt: (p) => {
    blotches(p, ['#75634c', '#816e56', '#8c7860', '#96836a', '#a08d74'].map(rgb), 21);
    scatter(p, 170, 22, (x, y, r) => {
      p.set(x, y, rgb(r > 0.5 ? '#b5a68a' : '#62533f'));
      if (r > 0.75) {
        p.rect(x, y, 2, 2, rgb('#a3947c'));
        p.rect(x, y - 1, 2, 1, rgb('#5d4a36'));
      }
    });
  },
  cobbles: (p) => {
    // Stones are the cells around scattered points, each with its own grey.
    const cells = 16;
    const step = SIZE / cells;
    p.fill((x, y) => {
      let best = 1e9;
      let second = 1e9;
      let id = 0;
      for (let cy = Math.floor(y / step) - 1; cy <= Math.floor(y / step) + 1; cy++) {
        for (let cx = Math.floor(x / step) - 1; cx <= Math.floor(x / step) + 1; cx++) {
          const wx = ((cx % cells) + cells) % cells;
          const wy = ((cy % cells) + cells) % cells;
          const shift = wy % 2 === 0 ? 0.25 : -0.25;
          const px = (cx + 0.5 + shift + (hash(wx, wy, 31) - 0.5) * 0.4) * step;
          const py = (cy + 0.5 + (hash(wx, wy, 32) - 0.5) * 0.4) * step;
          const d =
            Math.max(Math.abs(px - x) * 0.92, Math.abs(py - y) * 1.12) +
            Math.hypot(px - x, py - y) * 0.35;
          if (d < best) [second, best, id] = [best, d, wy * cells + wx];
          else if (d < second) second = d;
        }
      }
      const tone = hash(id, 7, 33);
      const stone = mix(rgb('#7d766a'), rgb(tone > 0.6 ? '#a59a86' : '#8f8a80'), hash(id, 8, 33));
      if (second - best < 1.3) return rgb('#4f473c');
      // Lit on the upper left, shaded on the lower right.
      const lit = tilingNoise(x / 3, y / 3, 43, 34);
      return shade([mix(stone, [40, 34, 30], 0.18), stone, mix(stone, [255, 245, 220], 0.16)], lit);
    });
  },
  rock: (p) => {
    const shades = ['#5b564f', '#6b655c', '#7a7368', '#888074', '#989083'].map(rgb);
    p.fill((x, y) => {
      // Broken bands, like layers of stone.
      const wave = tilingNoise(x / 16, y / 16, 8, 41) * 10;
      const band = ((((y + wave) / 9) % 1) + 1) % 1;
      const crack = tilingNoise(x / 6, y / 12, 64, 42);
      const value = band * 0.45 + tilingNoise(x / 8, y / 8, 16, 43) * 0.45 + hash(x, y, 44) * 0.12;
      return crack > 0.8 && band < 0.3 ? rgb('#443f3a') : shade(shades, value);
    });
  },
  sand: (p) => {
    blotches(p, ['#c9b07c', '#d2ba87', '#dac492', '#e2ce9f'].map(rgb), 51, 0.3);
    scatter(p, 90, 52, (x, y, r) =>
      p.set(x, y, rgb(r > 0.6 ? '#f1e6c8' : r > 0.3 ? '#a98f63' : '#8f8474')),
    );
  },
  snow: (p) => blotches(p, ['#c6cfda', '#d6dde4', '#e4e8ec', '#eff1f2'].map(rgb), 61, 0.2),
  litter: (p) => {
    blotches(p, ['#5a5a52', '#67665c', '#737064', '#7f7a6c'].map(rgb), 71);
    scatter(p, 700, 72, (x, y, r) => {
      const leaf = rgb(
        r > 0.75 ? '#b5864a' : r > 0.5 ? '#94713f' : r > 0.25 ? '#8f8a68' : '#4a4a40',
      );
      p.set(x, y, leaf);
      p.set(x + 1, y, leaf);
      if (r > 0.4) p.set(x + 1, y + 1, leaf);
    });
  },
  soil: (p) => {
    const shades = ['#4f3a28', '#5f4731', '#6e543a', '#7c6145'].map(rgb);
    p.fill((x, y) => shade(shades, tilingNoise(x / 5, y / 5, 26, 81) * 0.6 + hash(x, y, 82) * 0.4));
  },
};

/** Paints every layer. Takes a few dozen milliseconds, once. */
export function paintGround(): DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS.length);
  LAYERS.forEach((name, i) => {
    const painting = new Painting(SIZE, SIZE);
    PAINTERS[name](painting);
    data.set(painting.data, i * SIZE * SIZE * 4);
  });
  const texture = new DataArrayTexture(data, SIZE, SIZE, LAYERS.length);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
