/**
 * Hair that grows out of the scalp: a sheet of locks that starts where hair
 * really starts (a parting, the whorl on the crown, or the hairline), lies
 * over the skull, and then falls free or is gathered into a tie. Every
 * hairstyle is made of drapes, so a new style is a few numbers, not a new
 * shape.
 *
 * It is its own file because hair.ts says which styles there are, and this
 * says how any of them grows. How strands are painted is in fur.ts.
 *
 * Depends on: fur.ts, sculpt.ts, skull.ts.
 */
import { FUR_PIXELS, lockAt, tresses } from './fur';
import { patch, type Hang, type Point, type Sculpt, type Weights } from './sculpt';
import { headAt, onHead } from './skull';

/** The middle of the skull, which hair wraps around. */
const MIDDLE: Point = [0, 1.6, -0.02];
/** Below this height loose hair hangs straight down and no longer follows the head. */
const FREE = 1.53;
/** Hair above this height is under any hat, and how far it may stand off just below it, in metres. */
export const HAT_LINE = 1.69;
const UNDER_HAT = 0.006;
/** How far hair stands off the scalp at its roots. */
const ROOT = 0.007;
/** How much a lock narrows toward its tip, 0 to 1. */
const NARROW = 0.5;

const PART_FRONT: Point = [0.035, 0.088, 0.118];
const PART_BACK: Point = [0.01, 0.147, -0.03];

/** Where hair grows from, for hair that goes to an angle around the head (0 is the front). */
export type Roots = (angle: number) => Point;

