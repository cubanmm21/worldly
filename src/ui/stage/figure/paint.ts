/**
 * Paints for figures: ramps of shades, as pixel artists use them, and
 * painters for cloth, leather, metal, mail, fur, wood, and more. A painter
 * says which colour each pixel of a patch has, with folds, shine, and
 * shading already painted in, like a tabletop miniature.
 *
 * Depends on: pixels.ts, random.ts.
 */
import { mix, rgb, tilingNoise, type Rgb } from '../pixels';
import { hash } from '../random';

/** One pixel of a patch being painted. */
export interface Dab {
  readonly x: number;
  readonly y: number;
  /** Size of the patch in pixels. */
  readonly w: number;
  readonly h: number;
  /** Across, 0 to 1. On shapes that go around the body, 0.5 is the front. */
  readonly u: number;
  /** Up, 0 to 1. */
  readonly v: number;
}

/** What a pixel is like besides its colour. Whatever is left out is as the patch's finish says. */
export interface Touch {
  /** How high it stands, in pixels. The light falls on the slopes between heights. */
  readonly high?: number;
  /** How far it leans across and up, if that is known instead: height for each unit. */
  readonly lean?: readonly [number, number];
  /** 0 for cloth and skin, 1 for metal. */
  readonly metal?: number;
  /** 0 for a mirror, 1 for no shine at all. */
  readonly rough?: number;
}

/** Decides the colour of each pixel; null leaves a hole. */
export interface Painter {
  (at: Dab): Rgb | null;
  /** Its relief and shine, pixel by pixel. Left out for a surface that is flat and all alike. */
  readonly touch?: (at: Dab) => Touch;
}

/** Gives a painter relief and shine. */
export const touched = (painter: (at: Dab) => Rgb | null, touch: (at: Dab) => Touch): Painter =>
  Object.assign((at: Dab) => painter(at), { touch });

/** Shades of one colour, darkest first. */
export type Ramp = readonly Rgb[];

const SHADE: Rgb = [34, 20, 48];
const LIGHT: Rgb = [255, 238, 196];
/** Greys and metals turn blue-black in the shade, not violet, and nearly white in the light. */
const GREY_SHADE: Rgb = [22, 26, 38];
const GREY_LIGHT: Rgb = [255, 253, 244];
const RAMPS = new Map<string, Ramp>();

/** Seven shades of a colour: cool and deep in the dark, warm in the light. */
export function ramp(hex: string): Ramp {
  let made = RAMPS.get(hex);
  if (!made) {
    const base = rgb(hex);
    const grey = Math.max(...base) - Math.min(...base) < 26;
    const [dark, light] = grey ? [GREY_SHADE, GREY_LIGHT] : [SHADE, LIGHT];
    made = [
      mix(base, dark, 0.74),
      mix(base, dark, 0.54),
      mix(base, dark, 0.31),
      mix(base, dark, 0.1),
      mix(base, light, 0.08),
      mix(base, light, 0.28),
      mix(base, light, grey ? 0.68 : 0.5),
    ];
    RAMPS.set(hex, made);
  }
  return made;
}

/** A shade from a ramp for a brightness of 0 to 1, with a touch of dithering. */
export function tone(shades: Ramp, value: number, at: Dab, dither = 0.28): Rgb {
  const checker = (((at.x + at.y) & 1) - 0.5) * dither;
  const i = Math.round(value * (shades.length - 1) + checker);
  // Safe: the index is clamped to the list, and ramps are never empty.
  return shades[Math.max(0, Math.min(shades.length - 1, i))] as Rgb;
}

/** Speckle: a steady random number for a pixel, from -1 to 1. */
export const speck = (at: Dab, salt = 0): number => hash(at.x, at.y, salt) * 2 - 1;

/** How close `value` is to `middle`: 1 on it, 0 at `reach` and beyond. */
export const near = (value: number, middle: number, reach: number): number =>
  Math.max(0, 1 - Math.abs(value - middle) / reach);

