/**
 * Fur and hair, for people, clothes, and animals alike. Three things make it:
 * clumps or strands painted in fine pixels, with relief so that the light runs
 * over them; fringes, which are strips with a ragged edge that break up the
 * outline; and the springs that loose things hang on anyway.
 *
 * Why not see-through shells or single hairs: docs/plans/m1-14.md.
 *
 * Depends on: random.ts, pixels.ts (types), paint.ts, sculpt.ts.
 */
import { mix, rgb, type Rgb } from '../pixels';
import { hash } from '../random';
import { near, ramp, tone, touched, type Dab, type Painter, type Touch } from './paint';
import { patch, type Hang, type Point, type Sculpt } from './sculpt';

/** Pixels per metre of fur and hair. */
export const FUR_PIXELS = 230;
/** How rough fur and hair are: a soft shine, never a gleam. */
const ROUGH = { fur: 0.78, hair: 0.56 } as const;

/** The clumps fur lies in. */
export interface Clumps {
  /** Length and width of a clump, in pixels. */
  readonly long?: number;
  readonly wide?: number;
  /** Leaves holes between clumps this many pixels from the bottom, for ragged edges. */
  readonly open?: number;
  readonly salt?: number;
}

/** Fur of one colour. */
export interface Pelt extends Clumps {
  readonly colour: string;
  /** The colour of the tips, if it differs. */
  readonly tips?: string;
}

/** Where a pixel lies in its clump: how far from the tip and the middle line, 0 to 1, and which clump. */
interface InClump {
  readonly up: number;
  readonly aside: number;
  readonly own: number;
}

/** Finds the clump that lies on top at a pixel. Tips point down, and upper clumps lie over lower ones. */
function clumpAt(at: Dab, { long = 15, wide = 7, open = 0, salt = 3 }: Clumps): InClump | null {
  const whole = open > 0;
  const step = long * 0.42;
  const columns = Math.max(1, Math.round(at.w / wide));
  const own = at.w / columns;
  for (let row = Math.floor(at.y / step) + 1; row >= Math.floor((at.y - long) / step) - 1; row--) {
    const place = at.x / own + (row & 1) * 0.5;
    for (const near of [0, -1, 1]) {
      const column = Math.floor(place) + near;
      // Clumps wrap around, so that there is no seam.
      const home = ((column % columns) + columns) % columns;
      const id = hash(home, row, salt);
      const tip = (row + (id - 0.5) * 0.9) * step;
      // A ragged edge is made of whole clumps, so none may be cut off by it.
      if (whole && tip < 0) continue;
      const up = (at.y - tip) / (long * (0.75 + id * 0.4));
      if (up < 0 || up > 1) continue;
      // Tips bend a little to one side.
      const lean = (hash(home, row, salt + 5) - 0.5) * 0.7 * (1 - up);
      const half = 0.68 * Math.min(1, up * 1.9 + 0.12) ** 0.75;
      const aside = Math.abs(place - column - 0.5 - lean) / half;
      if (aside < 1) return { up, aside, own: id };
    }
  }
  return null;
}

/** The relief of clumps: each has a ridge, and its tip lies on top of the next. */
const clumpTouch =
  (find: (at: Dab) => InClump | null, wide: number) =>
  (at: Dab): Touch => {
    const clump = find(at);
    if (!clump) return { high: 0, rough: ROUGH.fur };
    return {
      high: 0.6 + (1 - clump.aside ** 2) * wide * 0.2 + (1 - clump.up) * 1.6,
      rough: ROUGH.fur,
    };
  };

/** How many steps of shade clumps are painted in over other colours. */
const SHADES = 9;

/**
 * Lays clumps over any painter, so that a coat keeps its markings. `toward`
 * says which end of the picture the tips point to.
 */
export function clumped(
  painter: Painter,
  options: Clumps & {
    readonly toward?: 'start' | 'end';
    /** How strongly the clumps are shaded: 1 is shaggy, less is sleeker. */
    readonly depth?: number;
  },
): Painter {
  const { wide = 7, open = 0, salt = 3, toward = 'start', depth = 0.75 } = options;
  const turned = (at: Dab): Dab =>
    toward === 'start' ? at : { ...at, y: at.h - 1 - at.y, v: 1 - at.v };
  const find = (at: Dab): InClump | null => clumpAt(turned(at), options);
  return touched(
    (at) => {
      const base = painter(at);
      const clump = find(at);
      if (!base || (!clump && turned(at).y < open)) return null;
      const hair = hash(at.x, Math.floor(at.y / 5), salt + 9) - 0.5;
      const shade = clump
        ? 0.78 + clump.own * 0.2 + (1 - clump.up) * 0.3 - clump.aside ** 2 * 0.3 + hair * 0.16
        : 0.6;
      const step = Math.round((1 + (shade - 1) * depth) * SHADES) / SHADES;
      const part = (i: 0 | 1 | 2): number => Math.min(255, Math.round(base[i] * step));
      return [part(0), part(1), part(2)];
    },
    clumpTouch(find, wide),
  );
}

