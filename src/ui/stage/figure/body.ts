/**
 * The body: its measures for each build, and how torso, arms, hands, and
 * legs are shaped and hung on the bones. Clothes are the same shapes made a
 * little larger, so they always fit and bend with the body.
 *
 * Depends on: core/appearance.ts, sculpt.ts, skeleton.ts, paint.ts,
 * and pixels.ts (types).
 */
import type { Appearance } from '../../../core/appearance';
import type { Rgb } from '../pixels';
import { skin, skinRamp, tone, touched, type Dab, type Painter } from './paint';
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
  THUMB,
  UPPER_ARM,
  type Side,
} from './skeleton';

/** Where the bust is: its height, how far each side is from the middle, and its reach, in metres. */
export interface BustShape {
  readonly y: number;
  readonly x: number;
  readonly wide: number;
  readonly above: number;
  readonly below: number;
}

/** The size of a body: 1 is usual. */
export interface Measures {
  readonly chest: number;
  readonly waist: number;
  readonly hips: number;
  readonly limbs: number;
  readonly belly: number;
  /** How far the bust, or the muscles of a broad chest, stand out, in metres. */
  readonly bust: number;
  /** Where it is and how it is shaped. */
  readonly bustShape: BustShape;
  /** The size of the neck. */
  readonly neck: number;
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
    Omit<Measures, 'bust' | 'bustShape' | 'thighs' | 'shoulder' | keyof typeof BARE> & {
      readonly wide: number;
    }
  >
> = {
  slight: { chest: 0.92, waist: 0.88, hips: 0.92, limbs: 0.88, belly: 0, neck: 0.92, wide: 0.172 },
  average: { chest: 1, waist: 1, hips: 1, limbs: 1, belly: 0, neck: 1, wide: 0.184 },
  sturdy: { chest: 1.1, waist: 1.08, hips: 1.05, limbs: 1.14, belly: 0.008, neck: 1.1, wide: 0.2 },
  heavy: {
    chest: 1.13,
    waist: 1.3,
    hips: 1.17,
    limbs: 1.16,
    belly: 0.045,
    neck: 1.15,
    wide: 0.198,
  },
};

/** How a feminine body differs from a masculine one of the same build. */
const FEMININE = {
  chest: 0.9,
  waist: 0.82,
  hips: 1.13,
  limbs: 0.87,
  thighs: 1.2,
  shoulder: 0.87,
  neck: 0.85,
  /** Metres, before the build changes it. */
  bust: 0.036,
} as const;

/** The chest muscles of a broad body: flat, wide, and high. In metres. */
const PECTORALS = {
  y: 1.168,
  x: 0.072,
  wide: 0.086,
  above: 0.075,
  below: 0.05,
  out: 0.0135,
} as const;

/** The measures of a person. */
export function measure({ build, form }: Appearance): Measures {
  const { wide, ...size } = BUILD_SIZES[build];
  if (form === 'broad') {
    const bust = PECTORALS.out * size.chest;
    return { ...size, ...BARE, bust, bustShape: PECTORALS, thighs: 1, shoulder: wide };
  }
  return {
    ...size,
    ...BARE,
    chest: size.chest * FEMININE.chest,
    waist: size.waist * FEMININE.waist,
    hips: size.hips * FEMININE.hips,
    limbs: size.limbs * FEMININE.limbs,
    thighs: FEMININE.thighs,
    bust: FEMININE.bust * size.chest * size.chest,
    bustShape: BUST,
    neck: size.neck * FEMININE.neck,
    shoulder: wide * FEMININE.shoulder,
  };
}

/** The bust of a feminine body. */
const BUST: BustShape = { y: 1.128, x: 0.066, wide: 0.074, above: 0.105, below: 0.068 };
/** How far from the skin a layer stops following each side and spans both, in metres. */
const SPANS = { from: 0.012, to: 0.03 } as const;

/**
 * How far the bust pushes the front out at a place on the torso. Cloth close
 * to the skin follows it; thicker layers and armour bridge it in one curve,
 * which is always at least as far out, so layers never cut through each other.
 */
export function bustAt(m: Measures, x: number, y: number, grow: number): number {
  const { bustShape: shape } = m;
  const bump = (away: number): number => {
    const t = Math.max(0, 1 - away * away);
    return t * t * (3 - 2 * t);
  };
  const high = bump((y - shape.y) / (y > shape.y ? shape.above : shape.below));
  const side = bump((Math.abs(x) - shape.x * m.chest) / shape.wide);
  const spanned = Math.abs(x) < shape.x * m.chest ? 1 : side;
  const stiff = slide(SPANS.from, SPANS.to, grow);
  return m.bust * high * (side + (spanned - side) * stiff);
}

/** 1 in the middle, easing to 0 at a distance of 1. */
const soft = (squared: number): number => (squared >= 1 ? 0 : (1 - squared) * (1 - squared));

/** The back: a groove along the spine, and the shoulder blades beside it. In metres. */
const BACK = { spine: 0.007, blade: 0.006, from: 0.03 } as const;

/** How far the back stands out at a place on the torso. Thick layers bridge it. */
function backAt(x: number, y: number, grow: number): number {
  const groove = soft((x / 0.034) ** 2) * soft(((y - 1.12) / 0.17) ** 2) * BACK.spine;
  const blade = soft(((Math.abs(x) - 0.08) / 0.062) ** 2 + ((y - 1.185) / 0.075) ** 2) * BACK.blade;
  return (blade - groove) * (1 - slide(0.012, BACK.from, grow));
}

/** Collarbones, the pit of the throat, and the two cords of the neck, in metres off the skin. */
const THROAT = { bone: 0.0055, hollow: 0.0045, pit: 0.005, cord: 0.0035 } as const;

/** How far collarbones and neck stand out from the skin, `angle` from the front. */
function throatAt(angle: number, y: number): number {
  const a = Math.abs(angle);
  // The bone rises a little towards the shoulder.
  const bone = 1.281 + a * 0.006;
  const along = slide(0.1, 0.3, a) * (1 - slide(1.05, 1.4, a));
  // The cords run from behind the ears down to the pit of the throat.
  const cord = 0.24 + slide(1.295, 1.375, y) * 0.95;
  return (
    soft(((y - bone) / 0.0105) ** 2) * along * THROAT.bone -
    soft(((y - bone - 0.017) / 0.013) ** 2 + ((a - 0.75) / 0.5) ** 2) * THROAT.hollow -
    soft((a / 0.26) ** 2 + ((y - 1.293) / 0.018) ** 2) * THROAT.pit +
    soft(((a - cord) / 0.3) ** 2) * slide(1.29, 1.31, y) * THROAT.cord
  );
}

/** The rings of the bare torso, from the crotch to the neck. */
export function torsoRings(m: Measures): Ring[] {
  const { chest: c, waist: w, hips: h, belly, neck: n } = m;
  // Muscles add nothing to the ribs beneath; a bust does.
  const bust = m.bustShape === BUST ? m.bust : 0;
  const wide = m.shoulder / 0.184;
  return [
    { y: 0.74, x: 0.07 * h, z: 0.066 * h, square: 2.3 },
    { y: 0.79, x: 0.137 * h, z: 0.1 * h, back: 0.112 * h, square: 2.3 },
    { y: 0.87, x: 0.146 * h, z: 0.101 * h + belly * 0.6, back: 0.114 * h, square: 2.3 },
    { y: 0.965, x: 0.126 * w, z: 0.096 * w + belly, back: 0.092 * w, square: 2.3 },
    { y: 1.06, x: 0.142 * c, z: 0.106 * c + belly * 0.7, back: 0.1 * c, square: 2.4 },
    { y: 1.15, x: 0.164 * c, z: 0.112 * c + bust * 0.12, back: 0.112 * c, square: 2.5 },
    { y: 1.215, x: 0.18 * wide, z: 0.105 * c + bust * 0.08, back: 0.11 * c, square: 2.5 },
    { y: 1.262, x: 0.187 * wide, z: 0.09, back: 0.098, square: 2.3 },
    { y: 1.286, x: 0.171 * wide, z: 0.079, back: 0.086, square: 2.2 },
    { y: 1.305, x: 0.136 * wide, z: 0.071, back: 0.078, square: 2.1 },
    { y: 1.328, x: 0.03 + 0.056 * n, z: 0.012 + 0.05 * n, back: 0.018 + 0.05 * n },
    { y: 1.352, x: 0.061 * n, z: 0.057 * n, back: 0.062 * n },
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
    const fore = slide(UPPER_ARM - 0.036, UPPER_ARM + 0.036, down);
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
    const thigh = slide(JOINT.knee - 0.046, JOINT.knee + 0.046, y);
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
  /** How many times as fine as usual its picture is, for links and other small things. */
  readonly fine?: number;
  /** Bare skin: shows collarbones and the cords of the neck, painted twice as finely and by height. */
  readonly bare?: boolean;
}

/** Heights of the extra rows that shape the bust, and the muscles of a broad chest. */
const BUST_ROWS = [1.085, 1.11, 1.13, 1.175, 1.195] as const;
const PECTORAL_ROWS = [1.127, 1.18] as const;
/** Heights of the extra rows that shape collarbones and neck. */
const THROAT_ROWS = [1.274, 1.295, 1.316] as const;
/** Garments lie closer to the skin towards the top of the neck: from this height, to this share. */
const NECK_FIT = { from: 1.3, to: 1.345, share: 0.3 } as const;

/** Makes a torso, or a garment that follows it. */
export function torso(s: Sculpt, m: Measures, options: TorsoOptions): void {
  const { painter, finish, grow = 0, from = 0.74, to = 1.352, warp, bare, fine = 1 } = options;
  const thick = typeof grow === 'number' ? () => grow : grow;
  const more = (y: number): number =>
    offSkin(m, thick(y)) * (1 - (1 - NECK_FIT.share) * slide(NECK_FIT.from, NECK_FIT.to, y));
  // Chest and throat need more rows to be round.
  const curved = m.bustShape === BUST;
  // Thick layers bridge the muscles, so they do without.
  const close = more(BUST.y) < SPANS.to;
  const extra = [
    ...(curved ? BUST_ROWS : close ? PECTORAL_ROWS : []),
    ...(bare ? THROAT_ROWS : []),
  ];
  const shaped = [...torsoRings(m), ...extra.map((y) => skinAt(m, y))];
  const inside = shaped
    .sort((a, b) => a.y - b.y)
    .filter((ring) => ring.y > from + 0.012 && ring.y < to - 0.012);
  const rings = [skinAt(m, from), ...inside, skinAt(m, to)].map((ring) => {
    const off = more(ring.y);
    return {
      ...ring,
      x: ring.x + off,
      z: ring.z + off,
      back: (ring.back ?? ring.z) + off,
    };
  });
  // Clothes may open at the neck, so they never hide bare skin.
  const layer = { around: 'torso', thick: more };
  if (!bare) s.cover(layer, from, to);
  s.loft(rings, {
    ...(bare ? {} : { layer }),
    around: (bare && from < BARE_NECK) || curved ? 28 : 20,
    hang: hangTorso,
    upright: bare ?? false,
    patch: patch(
      (bare ? 96 : 48) * fine,
      (to - from) * PIXELS.body * (bare ? 2.2 : 1.1) * fine,
      painter,
      finish,
    ),
    warp: (point, u, v) => {
      const [x, y, z] = point;
      const stand = z > 0 ? bustAt(m, x, y, more(y)) : -backAt(x, y, more(y));
      let out: Point = [x, y, z + stand];
      if (bare && y > 1.25) {
        const angle = Math.atan2(x, z);
        const skinned = throatAt(angle, y);
        out = [x + Math.sin(angle) * skinned, y, out[2] + Math.cos(angle) * skinned];
      }
      return warp ? warp(out, u, v) : out;
    },
  });
}

/** The half width of a bare arm, `down` metres from the shoulder. */
export function armSize(m: Measures, down: number): number {
  const sizes: readonly (readonly [number, number])[] = [
    [-0.036, 0.02],
    [-0.018, 0.037],
    [0, 0.0505],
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

/** How far the point of the elbow and the kneecap stand out, in metres, and how far they reach. */
const ELBOW = { out: 0.006, reach: 0.034 } as const;
const KNEE = { out: 0.007, reach: 0.045 } as const;
/** How much the calf swells behind, in metres. */
const CALF = 0.009;

/**
 * Evenly spaced places from one end of a limb to the other, moved so that
 * some sit on and beside its joint, where it needs them to keep its shape
 * when bent. Places are only added where there are too few.
 */
function limbRows(from: number, to: number, rows: number, joint: number, reach: number): number[] {
  const list = Array.from({ length: rows + 1 }, (_, i) => from + (to - from) * (i / rows));
  const gap = Math.abs(to - from) / rows;
  const moved = new Set([0, rows]);
  for (const wanted of [joint, joint - reach, joint + reach]) {
    if (wanted < Math.min(from, to) + gap / 3 || wanted > Math.max(from, to) - gap / 3) continue;
    let nearest = -1;
    for (let i = 0; i <= rows; i++) {
      const far = Math.abs((list[i] as number) - wanted);
      if (moved.has(i) || far > gap * 0.7) continue;
      if (nearest < 0 || far < Math.abs((list[nearest] as number) - wanted)) nearest = i;
    }
    if (nearest < 0) list.push(wanted);
    else {
      list[nearest] = wanted;
      moved.add(nearest);
    }
  }
  return list.sort((a, b) => (a - b) * Math.sign(to - from));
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
  /** How many times as fine as usual its picture is. */
  readonly fine?: number;
  /** Turns its open upper edge in by this much, in metres, so that it shows how thick it is. */
  readonly lip?: number;
}

/** Where arms and sleeves begin, in metres down from the shoulder joint: just under the slope of the neck. */
const SLEEVE_TOP = -0.02;

/** The ring around an arm, `down` metres from the shoulder, for something `more` metres off the skin. */
export function armRing(m: Measures, down: number, more: number): Ring {
  const size = armSize(m, down) + more;
  const point = soft(((down - UPPER_ARM) / ELBOW.reach) ** 2) * ELBOW.out;
  return { y: -down, x: size * 0.96, z: size * 1.06, back: size * 1.06 + point };
}

/** The ring around a leg at a height, for something `more` metres off the skin. */
export function legRing(m: Measures, y: number, more: number): Ring {
  const size = legSize(m, y) + more;
  const cap = soft(((y - JOINT.knee - 0.008) / KNEE.reach) ** 2) * KNEE.out;
  const calf = soft(((y - 0.3) / 0.13) ** 2) * CALF;
  // The calf sits behind the shin bone, the thigh a little in front.
  const lean = y < JOINT.knee ? -0.012 : 0.004;
  return { y, x: size * 0.96, z: size + cap, back: size + calf, cz: lean };
}

/** Makes something that wraps both arms, such as sleeves. */
export function sleeves(s: Sculpt, m: Measures, options: SleeveOptions): void {
  const {
    painter,
    finish,
    from = SLEEVE_TOP,
    to = 0.445,
    grow = 0,
    rows = 9,
    around = 10,
    fine = 1,
    lip: turnedIn,
  } = options;
  const thick = typeof grow === 'number' ? () => grow : grow;
  const more = (down: number): number =>
    offArm(m) + (m.pressed ? Math.min(PRESSED_SLEEVE, thick(down)) : thick(down));
  const worn = patch(around * 1.8 * fine, (to - from) * PIXELS.body * 1.1 * fine, painter, finish);
  const rings: Ring[] = [];
  for (const down of limbRows(to, from, rows, UPPER_ARM, ELBOW.reach)) {
    rings.push(armRing(m, down, more(down)));
  }
  // Closed at the hand end, so nobody can look up a sleeve.
  const lip = rings[0] as Ring;
  rings.unshift({ ...lip, y: lip.y + 0.012, x: lip.x * 0.6, z: lip.z * 0.6 });
  if (from < 0) rings.push({ y: -from + 0.007, x: 0, z: 0 });
  else if (turnedIn && !s.far) rings.push(armRing(m, from + 0.001, more(from) - turnedIn));
  for (const side of SIDES) {
    const layer = { around: `arm${side}`, thick: (y: number): number => more(-y) };
    s.cover(layer, -to, -from);
    s.within(armSpace(side, m.shoulder), () => {
      s.loft(rings, { around, hang: hangArm(side), patch: worn, layer });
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
  /** How many times as fine as usual its picture is. */
  readonly fine?: number;
  /** Turns its upper edge in by this much, in metres, so that it shows how thick it is. */
  readonly lip?: number;
}

/** Makes something that wraps both legs, such as hose. */
export function leggings(s: Sculpt, m: Measures, options: LeggingOptions): void {
  const { painter, finish, from = 0.06, to = 0.86, grow = 0, rows = 7, fine = 1, lip } = options;
  const more = typeof grow === 'number' ? () => grow : grow;
  const worn = patch(20 * fine, (to - from) * PIXELS.body * fine, painter, finish);
  const rings: Ring[] = [];
  for (const y of limbRows(from, to, rows, JOINT.knee, KNEE.reach)) {
    rings.push(legRing(m, y, more(y)));
  }
  if (lip && !s.far) rings.push(legRing(m, to - 0.001, more(to) - lip));
  for (const side of SIDES) {
    const layer = { around: `leg${side}`, thick: more };
    s.cover(layer, from, to);
    s.within(legSpace(side), () => {
      s.loft(rings, { around: 10, hang: hangLeg(side), patch: worn, layer });
    });
  }
}

/** The four fingers, from the first to the little one: place across the hand, length, and half thickness, in metres. */
const FINGERS: readonly (readonly [number, number, number])[] = [
  [0.0325, 0.076, 0.0116],
  [0.011, 0.084, 0.012],
  [-0.0105, 0.079, 0.0116],
  [-0.031, 0.062, 0.0102],
];
/** Where fingers leave the palm, in metres below the wrist. */
const KNUCKLES = 0.074;

/** The size of the hands. Slighter people have slighter ones, but never so small that a grip looks loose. */
const handSize = (m: Measures): number => 0.62 + 0.38 * m.limbs;

/** The rings of a palm, from the knuckles to the wrist, `g` metres larger. */
function palmRings(m: Measures, g: number): Ring[] {
  const k = handSize(m);
  return [
    { y: -0.088, x: 0.009 * k + g, z: 0.038 * k + g, square: 2.8 },
    { y: -0.08, x: 0.0165 * k + g, z: 0.0435 * k + g, square: 2.8 },
    { y: -0.058, x: 0.0205 * k + g, z: 0.044 * k + g, square: 2.7 },
    { y: -0.028, x: 0.0225 * k + g, z: 0.038 * k + g, square: 2.4 },
    { y: -0.006, x: 0.0235 * k + g, z: 0.0295 * k + g },
    { y: 0.016, x: 0.0262 * m.limbs + g, z: 0.029 * m.limbs + g },
    { y: 0.034, x: 0.0262 * m.limbs + g, z: 0.029 * m.limbs + g },
  ];
}

/** The ring around a palm at a height below the wrist, for something `grow` metres off it. */
export function palmRing(m: Measures, y: number, grow: number): Ring {
  const rings = palmRings(m, grow);
  const i = Math.max(0, Math.min(rings.length - 2, rings.findIndex((ring) => ring.y > y) - 1));
  const [a, b] = [rings[i] as Ring, rings[i + 1] as Ring];
  return { ...ringAt(rings, i + Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)))), y };
}

/** Makes both hands, bare or gloved. Fingers can close around things. */
export function hands(
  s: Sculpt,
  m: Measures,
  painter: Painter,
  finish: Finish = {},
  grow = 0,
  /** Fingers painted in their own way, and the size of their picture in pixels. */
  own?: { readonly painter: Painter; readonly size: readonly [number, number] },
  /** How many times as fine as usual the picture of the palm is. */
  fine = 1,
): void {
  const palm = patch(14 * fine, 9 * fine, painter, finish);
  const finger = own ? patch(...own.size, own.painter) : patch(7, 9, painter, finish);
  const k = handSize(m);
  const g = grow;
  for (const side of SIDES) {
    s.within(handSpace(side, m.shoulder), () => {
      // The wrist bends between forearm and hand, so no edge shows.
      const wrist: Hang = ([, y]) => {
        const arm = slide(-0.022, 0.03, y);
        return [
          [`foreArm${side}`, arm],
          [`hand${side}`, 1 - arm],
        ];
      };
      s.loft(palmRings(m, g), { around: 8, hang: wrist, patch: palm });
      const hang: Hang = ([, y]) => {
        const tip = 1 - slide(-0.132, -0.114, y);
        const base = slide(-0.088, -0.07, y);
        return [
          [`tips${side}`, tip],
          [`fingers${side}`, (1 - tip) * (1 - base)],
          [`hand${side}`, base],
        ];
      };
      for (const [z, long, thick] of FINGERS) {
        const end = KNUCKLES + long;
        s.tube(
          [
            [0.002, -KNUCKLES + 0.008, z * k * 0.95],
            [0.001, -KNUCKLES - long * 0.34, z * k],
            [-0.003, -KNUCKLES - long * 0.68, z * k],
            [-0.0095, -end, z * k * 0.95],
          ],
          (v) => {
            // A little thicker at the joints, and rounded at the tip.
            const size = thick * k * (1 - v * 0.2) * (v > 0.95 ? 0.72 : 1) + g;
            return [size, size * 0.94];
          },
          { hang, patch: finger, rows: 3, around: 5, buried: true },
        );
      }
      // The thumb, from the thick muscle at its root.
      s.tube(
        [
          [0, -0.014, 0.018 * k],
          [-0.01, -0.036, 0.043 * k],
          [-0.018, -0.062, 0.058 * k],
          [-0.026, -0.088, 0.06 * k],
        ],
        (v) => {
          const size = (0.0185 - v * 0.0065) * k * (v > 0.95 ? 0.75 : 1) + g;
          return [size, size * 0.95];
        },
        {
          hang: ([, y]) => {
            const tip = 1 - slide(THUMB[1][1] - 0.006, THUMB[1][1] + 0.006, y);
            const root = slide(THUMB[0][1] - 0.006, THUMB[0][1] + 0.01, y);
            return [
              [`thumbTip${side}`, tip],
              [`thumb${side}`, (1 - tip) * (1 - root)],
              [`hand${side}`, root],
            ];
          },
          patch: finger,
          rows: 3,
          around: 5,
          buried: true,
        },
      );
    });
  }
}

/** The painter for bare hands: blood shows at the knuckles and finger tips. */
export const bareHands = (hex: string): Painter =>
  skin(hex, 0.66, (at) => (at.v < 0.16 || at.v > 0.86 ? -0.06 : 0));

/** The painter for bare arms, drawn from just above the elbow. */
export const bareArms = (hex: string): Painter =>
  skin(hex, 0.64, (at) => (Math.abs(at.u - 0.5) > 0.3 ? -0.2 * slide(0.6, 0.85, at.v) : 0));

/** The painter for bare legs: warm knees, and light along the shin. */
export const bareLegs = (hex: string): Painter =>
  skin(hex, 0.64, (at) => {
    const front = slide(0.3, 0.05, Math.abs(at.u - 0.5));
    const knee = soft(((at.v - 0.47) / 0.07) ** 2);
    return knee > 0.1 ? -0.09 * knee * front : front * 0.08;
  });

/** The painter for bare feet: dark lines between the toes. */
export const bareFeet = (hex: string): Painter =>
  skin(hex, 0.64, (at) =>
    at.v > 0.86 && Math.abs(at.u - 0.5) < 0.26 && at.x % 2 === 0 ? -0.15 : 0,
  );

/** Where bare skin of the neck ends, inside the head, in metres above the ground. */
export const BARE_TOP = 1.4;
/** Where it begins under clothes that close at the neck. */
export const BARE_NECK = 1.285;

/** The painter for the neck and chest, for a torso that is `bare` from a height up. */
export const bareChest = (hex: string, from: number): Painter =>
  skin(hex, 0.62, (at) => {
    const y = from + at.v * (BARE_TOP - from);
    const a = Math.abs(at.u - 0.5) * Math.PI * 2;
    const along = slide(0.1, 0.3, a) * (1 - slide(1.05, 1.4, a));
    const bone = 1.281 + a * 0.006;
    // Light on the bones, shade above them, in the pit of the throat, and under the chin.
    return (
      soft(((y - bone) / 0.009) ** 2) * along * 0.2 -
      soft(((y - bone - 0.015) / 0.011) ** 2) * along * 0.24 -
      soft((a / 0.25) ** 2 + ((y - 1.292) / 0.014) ** 2) * 0.26 -
      slide(1.345, 1.385, y) * 0.16
    );
  });

/** The shape of a foot from heel to toe: place, half width, height, and middle in X, in metres. */
const FOOT: readonly (readonly [number, number, number, number])[] = [
  [-0.066, 0.0, 0.05, 0],
  [-0.06, 0.03, 0.075, 0],
  [-0.02, 0.042, 0.112, 0],
  [0.03, 0.044, 0.104, 0.002],
  [0.08, 0.052, 0.074, 0.005],
  [0.13, 0.05, 0.058, 0.005],
  [0.165, 0.032, 0.046, 0.001],
  [0.18, 0.0, 0.03, 0],
];

/** Where the sole of a shoe begins: the cosine of the angle from the top of the foot. */
export const SOLE = -0.55;

/** Makes both feet in shoes. `toe` stretches the tip. */
export function feet(
  s: Sculpt,
  painter: Painter,
  options: {
    finish?: Finish;
    toe?: number;
    grow?: number;
    sole?: string;
    thick?: number;
    /** How many times as fine as usual its picture is. */
    fine?: number;
  } = {},
): void {
  const { finish, toe = 0, grow = 0, sole = '#3a2a20', thick = 0.018, fine = 1 } = options;
  const soleRamp = skinRamp(sole);
  // The underside and a rim around it are the sole.
  const isSole = (dab: Dab): boolean => Math.cos((dab.u - 0.5) * Math.PI * 2) < SOLE;
  const paint = (dab: Dab): Rgb | null =>
    isSole(dab) ? tone(soleRamp, 0.35 + dab.v * 0.2, dab) : painter(dab);
  const { touch } = painter;
  const top = patch(
    16 * fine,
    14 * fine,
    touch ? touched(paint, (dab) => (isSole(dab) ? { high: 1.5 } : touch(dab))) : paint,
    finish,
  );
  const g = grow;
  const last = FOOT.length - 1;
  const rings = FOOT.map(([z, ...rest], i) => {
    const more = i === last ? toe : i === last - 1 ? toe * 0.5 : 0;
    return [z + more, ...rest] as const;
  });
  for (const side of SIDES) {
    s.within(legSpace(side), () => {
      s.surface(
        10,
        rings.length - 1,
        (u, v) => {
          const [z, half, high, cx] = rings[Math.round(v * (rings.length - 1))] as (typeof FOOT)[0];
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

/** The foot at a place from heel to toe: half its width, its height, and its middle. */
export function footRing(z: number): { half: number; high: number; middle: number } {
  const list = (pick: (ring: (typeof FOOT)[number]) => number): number =>
    at(
      FOOT.map((ring) => [ring[0], pick(ring)] as const),
      z,
    );
  return { half: list((r) => r[1]), high: list((r) => r[2]), middle: list((r) => r[3]) };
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
  /** How many times as fine as usual its picture is. */
  readonly fine?: number;
  /** Turns the hem in by this much, in metres, so that it shows how thick it is. */
  readonly lip?: number;
}

/** How far wide thighs push whatever hangs around them out at the hips, in metres from the middle. */
export const hipReach = (m: Measures): number => HIP_WIDE + legSize(m, 0.76) * 0.96 + m.under;

/** Makes a skirt, the lower part of a robe, or the tails of a coat. */
export function skirt(s: Sculpt, m: Measures, options: SkirtOptions): void {
  const { painter, finish, top = 0.96, hem, grow = 0.012, open, fine = 1 } = options;
  // Folds are pressed nearly flat under another layer.
  const loose = options.waves ?? [0.012, 7];
  const waves = [m.pressed ? loose[0] * 0.3 : loose[0], loose[1]] as const;
  // Never narrower than the skirts beneath.
  const beneath = m.spread > 0 ? m.spread * Math.max(0, 0.87 - hem) + 0.006 : 0;
  const flare = Math.max(options.flare, beneath);
  const long = top - hem;
  const { rows: plainRows = Math.max(3, Math.round(long / 0.1)), around = 26 } = options;
  // The turned-in hem is one more row, below the others, with a sliver of the picture.
  const lip = s.far ? 0 : (options.lip ?? 0);
  const rows = plainRows + (lip ? 1 : 0);
  const climb = (v: number): number => (lip ? Math.max(0, (v * rows - 1) / plainRows) : v);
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
  // A skirt that goes all the way round hides the hips.
  if (!open) s.cover({ around: 'torso', thick: () => Infinity }, hem, top);
  s.surface(
    around,
    rows,
    (u, row) => {
      const v = climb(row);
      const inward = lip && row * rows < 0.5 ? lip : 0;
      const y = hem + long * v;
      const gap = open ? open[1] + (open[0] - open[1]) * v : 0;
      const angle = open ? Math.PI + (u - 0.5) * 2 * (Math.PI - gap) : (u - 0.5) * Math.PI * 2;
      const ripple =
        Math.sin(angle * waves[1] + 0.8) * waves[0] * Math.pow(1 - v, 0.8) * (long > 0.2 ? 1 : 0.5);
      return ringPoint(
        {
          y: y + Math.abs(ripple) * 0.3 * (1 - v),
          x: swell(y, waist.x, hips.x) + ripple - inward,
          z: swell(y, waist.z, hips.z) + ripple - inward,
          back: swell(y, waist.back ?? waist.z, hips.back ?? hips.z) + ripple - inward,
          square: 2.15,
        },
        angle,
      );
    },
    {
      hang: hangSkirt,
      closed: !open,
      rise: climb,
      patch: patch((options.pixels ?? 60) * fine, long * PIXELS.body * 1.1 * fine, painter, finish),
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
    /** The size of its picture in pixels, all the way round and over both edges. */
    readonly size?: readonly [number, number];
  },
): void {
  const { painter, finish, y, high, grow, thick = 0.012, dip = 0 } = options;
  const { size = [48, Math.max(3, high * PIXELS.body * 1.6)] } = options;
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
    patch: patch(...size, painter, finish),
    ...(dip === 0
      ? {}
      : { warp: ([px, py, pz]: Point): Point => [px, py - dip * Math.max(0, pz) * 8, pz] }),
  });
}

/** Weights that follow the torso at the point's place, for things resting on it. */
export const onTorso = (y: number): Weights =>
  typeof hangTorso === 'string' ? [[hangTorso, 1]] : hangTorso([0, y, 0], 0, 0);