/** Settings for painted cloth. */
export interface ClothOptions {
  /** Upright folds around the shape. */
  readonly folds?: number;
  /** How strongly folds show, 0 to 1. */
  readonly depth?: number;
  /** How bright it is on the whole, 0 to 1. */
  readonly base?: number;
  /** A band of another colour along the bottom edge, in pixels. */
  readonly hem?: { readonly colour: string; readonly pixels: number };
  /** The same along the top edge. */
  readonly top?: { readonly colour: string; readonly pixels: number };
  /** Changes the pattern of folds. */
  readonly salt?: number;
  /** Paints over the cloth; return null to leave it as it is. */
  readonly over?: (at: Dab, value: number) => Rgb | null;
}

/** How bright a fold of cloth is at a point, -1 to 1. Folds wander and fade upwards. */
function fold(at: Dab, folds: number, salt: number): number {
  const wander = tilingNoise(at.u * 5, at.v * 3, 5, salt) * 1.6;
  const wave = Math.sin((at.u * folds + wander * 0.35) * Math.PI * 2 + salt);
  // Sharp crests and wide hollows look more like cloth than a plain wave.
  return wave > 0 ? wave * wave : wave * 0.7;
}

/** Woven cloth with painted folds. */
export function cloth(hex: string, options: ClothOptions = {}): Painter {
  const { folds = 7, depth = 0.5, base = 0.55, hem, top, salt = 1, over } = options;
  const main = ramp(hex);
  return (at) => {
    const fade = 0.35 + 0.65 * (1 - at.v);
    const value =
      base +
      fold(at, folds, salt) * 0.36 * depth * fade +
      (tilingNoise(at.u * 4, at.v * 3, 4, salt + 7) - 0.5) * 0.2 +
      (at.v - 0.45) * 0.2 +
      speck(at, salt) * 0.01;
    const painted = over?.(at, value);
    if (painted) return painted;
    if (hem && at.y < hem.pixels) {
      return tone(ramp(hem.colour), value + (at.y === hem.pixels - 1 ? 0.16 : 0.02), at, 0.2);
    }
    if (hem && at.y === hem.pixels) return tone(main, value - 0.3, at, 0);
    if (top && at.y >= at.h - top.pixels) {
      return tone(ramp(top.colour), value + 0.08, at, 0.2);
    }
    if (top && at.y === at.h - top.pixels - 1) return tone(main, value - 0.3, at, 0);
    return tone(main, value, at);
  };
}

/** Leather: worn, blotchy, lighter along its edges, with optional stitching. */
export function leather(hex: string, stitched = false, base = 0.5): Painter {
  const main = ramp(hex);
  return (at) => {
    const edge = at.y === at.h - 1 ? 0.24 : at.y === 0 ? -0.2 : 0;
    const value =
      base +
      (tilingNoise(at.u * 4, at.v * 3, 4, 31) - 0.5) * 0.36 +
      speck(at, 5) * 0.035 +
      (at.v - 0.5) * 0.16 +
      edge;
    if (stitched && at.y === at.h - 2 && at.x % 2 === 0) return tone(main, 0.98, at, 0);
    return tone(main, value, at);
  };
}

/** Polished metal: hard bands of light and dark, brighter towards the top. */
export function metal(hex: string, options: { base?: number; bands?: number } = {}): Painter {
  const { base = 0.52, bands = 2 } = options;
  const main = ramp(hex);
  return (at) => {
    // Bright beside the front, dark at the sides, a second gleam behind.
    const round = Math.cos((at.u - 0.42) * Math.PI * 2 * bands * 0.5);
    const gleam = Math.pow(Math.max(0, round), 6) * 0.34;
    const horizon = near(at.v, 0.46, 0.1) * -0.16 + near(at.v, 0.72, 0.16) * 0.2;
    const edge = at.y === at.h - 1 ? 0.22 : at.y === 0 ? -0.22 : 0;
    const wear = hash(at.x, at.y, 9) > 0.965 ? -0.22 : 0;
    return tone(
      main,
      base + gleam + horizon + edge + wear + (at.v - 0.5) * 0.2 + speck(at, 3) * 0.03,
      at,
      0.35,
    );
  };
}