/** The colour of fur whose tips are paler, as on a wolf or a fox. */
export const frosted = (colour: string): string =>
  `#${mix(rgb(colour), [236, 214, 180], 0.2)
    .map((part) => Math.round(part).toString(16).padStart(2, '0'))
    .join('')}`;

/** Fur in overlapping clumps: dark roots, pale tips, and a ridge along each. */
export function pelt(options: Pelt): Painter {
  const { colour, tips = colour, wide = 7, open = 0, salt = 3 } = options;
  const [main, pale] = [ramp(colour), ramp(tips)];
  const find = (at: Dab): InClump | null => clumpAt(at, options);
  return touched(
    (at) => {
      const clump = find(at);
      if (!clump) return at.y < open ? null : tone(main, 0.14, at, 0);
      const { up, aside, own } = clump;
      const hair = hash(at.x, Math.floor(at.y / 5), salt + 9) - 0.5;
      const value = 0.32 + own * 0.2 + (1 - up) * 0.3 - aside * aside * 0.3 + hair * 0.2;
      return tone(up < 0.4 ? pale : main, value, at, 0);
    },
    clumpTouch(find, wide),
  );
}

/** Where a place across a sheet of hair lies in its lock, and which lock. */
export interface InLock {
  /** 0 along the middle of the lock, 1 at its edges. */
  readonly aside: number;
  /** A number of its own, 0 to 1. */
  readonly own: number;
  /** Where its middle is across the sheet, 0 to 1. */
  readonly middle: number;
}

/** Which of `count` uneven locks a place (`u`, 0 to 1) across a sheet of hair belongs to. */
export function lockAt(u: number, count: number, salt: number): InLock {
  /** Where a lock begins. The first and the last stay at the edges of the sheet. */
  const edge = (i: number): number =>
    i <= 0 ? 0 : i >= count ? count : i + (hash(i, salt, 31) - 0.5) * 0.7;
  const place = Math.max(0, Math.min(count - 1e-6, u * count));
  let i = Math.floor(place);
  if (place < edge(i)) i--;
  else if (place >= edge(i + 1)) i++;
  const [start, stop] = [edge(i), edge(i + 1)];
  const middle = (start + stop) / 2;
  return {
    aside: Math.min(1, Math.abs(place - middle) / ((stop - start) / 2)),
    own: hash(i, salt, 32),
    middle: middle / count,
  };
}

/** How long hair is painted. */
export interface Tress {
  readonly colour: string;
  /** How many locks it parts into. */
  readonly locks?: number;
  /** How far up the ends are ragged, in pixels. */
  readonly ragged?: number;
  /** Where the band of shine lies, 0 (ends) to 1 (roots). */
  readonly shine?: number;
  /** How much darker it is, for hair beneath other hair. */
  readonly dim?: number;
  /** The share of its strands that have gone grey at a place across it, 0 to 1. */
  readonly grey?: ((u: number) => number) | undefined;
  readonly salt?: number;
}

/** What hair goes grey to. */
const GREY = '#a7a29b';

/** Long hair: fine strands in soft locks, dark at the roots, uneven at the ends. */
export function tresses(options: Tress): Painter {
  const { colour, locks = 1, ragged = 0, shine = 0.7, dim = 0, grey, salt = 1 } = options;
  const [main, pale] = [ramp(colour), ramp(GREY)];
  /** One strand, a pixel wide, that wanders a little on its way down. */
  const strand = (at: Dab, own: number): number => {
    const x = Math.floor(at.x + Math.sin(at.v * 7 + own * 9) * 1.6);
    return hash(x, salt, 33) * 0.55 + hash(x >> 1, salt, 34) * 0.45 - 0.5;
  };
  return touched(
    (at): Rgb | null => {
      const { aside, own } = lockAt(at.u, locks, salt);
      const fine = strand(at, own);
      if (ragged > 0) {
        // A lock thins to a point, and its strands end one by one.
        const left = at.y / (ragged * (0.45 + own * 0.55));
        if (left < 1 && aside + fine * 0.5 > left ** 0.7) return null;
      }
      const wave = (own - 0.5) * 0.08 + fine * 0.05;
      const band = near(at.v, shine + wave, 0.13) * (0.2 + fine * 0.2);
      const root = Math.max(0, (at.v - 0.88) / 0.12) * 0.16;
      const value = 0.46 - dim + (own - 0.5) * 0.1 + fine * 0.2 + band - root - aside ** 6 * 0.12;
      // Whole strands go grey, so it is counted by column.
      const gone = grey !== undefined && hash(at.x, salt, 35) < grey(at.u);
      return tone(gone ? pale : main, gone ? value + 0.04 : value, at, 0);
    },
    (at) => {
      const { aside, own } = lockAt(at.u, locks, salt);
      return { high: (1 - aside ** 2) * 0.9 + strand(at, own) * 0.35, rough: ROUGH.hair };
    },
  );
}

/** The direction from one point to another. */
export const toward = (from: Point, to: Point): Point => {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};

