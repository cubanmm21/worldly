/**
 * The coat of a finely sculpted dog. Each pixel is painted from where it is
 * on the animal (which part, how high, how far along, and which way the fur
 * lies there), so streaks follow the fur and markings sit where they belong.
 *
 * It is its own file because the fine body (dogFine.ts) and the fine face
 * (dogFace.ts) both paint with it, and a coat can be tuned here without
 * touching a shape.
 *
 * Depends on: core/animals.ts, dogForm.ts, figure/paint.ts, pixels.ts, random.ts.
 */
import type { DogLooks } from '../../../core/animals';
import { ramp, speck, tone, type Dab, type Ramp } from '../figure/paint';
import { mix, rgb, type Rgb } from '../pixels';
import { hash } from '../random';
import { slide } from './dogForm';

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

/** A coat in whole patches of its colours: `pick` says which colour is where. */
function patches(
  looks: DogLooks,
  pick: (place: Place, at: Dab) => 'main' | 'second' | 'pale',
): Coat {
  const shades: Readonly<Record<'main' | 'second' | 'pale', Ramp>> = {
    main: ramp(looks.main),
    second: ramp(looks.second),
    pale: ramp(looks.pale),
  };
  return (place, at) => {
    const value = 0.5 + tuft(place.grain, at) + (place.high - 0.5) * 0.22 + (place.light ?? 0);
    const colour = (place.spot ?? 0) > 0.5 ? 'pale' : pick(place, at);
    return tone(shades[colour], value, at, 0.24);
  };
}

/** A ragged edge for patches, from -0.5 to 0.5. */
const ragged = ([across, alongs]: readonly [number, number]): number =>
  noise(across / 0.02, alongs / 0.02, 5) - 0.5;

/** Every coat. Brindle is tuned against a real dog; the other two follow the plain coats' rules. */
const COATS: Readonly<Record<DogLooks['coat'], (looks: DogLooks) => Coat>> = {
  brindle,
  // Pale, with dark ears, dark patches over the eyes, a dark root to the tail, and a few specks.
  patched: (looks) =>
    patches(looks, (place, at) => {
      const { part, high, along } = place;
      if (part === 'ear') return 'second';
      if (part === 'head') {
        const edge = ragged(place.grain) * 0.08;
        const beside = high > 0.36 + edge && high < 0.79 + edge;
        return beside && along > 0.14 && along < 0.74 + edge ? 'second' : 'main';
      }
      if (part === 'muzzle' || part === 'jaw') return speck(at, 12) > 0.8 ? 'second' : 'pale';
      if (part === 'tail') return along < 0.3 ? 'second' : 'main';
      if (part === 'body' && along < 0.12 && high > 0.7) return 'second';
      return noise(place.grain[0] / 0.012, place.grain[1] / 0.012, 9) > 0.86 ? 'second' : 'main';
    }),
  // Dark along the back, warm below, with a pale chest, pale feet, and a greying face.
  saddle: (looks) =>
    patches(looks, (place, at) => {
      const { part, high, along } = place;
      if (part === 'paw') return 'pale';
      if (part === 'leg') return along > 0.8 ? 'pale' : 'main';
      if (part === 'ear') return 'second';
      if (part === 'jaw') return 'pale';
      if (part === 'muzzle') return high < 0.45 || speck(at, 6) > 0.1 ? 'pale' : 'main';
      if (part === 'head') {
        if (high < 0.3) return 'pale';
        return high > 0.8 && along < 0.6 ? 'second' : 'main';
      }
      if (part === 'tail') return high > 0.45 ? 'second' : 'pale';
      if (high < 0.34 && (part === 'neck' || along > 0.7)) return 'pale';
      return high > 0.56 + ragged(place.grain) * 0.2 ? 'second' : 'main';
    }),
};

/** The coat of a finely sculpted dog. */
export function fineCoat(looks: DogLooks): Coat {
  return COATS[looks.coat](looks);
}
