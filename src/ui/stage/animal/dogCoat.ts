/**
 * The coat of a finely sculpted dog. Each pixel is painted from where it is
 * on the animal (which part, how high, how far along, and which way the fur
 * lies there), so streaks follow the fur and markings sit where they belong.
 *
 * It is its own file because the fine body (dogFine.ts) and the fine face
 * (dogFace.ts) both paint with it, and a coat can be tuned here without
 * touching a shape.
 *
 * Depends on: core/animals.ts, dogForm.ts, dogRig.ts (types), wolfFace.ts (scars),
 * figure/paint.ts, pixels.ts, random.ts.
 */
import type { DogLooks } from '../../../core/animals';
import { ramp, speck, tone, type Dab, type Ramp } from '../figure/paint';
import { mix, rgb, type Rgb } from '../pixels';
import { hash } from '../random';
import { slide } from './dogForm';
import type { BeastLooks, Wild } from './dogRig';
import { faceScar, flankScar } from './wolfFace';

/** A part of a dog, for its coat. */
export type CoatPart = 'body' | 'neck' | 'head' | 'muzzle' | 'jaw' | 'leg' | 'paw' | 'ear' | 'tail';

/** Where on the dog a pixel is. */
export interface Place {
  readonly part: CoatPart;
  /** 0 underneath, 1 on top. On a leg, 0 inside and 1 outside. */
  readonly high: number;
  /** Along the part, 0 to 1: tail to chest, nape to nose, top of a leg to its paw, root to tip. */
  readonly along: number;
  /** The fur here, in metres: across the way it lies, and along it. */
  readonly grain: readonly [number, number];
  /** Shading sculpted in paint: below 0 for hollows, above for what catches the light. */
  readonly light?: number;
  /** How much more (or, below 0, less) of the markings show here than is usual for the part. */
  readonly warm?: number;
  /** How strongly grey wisps show here, 0 to 1. */
  readonly grey?: number;
  /** A patch of the palest colour, whatever the coat: 1 in its middle. */
  readonly spot?: number;
  /**
   * On the head, where the place is, in skull radii from the middle of the
   * skull: how far to either side, how far up, and how far forward. Markings of
   * a face (a blaze, a mask, a cap) are laid out with it.
   */
  readonly head?: readonly [number, number, number];
  /** Whether it is on the left side of the animal, where that matters. */
  readonly left?: boolean;
}

/** Paints the coat at a place. */
export type Coat = (place: Place, at: Dab) => Rgb;

/** The width of a brindle streak, and its usual length, in metres. */
const STREAK = { wide: 0.005, long: 0.04 } as const;
/** How far streaks wander sideways along their length, in streak widths. */
const WANDER = 1.7;
/** The size of a tuft of fur, across and along, in metres. */
const TUFT = { wide: 0.007, long: 0.022 } as const;
/** How much of a brindle coat is streaked on each part, 0 to 1. */
const BRINDLE: Readonly<Record<CoatPart, number>> = {
  body: 0.4,
  neck: 0.38,
  head: 0.36,
  muzzle: 0.04,
  jaw: 0.04,
  leg: 0.42,
  paw: 0.02,
  ear: 0.1,
  tail: 0.3,
};
/** Smooth noise from 0 to 1 that never repeats: a coat is painted by place, so it need not tile. */
function noise(x: number, y: number, salt: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const u = fx * fx * (3 - 2 * fx);
  const top = hash(ix, iy, salt);
  const bottom = hash(ix, iy + 1, salt);
  const upper = top + (hash(ix + 1, iy, salt) - top) * u;
  const lower = bottom + (hash(ix + 1, iy + 1, salt) - bottom) * u;
  return upper + (lower - upper) * fy * fy * (3 - 2 * fy);
}