/** Rings of mail: rows of small arcs, each hanging from the gaps of the one above. */
export function mail(hex: string, base = 0.5, hem?: string): Painter {
  const main = ramp(hex);
  const paint = (at: Dab): Rgb => {
    const light =
      (at.v - 0.5) * 0.22 +
      (tilingNoise(at.u * 5, at.v * 3, 5, 3) - 0.5) * 0.34 +
      near(at.u, 0.4, 0.1) * 0.12;
    if (hem && at.y < 2) return tone(ramp(hem), 0.62 + light, at, 0.2);
    // Three-pixel links: a bright crown, dimmer sides, and a dark hole beneath.
    const row = at.y >> 1;
    const across = (at.x + (row & 1) * 2) % 3;
    const crown = (at.y & 1) === 1;
    const value = crown ? (across === 1 ? 0.2 : 0.04) : across === 1 ? -0.22 : -0.06;
    return tone(main, base + light + value, at, 0);
  };
  return touched(paint, (at) => {
    if (hem && at.y < 2) return { high: 0.5 };
    const across = (at.x + ((at.y >> 1) & 1) * 2) % 3;
    return { high: (at.y & 1) === 1 ? (across === 1 ? 0.8 : 0.5) : across === 1 ? 0 : 0.3 };
  });
}

/** Rows of small overlapping plates laced together. */
export function scales(
  hex: string,
  lace: string,
  size: { readonly wide: number; readonly high: number },
  base = 0.5,
): Painter {
  const main = ramp(hex);
  const cord = ramp(lace);
  const paint = (at: Dab): Rgb => {
    const row = Math.floor(at.y / size.high);
    const down = at.y % size.high;
    const across = (at.x + (row % 2) * Math.floor(size.wide / 2)) % size.wide;
    const light = (at.v - 0.5) * 0.2 + (tilingNoise(at.u * 6, at.v * 4, 6, 13) - 0.5) * 0.24;
    if (down === size.high - 1 && across === Math.floor(size.wide / 2)) {
      return tone(cord, 0.7 + light, at, 0);
    }
    // Each plate catches the light at its top and drops a shadow beneath.
    const value =
      down === 0 ? 0.14 : down === size.high - 1 ? 0.4 : 0.62 + (down / size.high) * 0.2;
    return tone(main, base - 0.5 + value + light - (across === 0 ? 0.24 : 0), at, 0.15);
  };
  // Each plate leans out over the one below, with a gap to its neighbour.
  return touched(paint, (at) => {
    const row = Math.floor(at.y / size.high);
    const across = (at.x + (row % 2) * Math.floor(size.wide / 2)) % size.wide;
    return { high: across === 0 ? 0 : 0.9 - ((at.y % size.high) / size.high) * 0.7 };
  });
}

/** Fur: short tufts with dark roots and pale tips. `ragged` leaves the bottom edge torn. */
export function fur(hex: string, ragged = 0): Painter {
  const main = ramp(hex);
  return (at) => {
    if (ragged > 0 && at.y < ragged && hash(at.x, 3, 77) * ragged > at.y + 0.4) return null;
    const column = at.x + Math.floor(hash(at.x >> 1, at.y >> 2, 4) * 2);
    const tuft = (at.y + Math.floor(hash(column, 9, 2) * 4)) % 4;
    const value =
      0.3 + tuft * 0.13 + (tilingNoise(at.u * 7, at.v * 4, 7, 21) - 0.5) * 0.4 + speck(at, 8) * 0.1;
    return tone(main, value, at, 0.2);
  };
}

/** Hair: long strands with a band of shine. `ragged` leaves the bottom edge uneven. */
export function hair(hex: string, options: { ragged?: number; shine?: number } = {}): Painter {
  const { ragged = 0, shine = 0.68 } = options;
  const main = ramp(hex);
  return (at) => {
    if (ragged > 0 && at.y < ragged && hash(at.x, 1, 55) * ragged > at.y + 0.2) return null;
    const strand = hash(at.x, 0, 12) * 0.3 + hash(at.x >> 1, at.y >> 3, 6) * 0.1;
    const wobble = hash(at.x, 4, 19) * 0.12;
    const band = near(at.v, shine + wobble, 0.17) * 0.24;
    return tone(main, 0.24 + strand + band + at.v * 0.14, at, 0.1);
  };
}

