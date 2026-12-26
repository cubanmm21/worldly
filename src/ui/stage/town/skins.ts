/**
 * Skins: every texture buildings wear, painted in code as pixel art and
 * stacked into one array texture, so a whole town is a couple of draw calls.
 *
 * Each skin is a square that tiles, `SKIN_PIXELS` wide. Red, green, and blue
 * are its colour; alpha is how far each pixel stands out, which the material
 * turns into light and shade. On glass, alpha instead marks what glows.
 *
 * To add a skin, add an entry to `PAINTERS`.
 *
 * Depends on: three.js, pixels.ts, random.ts, emblems.ts, sackMark.ts.
 */
import {
  DataArrayTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { mix, Painting, rgb, shade, tilingNoise, type Rgb } from '../pixels';
import { hash } from '../random';
import { paintBanners, paintPapers, paintSigns } from './emblems';
import { paintSackMark } from './sackMark';

/** Pixels along each side of a skin. */
export const SKIN_PIXELS = 64;

/** The colour of one pixel, and how far it stands out, 0 to 1. */
type Dot = readonly [Rgb, number];

const palette = (...hexes: string[]): readonly Rgb[] => hexes.map(rgb);
const wrap = (n: number): number => ((n % SKIN_PIXELS) + SKIN_PIXELS) % SKIN_PIXELS;
/** Soft blotches: `cells` of them across the skin. */
const blotch = (x: number, y: number, cells: number, salt: number): number =>
  tilingNoise((x / SKIN_PIXELS) * cells, (y / SKIN_PIXELS) * cells, cells, salt);
/** Streaks along x. */
const streak = (x: number, y: number, salt: number, long = 5): number =>
  tilingNoise((x / SKIN_PIXELS) * long, y * 0.999, SKIN_PIXELS, salt);

/** Paints every pixel by a rule. */
const every =
  (rule: (x: number, y: number) => Dot) =>
  (p: Painting): void => {
    for (let y = 0; y < SKIN_PIXELS; y++) {
      for (let x = 0; x < SKIN_PIXELS; x++) {
        const [colour, height] = rule(x, y);
        p.set(x, y, colour, Math.round(Math.max(0, Math.min(1, height)) * 255));
      }
    }
  };

/** Uneven stones set in mortar: `across` by `down` of them. */
const stones = (shades: readonly Rgb[], mortar: Rgb, across: number, down: number, salt: number) =>
  every((x, y) => {
    const [w, h] = [SKIN_PIXELS / across, SKIN_PIXELS / down];
    let [near, next, id] = [99, 99, 0];
    const [cx, cy] = [Math.floor(x / w), Math.floor(y / h)];
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const [ti, tj] = [(i + across) % across, (j + down) % down];
        const sx = (i + 0.5 + (hash(ti, tj, salt) - 0.5) * 0.7 + (tj % 2) * 0.4) * w;
        const sy = (j + 0.5 + (hash(ti, tj, salt + 1) - 0.5) * 0.5) * h;
        const d = Math.max(Math.abs(x - sx) / w, Math.abs(y - sy) / h) * 0.6;
        const e = Math.hypot((x - sx) / w, (y - sy) / h) * 0.6 + d;
        if (e < near) [next, near, id] = [near, e, ti * 31 + tj];
        else if (e < next) next = e;
      }
    }
    const edge = next - near;
    if (edge < 0.11) return [mix(mortar, [0, 0, 0], hash(x, y, 3) * 0.12), 0.1];
    const light = hash(id, salt, 9) * 0.75 + hash(x, y, salt) * 0.25;
    return [shade(shades, light), 0.45 + Math.min(edge, 0.5) + hash(x, y, 5) * 0.08];
  });

/** Blocks in level courses. `rough` wears their edges. */
const blocks = (
  shades: readonly Rgb[],
  mortar: Rgb,
  wide: number,
  tall: number,
  salt: number,
  rough: number,
) =>
  every((x, y) => {
    const row = Math.floor(y / tall);
    const shifted = wrap(x + (row % 2) * Math.floor(wide / 2));
    const [dx, dy] = [shifted % wide, y % tall];
    const id = hash(Math.floor(shifted / wide), row, salt);
    const joint = dx === 0 || dy === 0;
    const worn = (dx === 1 || dy === 1 || dx === wide - 1) && hash(x, y, salt) < rough;
    if (joint || worn) return [mix(mortar, [0, 0, 0], hash(x, y, 1) * 0.1), 0.25];
    const lit = dy === tall - 1 ? 0.16 : dy === 1 ? -0.14 : 0;
    return [shade(shades, id * 0.7 + hash(x, y, 2) * 0.25 + lit), 0.7 + id * 0.25];
  });

