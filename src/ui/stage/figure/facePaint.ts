/**
 * Paints the face: skin with its warm and cool parts, eyes with lids, iris,
 * pupil, and a gleam, brows, lips, stubble, and marks. Drawn pixel by pixel
 * on the relief in skull.ts, so painted shade falls where the shape turns.
 *
 * The picture wraps around the head, and gives the front more pixels than
 * the back. Its own file to keep the painting apart from the mesh.
 *
 * Depends on: core/appearance.ts, paint.ts, skull.ts, pixels.ts, random.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { mix, rgb, tilingNoise, type Rgb } from '../pixels';
import { hash } from '../random';
import { bloodOf, fleshTone, near, ramp, skinRamp, tone, type Dab, type Painter } from './paint';
import { PIXELS } from './sculpt';
import { FACE_AT, HEAD_SPAN } from './skull';

const { low: LOW, high: HIGH } = HEAD_SPAN;

/** Size of the picture of a head, in pixels. */
export const HEAD_PICTURE = { wide: 112, tall: Math.round((HIGH - LOW) * PIXELS.head) } as const;
const { wide: WIDE, tall: TALL } = HEAD_PICTURE;

/** Pixels are this much narrower than even at the front, and wider behind. 1 is even. */
const FRONT = 0.6;

/** The angle at a place across the picture, both from -1 to 1 (as a share of half a turn). */
const bend = (s: number): number => FRONT * s + (1 - FRONT) * s ** 3;

/** Where an angle around the head falls across the picture, 0 to 1. The front is 0.5. */
export function acrossOf(angle: number): number {
  const wanted = angle / Math.PI;
  let s = wanted;
  // Newton's method; six steps are plenty for so gentle a curve.
  for (let i = 0; i < 6; i++) {
    s -= (bend(s) - wanted) / (FRONT + 3 * (1 - FRONT) * s * s);
  }
  return Math.max(0, Math.min(1, (s + 1) / 2));
}

/** Where a height on the head falls up the picture, 0 to 1. */
export const riseOf = (y: number): number => (y - LOW) / (HIGH - LOW);

const row = (y: number): number => Math.round(riseOf(y) * TALL);
/** Rows the features sit on. */
const EYES = row(FACE_AT.eyeLow);
const MOUTH = row(FACE_AT.mouth);
const NOSE = row(FACE_AT.noseBase);
const BROWS = row(FACE_AT.brow);

/** How far an eye starts from the middle of the face, in pixels. */
const EYE_IN = 5;
/** For each column of an eye from its inner corner: the lowest row, and the first row of the upper lid. */
interface EyeShape {
  readonly low: readonly number[];
  readonly high: readonly number[];
  /** The row of the pupil's middle, up from the lower lid. */
  readonly iris: number;
}
/** By `face.eyes`: round, narrow, upturned, heavy-lidded. */
const EYE_SHAPES: readonly [EyeShape, ...EyeShape[]] = [
  { low: [2, 1, 0, 0, 0, 0, 0, 1, 2], high: [5, 6, 7, 8, 8, 8, 7, 7, 5], iris: 4 },
  { low: [2, 1, 1, 0, 0, 0, 1, 1, 2], high: [4, 5, 6, 6, 6, 6, 6, 5, 4], iris: 3 },
  { low: [1, 0, 0, 0, 0, 0, 1, 2, 3], high: [4, 5, 6, 7, 7, 8, 8, 7, 6], iris: 4 },
  { low: [2, 1, 0, 0, 0, 0, 0, 0, 1], high: [5, 6, 7, 7, 7, 7, 6, 5, 4], iris: 3 },
];
/** The middle of the iris from the inner corner, and how far iris and pupil reach to each side, in pixels. */
const IRIS = { at: 4, size: 2, pupil: 1 } as const;

