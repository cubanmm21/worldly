/**
 * Impostors: small pictures of every tree and rock, taken from four heights,
 * that stand in for the real models far away. They are drawn here pixel by
 * pixel from the same models, so shape and colour match. A second sheet holds
 * which way each pixel faces, so far trees take the sun like near ones.
 *
 * Depends on: three.js, model.ts, atlas.ts, pixels.ts.
 */
import { DataTexture, SRGBColorSpace, type BufferGeometry } from 'three';
import { Painting } from '../pixels';
import type { Atlas } from './atlas';
import type { Model } from './model';

/** Pixels along each side of one picture. */
const FRAME = 128;
/** Pictures of each model, from level with it to right above it. */
export const VIEWS = 4;
/** Models side by side on the sheet. */
const ACROSS = 5;

/** Where a model's pictures are, and how large the model is in them. */
export interface Impostor {
  /** The corner of its first picture on the sheet. The others follow to the right. */
  readonly u: number;
  readonly v: number;
  /** Half the width of the picture, in metres. */
  readonly reach: number;
  /** The height of the picture's middle above the model's foot. */
  readonly middle: number;
}

/** The pictures of every model. */
export interface ImpostorSet {
  readonly colours: DataTexture;
  /** Which way each pixel faces, and in the alpha how much it is a leaf. */
  readonly normals: DataTexture;
  readonly of: readonly Impostor[];
  /** The size of one picture in texture coordinates. */
  readonly frame: readonly [number, number];
}

const toLinear = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toScreen = (c: number): number =>
  Math.round(255 * Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));

/** Draws the pictures of every model. Takes a moment. */
export function bakeImpostors(models: readonly Model[], atlas: Atlas): ImpostorSet {
  const rows = Math.ceil(models.length / ACROSS);
  const width = ACROSS * VIEWS * FRAME;
  const height = rows * FRAME;
  const colours = new Painting(width, height);
  const normals = new Painting(width, height);
  const depth = new Float32Array(FRAME * FRAME);
  const of = models.map((model, m): Impostor => {
    const left = (m % ACROSS) * VIEWS * FRAME;
    const bottom = Math.floor(m / ACROSS) * FRAME;
    const middle = model.height / 2;
    const reach = furthest(model.geometry, middle) * 1.03;
    for (let view = 0; view < VIEWS; view++) {
      const angle = ((view + 0.5) / VIEWS) * (Math.PI / 2);
      depth.fill(-Infinity);
      draw(model.geometry, atlas, { angle, middle, reach }, depth, (x, y, colour, normal) => {
        const i = ((bottom + y) * width + left + view * FRAME + x) * 4;
        colours.data.set(colour, i);
        normals.data.set(normal, i);
      });
      fillClear(colours, left + view * FRAME, bottom);
      fillClear(normals, left + view * FRAME, bottom);
    }
    return { u: left / width, v: bottom / height, reach, middle };
  });
  const finish = (painting: Painting): DataTexture => {
    const texture = painting.toTexture();
    texture.anisotropy = 1;
    return texture;
  };
  const colourTexture = finish(colours);
  colourTexture.colorSpace = SRGBColorSpace;
  const normalTexture = finish(normals);
  normalTexture.colorSpace = '';
  return {
    colours: colourTexture,
    normals: normalTexture,
    of,
    frame: [FRAME / width, FRAME / height],
  };
}

/** The distance from a spot on the upright axis to the furthest corner. */
function furthest(geometry: BufferGeometry, middle: number): number {
  const { array } = geometry.getAttribute('position');
  let most = 0;
  for (let i = 0; i < array.length; i += 3) {
    const y = (array[i + 1] as number) - middle;
    most = Math.max(most, (array[i] as number) ** 2 + y * y + (array[i + 2] as number) ** 2);
  }
  return Math.sqrt(most);
}

/** Where the model is seen from: how high, in radians, and what fills the picture. */
interface View {
  readonly angle: number;
  readonly middle: number;
  readonly reach: number;
}

type Put = (x: number, y: number, colour: readonly number[], normal: readonly number[]) => void;