/** Overlapping roof pieces in rows of 8 pixels. */
const scales = (shades: readonly Rgb[], wide: number, salt: number, round: boolean) =>
  every((x, y) => {
    const row = Math.floor(y / 8);
    const at = wrap(x + (row % 2) * Math.floor(wide / 2) + Math.floor(hash(row, salt) * 3));
    const [dx, dy] = [at % wide, y % 8];
    const id = Math.floor(at / wide);
    const own = hash(id, row, salt);
    const short = round ? (dx === 0 || dx === wide - 1 ? 1 : 0) : own < 0.3 ? 1 : 0;
    if (dy < short || dx === 0) return [mix(shades[0] as Rgb, [0, 0, 0], 0.35), 0.1];
    const light = own * 0.6 + dy * 0.045 + hash(x, y, salt) * 0.2 - (dy > 6 ? 0.25 : 0);
    return [shade(shades, light), 0.95 - dy * 0.09 + own * 0.1];
  });

/** Half-round tiles in columns of 8 pixels, lapped every 8. */
const barrels = (shades: readonly Rgb[], pan: Rgb, wide: number, salt: number) =>
  every((x, y) => {
    const [dx, dy] = [x % 8, y % 8];
    const own = hash(Math.floor(x / 8), Math.floor(y / 8), salt);
    if (dx >= wide) return [mix(pan, [0, 0, 0], dy === 0 ? 0.35 : hash(x, y, 1) * 0.18), 0.12];
    const across = (dx + 0.5) / wide;
    const round = Math.sin(across * Math.PI);
    const lip = dy === 0 ? -0.4 : dy === 1 ? 0.15 : 0;
    return [
      shade(shades, own * 0.45 + round * 0.4 + lip + hash(x, y, 2) * 0.15),
      0.35 + round * 0.6,
    ];
  });

const plaster = palette('#d8cfbd', '#e4dccb', '#ece5d6', '#f2ecdf');
const wood = palette('#6e5138', '#806046', '#916f52', '#a07d5e', '#ad8a69');
const straw = palette('#7b6844', '#978158', '#b09a6e', '#c6b186', '#d9c79e');
const grass = palette('#4b522c', '#5c6436', '#6f7642', '#858a50', '#9c9c62');