/** For each column of a brow from its inner end: how much higher it sits. By `face.brows`. */
const BROW_LINES: readonly (readonly number[])[] = [
  // Even, arched, stern, and gently raised at the inner end.
  [0, 0, 1, 1, 1, 1, 1, 1, 0, 0, -1],
  [0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0],
  [-1, -1, -1, 0, 0, 0, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 0, 0, 0, -1, -1],
];
/** How far a brow starts from the middle of the face, in pixels. */
const BROW_IN = 4;

/** Mouths: half their width, and how much each end is raised, in pixels. By `face.mouth`. */
const MOUTHS: readonly { readonly half: number; readonly ends: number }[] = [
  { half: 6, ends: 0 },
  { half: 7, ends: 1 },
  { half: 5, ends: 0 },
  { half: 7, ends: 0 },
];

/** The colours inside a mouth. */
const INSIDE: Readonly<Record<'dark' | 'teeth' | 'tongue', Rgb>> = {
  dark: [58, 16, 24],
  teeth: [238, 230, 214],
  tongue: [150, 62, 66],
};

/** What the face is doing. The lids and the open mouth are painted like the face itself, so no edge shows. */
export interface Expression {
  readonly shut?: boolean;
  /** How far the mouth is open. */
  readonly open?: 'little' | 'wide';
}

/** Where stubble and beards grow, by pixels from the middle and row: 0 outside, up to 1 inside. */
function beardShade(away: number, y: number): number {
  // Up the sides to the ears, down around the mouth, and over the upper lip.
  const line =
    away < 8
      ? MOUTH + 5
      : away < 12
        ? MOUTH - 1 + (away - 8) * 0.8
        : MOUTH + 2 + (away - 12) * 0.85;
  if (y > line || away > 34) return 0;
  const bare = away < 3.5 && y < MOUTH && y > MOUTH - 4 ? 0.4 : 1;
  return Math.min(1, 0.35 + (line - y) * 0.14) * bare;
}

/** Paints the eye at a pixel, or nothing beside it. `i` counts from the inner corner, `j` up from the lower lid. */
function eyePainter(
  person: Appearance,
): (at: Dab, i: number, j: number, side: number) => Rgb | null {
  const { face, form } = person;
  const flesh = skinRamp(person.skin);
  const iris = ramp(face.eyeColour);
  const shape = EYE_SHAPES[face.eyes] ?? EYE_SHAPES[0];
  const lash: Rgb = mix(rgb(person.hair.colour), [26, 15, 20], 0.8);
  const white: Rgb = mix([246, 240, 230], rgb(person.skin), 0.14);
  const dim = mix(white, [96, 74, 92], 0.36);
  const pupil = mix(iris[0] as Rgb, [12, 9, 16], 0.72);
  const long = form === 'curved';
  return (at, i, j, side) => {
    const low = shape.low[i];
    const high = shape.high[i];
    if (low === undefined || high === undefined) {
      // Lashes flick out past the outer corner.
      const corner = (shape.high[8] ?? 5) + (long ? 1 : 0);
      return i === 9 && (j === corner || (long && j === corner - 1)) ? lash : null;
    }
    if (j === high || (long && j === high + 1 && i > 3))
      return i === 0 ? fleshTone(flesh, 0.2) : lash;
    if (j === low - 1) return mix(fleshTone(flesh, 0.44), lash, i > 5 ? 0.16 : 0);
    if (j < low || j > high) return null;
    const beside = Math.abs(i - IRIS.at);
    const up = j - shape.iris;
    if (beside > IRIS.size || (beside === IRIS.size && (up < -2 || up > 2))) {
      if (i === 0) return mix(white, bloodOf(person.skin), 0.4);
      return j === high - 1 ? dim : white;
    }
    // One gleam, on the same side of both eyes, as from one light.
    if (i === IRIS.at + side && up === 1) return [255, 252, 240];
    if (beside <= IRIS.pupil && Math.abs(up) <= 1) return pupil;
    // Shaded by the lid above, and light at the bottom, where light gathers.
    if (j === high - 1) return tone(iris, 0.08, at, 0);
    return tone(iris, up < -1 ? 0.86 : up < 1 ? 0.62 : 0.4, at, 0);
  };
}