/** Draws one picture: each triangle, pixel by pixel, nearest on top. */
function draw(
  geometry: BufferGeometry,
  atlas: Atlas,
  { angle, middle, reach }: View,
  depth: Float32Array,
  put: Put,
): void {
  const position = geometry.getAttribute('position').array;
  const normal = geometry.getAttribute('normal').array;
  const uv = geometry.getAttribute('uv').array;
  const light = geometry.getAttribute('color').array;
  const kind = geometry.getAttribute('aKind').array;
  const index = geometry.getIndex()?.array ?? [];
  const { sheet } = atlas;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const scale = FRAME / 2 / reach;
  const corners = position.length / 3;
  // Every corner as seen in the picture: across, up, and toward the viewer.
  const seen = new Float32Array(corners * 3);
  for (let i = 0; i < corners; i++) {
    const x = position[i * 3] as number;
    const y = (position[i * 3 + 1] as number) - middle;
    const z = position[i * 3 + 2] as number;
    seen[i * 3] = x * scale + FRAME / 2;
    seen[i * 3 + 1] = (y * cos - z * sin) * scale + FRAME / 2;
    seen[i * 3 + 2] = y * sin + z * cos;
  }
  const at = (list: ArrayLike<number>, i: number): number => list[i] as number;
  // For each pixel: the triangle in front, the spot on the sheet, and where in the triangle.
  const front = new Int32Array(FRAME * FRAME * 4);
  const weights = new Float32Array(FRAME * FRAME * 2);
  for (let t = 0; t < index.length; t += 3) {
    const a = at(index, t);
    const b = at(index, t + 1);
    const c = at(index, t + 2);
    const ax = at(seen, a * 3);
    const ay = at(seen, a * 3 + 1);
    const bx = at(seen, b * 3);
    const by = at(seen, b * 3 + 1);
    const cx = at(seen, c * 3);
    const cy = at(seen, c * 3 + 1);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    const fromX = Math.max(1, Math.floor(Math.min(ax, bx, cx)));
    const toX = Math.min(FRAME - 2, Math.ceil(Math.max(ax, bx, cx)));
    const fromY = Math.max(1, Math.floor(Math.min(ay, by, cy)));
    const toY = Math.min(FRAME - 2, Math.ceil(Math.max(ay, by, cy)));
    for (let y = fromY; y <= toY; y++) {
      for (let x = fromX; x <= toX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const wb = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area;
        const wc = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area;
        const wa = 1 - wb - wc;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const near = wa * at(seen, a * 3 + 2) + wb * at(seen, b * 3 + 2) + wc * at(seen, c * 3 + 2);
        const cell = y * FRAME + x;
        if (near <= (depth[cell] as number)) continue;
        const across = wa * at(uv, a * 2) + wb * at(uv, b * 2) + wc * at(uv, c * 2);
        const up = wa * at(uv, a * 2 + 1) + wb * at(uv, b * 2 + 1) + wc * at(uv, c * 2 + 1);
        const sx = Math.min(sheet.width - 1, Math.floor(across * sheet.width));
        const sy = Math.min(sheet.height - 1, Math.floor(up * sheet.height));
        const texel = (sy * sheet.width + sx) * 4;
        if (at(sheet.data, texel + 3) < 128) continue;
        depth[cell] = near;
        front.set([a, b, c, texel], cell * 4);
        weights[cell * 2] = wb;
        weights[cell * 2 + 1] = wc;
      }
    }
  }
  // Only what ended up in front is coloured.
  for (let cell = 0; cell < FRAME * FRAME; cell++) {
    if (depth[cell] === -Infinity) continue;
    const a = at(front, cell * 4);
    const b = at(front, cell * 4 + 1);
    const c = at(front, cell * 4 + 2);
    const s = at(front, cell * 4 + 3);
    const wb = at(weights, cell * 2);
    const wc = at(weights, cell * 2 + 1);
    const wa = 1 - wb - wc;
    const mix = (list: ArrayLike<number>, step: number, k: number): number =>
      wa * at(list, a * step + k) + wb * at(list, b * step + k) + wc * at(list, c * step + k);
    const shine = mix(light, 3, 0);
    const nx = mix(normal, 3, 0);
    const ny = mix(normal, 3, 1);
    const nz = mix(normal, 3, 2);
    const mossy = Math.min(0.75, Math.max(0, ny - 0.45) * 2 * mix(kind, 2, 1));
    const paint = (k: number, moss: number): number =>
      toScreen((blended(sheet, s, k) * (1 - mossy) + moss * mossy) * shine);
    const long = Math.hypot(nx, ny, nz) || 1;
    put(
      cell % FRAME,
      Math.floor(cell / FRAME),
      [paint(0, 0.1), paint(1, 0.135), paint(2, 0.03), 255],
      [
        127.5 + (nx / long) * 127,
        127.5 + ((ny * cos - nz * sin) / long) * 127,
        127.5 + ((ny * sin + nz * cos) / long) * 127,
        at(kind, a * 2) > 0.25 ? 255 : 64,
      ],
    );
  }
}

/** A colour on the sheet, averaged with the solid pixels around it, as it looks from far off. */
function blended({ data, width }: Painting, spot: number, k: number): number {
  let sum = 0;
  let count = 0;
  for (let dy = -2; dy <= 2; dy += 2) {
    for (let dx = -2; dx <= 2; dx += 2) {
      const i = spot + (dy * width + dx) * 4;
      if ((data[i + 3] ?? 0) < 128) continue;
      sum += toLinear[data[i + k] as number] as number;
      count++;
    }
  }
  return sum / Math.max(1, count);
}

/** Gives clear pixels the picture's average, so its edges do not darken far away. */
function fillClear(painting: Painting, left: number, bottom: number): void {
  const { data, width } = painting;
  const sum = [0, 0, 0, 0];
  let count = 0;
  const each = (use: (i: number) => void): void => {
    for (let y = 0; y < FRAME; y++) {
      for (let x = 0; x < FRAME; x++) use(((bottom + y) * width + left + x) * 4);
    }
  };
  each((i) => {
    if (data[i + 3] === 0) return;
    count++;
    for (let k = 0; k < 3; k++) sum[k] = (sum[k] as number) + (data[i + k] as number);
  });
  each((i) => {
    if (data[i + 3] !== 0) return;
    for (let k = 0; k < 3; k++) data[i + k] = (sum[k] as number) / Math.max(1, count);
  });
}
