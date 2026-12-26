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

/** One pixel of a surface whose colour and relief are worked out together. */
export interface Grain extends Touch {
  readonly shades: Ramp;
  /** How bright it is, 0 to 1. */
  readonly value: number;
  /** How strongly shades are mixed pixel by pixel. */
  readonly dither?: number;
}

/** A painter from one function that gives colour, relief, and shine at once. */
export const worked = (surface: (at: Dab) => Grain | null): Painter =>
  touched(
    (at) => {
      const grain = surface(at);
      return grain && tone(grain.shades, grain.value, at, grain.dither ?? 0);
    },
    (at) => surface(at) ?? {},
  );

/**
 * A seam at a place: how many pixels it is away, and how many pixels along it.
 * A line of stitches runs beside it, on the side where the distance is above 0,
 * unless `along` is left out.
 */
export type Seam = readonly [off: number, along?: number];

/** How long a stitch is, with the gap after it, in pixels. */
const STITCH = 4;
/** Whether thread shows here on a line of stitches, or the hole it goes into. */
const threaded = (along: number): boolean =>
  ((Math.floor(along) % STITCH) + STITCH) % STITCH < STITCH - 1;

/** Creases across a limb or a foot at a height `v`, for `reach` to both sides: above 0 on folds, below in hollows. */
export function creases(at: Dab, middle: number, reach: number, count: number, salt = 0): number {
  const close = near(at.v, middle, reach);
  if (close === 0) return 0;
  const wander = (tilingNoise(at.u * 5, at.v * 9, 5, salt + 61) - 0.5) * 7;
  const wave = Math.sin(((at.v - middle) / reach) * count * Math.PI + wander);
  // Folds are broad and the lines between them narrow, and none goes all the way round.
  const here = Math.max(0, tilingNoise(at.u * 4, at.v * 7, 4, salt + 71) * 1.7 - 0.3);
  return Math.min(1, close * 1.6) * here * (wave > 0 ? wave * 0.7 : -wave * wave);
}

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
  /**
   * For cloth painted finely: gives folds and threads relief, and sews the hem
   * down. The number is how high its folds stand, in pixels.
   */
  readonly woven?: number;
  /** For cloth painted finely: seams. The closest one counts. */
  readonly seams?: (at: Dab) => readonly Seam[];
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
  const { folds = 7, depth = 0.5, base = 0.55, hem, top, salt = 1, over, woven } = options;
  const main = ramp(hex);
  if (woven !== undefined) return wovenCloth(hex, options, woven);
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

/** Cloth seen from close by: soft folds with relief, single threads, and a hem sewn down. */
function wovenCloth(hex: string, options: ClothOptions, high: number): Painter {
  const { folds = 7, depth = 0.5, base = 0.55, hem, salt = 1, seams } = options;
  const [main, edge] = [ramp(hex), hem ? ramp(hem.colour) : null];
  return worked((at) => {
    const fade = 0.35 + 0.65 * (1 - at.v);
    const lift = fold(at, folds, salt) * depth * fade;
    // Threads cross over and under each other; here and there one is thicker.
    const over = ((at.x + at.y) & 1) === 0 ? 0.5 : 0;
    const slub = hash(at.x >> 3, at.y, salt + 3) > 0.96 ? 0.05 : 0;
    const value =
      base -
      0.04 +
      lift * 0.24 +
      (tilingNoise(at.u * 4, at.v * 3, 4, salt + 7) - 0.5) * 0.16 +
      (at.v - 0.45) * 0.16 +
      slub +
      speck(at, salt) * 0.012;
    const cloth = { shades: main, value, high: lift * high + over * 0.5 + slub * 8, dither: 0.08 };
    if (!hem || !edge || at.y > hem.pixels + 1) {
      for (const [off, along] of seams?.(at) ?? []) {
        const far = Math.round(off);
        if (far === 0) return { ...cloth, value: value - 0.32, high: cloth.high - 1.4 };
        // Laid to one side and sewn down there.
        if (far === 3 && along !== undefined) {
          const thread = threaded(along);
          return {
            ...cloth,
            value: value + (thread ? 0.2 : -0.24),
            high: cloth.high + (thread ? 1 : 0),
          };
        }
        if (far === 1 || far === 2)
          return { ...cloth, value: value + 0.05, high: cloth.high + 0.8 };
      }
      return cloth;
    }
    // The hem is a second layer: rounded below, sewn on above, with a shadow over it.
    if (at.y > hem.pixels) return { ...cloth, value: value - 0.2 };
    const sewn = at.y === hem.pixels - 2;
    const thread = sewn && threaded(at.x);
    return {
      ...cloth,
      shades: edge,
      value: value + (at.y === 0 ? -0.16 : sewn ? (thread ? 0.24 : -0.26) : 0.06),
      high: cloth.high + (at.y === 0 ? 0.8 : sewn ? (thread ? 1.8 : 0.9) : 1.6),
    };
  });
}

