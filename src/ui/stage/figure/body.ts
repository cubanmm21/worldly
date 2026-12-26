/**
 * The body: its measures for each build, and how torso, arms, hands, and
 * legs are shaped and hung on the bones. Clothes are the same shapes made a
 * little larger, so they always fit and bend with the body.
 *
 * Depends on: core/appearance.ts, sculpt.ts, skeleton.ts, paint.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { skin, skinRamp, tone, type Painter } from './paint';
import {
  patch,
  PIXELS,
  ringAt,
  ringPoint,
  type Finish,
  type Hang,
  type Point,
  type Ring,
  type Sculpt,
  type Weights,
} from './sculpt';
import {
  armSpace,
  FOREARM,
  HIP_WIDE,
  handSpace,
  JOINT,
  legSpace,
  SIDES,
  SKIRT_COLUMNS,
  UPPER_ARM,
  type Side,
} from './skeleton';

/** The size of a body: 1 is usual. */
export interface Measures {
  readonly chest: number;
  readonly waist: number;
  readonly hips: number;
  readonly limbs: number;
  readonly belly: number;
  /** How far the bust stands out, in metres. */
  readonly bust: number;
  /** The size of the upper legs, on top of `limbs`. */
  readonly thighs: number;
  /** Half the distance between the shoulder joints, in metres. */
  readonly shoulder: number;
  /** How far the layers already worn stand off the skin, in metres; see `wearing`. */
  readonly under: number;
  /** How far the skirts already worn spread, for each metre below the hips. */
  readonly spread: number;
  /** Whether something is worn over this layer, pressing it flat. */
  readonly pressed: boolean;
}

/** How much of its thickness a layer keeps with something over it. */
export const PRESSED = 0.5;
/** The widest a pressed sleeve can be, in metres off the arm. */
const PRESSED_SLEEVE = 0.013;
/** Layers stand off the arm less than off the chest, up to this many metres. */
const MOST_ON_ARMS = 0.02;

/**
 * The body as the next layer finds it, already wearing one this thick. Pieces
 * give sizes as if on bare skin; shaped on this body they lie on top of
 * whatever is beneath, so any layers can be worn together.
 */
export function wearing(m: Measures, worn: { bulk?: number; flare?: number }): Measures {
  return {
    ...m,
    under: m.under + (worn.bulk ?? 0) * (m.pressed ? PRESSED : 1),
    spread: Math.max(m.spread, worn.flare ?? 0),
  };
}

/** How far off the skin something `grow` metres thick lies, with the layers under it. */
export const offSkin = (m: Measures, grow: number): number =>
  m.under + (m.pressed ? grow * PRESSED : grow);

/** How far the layers beneath stand off the arms. */
export const offArm = (m: Measures): number => Math.min(m.under, MOST_ON_ARMS);

/** Nothing worn yet. */
const BARE = { under: 0, spread: 0, pressed: false } as const;

const BUILD_SIZES: Readonly<
  Record<
    Appearance['build'],
    Omit<Measures, 'bust' | 'thighs' | 'shoulder' | keyof typeof BARE> & { readonly wide: number }
  >
> = {
  slight: { chest: 0.92, waist: 0.88, hips: 0.92, limbs: 0.88, belly: 0, wide: 0.172 },
  average: { chest: 1, waist: 1, hips: 1, limbs: 1, belly: 0, wide: 0.184 },
  sturdy: { chest: 1.1, waist: 1.08, hips: 1.05, limbs: 1.14, belly: 0.008, wide: 0.2 },
  heavy: { chest: 1.13, waist: 1.3, hips: 1.17, limbs: 1.16, belly: 0.045, wide: 0.198 },
};

/** How a feminine body differs from a masculine one of the same build. */
const FEMININE = {
  chest: 0.9,
  waist: 0.82,
  hips: 1.13,
  limbs: 0.87,
  thighs: 1.2,
  shoulder: 0.87,
  /** Metres, before the build changes it. */
  bust: 0.036,
} as const;

