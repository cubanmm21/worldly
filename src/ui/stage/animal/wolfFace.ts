/**
 * What a wolf's head has that no dog here does: a long, tapering muzzle on a
 * broad wedge of a skull, slanted yellow eyes under a low brow, short upright
 * ears (one of them torn, if it is old), and teeth that show when the lips
 * draw back.
 *
 * It is its own file so that the face of the dogs (dogFace.ts), which builds
 * the rest of the head, stays as it is.
 *
 * Depends on: dogForm.ts (types), random.ts, figure (paint, sculpt).
 */
import { ramp, tone } from '../figure/paint';
import { patch, type Point, type Sculpt } from '../figure/sculpt';
import { hash } from '../random';
import type { Station } from './dogForm';

/** How far a wolf's lids stand open, as angles from the way the eye looks: narrow, and slanted up at the outer ends. */
export const WOLF_OPEN = { side: 0.86, top: 0.36, bottom: 0.46, tilt: 0.42 } as const;
/** The iris and the pupil of a wolf, as shares of the half of the eyeball that is made: much yellow, little black. */
export const WOLF_EYE = { iris: 0.86, pupil: 0.27, glow: 0.22 } as const;

/** The ears of a wolf, laid out as those of dogs are in dogFace.ts: short, thick with fur, and upright. */
export const WOLF_EARS = {
  path: [
    [0.52, 0.5, -0.2],
    [0.64, 0.92, -0.26],
    [0.74, 1.3, -0.26],
    [0.8, 1.62, -0.18],
  ],
  side: [0.94, 0, 0.34],
  cup: 0.4,
  tip: { from: 0.32, power: 1.4, by: 0.88 },
  inside: '#6e5a52',
  turned: true,
  size: 1.12,
} as const;

/** The sizes of a head: see `Head` in dogFace.ts. */
interface Sizes {
  readonly k: number;
  readonly jaw: number;
  readonly root: number;
  readonly tip: number;
  readonly lip: number;
}

/** A cross-section from half its width, its top, and its bottom. */
const ring = (at: number, wide: number, top: number, bottom: number, square = 2): Station => ({
  at,
  wide,
  lift: (top + bottom) / 2,
  up: (top - bottom) / 2,
  down: (top - bottom) / 2,
  square,
});

/** The cross-sections of a wolf's skull and upper jaw: flat on top, broad at the cheeks, with hardly a stop. */
export function wolfSkull({ k, jaw, root, tip, lip }: Sizes): Station[] {
  const muzzle = (t: number): number => root + (tip - root) * t;
  return [
    ring(-k * 1.06, 0, k * 0.1, k * 0.1),
    ring(-k * 1, k * 0.42, k * 0.44, -k * 0.34),
    ring(-k * 0.74, k * 0.84, k * 0.76, -k * 0.62),
    ring(-k * 0.32, k * 1.06, k * 0.88, -k * 0.78),
    ring(k * 0.1, k * 1.08, k * 0.88, -k * 0.82),
    ring(k * 0.46, k * 0.98, k * 0.83, -k * 0.8),
    ring(k * 0.7, k * 0.82, k * 0.7, -k * 0.74),
    ring(k * 0.84, k * 0.68, k * 0.54, -k * 0.68),
    ring(root + k * 0.04, jaw * 1.34, k * 0.38, lip - k * 0.04, 2.3),
    ring(muzzle(0.24), jaw * 1.14, k * 0.24, lip, 2.5),
    ring(muzzle(0.52), jaw, k * 0.12, lip, 2.6),
    ring(muzzle(0.8), jaw * 0.86, k * 0.02, lip, 2.6),
    ring(tip - k * 0.08, jaw * 0.7, -k * 0.06, lip + k * 0.03, 2.3),
    ring(tip, 0, lip * 0.56, lip * 0.56),
  ];
}

/** How wide the row of upper teeth is against the muzzle, how tall it is with its gum in skull radii, and how many teeth a side has. */
const ROW = { wide: 1.1, gum: 0.1, teeth: 0.13, each: 9 } as const;
/** The four fangs: where along the muzzle, how far to the side, how long, and how thick, in skull radii or shares. */
const FANG = { back: 0.2, aside: 0.66, long: 0.34, thick: 0.055 } as const;
/** Lower fangs stand just ahead of the upper ones, and are shorter. */
const LOWER = { back: 0.34, aside: 0.5, long: 0.26 } as const;

/**
 * Teeth. The upper ones hang on the bone "snarl", which keeps them out of
 * sight inside the muzzle until the lips draw back; the lower ones stand in
 * the jaw. Sculpted from the middle of the skull.
 */