/** Bare wood: grain along its length. */
export function wood(hex: string): Painter {
  const main = ramp(hex);
  return (at) =>
    tone(
      main,
      0.48 +
        (hash(at.x, at.y >> 3, 40) - 0.5) * 0.4 +
        speck(at, 2) * 0.06 +
        near(at.u, 0.5, 0.2) * 0.18,
      at,
      0.2,
    );
}

/** How many steps of brightness smooth skin has: enough to model a face, few enough to stay painted. */
const SKIN_STEPS = 32;

/** Skin at a brightness of 0 to 1: finer steps than `tone`, and no dithering, so it never looks rough. */
export function fleshTone(shades: Ramp, value: number): Rgb {
  const last = shades.length - 1;
  const at = (Math.round(Math.max(0, Math.min(1, value)) * SKIN_STEPS) / SKIN_STEPS) * last;
  const i = Math.min(last - 1, Math.floor(at));
  return mix(shades[i] as Rgb, shades[i + 1] as Rgb, at - i);
}

/** Skin: smooth and warm, with a little shading towards the bottom. `more` adds brightness, or blood below 0. */
export function skin(hex: string, base = 0.62, more?: (at: Dab) => number): Painter {
  const main = skinRamp(hex);
  const blood = bloodOf(hex);
  return (at) => {
    const own = more?.(at) ?? 0;
    const value = base + (at.v - 0.5) * 0.08 + (tilingNoise(at.u * 4, at.v * 4, 4, 8) - 0.5) * 0.1;
    const shade = fleshTone(main, value + own * 0.4);
    return own < 0 ? mix(shade, blood, Math.min(0.4, -own)) : shade;
  };
}

/** The shade and the blush of warm, green, and blue skins. */
const SKIN_SHADE: Rgb = [112, 34, 44];
const GREEN_SHADE: Rgb = [22, 44, 70];
const BLUE_SHADE: Rgb = [52, 40, 104];
const BLOOD: Rgb = [206, 70, 58];
const GREEN_BLOOD: Rgb = [178, 112, 88];
const BLUE_BLOOD: Rgb = [138, 92, 168];

/** Picks by the kind of skin: warm, green, or blue. Nearly grey skins count as warm. */
function bySkin<T>(hex: string, warm: T, green: T, blue: T): T {
  const [r, g, b] = rgb(hex);
  if (g > r + 12 && g >= b) return green;
  return b > r + 12 ? blue : warm;
}

/** The colour that shows through skin where blood is near: cheeks, nose, ears, knuckles, knees. */
export function bloodOf(hex: string): Rgb {
  // On darker skin the blush is deeper, so it never looks painted on.
  const [r, g, b] = rgb(hex);
  const light = Math.min(1, (r * 0.35 + g * 0.5 + b * 0.15) / 190);
  return mix([70, 12, 20], bySkin(hex, BLOOD, GREEN_BLOOD, BLUE_BLOOD), light);
}

/** Seven shades of a skin colour. Warm skin turns red rather than grey in the shade; other skins keep their own hue. */
export function skinRamp(hex: string): Ramp {
  const key = `skin ${hex}`;
  let made = RAMPS.get(key);
  if (!made) {
    const base = rgb(hex);
    const shade = bySkin(hex, SKIN_SHADE, GREEN_SHADE, BLUE_SHADE);
    made = [
      mix(base, shade, 0.66),
      mix(base, shade, 0.46),
      mix(base, shade, 0.28),
      mix(base, shade, 0.13),
      base,
      mix(base, LIGHT, 0.2),
      mix(base, LIGHT, 0.42),
    ];
    RAMPS.set(key, made);
  }
  return made;
}

/** One flat colour with a lighter top edge, for beads, cords, and gems. */
export function plain(hex: string, value = 0.55): Painter {
  const main = ramp(hex);
  return (at) => tone(main, value + (at.v - 0.4) * 0.4 + near(at.u, 0.4, 0.15) * 0.2, at, 0.1);
}