/** Paints the face and the rest of the head. */
export function facePainter(person: Appearance, { shut = false, open }: Expression = {}): Painter {
  const { face, form } = person;
  const soft = form === 'curved';
  const aged = face.mark === 'lines';
  const flesh = skinRamp(person.skin);
  const blood = bloodOf(person.skin);
  const locks = ramp(person.hair.colour);
  const lash: Rgb = mix(rgb(person.hair.colour), [26, 15, 20], 0.8);
  const lip = mix(rgb(person.skin), blood, soft ? 0.52 : 0.3);
  const eye = eyePainter(person);
  const shape = EYE_SHAPES[face.eyes] ?? EYE_SHAPES[0];
  const mouth = MOUTHS[face.mouth] ?? { half: 6, ends: 0 };
  const browLine = BROW_LINES[face.brows] ?? [];

  const brow = (at: Dab, away: number): Rgb | null => {
    const i = away - BROW_IN;
    const lift = browLine[i];
    if (lift === undefined) return null;
    const base = BROWS + lift + (soft ? 1 : 0);
    // Full near the nose, thin at the outer end.
    const thick = (soft ? 2 : 3) - (i > 7 ? 1 : 0) - (i === 0 ? 1 : 0);
    if (at.y < base || at.y >= base + thick) return null;
    const hairs = hash(at.x, at.y, 61) * 0.16;
    return mix(
      tone(locks, 0.14 + hairs, at, 0),
      fleshTone(flesh, 0.4),
      i === 0 || i > 9 ? 0.35 : 0.08,
    );
  };

  /** A shut eye: the lid over it, and the lashes lying along the lower lid. */
  const lid = (i: number, j: number): Rgb | null => {
    const low = shape.low[i];
    const high = shape.high[i];
    if (low === undefined || high === undefined) return null;
    if (j === low) return i === 0 ? fleshTone(flesh, 0.24) : lash;
    if (j === low - 1) return fleshTone(flesh, 0.4);
    return j > low && j <= high + 1 ? fleshTone(flesh, 0.5 + near(j, 4, 3) * 0.12) : null;
  };

  const lips = (away: number, y: number): Rgb | null => {
    const { half, ends } = mouth;
    const j = y - MOUTH - (away >= half - 2 ? ends : 0);
    if (away > half) return null;
    if (open === 'little' && away < half - 1 && j <= 0 && j > -5) {
      if (j > -2 - (away < 2 ? 1 : 0)) return away === half - 2 && j < 0 ? null : INSIDE.dark;
      return away < half - 2 && j > -4 ? mix(lip, [255, 220, 200], j === -3 ? 0.16 : 0.04) : null;
    }
    if (open === 'wide' && away < half && j <= 0 && j > -8) {
      // A rounded opening: teeth above, the tongue below, and the lower lip gone down with the jaw.
      const deep = away < 2 ? -5 : away < half - 2 ? -4 : away < half - 1 ? -2 : 0;
      if (j === 0 && away < half - 1) return mix(INSIDE.teeth, INSIDE.dark, away > 2 ? 0.45 : 0.05);
      if (j < deep) {
        const under = deep - j;
        if (away > half - 2 || under > 2) return under === 3 ? fleshTone(flesh, 0.42) : null;
        return mix(lip, [255, 220, 200], under === 2 ? 0.2 : 0.04);
      }
      return away < 3 && j <= deep + 1 ? INSIDE.tongue : INSIDE.dark;
    }
    if (j === 0) return mix(lip, [58, 14, 26], away === half ? 0.4 : 0.66);
    // The upper lip, in the shade, dips in the middle.
    const top = away === 0 ? 1 : away < 3 ? 2 : 1;
    if (j > 0 && j <= top && away < half - 1) {
      return mix(mix(lip, [70, 18, 34], 0.16), rgb(person.skin), j === 2 ? 0.4 : 0);
    }
    // The lower lip catches the light.
    if (j === -1 && away < half - 1) return mix(lip, [255, 224, 206], away < 3 ? 0.2 : 0.06);
    if (j === -2 && away < half - 2) return mix(lip, [255, 224, 206], away < 2 ? 0.3 : 0.08);
    if (j === -3 && away < half - 2) return fleshTone(flesh, 0.4);
    return null;
  };

  /** Freckles, scars, lines of age, and war paint. */
  const mark = (at: Dab, away: number, side: number): Rgb | null => {
    const { y } = at;
    switch (face.mark) {
      case 'freckles':
        return away < 17 && y > NOSE && y < EYES - 1 && hash(at.x, y, 5) > 0.86
          ? mix(fleshTone(flesh, 0.42), blood, 0.12)
          : null;
      case 'scar': {
        const down = EYES + 17 - y;
        if (side < 0 || down < 0 || down > 27) return null;
        const at0 = 11 + Math.floor(down / 9);
        if (away === at0) return fleshTone(flesh, down % 5 === 0 ? 0.4 : 0.94);
        return away === at0 + 1 ? fleshTone(flesh, 0.4) : null;
      }
      case 'lines': {
        // Across the brow, beside the eyes, and from the nose to the mouth.
        const brows = y === BROWS + 9 || y === BROWS + 13;
        if (brows && away < 11 - (y % 2) && hash(at.x >> 2, y, 3) > 0.16)
          return fleshTone(flesh, 0.42);
        if (away > 14 && away < 18 && Math.abs(y - EYES - 3) === away - 14)
          return fleshTone(flesh, 0.42);
        if (y < NOSE + 2 && y > MOUTH - 2 && away === 7 + Math.round((NOSE + 2 - y) * 0.45))
          return fleshTone(flesh, 0.38);
        return null;
      }
      case 'paint':
        return away > 5 && away < 24 && y < EYES - 3 && y > EYES - 9 && y !== EYES - 6
          ? mix(rgb(person.cloth.main), [20, 20, 40], 0.1)
          : null;
      default:
        return null;
    }
  };

  /** Small old scars on the left: a cross on the cheek, and a cut along the jaw. */
  const scarred = (at: Dab, away: number, side: number): Rgb | null => {
    if (!face.scars || side < 0) return null;
    // Two short cuts that cross, one pixel wide, with a shadow under each.
    const [across, up] = [away - 17, at.y - (NOSE + 1)];
    if (face.scars.includes('cheek') && Math.abs(across) < 4 && Math.abs(up) < 5) {
      if (across === Math.round(up * 0.8) || across === -Math.round(up * 0.8))
        return fleshTone(flesh, 0.92);
      if (across === Math.round((up + 1) * 0.8)) return fleshTone(flesh, 0.44);
    }
    if (face.scars.includes('jaw') && away > 9 && away < 25) {
      const line = MOUTH - 9 + Math.round((away - 9) * 0.55);
      if (at.y === line) return fleshTone(flesh, away % 5 === 0 ? 0.6 : 0.93);
      if (at.y === line - 1) return fleshTone(flesh, 0.42);
    }
    return null;
  };

  return (at) => {
    const right = at.x >= WIDE / 2;
    const away = right ? at.x - WIDE / 2 : WIDE / 2 - 1 - at.x;
    const side = right ? 1 : -1;
    const { y } = at;

    if (away < 22) {
      const hairs = brow(at, away);
      if (hairs) return hairs;
      const [i, j] = [away - EYE_IN, y - EYES];
      const drawn = shut
        ? lid(i, j)
        : i >= 0 && i < 10 && j > -2 && j < 9
          ? eye(at, i, j, side)
          : null;
      if (drawn) return drawn;
      const mouthed = lips(away, y);
      if (mouthed) return mouthed;
      // Nostrils.
      if (y === NOSE && (away === 1 || away === 2)) return fleshTone(flesh, 0.08);
      const marked = mark(at, away, side);
      if (marked) return marked;
    }
    const old = scarred(at, away, side);
    if (old) return old;

    let value = 0.64 + (tilingNoise(at.u * 9, at.v * 6, 9, 3) - 0.5) * 0.07;
    // Light on the brow, the bridge of the nose, the cheekbones, and the chin.
    value += near(y, BROWS + 9, 12) * near(away, 0, 20) * 0.05;
    value += away < 1 && y > NOSE + 2 && y < EYES + 5 ? 0.13 : 0;
    value += away < 2 && (y === NOSE + 3 || y === NOSE + 4) ? 0.12 : 0;
    value += near(away, 14, 8) * near(y, EYES - 4, 5) * 0.1;
    value += near(away, 0, 6) * near(y, row(FACE_AT.chin), 4) * 0.06;
    // Shade in the sockets, beside the bridge, under the cheekbones, lip, and chin.
    const socket = near(away, 9, 9) * near(y, EYES + 4, 9);
    value -= socket * 0.17;
    value -= near(away, 3, 2.2) * near(y, EYES + 4, 7) * 0.12;
    value -= near(away, 25, 10) * near(y, MOUTH + 2, 11) * 0.03;
    value -= near(away, 0, 2) * near(y, NOSE - 3, 3) * 0.08;
    value -= Math.max(0, 1 - y / 7) * 0.26;
    // The fold of the upper lid.
    const [i, j] = [away - EYE_IN, y - EYES];
    const high = shape.high[i];
    if (!shut && high !== undefined && j === high + (soft ? 3 : 2)) value -= 0.16;
    if (aged) value -= near(away, 9, 5) * near(y, EYES - 3, 2) * 0.16;
    if (face.worn) {
      // Bags under the eyes, folds from the nose down past the mouth, and hollow cheeks.
      const pouch = EYES - 4 - near(away, 10, 6) * 2;
      value -= near(away, 10, 6) * near(y, pouch, 1.6) * 0.24;
      const foldAt = 7 + Math.max(0, NOSE + 2 - y) * 0.42;
      if (y < NOSE + 3 && y > MOUTH - 7) {
        value -= near(away, foldAt, 1.6) * 0.26;
        value += near(away, foldAt + 2, 1.8) * 0.06;
      }
      value -= near(away, 21, 6) * near(y, MOUTH + 4, 8) * 0.1;
      // Two short furrows between the brows.
      if ((away === 2 || away === 3) && y > BROWS && y < BROWS + 6) value -= 0.12;
    }

    const base = fleshTone(flesh, value);
    // Blood in the cheeks, the tip of the nose, around the eyes, and at the ears.
    const cheek = Math.max(0, 1 - Math.hypot(away - 14, (y - EYES + 6) * 1.35) / 11);
    const tip = Math.max(0, 1 - Math.hypot(away, (y - NOSE - 3) * 1.1) / 5);
    const warm = cheek * (soft ? 0.26 : 0.16) + tip * 0.2 + socket * 0.1 + near(away, 37, 8) * 0.06;
    const alive = mix(base, blood, Math.min(0.42, warm));

    if (person.beard === 'none' || person.beard === 'moustache') return alive;
    const amount = beardShade(away, y);
    if (amount <= 0) return alive;
    if (person.beard === 'stubble') {
      const hairs = hash(at.x, y, 71) < amount * 0.62;
      return mix(alive, locks[1] ?? base, hairs ? 0.34 : amount * 0.14);
    }
    if (person.beard === 'goatee')
      return away < 9 && y < MOUTH ? mix(alive, locks[2] ?? base, 0.5) : alive;
    return mix(alive, locks[2] ?? base, 0.72 * amount);
  };
}