const PAINTERS = {
  plain: every((x, y) => [shade(palette('#f0f0f0', '#f8f8f8', '#ffffff'), hash(x, y)), 0.5]),
  plaster: every((x, y) => {
    const soft = blotch(x, y, 5, 1) * 0.6 + blotch(x, y, 14, 2) * 0.4;
    return [shade(plaster, soft * 0.8 + hash(x, y, 3) * 0.25), 0.4 + soft * 0.4];
  }),
  // Plaster that has fallen away in places and shows the brick beneath.
  stucco: every((x, y) => {
    const bare = blotch(x, y, 4, 21) * 0.75 + blotch(x, y, 11, 22) * 0.25;
    if (bare > 0.8) {
      const row = Math.floor(y / 4);
      const joint = y % 4 === 0 || (x + (row % 2) * 4) % 8 === 0;
      return [
        joint ? rgb('#c9b69a') : shade(palette('#b3785a', '#c08767'), hash(x >> 3, row)),
        0.1,
      ];
    }
    const soft = blotch(x, y, 6, 23) * 0.7 + hash(x, y, 4) * 0.3;
    return [bare > 0.775 ? rgb('#cfc4b0') : shade(plaster, soft), 0.55 + soft * 0.15];
  }),
  rubble: stones(
    palette('#7d776c', '#8f897c', '#a19a8a', '#b2aa98', '#bfb6a2'),
    rgb('#6a6153'),
    7,
    9,
    3,
  ),
  boulders: stones(palette('#77756f', '#8a8882', '#9c9a92', '#adaba2'), rgb('#54524c'), 4, 5, 8),
  ashlar: blocks(
    palette('#a8a090', '#b5ad9c', '#c1b9a7', '#cdc5b3'),
    rgb('#857c6c'),
    16,
    8,
    4,
    0.25,
  ),
  brick: blocks(palette('#93543c', '#a3624a', '#b27156', '#bd7f62'), rgb('#b7a78e'), 8, 4, 5, 0.1),
  mudbrick: blocks(
    palette('#b89468', '#c5a277', '#cfae84', '#d9ba91'),
    rgb('#a58258'),
    16,
    8,
    6,
    0.5,
  ),
  mud: every((x, y) => {
    const soft = blotch(x, y, 5, 31) * 0.55 + blotch(x, y, 16, 32) * 0.3;
    const fleck = hash(x >> 1, y, 33) > 0.965;
    if (fleck) return [rgb('#e2c79a'), 0.8];
    const shades = palette('#cfb48c', '#dabf98', '#e4cca6', '#ecd7b4');
    return [shade(shades, soft + hash(x, y, 34) * 0.2), 0.35 + soft * 0.5];
  }),
  timber: every((x, y) => {
    const grain = streak(x, y, 41, 6) * 0.6 + streak(x, y, 42, 20) * 0.4;
    const knot = hash(x >> 2, y >> 1, 43) > 0.992;
    return [knot ? rgb('#5a412c') : shade(wood, grain), 0.3 + grain * 0.5];
  }),
  planks: every((x, y) => {
    const board = Math.floor(y / 8);
    if (y % 8 === 0) return [rgb('#3f2d1f'), 0];
    const joint = (x + Math.floor(hash(board, 5) * 64)) % 64 === 0;
    if (joint) return [rgb('#4a3524'), 0.1];
    const nail = y % 8 === 4 && (x + Math.floor(hash(board, 5) * 64)) % 64 === 3;
    if (nail) return [rgb('#3a3230'), 0.9];
    const grain = streak(x, y, 45, 7) * 0.5 + hash(board, 9) * 0.45;
    return [shade(wood, grain + (y % 8 === 7 ? 0.15 : 0)), 0.55 + grain * 0.35];
  }),
  // Boards under old paint, pale so that a tint gives the paint its colour.
  painted: every((x, y) => {
    const board = Math.floor(y / 8);
    if (y % 8 === 0) return [rgb('#6d6458'), 0];
    const grain = streak(x, y, 48, 8) * 0.6 + hash(board, 11) * 0.3;
    if (streak(x, y, 49, 12) > 0.9) return [rgb('#a89880'), 0.3];
    return [shade(palette('#cfc8bc', '#dcd6ca', '#e9e4da', '#f4f0e8'), grain), 0.6 + grain * 0.2];
  }),
  bark: every((x, y) => {
    const ridge = streak(x, y, 47, 9);
    return [shade(palette('#4a3a2a', '#5d4a36', '#705a42', '#846c50'), ridge), ridge];
  }),
  logEnd: every((x, y) => {
    const d = Math.hypot(x - 31.5, y - 31.5) / 32;
    if (d > 0.86) return [rgb('#4f3c2a'), 0.3];
    const ring = Math.sin(d * 34 + hash(x >> 3, y >> 3) * 0.8) * 0.5 + 0.5;
    return [shade(palette('#a57f52', '#bb9464', '#cda878', '#dab98a'), ring), 0.5];
  }),
  thatch: every((x, y) => {
    // Bundles hang down the slope; each layer ends in a ragged, shaded edge.
    const layer = (y + Math.floor(hash(x >> 1, y >> 4, 51) * 5)) % 16;
    const strand = hash(x, Math.floor((y + hash(x, 52) * 16) / 7), 53);
    const light = strand * 0.75 + layer * 0.016 + blotch(x, y, 6, 54) * 0.2 - (layer < 2 ? 0.4 : 0);
    return [shade(straw, light), strand * 0.7 + (layer < 2 ? 0 : 0.3)];
  }),
  strawEnds: every((x, y) => {
    const dot = hash(x, y, 55);
    return [shade(palette('#55462c', '#74613f', '#968054', '#b8a272'), dot), dot];
  }),
  shingle: scales(palette('#5e4c3c', '#6f5a47', '#806a54', '#907a62', '#9d886f'), 6, 61, false),
  slate: scales(palette('#4e5660', '#5b646e', '#69727c', '#77808a', '#858d95'), 7, 62, false),
  claytile: scales(palette('#7d4430', '#90513a', '#a25f45', '#b16d50', '#bd7b5c'), 6, 63, true),
  // Pale tiles, for roofs painted or glazed in any colour.
  glazed: scales(palette('#a8a8a4', '#bcbcb8', '#cfcfca', '#e0e0dc', '#f0f0ec'), 6, 66, true),
  terracotta: barrels(
    palette('#a04f30', '#b8623c', '#c9744a', '#d6875a', '#e09a6c'),
    rgb('#7a3a26'),
    6,
    64,
  ),
  kawara: barrels(
    palette('#3b424c', '#49515c', '#59626d', '#6b747f', '#808993'),
    rgb('#363c46'),
    4,
    65,
  ),
  turf: every((x, y) => {
    const blade = hash(x, Math.floor((y + hash(x, 71) * 9) / 5), 72);
    const light = blade * 0.6 + blotch(x, y, 5, 73) * 0.5 - 0.05;
    if (hash(x, y, 74) > 0.994) return [rgb('#e8dc9a'), 1];
    return [shade(grass, light), blade];
  }),
  soil: every((x, y) => {
    const clod = blotch(x, y, 18, 75) * 0.6 + hash(x, y, 76) * 0.4;
    return [shade(palette('#4c3726', '#5b4430', '#6b523a', '#7a5f45'), clod), clod];
  }),
  cloth: every((x, y) => {
    const weave = (x + y) % 2 === 0 ? 0.55 : 0.4;
    const fold = blotch(x, y >> 3, 8, 77) * 0.5;
    return [shade(palette('#d6d0c4', '#e4dfd4', '#efebe2', '#f8f5ee'), weave * 0.5 + fold), 0.5];
  }),
  felt: every((x, y) => {
    const wool = blotch(x, y, 9, 78) * 0.55 + hash(x, y, 79) * 0.45;
    return [shade(palette('#dad2c2', '#e2dacb', '#e9e2d4', '#f0eadd'), wool), 0.3 + wool * 0.25];
  }),
  feltBand: every((x, y) => {
    // A row of ram's-horn curls between two lines, 16 pixels high.
    const [dx, dy] = [x % 16, y % 16];
    const [mx, my] = [Math.abs(dx - 7.5), dy];
    const line = my === 1 || my === 14;
    const ring = Math.hypot(mx - 4, my - 8);
    const horn = (ring > 1.7 && ring < 3.2 && !(mx > 5 && my < 7)) || (mx < 1 && my > 3 && my < 13);
    if (line) return [rgb('#c89a3c'), 0.8];
    return horn ? [rgb('#f0e2bd'), 0.8] : [rgb('#ffffff'), 0.5];
  }),
  carving: every((x, y) => {
    // Two cords weaving over and under each other, 8 pixels high: a band about 0.3 metres wide.
    const [dx, dy] = [(x % 16) / 16, y % 8];
    const wave = Math.sin(dx * Math.PI * 2) * 2.2;
    const [ka, kb] = [Math.abs(dy - 3 - wave), Math.abs(dy - 3 + wave)];
    const over = Math.min(ka, kb);
    if (over < 1.1) return [shade(palette('#b08a5e', '#c49c6c'), over < 0.6 ? 0.9 : 0.1), 1];
    return [shade(palette('#6b4a32', '#77543a'), hash(x, y, 80)), 0.1];
  }),
  girih: every((x, y) => {
    // Eight-pointed stars in turquoise, white, and gold on deep blue.
    const [dx, dy] = [Math.abs((x % 16) - 7.5), Math.abs((y % 16) - 7.5)];
    const [star, diamond] = [Math.max(dx, dy), (dx + dy) / 1.42];
    const inner = Math.min(star, diamond);
    if (inner < 1.6) return [rgb('#e8c25a'), 0.9];
    if (Math.max(star, diamond) < 4.6) return [rgb('#eef0e4'), 0.8];
    if (inner < 4.6) return [rgb('#38b0ae'), 0.75];
    if (dx + dy > 13) return [rgb('#38b0ae'), 0.7];
    return [shade(palette('#1f4f86', '#275c96'), hash(x, y, 81)), 0.55];
  }),
  glaze: every((x, y) => {
    const joint = x % 8 === 0 || y % 8 === 0;
    const own = hash(x >> 3, y >> 3, 82);
    if (joint) return [rgb('#c9d4c8'), 0.3];
    return [shade(palette('#dfe6e2', '#ecf2ee', '#f8fcfa'), own * 0.8 + hash(x, y) * 0.2), 0.7];
  }),
  iron: every((x, y) => {
    const worn = blotch(x, y, 12, 83) * 0.6 + hash(x, y, 84) * 0.4;
    return [shade(palette('#3a3a3e', '#47474b', '#56565a', '#6a6a6d'), worn), worn];
  }),
  gold: every((x, y) => [
    shade(palette('#b98a30', '#d0a23e', '#e3b950', '#f4d378'), blotch(x, y, 14, 85)),
    0.5,
  ]),
  leaves: every((x, y) => {
    const leaf = hash(x >> 1, (y + ((x >> 1) % 2)) >> 1, 91);
    return [shade(palette('#c0c0c0', '#d2d2d2', '#e6e6e6', '#ffffff'), leaf), leaf];
  }),
  goods: every((x, y) => {
    // Heaped round things: apples, loaves, onions, by tint.
    const row = Math.floor(y / 6);
    const [dx, dy] = [((x + (row % 2) * 4) % 8) - 3.5, (y % 6) - 2.5];
    const d = Math.hypot(dx, dy * 1.2);
    if (d > 3.9) return [rgb('#4c4238'), 0];
    const light = 0.75 - d * 0.14 + (dy - dx) * 0.06;
    return [shade(palette('#a8a8a8', '#c4c4c4', '#dedede', '#ffffff'), light), 1 - d * 0.2];
  }),
  water: every((x, y) => {
    const wave = Math.sin((y + blotch(x, y, 6, 93) * 10) * 0.8);
    return [shade(palette('#2f5661', '#3a6671', '#4a7a84', '#7ba4a8'), wave * 0.4 + 0.45), 0.5];
  }),
  fire: every((x, y) => {
    const heat = blotch(x, y, 16, 94) * 0.7 + hash(x, y, 95) * 0.3;
    return [shade(palette('#5a1a0c', '#c23c10', '#f07a1c', '#ffc04a', '#fff0a0'), heat), 1];
  }),
  // Glass. Alpha marks the panes, which glow; the bars between them do not.
  leaded: every((x, y) => {
    const bar = (x + y + 1) % 6 === 0 || (x - y + 64) % 6 === 0;
    if (bar) return [rgb('#3b3a38'), 0];
    const own = hash(Math.floor((x + y + 1) / 6), Math.floor((x - y + 64) / 6), 96);
    return [shade(palette('#4a5f68', '#5a727b', '#6d8890', '#8fa9ac'), own), 1];
  }),
  panes: every((x, y) => {
    if ((x + 1) % 7 < 1 || y % 7 === 0) return [rgb('#5b4632'), 0];
    const own = hash(Math.floor((x + 1) / 7), Math.floor(y / 7), 97);
    return [shade(palette('#4c6069', '#607881', '#7b949a'), own * 0.8 + (y % 7) * 0.03), 1];
  }),
  paper: every((x, y) => {
    if (x % 6 === 0 || y % 8 === 0) return [rgb('#5a3f2b'), 0];
    return [shade(palette('#e2d8bf', '#ece3cc', '#f4edd9'), blotch(x, y, 12, 98)), 1];
  }),
  lattice: every((x, y) => {
    const [dx, dy] = [Math.abs((x % 6) - 3), Math.abs((y % 6) - 3)];
    const hole = dx + dy < 3 && !(dx === 0 && dy === 0);
    return hole ? [rgb('#3a2a20'), 1] : [shade(wood, 0.3 + hash(x, y, 99) * 0.4), 0];
  }),
  stained: every((x, y) => {
    const cell = [Math.floor(x / 5), Math.floor(y / 7)] as const;
    if (x % 5 === 0 || y % 7 === 0) return [rgb('#2c2a2a'), 0];
    const colours = palette('#a83232', '#2f5fae', '#d9a63a', '#3c8a5a', '#7a3f8e', '#d8d2b8');
    return [shade(colours, hash(cell[0], cell[1], 101)), 1];
  }),
  glow: every(() => [rgb('#ffe2a0'), 1]),
  signs: paintSigns,
  banners: paintBanners,
  papers: paintPapers,
  sackMark: paintSackMark,
} satisfies Record<string, (p: Painting) => void>;

/** The name of a texture. */
export type Skin = keyof typeof PAINTERS;

/** Every texture, in the order of the layers. */
export const SKINS = Object.keys(PAINTERS) as Skin[];
const LAYERS = new Map(SKINS.map((name, i) => [name, i]));

/** The place of a skin in the array texture. */
export function skinLayer(skin: Skin): number {
  // Safe: every skin is in the list the map was made from.
  return LAYERS.get(skin) as number;
}

let shared: DataArrayTexture | undefined;

/** All skins as one texture. Painted when first asked for, then shared by every town. */
export function skinTexture(): DataArrayTexture {
  if (shared) return shared;
  const layer = SKIN_PIXELS * SKIN_PIXELS * 4;
  const data = new Uint8Array(layer * SKINS.length);
  SKINS.forEach((name, i) => {
    const painting = new Painting(SKIN_PIXELS, SKIN_PIXELS);
    PAINTERS[name](painting);
    data.set(painting.data, i * layer);
  });
  const texture = new DataArrayTexture(data, SKIN_PIXELS, SKIN_PIXELS, SKINS.length);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  shared = texture;
  return texture;
}