/** Quilting: how far apart its lines are, in pixels, and how it is sewn. */
export interface QuiltOptions {
  readonly wide: number;
  /** Lines across as well, this far apart. Left out for upright channels. */
  readonly high?: number;
  /** How far the padding swells between lines, in pixels. */
  readonly swell?: number;
  readonly base?: number;
  /** Creases on top of the padding, as from `creases`. */
  readonly bend?: (at: Dab) => number;
  /** Paints over the quilting; return null to leave it as it is. */
  readonly over?: (at: Dab, value: number) => Grain | null;
}

/** Padded linen sewn in channels or squares: round between the lines, puckered where the thread pulls. */
export function quilting(hex: string, options: QuiltOptions): Painter {
  const { wide, high, swell = 2.4, base = 0.5, bend, over } = options;
  const main = ramp(hex);
  return worked((at) => {
    const across = at.x % wide;
    const up = high ? at.y % high : 1;
    const crease = bend?.(at) ?? 0;
    const light =
      base +
      (at.v - 0.5) * 0.16 +
      crease * 0.14 +
      (tilingNoise(at.u * 5, at.v * 4, 5, 17) - 0.5) * 0.22 +
      speck(at, 12) * 0.03;
    const own = over?.(at, light);
    if (own) return own;
    const [column, row] = [Math.floor(at.x / wide), high ? Math.floor(at.y / high) : 0];
    if (across === 0 || up === 0) {
      const thread = threaded(across === 0 ? at.y + column * 2 : at.x + row * 2);
      return { shades: main, value: light + (thread ? -0.2 : -0.36), high: thread ? 0.4 : 0 };
    }
    // Round between the lines, and drawn in a little at every stitch.
    const roundness = (place: number, size: number): number => Math.sin((place / size) * Math.PI);
    const body = Math.sqrt(roundness(across, wide) * (high ? roundness(up, high) : 1));
    const beside = across === 1 || across === wide - 1;
    const pucker = beside && !threaded(at.y + column * 2) ? 0.05 : 0;
    // Each channel is stuffed by hand, so none is quite like the next.
    const stuffed = (hash(column, row + (at.y >> 4) * (high ? 0 : 1), 23) - 0.5) * 0.06;
    return {
      shades: main,
      value: light + (body - 0.65) * 0.34 - pucker + stuffed,
      high: body * swell + crease * 1.2 - pucker * 8,
      dither: 0.08,
    };
  });
}

/** How leather that is painted finely is worked. Distances are in pixels. */
export interface LeatherOptions {
  /** How far in from an edge a line of stitches runs. Left out for none. */
  readonly sewn?: { readonly low?: number; readonly high?: number; readonly sides?: number };
  /** Seams: the closest one counts. */
  readonly seams?: (at: Dab) => readonly Seam[];
  /** Creases, as from `creases`: above 0 on folds, below in hollows. */
  readonly bend?: (at: Dab) => number;
  /** Where it is rubbed pale and smooth, 0 to 1. */
  readonly worn?: (at: Dab) => number;
  /** The colour of the thread. The leather's own, but paler, if left out. */
  readonly thread?: string;
  /** Paints over the leather; return null to leave it as it is. */
  readonly over?: (at: Dab, value: number) => Grain | null;
}

/** How rough leather is, and how much smoother where it is rubbed. */
const LEATHER = { rough: 0.8, rubbed: 0.2 } as const;