/** Where a fringe grows: a point, the way out from the surface, and the way the fur lies. */
export interface Root {
  readonly at: Point;
  readonly out: Point;
  readonly lie: Point;
}

/** A strip of ragged clumps that grows from a line and stands off it, for outlines. */
export function fringe(
  s: Sculpt,
  root: (u: number) => Root,
  options: {
    /** Paints it, given clumps that end in a ragged edge: `pelt` or `clumped`. */
    readonly paint: (clumps: Clumps) => Painter;
    /** How long the line is, and how far the strip reaches from it, in metres. */
    readonly round: number;
    readonly long: number;
    /** How far the tips stand off, as a share of the length. */
    readonly lift: number;
    /** Pieces along the line. */
    readonly pieces: number;
    readonly closed?: boolean;
    /** How unevenly its tufts stand, 0 to 1. */
    readonly wild?: number;
    readonly hang: Hang;
  },
): void {
  const { paint, round, long, lift, pieces, closed = false, hang, wild = 0 } = options;
  const high = Math.max(6, Math.round(long * FUR_PIXELS));
  s.surface(
    pieces,
    1,
    (u, v) => {
      const { at, out, lie } = root(u);
      // Tufts stand out by turns, so that the outline is uneven.
      const turn = hash(Math.round(u * pieces) % pieces, Math.round(long * 1e4), 71) - 0.5;
      // `v` is 0 at the tips.
      const far = (1 - v) * long * (1 + turn * wild * 0.7);
      const stand = lift * (1 + turn * wild * 1.6);
      const point = (i: 0 | 1 | 2): number => at[i] + (lie[i] + out[i] * stand) * far;
      return [point(0), point(1), point(2)];
    },
    {
      hang,
      closed,
      patch: patch(round * FUR_PIXELS, high, paint({ long: high * 0.95, open: high * 0.8 })),
    },
  );
}

/** How the fur of a trim lies: rings around the roll, from near the inner edge over the top and out. */
const TRIM = { from: 2, to: -0.75, lift: 0.5, wild: 0.4 } as const;

/**
 * A trim of thick fur, such as a collar or the brim of a hat: a roll, and
 * rings of long fur on it that lie over one another. `roll` gives its surface:
 * `u` (0 to 1) along it, `t` around it (0 outwards, a quarter turn up), and
 * `swell`, how much thicker than usual.
 */
export function furTrim(
  s: Sculpt,
  roll: (u: number, t: number, swell: number) => Point,
  options: {
    readonly colour: string;
    /** The colour of the tips, if it differs. */
    readonly tips?: string;
    /** How long the roll is, and how far it is around it, in metres. */
    readonly round: number;
    readonly girth: number;
    /** How long its fur is, in metres. */
    readonly long: number;
    readonly rings: number;
    readonly pieces: number;
    readonly hang: Hang;
    readonly salt?: number;
  },
): void {
  const { colour, tips, round, girth, long, rings, pieces, hang, salt = 11 } = options;
  s.surface(pieces, 7, (u, v) => roll(u, v * Math.PI * 2, 1), {
    hang,
    closed: true,
    patch: patch(round * FUR_PIXELS, girth * FUR_PIXELS, pelt({ colour, salt })),
  });
  for (let i = 0; i < rings; i++) {
    const t = TRIM.from + ((TRIM.to - TRIM.from) * i) / Math.max(1, rings - 1);
    fringe(
      s,
      (u) => {
        const at = roll(u, t, 1);
        return { at, out: toward(at, roll(u, t, 1.4)), lie: toward(at, roll(u, t - 0.35, 1)) };
      },
      {
        paint: (clumps) =>
          pelt({ ...clumps, colour, ...(tips ? { tips } : {}), salt: salt + i, wide: 5 }),
        round,
        // Two lengths by turns, so that the rings do not show.
        long: long * (i % 2 ? 0.8 : 1),
        lift: TRIM.lift,
        wild: TRIM.wild,
        pieces,
        closed: true,
        hang,
      },
    );
  }
}

/** A braid: three strands that cross over one another, painted around a tube. */
export function plaited(colour: string, crossings: number): Painter {
  const main = ramp(colour);
  const strand = (at: Dab): { aside: number; own: number } => {
    // On each face of the braid strands slant down to the middle from both sides.
    const across = Math.abs(((at.u * 2) % 1) * 2 - 1);
    const left = (at.u * 2) % 1 < 0.5;
    const place = at.v * crossings + across * 0.75 + (left ? 0.5 : 0);
    return {
      aside: Math.abs((place % 1) * 2 - 1),
      own: hash(Math.floor(place), left ? 1 : 0, 35),
    };
  };
  return touched(
    (at) => {
      const { aside, own } = strand(at);
      const fine = hash(at.x + at.y, 0, 36) - 0.5;
      return tone(main, 0.6 + own * 0.08 + fine * 0.14 - aside ** 3 * 0.42, at, 0);
    },
    (at) => ({ high: (1 - strand(at).aside ** 2) * 1.8, rough: ROUGH.hair }),
  );
}