/** The measures of a person. */
export function measure({ build, form }: Appearance): Measures {
  const { wide, ...size } = BUILD_SIZES[build];
  if (form === 'broad') return { ...size, ...BARE, bust: 0, thighs: 1, shoulder: wide };
  return {
    ...size,
    ...BARE,
    chest: size.chest * FEMININE.chest,
    waist: size.waist * FEMININE.waist,
    hips: size.hips * FEMININE.hips,
    limbs: size.limbs * FEMININE.limbs,
    thighs: FEMININE.thighs,
    bust: FEMININE.bust * size.chest * size.chest,
    shoulder: wide * FEMININE.shoulder,
  };
}

/** Where the bust is: its height, and how far each side is from the middle, in metres. */
const BUST = { y: 1.128, x: 0.066, wide: 0.074, above: 0.105, below: 0.068 } as const;
/** How far from the skin a layer stops following each side and spans both, in metres. */
const SPANS = { from: 0.012, to: 0.03 } as const;

/**
 * How far the bust pushes the front out at a place on the torso. Cloth close
 * to the skin follows it; thicker layers and armour bridge it in one curve,
 * which is always at least as far out, so layers never cut through each other.
 */
export function bustAt(m: Measures, x: number, y: number, grow: number): number {
  if (m.bust === 0) return 0;
  const bump = (away: number): number => {
    const t = Math.max(0, 1 - away * away);
    return t * t * (3 - 2 * t);
  };
  const high = bump((y - BUST.y) / (y > BUST.y ? BUST.above : BUST.below));
  const side = bump((Math.abs(x) - BUST.x * m.chest) / BUST.wide);
  const spanned = Math.abs(x) < BUST.x * m.chest ? 1 : side;
  const stiff = slide(SPANS.from, SPANS.to, grow);
  return m.bust * high * (side + (spanned - side) * stiff);
}

/** The rings of the bare torso, from the crotch to the neck. */
export function torsoRings(m: Measures): Ring[] {
  const { chest: c, waist: w, hips: h, belly, bust } = m;
  const wide = m.shoulder / 0.184;
  return [
    { y: 0.74, x: 0.07 * h, z: 0.066 * h, square: 2.3 },
    { y: 0.79, x: 0.137 * h, z: 0.1 * h, back: 0.112 * h, square: 2.3 },
    { y: 0.87, x: 0.146 * h, z: 0.101 * h + belly * 0.6, back: 0.114 * h, square: 2.3 },
    { y: 0.965, x: 0.126 * w, z: 0.096 * w + belly, back: 0.092 * w, square: 2.3 },
    { y: 1.06, x: 0.142 * c, z: 0.106 * c + belly * 0.7, back: 0.1 * c, square: 2.4 },
    { y: 1.15, x: 0.164 * c, z: 0.112 * c + bust * 0.12, back: 0.112 * c, square: 2.5 },
    { y: 1.215, x: 0.18 * wide, z: 0.105 * c + bust * 0.08, back: 0.11 * c, square: 2.5 },
    { y: 1.262, x: 0.178 * wide, z: 0.09, back: 0.098, square: 2.3 },
    { y: 1.298, x: 0.138 * wide, z: 0.073, back: 0.08, square: 2.1 },
    { y: 1.328, x: 0.086, z: 0.062, back: 0.068 },
    { y: 1.352, x: 0.061, z: 0.057, back: 0.061 },
  ];
}

/** The ring around the torso at a height, for something `grow` metres thick over what is worn. */
export function torsoAt(m: Measures, y: number, grow = 0): Ring {
  return skinAt(m, y, offSkin(m, grow));
}