/** Leather seen from close by: grain, scuffs, creases, cut edges, seams, and stitches with relief. */
function workedLeather(hex: string, base: number, options: LeatherOptions): Painter {
  const { sewn = {}, seams, bend, worn, thread, over } = options;
  const main = ramp(hex);
  const cord = thread ? ramp(thread) : main;
  return worked((at) => {
    const [low, top] = [at.y, at.h - 1 - at.y];
    const side = sewn.sides === undefined ? Infinity : Math.min(at.x, at.w - 1 - at.x);
    const crease = bend?.(at) ?? 0;
    // Edges are rubbed first.
    const edge = Math.min(low, top, side);
    const rubbed = Math.min(1, (worn?.(at) ?? 0) + (edge === 1 || edge === 2 ? 0.45 : 0));
    const cloud = tilingNoise(at.u * 5, at.v * 4, 5, 31) - 0.5;
    // Grain: small cells with dark lines between them.
    const pore = hash(at.x + (hash(at.y >> 1, 7) > 0.5 ? 1 : 0), at.y, 5);
    const cell = hash((at.x + (at.y >> 1)) >> 1, at.y >> 1, 6);
    const scuff = hash(at.x >> 2, at.y, 8) > 0.99 ? 0.1 : 0;
    const value =
      base +
      cloud * 0.26 +
      (cell - 0.5) * 0.05 -
      (pore > 0.93 ? 0.08 : 0) +
      scuff +
      (at.v - 0.5) * 0.12 +
      crease * 0.18 +
      rubbed * 0.17;
    const own = over?.(at, value);
    if (own) return own;
    const grain = cell * 0.45 - (pore > 0.93 ? 0.4 : 0);
    const rough = LEATHER.rough - rubbed * LEATHER.rubbed + (cell - 0.5) * 0.08;
    const hide = { shades: main, value, high: grain + crease * 2 + 1, rough, dither: 0.05 };
    // The cut edge is dark and round.
    if (edge === 0) return { ...hide, value: value - 0.26, high: 0 };
    const stitch = (along: number): Grain =>
      threaded(along)
        ? { shades: cord, value: thread ? 0.62 : value + 0.24, high: hide.high + 0.7, rough: 0.9 }
        : { ...hide, value: value - 0.2, high: hide.high - 0.9 };
    if (low === sewn.low || top === sewn.high) return stitch(at.x);
    if (side === sewn.sides) return stitch(at.y);
    for (const [off, along] of seams?.(at) ?? []) {
      const far = Math.round(off);
      if (far === 0) return { ...hide, value: value - 0.34, high: hide.high - 1.6 };
      if (Math.abs(far) === 1) return { ...hide, value: value + 0.06, high: hide.high + 0.4 };
      if (far === 3 && along !== undefined) return stitch(along);
    }
    return hide;
  });
}

/**
 * Leather: worn, blotchy, lighter along its edges, with optional stitching.
 * With `work` it is made for a finer picture, at four or more times the usual
 * pixels, and has relief.
 */
export function leather(hex: string, stitched = false, base = 0.5, work?: LeatherOptions): Painter {
  if (work)
    return workedLeather(hex, base, stitched ? { sewn: { low: 3, high: 3 }, ...work } : work);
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

/** How much finer than cloth mail is painted, so that its links are small. */
export const MAIL_FINE = 3.5;

/** Rings of mail: rows of small arcs, each hanging from the gaps of the one above. `hem` borders it, `wide` pixels high. */
export function mail(hex: string, base = 0.5, hem?: string, wide = 2): Painter {
  const main = ramp(hex);
  const paint = (at: Dab): Rgb => {
    const light =
      (at.v - 0.5) * 0.22 +
      (tilingNoise(at.u * 5, at.v * 3, 5, 3) - 0.5) * 0.34 +
      near(at.u, 0.4, 0.1) * 0.12;
    if (hem && at.y < wide) return tone(ramp(hem), 0.62 + light, at, 0.2);
    // Three-pixel links: a bright crown, dimmer sides, and a dark hole beneath.
    const row = at.y >> 1;
    const across = (at.x + (row & 1) * 2) % 3;
    const crown = (at.y & 1) === 1;
    const value = crown ? (across === 1 ? 0.2 : 0.04) : across === 1 ? -0.22 : -0.06;
    return tone(main, base + light + value, at, 0);
  };
  return touched(paint, (at) => {
    if (hem && at.y < wide) return { high: 0.5 };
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