/** A colour as text, for ramps of colours mixed here. */
const hex = (colour: Rgb): string =>
  `#${colour.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;

/** Fine fur: how bright a tuft is, from -0.5 to 0.5. */
const tuft = ([across, alongs]: readonly [number, number], at: Dab): number =>
  (noise(across / TUFT.wide, alongs / TUFT.long, 21) - 0.5) * 0.2 + speck(at, 4) * 0.035;

/**
 * Brindle: a dark coat with fine, broken, wandering streaks of a warmer
 * colour along the fur, in two strengths so that it is mottled, not striped.
 */
function brindle(looks: DogLooks): Coat {
  const dark = ramp(looks.main);
  const warm = ramp(looks.second);
  const between = ramp(hex(mix(rgb(looks.main), rgb(looks.second), 0.5)));
  const grey = ramp(hex(mix(rgb(looks.main), rgb(looks.pale), 0.42)));
  const pale = ramp(looks.pale);
  return (place, at) => {
    const [across, alongs] = place.grain;
    const fur = tuft(place.grain, at);
    const value = 0.5 + fur + (place.high - 0.5) * 0.2 + (place.light ?? 0);
    if ((place.spot ?? 0) > 0.5 + fur) return tone(pale, value + 0.14, at, 0.2);
    const wander =
      (noise(across / 0.045, alongs / 0.06, 8) - 0.5) * WANDER * 2 +
      (noise(across / 0.016, alongs / 0.02, 5) - 0.5) * 0.9;
    const lane = across / STREAK.wide + wander;
    const streak =
      noise(lane, alongs / STREAK.long, 3) * 0.62 +
      noise(lane * 0.47 + 9, alongs / (STREAK.long * 2.2), 13) * 0.38;
    // The spine and the belly are darker than the sides.
    const sides =
      place.part === 'body' || place.part === 'neck' ? 0.1 - Math.abs(place.high - 0.55) * 0.3 : 0;
    const much = BRINDLE[place.part] + (place.warm ?? 0) + sides;
    const shown = streak + (much - 0.5) * 0.8;
    if (place.grey) {
      const wisp = noise(across / 0.005, alongs / 0.04, 31);
      if (wisp > 1 - place.grey * 0.62) return tone(grey, value + 0.06, at, 0.2);
    }
    if (shown > 0.62) return tone(warm, value - 0.06, at, 0.22);
    if (shown > 0.52) return tone(between, value - 0.06, at, 0.3);
    return tone(dark, value - 0.06 + slide(0.3, 0.52, shown) * 0.1, at, 0.22);
  };
}

/** A colour of a patched coat: its three, and `faded`, the palest greyed toward the darkest. */
type Shade = 'main' | 'second' | 'pale' | 'faded';
/** How far `faded` is from the palest colour toward the darkest. */
const FADED = 0.34;
/** How much of the play of tufts shows in a coat of whole patches: its markings are the detail. */
const PATCH_TUFT = 0.12;

/** A coat in whole patches of its colours: `pick` says which colour is where. */
function patches(looks: DogLooks, pick: (place: Place, at: Dab) => Shade): Coat {
  const shades: Readonly<Record<Shade, Ramp>> = {
    main: ramp(looks.main),
    second: ramp(looks.second),
    pale: ramp(looks.pale),
    faded: ramp(hex(mix(rgb(looks.pale), rgb(looks.second), FADED))),
  };
  return (place, at) => {
    const value =
      0.5 + tuft(place.grain, at) * PATCH_TUFT + (place.high - 0.5) * 0.2 + (place.light ?? 0);
    const colour = (place.spot ?? 0) > 0.5 ? 'pale' : pick(place, at);
    // No dithering: a coat of whole colours is shaded in clean steps.
    return tone(shades[colour], value, at, 0);
  };
}

/** A ragged edge for patches, as fur makes: from -0.5 to 0.5. */
const ragged = ([across, alongs]: readonly [number, number]): number =>
  (noise(across / 0.02, alongs / 0.02, 5) - 0.5) * 0.7 +
  (noise(across / 0.006, alongs / 0.009, 6) - 0.5) * 0.3;

/** Small specks scattered through a coat: how strongly one shows at a place, 0 to 1. */
const specks = ([across, alongs]: readonly [number, number], size: number): number =>
  noise(across / size, alongs / size, 9) * 0.7 +
  noise(across / size / 2.3, alongs / size / 2.3, 17) * 0.3;

/** A blaze, patches, and specks (the patched coat), as shares of the skull and of the body. */
const PATCHED = {
  /** Half the width of the blaze at the back of the skull, and how much wider it is at the brow. */
  blaze: [0.16, 0.2],
  /** How far down the cheeks the patches over the eyes come, and how far forward and back. */
  low: -0.4,
  fore: 0.97,
  aft: -0.82,
  /** How much of the tail is dark, from its root. */
  tail: 0.36,
  /** The size of a speck in metres, and how rare specks are on the body, the legs, and the muzzle (1 is none). */
  speck: 0.011,
  rare: { body: 0.88, leg: 0.84, muzzle: 0.72 },
} as const;

/** A dark back, a greying face, and a pale chest and feet (the saddle coat). */
const SADDLE = {
  /** How high on the body the dark back begins, and how high on the neck. */
  back: 0.6,
  nape: 0.72,
  /** How high on the skull the dark cap begins at the brow, and at the nape. */
  cap: [0.74, 0.2],
  /** How much lower the cap comes down the sides of the skull, behind the eyes. */
  sides: 0.3,
  /** Below this on the head, the pale of the throat. */
  throat: -0.56,
  /** How far down a leg the pale foot begins. */
  sock: 0.84,
} as const;

/** Every coat. Each is laid out from the place on the dog, with edges as ragged as fur. */
const COATS: Readonly<Record<DogLooks['coat'], (looks: DogLooks) => Coat>> = {
  brindle,
  // Pale, with dark ears, dark patches over the eyes with a wide blaze between, a dark root
  // to the tail, and a few small specks.
  patched: (looks) =>
    patches(looks, (place) => {
      const { part, high, along, head } = place;
      const edge = ragged(place.grain);
      const dots = specks(place.grain, PATCHED.speck);
      if (part === 'ear') return 'second';
      if (part === 'muzzle' || part === 'jaw') {
        // Speckled most where the muzzle leaves the face.
        const rare = PATCHED.rare.muzzle + slide(0.78, 0.95, along) * 0.2;
        return dots > rare + 0.08 ? 'second' : dots > rare ? 'faded' : 'pale';
      }
      if (head) {
        const [x, y, z] = head;
        const blaze = PATCHED.blaze[0] + PATCHED.blaze[1] * slide(-0.3, 0.75, z);
        const dark =
          x > blaze + edge * 0.14 &&
          y > PATCHED.low + edge * 0.2 &&
          z < PATCHED.fore + edge * 0.1 &&
          z > PATCHED.aft + edge * 0.2;
        if (dark) return 'second';
        return dots > 0.9 ? 'faded' : 'main';
      }
      if (part === 'tail') return along < PATCHED.tail + edge * 0.12 ? 'second' : 'main';
      if (part === 'paw') return 'main';
      const rare = part === 'leg' ? PATCHED.rare.leg - along * 0.06 : PATCHED.rare.body;
      // Specks are fewer along the back, and a few of them are dark.
      const shown = dots - (part === 'body' ? slide(0.6, 0.9, high) * 0.05 : 0);
      return shown > rare + 0.1 ? 'second' : shown > rare ? 'faded' : 'main';
    }),
  // Dark along the back and over the skull, warm below, with a pale chest and throat, pale
  // feet, and a face going grey from the nose.
  saddle: (looks) =>
    patches(looks, (place) => {
      const { part, high, along, head } = place;
      const edge = ragged(place.grain);
      if (part === 'paw') return 'pale';
      if (part === 'leg') return along > SADDLE.sock + edge * 0.1 ? 'pale' : 'main';
      if (part === 'ear') return along < 0.12 + edge * 0.1 ? 'main' : 'second';
      if (part === 'jaw') return 'pale';
      if (part === 'muzzle') {
        // Grey from the nose and the lips back; the bridge keeps its colour longest.
        const grey = slide(0.84, 0.97, along) + (1 - slide(0.3, 0.7, high)) + edge * 0.5;
        return grey > 0.9 ? 'pale' : grey > 0.42 ? 'faded' : 'main';
      }
      if (head) {
        const [x, y, z] = head;
        if (y < SADDLE.throat + edge * 0.16) return 'pale';
        const cap = SADDLE.cap[1] + (SADDLE.cap[0] - SADDLE.cap[1]) * slide(-0.5, 0.45, z);
        // The cap comes lower down the sides of the skull, behind the eyes.
        const sides = slide(0.55, 0.95, x) * (1 - slide(0.3, 0.6, z)) * SADDLE.sides;
        if (y > cap - sides + edge * 0.2) return 'second';
        // Grey around the mouth.
        return z > 0.5 && y < -0.3 + edge * 0.2 ? 'faded' : 'main';
      }
      if (part === 'tail') return high > 0.4 + edge * 0.3 ? 'second' : 'main';
      if (part === 'neck') {
        if (high < 0.4 + edge * 0.2) return 'pale';
        return high > SADDLE.nape + edge * 0.2 ? 'second' : 'main';
      }
      if (high < 0.36 + edge * 0.14 && along > 0.72 + edge * 0.1) return 'pale';
      if (high < 0.14) return 'pale';
      return high > SADDLE.back + edge * 0.24 ? 'second' : 'main';
    }),
};

/** How long and wide the banded guard hairs of a wolf's coat are, in metres. */
const GUARD = { wide: 0.011, long: 0.06 } as const;

/**
 * Grizzled: the coat of a wolf. Dark guard hairs lie along the back over a
 * paler coat, thinning out down the sides; legs, belly, cheeks, and the sides
 * of the muzzle are pale, and the brow and the bridge of the nose dark.
 */
function grizzled(looks: DogLooks, wild: Wild): Coat {
  const main = ramp(looks.main);
  const dark = ramp(looks.second);
  const pale = ramp(looks.pale);
  const dusk = ramp(hex(mix(rgb(looks.main), rgb(looks.second), 0.55)));
  const wan = ramp(hex(mix(rgb(looks.main), rgb(looks.pale), 0.55)));
  const skin = ramp('#a87c74');
  /** From -1 (pale) over 0 (the main colour) to 1 (dark). */
  const shadeAt = ({ part, high, along, head }: Place): number => {
    if (head) {
      const [x, y, z] = head;
      // Pale cheeks, lips, and spots over the eyes; a dark brow that runs down the nose.
      const cheek = slide(0.12, -0.3, y) * slide(-0.5, 0.2, z);
      const brow = slide(0.45, 0.8, y) * (1 - slide(0.6, 0.95, z) * 0.4);
      const bridge = slide(0.9, 1.2, z) * slide(0.34, 0.1, x) * slide(-0.1, 0.1, y);
      const round = slide(0.42, 0.2, Math.hypot(x - 0.5, y - 0.24, z - 0.72));
      const spot = slide(0.26, 0.12, Math.hypot(x - 0.42, y - 0.62, z - 0.7));
      const old = wild.grey * slide(0.5, 1.4, z) * 1.1;
      return brow * 0.55 + bridge * 0.6 + round * 0.9 - cheek * 1.25 - spot * 1.1 - old;
    }
    switch (part) {
      case 'body':
        return (
          slide(0.42, 0.86, high) * 1.25 -
          slide(0.34, 0.1, high) * 1.2 +
          slide(0.6, 0.85, along) * slide(0.5, 0.8, high) * 0.2
        );
      case 'neck':
        return slide(0.45, 0.85, high) * 1.1 - slide(0.42, 0.16, high) * 1.2;
      case 'tail':
        return slide(0.72, 0.86, along) * 1.2 + slide(0.6, 0.9, high) * 0.7 - 0.2;
      case 'leg':
        return slide(0.45, 0.1, high) * -1 - slide(0.3, 0.8, along) * 0.45 + 0.1;
      case 'ear':
        return 0.35 + slide(0.6, 0.95, along) * 0.8;
      case 'paw':
        return -0.6;
      default:
        return -0.9 - wild.grey * 0.4;
    }
  };
  return (place, at) => {
    const [across, alongs] = place.grain;
    const guard =
      noise(across / GUARD.wide, alongs / GUARD.long, 41) * 0.65 +
      noise(across / GUARD.wide / 2.3, alongs / GUARD.long / 1.7, 43) * 0.35 -
      0.5;
    const value =
      0.5 + tuft(place.grain, at) * 0.8 + (place.high - 0.5) * 0.14 + (place.light ?? 0);
    if (wild.scarred) {
      const { head, left } = place;
      const scar = head
        ? faceScar([left ? head[0] : -head[0], head[1], head[2]])
        : place.part === 'body' && left
          ? flankScar(place.along, place.high)
          : 0;
      if (scar > 0.45) return tone(skin, 0.62, at, 0);
      if (scar > 0) return tone(dark, 0.2, at, 0);
    }
    // Old coats are paler all over, and rougher.
    const shade = shadeAt(place) + guard * (place.head ? 0.7 : 1.15) - wild.grey * 0.28;
    if (shade > 0.78) return tone(dark, value, at, 0.1);
    if (shade > 0.34) return tone(dusk, value, at, 0.1);
    if (shade > -0.36) return tone(main, value, at, 0.1);
    if (shade > -0.72) return tone(wan, value, at, 0.1);
    return tone(pale, value - 0.04, at, 0.1);
  };
}

/** The coat of a finely sculpted dog, or of a wild beast. */
export function fineCoat(looks: BeastLooks): Coat {
  if (looks.wild) return grizzled(looks, looks.wild);
  return COATS[looks.coat](looks);
}