/** The ring around the bare torso at a height, made larger by `grow` metres. */
function skinAt(m: Measures, y: number, grow = 0): Ring {
  const rings = torsoRings(m);
  let i = rings.findIndex((ring) => ring.y > y) - 1;
  if (i < 0) i = y < 0.8 ? 0 : rings.length - 2;
  const [a, b] = [rings[i] as Ring, rings[i + 1] as Ring];
  const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
  const ring = ringAt(rings, i + t);
  return { ...ring, y, x: ring.x + grow, z: ring.z + grow, back: (ring.back ?? ring.z) + grow };
}

const slide = (from: number, to: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Which bones move a point of the torso. */
export const hangTorso: Hang = ([, y]) => {
  const spine = slide(0.87, 0.99, y);
  const chest = slide(1.0, 1.12, y);
  const neck = slide(1.335, 1.39, y);
  return [
    ['hips', 1 - spine],
    ['spine', spine * (1 - chest)],
    ['chest', chest * (1 - neck)],
    ['neck', neck],
  ];
};

/** Which bones move a point of an arm, sculpted in arm space. */
export const hangArm =
  (side: Side): Hang =>
  ([, y]) => {
    const down = -y;
    const fore = slide(UPPER_ARM - 0.045, UPPER_ARM + 0.045, down);
    const hand = slide(UPPER_ARM + FOREARM - 0.012, UPPER_ARM + FOREARM + 0.02, down);
    return [
      [`upperArm${side}`, 1 - fore],
      [`foreArm${side}`, fore * (1 - hand)],
      [`hand${side}`, hand],
    ];
  };

/** Which bones move a point of a leg, sculpted in leg space. */
export const hangLeg =
  (side: Side): Hang =>
  ([, y]) => {
    const thigh = slide(JOINT.knee - 0.055, JOINT.knee + 0.055, y);
    const foot = 1 - slide(JOINT.ankle - 0.03, JOINT.ankle + 0.05, y);
    return [
      [`thigh${side}`, thigh],
      [`shin${side}`, (1 - thigh) * (1 - foot)],
      [`foot${side}`, (1 - thigh) * foot],
    ];
  };

/** Which bones move a point of a skirt: the hips at the top, cloth bones below. */
export const hangSkirt: Hang = ([x, y, z]) => {
  const angle = Math.atan2(x, z);
  const place = ((angle / (Math.PI * 2) + 1) % 1) * SKIRT_COLUMNS;
  const left = Math.floor(place) % SKIRT_COLUMNS;
  const right = (left + 1) % SKIRT_COLUMNS;
  const t = place - Math.floor(place);
  const cloth = 1 - slide(0.82, 0.9, y);
  const low = 1 - slide(JOINT.skirtKnee - 0.05, JOINT.skirtKnee + 0.05, y);
  const weights: (readonly [string, number])[] = [
    ['hips', 1 - cloth],
    [`skirtA${left}`, cloth * (1 - low) * (1 - t)],
    [`skirtA${right}`, cloth * (1 - low) * t],
    [`skirtB${left}`, cloth * low * (1 - t)],
    [`skirtB${right}`, cloth * low * t],
  ];
  return weights;
};

/** How to make a torso or the clothes on it. */
export interface TorsoOptions {
  readonly painter: Painter;
  readonly finish?: Finish;
  /** Extra size in metres; a function of height for shaped armour. */
  readonly grow?: number | ((y: number) => number);
  readonly from?: number;
  readonly to?: number;
  readonly warp?: (point: Point, u: number, v: number) => Point;
}

/** Heights of the extra rows that shape the bust. */
const BUST_ROWS = [1.085, 1.11, 1.13, 1.175, 1.195] as const;

/** Makes a torso, or a garment that follows it. */
export function torso(s: Sculpt, m: Measures, options: TorsoOptions): void {
  const { painter, finish, grow = 0, from = 0.74, to = 1.352, warp } = options;
  const thick = typeof grow === 'number' ? () => grow : grow;
  const more = (y: number): number => offSkin(m, thick(y));
  // The bust needs more rows to be round.
  const shaped = [...torsoRings(m), ...(m.bust > 0 ? BUST_ROWS.map((y) => skinAt(m, y)) : [])];
  const inside = shaped
    .sort((a, b) => a.y - b.y)
    .filter((ring) => ring.y > from + 0.012 && ring.y < to - 0.012);
  const rings = [skinAt(m, from), ...inside, skinAt(m, to)].map((ring) => {
    const extra = more(ring.y);
    return {
      ...ring,
      x: ring.x + extra,
      z: ring.z + extra,
      back: (ring.back ?? ring.z) + extra,
    };
  });
  s.loft(rings, {
    around: m.bust > 0 ? 28 : 20,
    hang: hangTorso,
    patch: patch(48, (to - from) * PIXELS.body * 1.1, painter, finish),
    warp: (point, u, v) => {
      const [x, y, z] = point;
      const out: Point = z > 0 ? [x, y, z + bustAt(m, x, y, more(y))] : point;
      return warp ? warp(out, u, v) : out;
    },
  });
}

/** The half width of a bare arm, `down` metres from the shoulder. */
export function armSize(m: Measures, down: number): number {
  const sizes: readonly (readonly [number, number])[] = [
    [-0.036, 0.024],
    [-0.018, 0.043],
    [0, 0.053],
    [0.06, 0.057],
    [0.14, 0.049],
    [0.225, 0.041],
    [0.29, 0.045],
    [0.36, 0.038],
    [0.45, 0.028],
  ];
  return at(sizes, down) * m.limbs;
}

/** The half width of a bare leg at a height above the ground. */
export function legSize(m: Measures, y: number): number {
  const sizes: readonly (readonly [number, number])[] = [
    [0.05, 0.04],
    [0.1, 0.041],
    [0.18, 0.05],
    [0.3, 0.063],
    [0.38, 0.056],
    [0.44, 0.06],
    [0.6, 0.077],
    [0.76, 0.086],
    [0.86, 0.07],
  ];
  // The thigh takes its own size, easing in above the knee.
  const thigh = 1 + (m.thighs - 1) * slide(JOINT.knee, 0.66, y);
  return at(sizes, y) * (0.35 + 0.65 * m.limbs) * thigh;
}

/** Reads a value from a list of pairs, blending between them. */
function at(pairs: readonly (readonly [number, number])[], x: number): number {
  for (let i = 1; i < pairs.length; i++) {
    const [ax, ay] = pairs[i - 1] as readonly [number, number];
    const [bx, by] = pairs[i] as readonly [number, number];
    if (x <= bx) return ay + (by - ay) * Math.max(0, (x - ax) / (bx - ax));
  }
  return pairs[pairs.length - 1]?.[1] ?? 0;
}

/** How to make a sleeve, a bare arm, or armour around an arm. */
export interface SleeveOptions {
  readonly painter: Painter;
  readonly finish?: Finish;
  /** Where it starts and ends, in metres down from the shoulder. */
  readonly from?: number;
  readonly to?: number;
  /** Extra size, by distance down the arm. */
  readonly grow?: number | ((down: number) => number);
  readonly rows?: number;
  readonly around?: number;
}

/** Makes something that wraps both arms, such as sleeves. */
export function sleeves(s: Sculpt, m: Measures, options: SleeveOptions): void {
  const { painter, finish, from = -0.036, to = 0.445, grow = 0, rows = 9, around = 10 } = options;
  const thick = typeof grow === 'number' ? () => grow : grow;
  const more = (down: number): number =>
    offArm(m) + (m.pressed ? Math.min(PRESSED_SLEEVE, thick(down)) : thick(down));
  const worn = patch(around * 1.8, (to - from) * PIXELS.body * 1.1, painter, finish);
  const rings: Ring[] = [];
  for (let i = 0; i <= rows; i++) {
    const down = to + (from - to) * (i / rows);
    const size = armSize(m, down) + more(down);
    rings.push({ y: -down, x: size * 0.96, z: size * 1.06 });
  }
  // Closed at the hand end, so nobody can look up a sleeve.
  const lip = rings[0] as Ring;
  rings.unshift({ ...lip, y: lip.y + 0.012, x: lip.x * 0.6, z: lip.z * 0.6 });
  if (from < 0) rings.push({ y: -from + 0.007, x: 0, z: 0 });
  for (const side of SIDES) {
    s.within(armSpace(side, m.shoulder), () => {
      s.loft(rings, { around, hang: hangArm(side), patch: worn });
    });
  }
}

/** How to make hose, trousers, boots, or armour around both legs. */
export interface LeggingOptions {
  readonly painter: Painter;
  readonly finish?: Finish;
  /** Lowest and highest point above the ground. */
  readonly from?: number;
  readonly to?: number;
  readonly grow?: number | ((y: number) => number);
  readonly rows?: number;
}

/** Makes something that wraps both legs, such as hose. */
export function leggings(s: Sculpt, m: Measures, options: LeggingOptions): void {
  const { painter, finish, from = 0.06, to = 0.86, grow = 0, rows = 7 } = options;
  const more = typeof grow === 'number' ? () => grow : grow;
  const worn = patch(20, (to - from) * PIXELS.body, painter, finish);
  const rings: Ring[] = [];
  for (let i = 0; i <= rows; i++) {
    const y = from + (to - from) * (i / rows);
    const size = legSize(m, y) + more(y);
    // The calf sits behind the shin bone, the thigh a little in front.
    const lean = y < JOINT.knee ? -0.012 : 0.004;
    rings.push({ y, x: size * 0.96, z: size, cz: lean });
  }
  for (const side of SIDES) {
    s.within(legSpace(side), () => {
      s.loft(rings, { around: 10, hang: hangLeg(side), patch: worn });
    });
  }
}

/** Makes both hands, bare or gloved. Fingers can close around things. */
export function hands(
  s: Sculpt,
  m: Measures,
  painter: Painter,
  finish: Finish = {},
  grow = 0,
): void {
  const palm = patch(12, 8, painter, finish);
  // Dark lines between the fingers.
  const fingers = patch(
    16,
    9,
    (dab) => {
      const across = Math.abs(((dab.u * 2 + 0.5) % 1) - 0.5) * 2;
      const line = Math.floor(across * 8) % 2 === 1 && dab.v < 0.86;
      return painter({ ...dab, v: line ? Math.max(0, dab.v - 0.7) : dab.v });
    },
    finish,
  );
  for (const side of SIDES) {
    s.within(handSpace(side, m.shoulder), () => {
      const g = grow;
      s.loft(
        [
          { y: -0.082, x: 0.022 + g, z: 0.045 + g, square: 2.8 },
          { y: -0.045, x: 0.025 + g, z: 0.045 + g, square: 2.8 },
          { y: -0.012, x: 0.025 + g, z: 0.035 + g, square: 2.4 },
          { y: 0.02, x: 0.024 + g, z: 0.028 + g },
        ],
        { around: 8, hang: `hand${side}`, patch: palm },
      );
      s.loft(
        [
          { y: -0.162, x: 0, z: 0, cx: -0.004 },
          { y: -0.158, x: 0.011 + g, z: 0.032 + g, cx: -0.004, square: 2.6 },
          { y: -0.128, x: 0.018 + g, z: 0.039 + g, square: 2.8 },
          { y: -0.12, x: 0.018 + g, z: 0.04 + g, square: 2.8 },
          { y: -0.082, x: 0.022 + g, z: 0.044 + g, square: 2.8 },
          { y: -0.07, x: 0.018 + g, z: 0.042 + g, square: 2.8 },
        ],
        {
          around: 8,
          hang: ([, y]) => {
            const tip = 1 - slide(-0.132, -0.114, y);
            const base = slide(-0.088, -0.07, y);
            return [
              [`tips${side}`, tip],
              [`fingers${side}`, (1 - tip) * (1 - base)],
              [`hand${side}`, base],
            ];
          },
          patch: fingers,
        },
      );
      s.tube(
        [
          [-0.004, -0.018, 0.024],
          [-0.016, -0.045, 0.054],
          [-0.03, -0.082, 0.056],
        ],
        (v) => [0.017 - v * 0.004 + g, 0.016 - v * 0.004 + g],
        { hang: `hand${side}`, patch: palm, rows: 3, around: 6 },
      );
    });
  }
}

/** The painter for bare hands. */
export const bareHands = (hex: string): Painter => skin(hex, 0.66);

/** Makes both feet in shoes. `toe` stretches the tip. */
export function feet(
  s: Sculpt,
  painter: Painter,
  options: { finish?: Finish; toe?: number; grow?: number; sole?: string; thick?: number } = {},
): void {
  const { finish, toe = 0, grow = 0, sole = '#3a2a20', thick = 0.018 } = options;
  const soleRamp = skinRamp(sole);
  const top = patch(
    16,
    14,
    (dab) => {
      // The underside and a rim around it are the sole.
      const rim = Math.cos((dab.u - 0.5) * Math.PI * 2) < -0.55;
      return rim ? tone(soleRamp, 0.35 + dab.v * 0.2, dab) : painter(dab);
    },
    finish,
  );
  const g = grow;
  const rings: (readonly [number, number, number, number])[] = [
    // z, half width, height, middle in x
    [-0.066, 0.0, 0.05, 0],
    [-0.06, 0.03, 0.075, 0],
    [-0.02, 0.042, 0.112, 0],
    [0.03, 0.044, 0.104, 0.002],
    [0.08, 0.052, 0.074, 0.005],
    [0.13, 0.05, 0.058, 0.005],
    [0.165 + toe * 0.5, 0.032, 0.046, 0.001],
    [0.18 + toe, 0.0, 0.03, 0],
  ];
  for (const side of SIDES) {
    s.within(legSpace(side), () => {
      s.surface(
        10,
        rings.length - 1,
        (u, v) => {
          const [z, half, high, cx] = rings[
            Math.round(v * (rings.length - 1))
          ] as (typeof rings)[0];
          const angle = (u - 0.5) * Math.PI * 2;
          const x = Math.sin(angle);
          const y = Math.cos(angle);
          const lift = half === 0 ? 0.6 : y > 0 ? 0.35 + 0.65 * y : 0.35 * (1 + y * 1.6);
          return [
            cx + x * (half === 0 ? 0 : half + g) * (y < -0.4 ? 0.95 : 1),
            Math.max(0.002, lift * (high + g) + (y > 0 ? thick * 0.3 : 0)),
            z + (z > 0.1 ? g * 1.5 : z < 0 ? -g : 0),
          ];
        },
        { hang: `foot${side}`, patch: top, closed: true },
      );
    });
  }
}

/** How to make a skirt: anything that hangs from the waist around the legs. */
export interface SkirtOptions {
  readonly painter: Painter;
  readonly finish?: Finish;
  /** Heights of its top and of its hem. */
  readonly top?: number;
  readonly hem: number;
  /** How far it stands off the hips at the top, and off the legs at the hem. */
  readonly grow?: number;
  readonly flare: number;
  /** Half the opening at the front, in radians, at the top and at the hem. */
  readonly open?: readonly [number, number];
  /** How deep its folds are at the hem, in metres, and how many. */
  readonly waves?: readonly [number, number];
  readonly rows?: number;
  readonly around?: number;
  readonly pixels?: number;
}

/** Makes a skirt, the lower part of a robe, or the tails of a coat. */
export function skirt(s: Sculpt, m: Measures, options: SkirtOptions): void {
  const { painter, finish, top = 0.96, hem, grow = 0.012, open } = options;
  // Folds are pressed nearly flat under another layer.
  const loose = options.waves ?? [0.012, 7];
  const waves = [m.pressed ? loose[0] * 0.3 : loose[0], loose[1]] as const;
  // Never narrower than the skirts beneath.
  const beneath = m.spread > 0 ? m.spread * Math.max(0, 0.87 - hem) + 0.006 : 0;
  const flare = Math.max(options.flare, beneath);
  const long = top - hem;
  const { rows = Math.max(3, Math.round(long / 0.1)), around = 26 } = options;
  const waist = torsoAt(m, top, grow);
  const usual = torsoAt(m, 0.87, grow + (m.spread > 0 ? 0.016 : 0.008));
  // Wide thighs push a skirt out from the hips down.
  const thigh = HIP_WIDE + legSize(m, 0.76) * 0.96 + offSkin(m, grow) + 0.004;
  const reach = thigh - flare * (0.11 / Math.max(0.11, 0.87 - hem));
  const hips = { ...usual, x: Math.max(usual.x, reach) };
  const swell = (y: number, from: number, wide: number): number => {
    // From waist to hips it follows the body; below, it widens evenly.
    if (y >= 0.87) return from + (wide - from) * slide(top, 0.87, y);
    return wide + flare * ((0.87 - y) / (0.87 - hem || 1));
  };
  s.surface(
    around,
    rows,
    (u, v) => {
      const y = hem + long * v;
      const gap = open ? open[1] + (open[0] - open[1]) * v : 0;
      const angle = open ? Math.PI + (u - 0.5) * 2 * (Math.PI - gap) : (u - 0.5) * Math.PI * 2;
      const ripple =
        Math.sin(angle * waves[1] + 0.8) * waves[0] * Math.pow(1 - v, 0.8) * (long > 0.2 ? 1 : 0.5);
      return ringPoint(
        {
          y: y + Math.abs(ripple) * 0.3 * (1 - v),
          x: swell(y, waist.x, hips.x) + ripple,
          z: swell(y, waist.z, hips.z) + ripple,
          back: swell(y, waist.back ?? waist.z, hips.back ?? hips.z) + ripple,
          square: 2.15,
        },
        angle,
      );
    },
    {
      hang: hangSkirt,
      closed: !open,
      patch: patch(options.pixels ?? 60, long * PIXELS.body * 1.1, painter, finish),
    },
  );
}

/** A band around the torso, such as a belt or sash. */
export function band(
  s: Sculpt,
  m: Measures,
  options: {
    readonly painter: Painter;
    readonly finish?: Finish;
    readonly y: number;
    readonly high: number;
    readonly grow: number;
    readonly thick?: number;
    /** How much lower the front hangs. */
    readonly dip?: number;
  },
): void {
  const { painter, finish, y, high, grow, thick = 0.012, dip = 0 } = options;
  const low = torsoAt(m, y - high / 2, grow);
  const up = torsoAt(m, y + high / 2, grow);
  const out = (ring: Ring, more: number): Ring => ({
    ...ring,
    x: ring.x + more,
    z: ring.z + more,
    back: (ring.back ?? ring.z) + more,
  });
  s.loft([out(low, -0.01), out(low, thick), out(up, thick), out(up, -0.01)], {
    around: 20,
    hang: hangTorso,
    patch: patch(48, Math.max(3, high * PIXELS.body * 1.6), painter, finish),
    ...(dip === 0
      ? {}
      : { warp: ([px, py, pz]: Point): Point => [px, py - dip * Math.max(0, pz) * 8, pz] }),
  });
}

/** Weights that follow the torso at the point's place, for things resting on it. */
export const onTorso = (y: number): Weights =>
  typeof hangTorso === 'string' ? [[hangTorso, 1]] : hangTorso([0, y, 0], 0, 0);