/** The part between 0 and 1 of the way from `from` to `to`, eased. */
const ease = (from: number, to: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** An angle measured the short way round, from -pi to pi. */
const around = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const blend = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const from = (p: Point): Point => [p[0] - MIDDLE[0], p[1] - MIDDLE[1], p[2] - MIDDLE[2]];

/** Roots along a parting, a little to the left, from the brow back to the crown. */
export const parting: Roots = (angle) =>
  blend(PART_FRONT, PART_BACK, ease(0.8, 2.5, Math.abs(around(angle))));
/** Roots along a parting down the middle, all the way to the nape. */
export const middleParting: Roots = (angle) => {
  const back = Math.abs(around(angle)) / Math.PI;
  const turn = 0.62 + back * 2.15;
  return [0, Math.sin(turn) * 0.15, Math.cos(turn) * 0.15];
};
/** Roots around the whorl on the crown, as in hair without a parting. */
export const whorl: Roots = (angle) => [
  0.008 + Math.sin(angle) * 0.02,
  0.147,
  -0.03 + Math.cos(angle) * 0.03,
];
/** Roots along a hairline, for hair that is pulled back. `line` gives its height at an angle. */
export const hairlineRoots =
  (line: (angle: number) => number): Roots =>
  (angle) =>
    from(onHead(line(around(angle)), angle));

/** A point of the scalp in a direction from the middle of the skull, standing off by `out`. */
function onScalp([dx, dy, dz]: Point, out: number): Point {
  const size = Math.hypot(dx, dy, dz) || 1;
  const way: Point = [dx / size, dy / size, dz / size];
  let [near, far] = [0, 0.24];
  for (let i = 0; i < 11; i++) {
    const r = (near + far) / 2;
    const [x, y, z] = [way[0] * r, MIDDLE[1] + way[1] * r, MIDDLE[2] + way[2] * r];
    const ring = headAt(y);
    const deep = z < 0 ? (ring.back ?? ring.z) : ring.z;
    const inside = y < 1.7465 && (x / (ring.x || 1e-6)) ** 2 + (z / (deep || 1e-6)) ** 2 < 1;
    if (inside) near = r;
    else far = r;
  }
  const r = near + out;
  return [way[0] * r, MIDDLE[1] + way[1] * r, MIDDLE[2] + way[2] * r];
}

/** Goes from one direction to another around the skull, evenly. */
function turnTo(a: Point, b: Point, t: number): Point {
  const [la, lb] = [Math.hypot(...a) || 1, Math.hypot(...b) || 1];
  const dot = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  const wide = Math.acos(Math.max(-1, Math.min(1, dot)));
  if (wide < 0.01) return b;
  const [ka, kb] = [Math.sin((1 - t) * wide) / la, Math.sin(t * wide) / lb];
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
}

/** Goes from the hairline to a tie, over the crown from the brow, and around the head from the sides. */
function overCrown(a: Point, b: Point, angle: number, t: number): Point {
  const front = 1 - ease(0.9, 2.2, Math.abs(around(angle)));
  const by: Point = [Math.sin(angle) * 0.75, 0.15 + front * 0.95, Math.cos(angle) * 0.25 - 0.3];
  const [la, lb] = [Math.hypot(...a) || 1, Math.hypot(...b) || 1];
  const [ka, kb, k] = [((1 - t) * (1 - t)) / la, (t * t) / lb, 2 * t * (1 - t)];
  return [
    a[0] * ka + by[0] * k + b[0] * kb,
    a[1] * ka + by[1] * k + b[1] * kb,
    a[2] * ka + by[2] * k + b[2] * kb,
  ];
}

/** One layer of hair. */
export interface Drape {
  readonly colour: string;
  /** The angles around the head it covers, where 0 is the front and pi the back. */
  readonly from: number;
  readonly to: number;
  readonly roots: Roots;
  /** The height its ends reach at an angle. Left out for hair that is gathered. */
  readonly end?: (angle: number) => number;
  /** Where it is tied, for hair that is gathered. */
  readonly tie?: Point;
  /** Combed back over the crown from the hairline, for hair with a tie. */
  readonly combed?: boolean;
  /** How far it stands off the skull, and how far each lock is rounded, in metres. */
  readonly out: number;
  readonly fold: number;
  /** How many locks it parts into. */
  readonly locks: number;
  /** How far up the ends are ragged, in metres. */
  readonly ragged?: number;
  /** Bends the hair to one side on its way down, as an angle. */
  readonly sweep?: number;
  /** Darker, for a layer that lies beneath another. */
  readonly beneath?: boolean;
  /** Whether a hat covers the crown. */
  readonly hatted?: boolean;
  /** The share of it that has gone grey at an angle around the head, 0 to 1. */
  readonly grey?: ((angle: number) => number) | undefined;
  readonly salt: number;
  /** Which bones move it. */
  readonly hang: Hang | ((angle: number) => (point: Point) => Weights);
}

/** Makes one layer of hair. */
export function drape(s: Sculpt, layer: Drape): void {
  const { roots, end, tie, out, fold, locks, sweep = 0, salt, hatted = false, grey } = layer;
  const span = layer.to - layer.from;
  /** The way of the hair at an angle: over the scalp from `a` to `b`, then down by `fall`. */
  const way = (angle: number): { a: Point; b: Point; over: number; fall: number } => {
    const a = roots(angle);
    const low = end?.(around(angle)) ?? FREE;
    const b = tie ? from(tie) : from(onHead(Math.max(FREE, low), angle + sweep));
    const dot = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
    const over = Math.acos(Math.max(-1, Math.min(1, dot))) * 0.16;
    return { a, b, over, fall: tie ? 0 : Math.max(0, FREE - low) };
  };
  let long = 0;
  for (let i = 0; i <= 8; i++) {
    const { over, fall } = way(layer.from + (span * i) / 8);
    long += (over + fall) / 9;
  }

  const columns = Math.round(locks * 3);
  const hang = layer.hang;
  s.surface(
    columns,
    Math.max(6, Math.round(long / 0.052)),
    (u, v) => {
      const t = 1 - v;
      const lock = lockAt(u, locks, salt);
      const drawn = u + (lock.middle - u) * NARROW * ease(0.55, 1, t) * (tie ? 0 : 1);
      const angle = layer.from + span * drawn;
      const { a, b, over, fall } = way(angle);
      const share = over / (over + fall);
      const round = (1 - lock.aside ** 2) * fold * ease(0.08, 0.5, t) + lock.own * fold * 0.5 * t;
      const body = tie ? Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.6 : ease(0, 0.3, t);
      const off = ROOT + (out - ROOT) * body + round;
      const along = Math.min(1, t / share);
      const [dx, dy, dz] = layer.combed ? overCrown(a, b, angle, along) : turnTo(a, b, along);
      // Hair swept past the brow keeps above it.
      const front = tie || !end ? 0 : 1 - ease(0.9, 1.7, Math.abs(around(angle)));
      const lifted = dy + Math.sin(along * Math.PI) * 0.3 * front * (fall > 0 ? 1 : 0);
      const loose = onScalp([dx, lifted, dz], off);
      const high = hatted && loose[1] > HAT_LINE - 0.05;
      const point = high ? onScalp([dx, lifted, dz], Math.min(off, UNDER_HAT)) : loose;
      const down = Math.max(0, t - share) * (over + fall);
      return [point[0], point[1] - down, point[2]];
    },
    {
      hang:
        typeof hang === 'function' && hang.length === 1
          ? (point, u) =>
              (hang as (angle: number) => (point: Point) => Weights)(layer.from + span * u)(point)
          : (hang as Hang),
      patch: patch(
        span * 0.15 * FUR_PIXELS,
        long * FUR_PIXELS,
        tresses({
          colour: layer.colour,
          locks,
          ragged: (layer.ragged ?? 0) * FUR_PIXELS,
          shine: tie ? 0.6 : 1 - 0.13 / Math.max(0.2, long),
          dim: layer.beneath ? 0.14 : 0,
          grey: grey && ((u) => grey(layer.from + span * u)),
          salt,
        }),
      ),
      hidden: ([, y]) => hatted && y > HAT_LINE,
    },
  );
}