export function wolfTeeth(s: Sculpt, head: Sizes, reach: number, old: boolean): void {
  const { k, jaw, root, tip, lip } = head;
  const ivory = ramp(old ? '#d8c08c' : '#efe6cc');
  const gum = ramp('#6a2f34');
  const horn = patch(4, 8, (at) => tone(ivory, 0.42 + at.v * 0.4, at, 0), { metal: 0.3 });
  const fang = (at: Point, long: number, hang: string, thick: number): void => {
    const [x, y, z] = at;
    s.tube(
      [
        [x, y, z],
        [x * 1.05, y - long * 0.55, z + k * 0.035],
        [x * 1.02, y - long, z - Math.abs(long) * 0.08],
      ],
      (v) => [thick * (1 - v * 0.86), thick * 1.2 * (1 - v * 0.86)],
      { hang, around: 5, rows: 3, patch: horn, buried: true },
    );
  };
  for (const side of [1, -1]) {
    fang(
      [side * jaw * FANG.aside, lip + k * 0.03, tip - k * FANG.back],
      k * FANG.long,
      'snarl',
      k * FANG.thick,
    );
    // An old wolf has lost one below.
    if (old && side < 0) continue;
    fang(
      [side * jaw * LOWER.aside, lip + k * 0.04, reach - k * (LOWER.back - 0.2)],
      -k * LOWER.long,
      'jaw',
      k * FANG.thick * 0.9,
    );
  }
  // One strip around the front of the muzzle: gum above, with the pull of the
  // lip in it, and teeth below with gaps between them.
  const back = root + (tip - root) * 0.12;
  const long = tip - k * 0.05 - back;
  s.surface(
    16,
    2,
    (u, v) => {
      const turn = (u - 0.5) * 2;
      const along = 1 - Math.abs(turn) ** 2.4;
      const wide = jaw * ROW.wide * (1.2 - along * 0.42);
      const x = Math.sign(turn) * Math.min(1, Math.abs(turn) * 2.6) * wide;
      const y = lip + k * (v * (ROW.gum + ROW.teeth) - ROW.teeth);
      return [x * (1 + v * 0.05), y, back + long * along];
    },
    {
      hang: 'snarl',
      patch: patch(64, 14, (at) => {
        const teeth = ROW.teeth / (ROW.gum + ROW.teeth);
        if (at.v > teeth) {
          const pull = Math.sin(at.u * 60 + at.v * 5) * 0.12;
          return tone(gum, 0.4 + pull + (at.v - teeth) * 0.2, at, 0.1);
        }
        const place = at.u * ROW.each * 2;
        const tooth = Math.floor(place);
        const middle = 1 - Math.abs((place % 1) * 2 - 1);
        const tall = 0.45 + hash(tooth, 5) * 0.5;
        if (1 - at.v / teeth > tall * Math.min(1, middle * 1.7)) return null;
        return tone(ivory, 0.45 + middle * 0.3, at, 0);
      }),
    },
  );
  // The lower row, standing in the jaw.
  const lowFrom = k * 0.75;
  s.surface(
    12,
    1,
    (u, v) => {
      const turn = (u - 0.5) * 2;
      const along = 1 - Math.abs(turn) ** 2.4;
      const x = Math.sign(turn) * Math.min(1, Math.abs(turn) * 2.6) * jaw * 0.6;
      return [x, lip + k * (0.05 + v * 0.13), lowFrom + (reach - k * 0.06 - lowFrom) * along];
    },
    {
      hang: 'jaw',
      patch: patch(48, 6, (at) => {
        const place = at.u * 16;
        const middle = 1 - Math.abs((place % 1) * 2 - 1);
        const tall = 0.5 + hash(Math.floor(place), 8) * 0.5;
        if (at.v > tall * Math.min(1, middle * 1.7)) return null;
        return tone(ivory, 0.4 + middle * 0.3, at, 0);
      }),
    },
  );
}

/** Whether a torn ear is gone at a place: `across` it from -1 to 1, and `along` it from root to tip. */
export function tornAway(across: number, along: number): boolean {
  const ragged = Math.sin(along * 40) * 0.05 + Math.sin(along * 23 + 1) * 0.05;
  if (along > 0.8 + across * 0.16 + ragged) return true;
  return across > 0.15 + Math.abs(along - 0.52) * 4.2 + ragged;
}

/** An old scar over the left eye, seen from ahead: how far to the left and how high, in skull radii. */
const BROW_SCAR = [
  [0.34, 0.92],
  [0.74, -0.42],
] as const;
/** Two across the muzzle, seen from above: how far to the left, and how far ahead. */
const NOSE_SCARS = [
  [
    [0.44, 1.2],
    [-0.4, 1.5],
  ],
  [
    [0.4, 1.46],
    [-0.3, 1.74],
  ],
] as const;
/** Half the width of a scar, with its edges. */
const SCAR = 0.085;
/** The same on a trunk: how far along it (tail to chest), and how high. All are on its left. */
const FLANK_SCARS: readonly (readonly [readonly [number, number], readonly [number, number]])[] = [
  [
    [0.8, 0.82],
    [0.72, 0.36],
  ],
  [
    [0.75, 0.84],
    [0.66, 0.44],
  ],
  [
    [0.7, 0.8],
    [0.61, 0.5],
  ],
];

/** How far a point is from a line between two others, in as many directions as they have. */
function offLine(p: readonly number[], a: readonly number[], b: readonly number[]): number {
  let [dot, long] = [0, 0];
  for (let i = 0; i < p.length; i++) {
    const step = (b[i] ?? 0) - (a[i] ?? 0);
    dot += ((p[i] ?? 0) - (a[i] ?? 0)) * step;
    long += step * step;
  }
  const t = Math.max(0, Math.min(1, dot / long));
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    sum += ((p[i] ?? 0) - (a[i] ?? 0) - ((b[i] ?? 0) - (a[i] ?? 0)) * t) ** 2;
  }
  return Math.sqrt(sum);
}

/** How much of an old scar shows at a place on the head (in skull radii): 1 on bare skin, less at its edges. */
export function faceScar([x, y, z]: Point): number {
  // On the muzzle those across it count, and only on top; behind it the one over the eye.
  const away =
    z > 1.05
      ? y > -0.12
        ? Math.min(...NOSE_SCARS.map(([a, b]) => offLine([x, z], a, b)))
        : 1
      : z > 0.2
        ? offLine([x, y], ...BROW_SCAR)
        : 1;
  return Math.max(0, 1 - away / SCAR);
}

/** The same on the left side of the trunk. */
export const flankScar = (along: number, high: number): number =>
  Math.max(0, 1 - Math.min(...FLANK_SCARS.map(([a, b]) => offLine([along, high], a, b))) / 0.022);
