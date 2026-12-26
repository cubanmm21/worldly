/**
 * Hair and beards. Each hairstyle is a scalp, drapes of hair that grow out of
 * it (drape.ts), and what is made of the ends: a tail, a knot, or a braid.
 * Long hair hangs on its own bones so it swings. Headwear can ask for the crown of the hair to be left
 * out, so nothing pokes through.
 *
 * Depends on: core/appearance.ts, sculpt.ts, skull.ts, paint.ts, drape.ts, fur.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { hash } from '../random';
import type { Work } from '../work';
import { faceOf, headAt } from './skull';
import {
  drape,
  type Drape,
  HAT_LINE,
  hairlineRoots,
  middleParting,
  parting,
  whorl,
  type Roots,
} from './drape';
import { FUR_PIXELS, plaited, tresses } from './fur';
import { plain } from './paint';
import {
  patch,
  ringPoint,
  type Hang,
  type Patch,
  type Point,
  type Sculpt,
  type Weights,
} from './sculpt';
import type { BoneName } from './skeleton';

/** How much of the hair headwear leaves showing. */
export type HairShown =
  /** All of it. */
  | 'all'
  /** Only what hangs below a hat: sides, back, and tails. */
  | 'below'
  /** None, as under a hood or coif. */
  | 'none';

/** Which bones move hair at a point: the head on top, swinging bones below. */
const weightsBehind = ([, y, z]: Point): Weights => {
  if (z > 0.02 || y > 1.47) return [['head', 1]];
  const low = 1.47 - y;
  if (low < 0.1)
    return [
      ['head', 1 - low * 10],
      ['hair1', low * 10],
    ];
  const t = Math.min(1, (low - 0.1) / 0.13);
  if (t < 1)
    return [
      ['hair1', 1 - t],
      ['hair2', t],
    ];
  const k = Math.min(1, (low - 0.23) / 0.13);
  return [
    ['hair2', 1 - k],
    ['hair3', k],
  ];
};

const swing: Hang = (point) => weightsBehind(point);

/** Which bones move the locks and braids at the sides: the head on top, two swinging bones below. */
const weightsBeside = (side: number, [, y]: Point): Weights => {
  const at = side > 0 ? 'L' : 'R';
  const free = Math.max(0, Math.min(1, (1.5 - y) / 0.09));
  const low = Math.max(0, Math.min(1, (1.35 - y) / 0.1));
  return [
    ['head', 1 - free],
    [`lockA${at}`, free * (1 - low)],
    [`lockB${at}`, free * low],
  ];
};
const swingSide =
  (side: number): Hang =>
  (point) =>
    weightsBeside(side, point);

/** Which bones move a beard: the head at the chin, a swinging bone below. */
const swingBeard: Hang = ([, y]) => {
  const free = Math.max(0, Math.min(1, (1.395 - y) / 0.07));
  return [
    ['head', 1 - free],
    ['beard', free],
  ];
};

/**
 * A cap over the skull. `line` gives the height of the hairline at an angle.
 * Unless `all` of it shows, the crown is left out.
 */
function cap(
  s: Sculpt,
  all: boolean,
  worn: Patch,
  line: (angle: number) => number,
  thick: (angle: number, up: number) => number,
): void {
  s.surface(
    22,
    6,
    (u, v) => {
      const angle = (u - 0.5) * Math.PI * 2;
      const from = line(angle);
      const y = from + (1.747 - from) * Math.sin((v * Math.PI) / 2);
      const grow = thick(angle, v);
      const point = ringPoint(headAt(Math.min(1.7465, y), grow * Math.min(1, v * 5 + 0.35)), angle);
      // The crown is lifted too, and closed on top.
      const close = v > 0.99 ? 0 : 1;
      return [point[0] * close, y + grow * v * v, point[2] * close - (1 - close) * 0.012];
    },
    { hang: 'head', patch: worn, closed: true, hidden: ([, y]) => !all && y > HAT_LINE },
  );
}

/** A usual hairline: high on the brow, in front of the ears, low on the neck. */
const hairline =
  (brow: number, ears: number, nape: number) =>
  (angle: number): number => {
    const a = Math.abs(angle);
    if (a < 0.75) return brow - 0.012 * (a / 0.75) ** 2;
    if (a < 1.25) return brow - 0.012 - (brow - 0.012 - ears) * ((a - 0.75) / 0.5);
    if (a < 1.75) return ears + 0.03 * Math.sin(((a - 1.25) / 0.5) * Math.PI);
    return ears - (ears - nape) * Math.min(1, (a - 1.75) / 0.6);
  };

/** One thick lock of hair along a path, tapering to a point. */
function lock(
  s: Sculpt,
  worn: Patch,
  path: readonly Point[],
  wide: number,
  thick: number,
  hang: Hang = 'head',
  rows = 4,
  buried = false,
): void {
  const [a, b] = [path[0] as Point, path[path.length - 1] as Point];
  const middle: Point = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2 + 0.01];
  s.tube(
    path,
    (v) => {
      const full = Math.sin(Math.min(1, v * 1.5 + 0.25) * Math.PI * 0.5);
      const taper = v < 0.5 ? 1 : 1 - Math.pow((v - 0.5) * 2, 1.6) * 0.88;
      return [wide * full * taper, thick * full * taper];
    },
    // Wide across the head, thin outwards.
    { hang, patch: worn, rows, around: 5, side: [middle[2], 0, -middle[0]], buried },
  );
}

/** Makes a braid: a chain of beads that narrows to a tied tip. */
function braid(
  s: Sculpt,
  worn: Patch,
  tie: Patch,
  path: readonly Point[],
  thick: number,
  hang: Hang,
): void {
  const knots = Math.max(5, Math.round((path.length - 1) * 2.4));
  s.tube(
    path,
    (v) => {
      const bead = 0.78 + 0.32 * Math.abs(Math.sin(v * knots * Math.PI));
      const size = thick * bead * (1 - v * 0.42);
      return [size, size * 0.85];
    },
    { hang, patch: worn, rows: knots * 2, around: 6 },
  );
  const end = path[path.length - 1] as Point;
  s.ball(end, [thick * 0.62, 0.016, thick * 0.62], { hang, patch: tie, around: 6, rows: 3 });
  lock(
    s,
    worn,
    [end, [end[0], end[1] - 0.03, end[2]], [end[0], end[1] - 0.06, end[2]]],
    thick * 0.6,
    thick * 0.5,
    hang,
    3,
  );
}

/** Whether hair covers the whole crown and the back of the head. Shaved sides and bald heads show skin. */
export const capped = ({ hair: { style } }: Appearance, shown: HairShown): boolean =>
  shown !== 'none' && style !== 'bald' && style !== 'shavedSides';

/** Which bones move loose hair at an angle around the head: the side locks in front of the ears, the long hair behind. */
const swingLoose =
  (angle: number) =>
  (point: Point): Weights => {
    const a = Math.atan2(Math.sin(angle), Math.cos(angle));
    const back = Math.max(0, Math.min(1, (Math.abs(a) - 1.7) / 0.4));
    const sums = new Map<BoneName, number>();
    const add = (weights: Weights, share: number): void => {
      for (const [bone, weight] of weights) sums.set(bone, (sums.get(bone) ?? 0) + weight * share);
    };
    if (back > 0) add(weightsBehind(point), back);
    if (back < 1) add(weightsBeside(a < 0 ? -1 : 1, point), 1 - back);
    return [...sums];
  };

/** How much of someone's hair has gone grey at an angle around the head, or undefined for none. */
function greyOf({ hair: { grey } }: Appearance): ((angle: number) => number) | undefined {
  if (!grey) return undefined;
  return (angle) => {
    const a = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    const temple = Math.max(0, 1 - Math.abs(a - 1.2) / 0.62);
    return grey === 'temples' ? temple * 0.85 : 0.42 + temple * 0.4;
  };
}

/** A loose hairstyle: how it is parted and cut. */
interface Loose {
  /** Parted, or growing from the crown to all sides. */
  readonly roots: Roots;
  /** How far round to the front it reaches, as an angle. */
  readonly reach: number;
  /** The height of its ends beside the face, and behind. */
  readonly side: number;
  readonly back: number;
  /** How far it stands off, and how rounded its locks are, in metres. */
  readonly out: number;
  readonly fold: number;
  readonly locks: number;
  /** How far up its ends are ragged, in metres. */
  readonly ragged: number;
  /** A fringe over the brow: the height of its ends, and how far it is swept to one side. */
  readonly fringe?: { readonly end: number; readonly sweep: number };
}

/** The loose hairstyles. Another one is another entry here. */
const LOOSE: Readonly<Partial<Record<Appearance['hair']['style'], Loose>>> = {
  long: {
    roots: parting,
    reach: 1.22,
    side: 1.27,
    back: 1.1,
    out: 0.024,
    fold: 0.011,
    locks: 13,
    ragged: 0.16,
  },
  bob: {
    roots: parting,
    reach: 1.2,
    side: 1.42,
    back: 1.39,
    out: 0.027,
    fold: 0.009,
    locks: 13,
    ragged: 0.05,
  },
  short: {
    roots: whorl,
    reach: 1.12,
    side: 1.545,
    back: 1.46,
    out: 0.02,
    fold: 0.009,
    locks: 15,
    ragged: 0.05,
    fringe: { end: 1.612, sweep: 0.35 },
  },
  shaggy: {
    roots: whorl,
    reach: 1.1,
    side: 1.5,
    back: 1.4,
    out: 0.026,
    fold: 0.015,
    locks: 12,
    ragged: 0.1,
    fringe: { end: 1.588, sweep: 0.25 },
  },
};

/** Short hair around the sides and the back, under hair that is swept over the top. */
const NEAT: Loose = {
  roots: whorl,
  reach: 1.0,
  side: 1.565,
  back: 1.475,
  out: 0.013,
  fold: 0.006,
  locks: 17,
  ragged: 0.03,
};

/** Loose hair in two layers: a dark one beneath, and one over it that is cut a little shorter. */
function* looseHair(
  s: Sculpt,
  { colour, grey }: Pick<Drape, 'colour' | 'grey'>,
  cut: Loose,
  hatted: boolean,
): Work {
  const { roots, reach, side, back, out, fold, locks, ragged, fringe } = cut;
  const end =
    (up: number) =>
    (angle: number): number => {
      const t = Math.max(0, Math.min(1, (Math.abs(angle) - 1.6) / 0.7));
      return side + (back - side) * t * t * (3 - 2 * t) + up;
    };
  const shared = {
    colour,
    grey,
    roots,
    hatted,
    hang: swingLoose,
    to: Math.PI * 2 - reach,
    from: reach,
  };
  drape(s, {
    ...shared,
    end: end(0),
    out: out * 0.55,
    fold: fold * 0.6,
    locks: locks - 2,
    ragged,
    beneath: true,
    salt: 3,
  });
  yield;
  drape(s, { ...shared, end: end(ragged * 0.35), out, fold, locks, ragged: ragged * 1.2, salt: 5 });
  if (!fringe || hatted) return;
  yield;
  drape(s, {
    colour,
    grey,
    roots: whorl,
    from: -reach - 0.1,
    to: reach + 0.1,
    end: (angle) => fringe.end - Math.abs(angle) * 0.035,
    sweep: fringe.sweep,
    out: out + 0.004,
    fold,
    locks: 9,
    ragged: 0.032,
    salt: 7,
    hang: 'head',
  });
}

/** Makes the hair. `shown` says how much of it headwear leaves. */
export function* hair(s: Sculpt, person: Appearance, shown: HairShown): Work {
  const { style, colour } = person.hair;
  if (style === 'bald' || shown === 'none') return;
  const all = shown === 'all';
  const grey = greyOf(person);
  const usual = hairline(1.655, 1.53, 1.41);
  /** Strands for something made by hand: a tail, a knot, a braid. */
  const strands = (across: number, long: number, locks: number, ragged = 0): Patch =>
    patch(
      across * FUR_PIXELS,
      long * FUR_PIXELS,
      tresses({ colour, locks, ragged: ragged * FUR_PIXELS, salt: 9 }),
    );
  const plait = patch(26, 110, plaited(colour, 9));
  const tie = patch(6, 3, plain(person.cloth.second));

  /** Hair pulled back from a line around the head into a tie. */
  const gather = (
    tie: Point,
    line: (angle: number) => number,
    salt: number,
    out = 0.016,
    reach = Math.PI,
  ): void => {
    drape(s, {
      colour,
      grey,
      // The fine hair of the hairline itself stays on the scalp.
      roots: hairlineRoots((angle) => line(angle) + 0.012),
      from: -reach,
      to: reach,
      tie,
      combed: true,
      out,
      fold: 0.006,
      locks: 16,
      hatted: !all,
      salt,
      hang: 'head',
    });
  };

  if (style === 'shavedSides') {
    cap(
      s,
      all,
      patch(150, 40, tresses({ colour, locks: 30, ragged: 3, shine: -1, dim: 0.12 })),
      hairline(1.665, 1.56, 1.45),
      () => 0.003,
    );
    // The long top is combed back over the shaved sides into the braid.
    gather([0, 1.62, -0.158], (angle) => (Math.abs(angle) < 0.7 ? 1.672 : 1.69), 5, 0.024, 2.3);
    braid(
      s,
      plait,
      tie,
      [
        [0, 1.62, -0.158],
        [0, 1.52, -0.185],
        [0, 1.4, -0.175],
        [0, 1.28, -0.165],
        [0, 1.16, -0.165],
      ],
      0.032,
      swing,
    );
    return;
  }

  // The scalp under the hair, so that no skin shows between locks.
  const scalp = tresses({
    colour,
    grey: grey && ((u) => grey((u - 0.5) * Math.PI * 2)),
    locks: 22,
    ragged: 4,
    dim: style === 'cropped' ? 0 : 0.12,
  });
  cap(s, all, patch(150, 40, scalp), usual, () => (style === 'cropped' && all ? 0.008 : 0.005));
  if (style === 'cropped') return;
  yield;

  // Strands that came loose from what is tied back.
  if (person.hair.loose && all) {
    for (const side of [-1, 1]) {
      const wisp = strands(0.05, 0.2, 2, 0.03);
      const [from, by] = [side * 0.075, side * 0.139];
      lock(
        s,
        wisp,
        [
          [from, 1.672, 0.122],
          [side * 0.118, 1.625, 0.118],
          [by, 1.55, 0.088],
          [by * 1.02, 1.49 - side * 0.012, 0.08],
          [side * 0.128, 1.435 - side * 0.02, 0.092],
        ],
        0.0125,
        0.006,
        swingSide(side),
        6,
      );
    }
  }

  if (style === 'swept') {
    // Combed up and back from the brow over the top, short at the sides and behind.
    yield* looseHair(s, { colour, grey }, NEAT, !all);
    gather([0, 1.655, -0.142], (angle) => usual(angle) + 0.004, 5, 0.034, 1.35);
    return;
  }

  const cut = LOOSE[style];
  if (cut) {
    yield* looseHair(s, { colour, grey }, cut, !all);
    return;
  }

  if (style === 'topknot' || style === 'bun') {
    const high = style === 'topknot';
    if (!all && high) return;
    const at: Point = high ? [0, 1.775, -0.045] : [0, 1.6, -0.19];
    gather(high ? [0, 1.752, -0.04] : [0, 1.6, -0.17], usual, 5);
    s.ball(at, high ? [0.036, 0.034, 0.042] : [0.062, 0.058, 0.05], {
      hang: 'head',
      patch: strands(0.3, 0.16, 6),
      around: 10,
      rows: 7,
    });
    s.ball(
      high ? [0, 1.75, -0.04] : [0, 1.6, -0.158],
      high ? [0.03, 0.012, 0.032] : [0.045, 0.045, 0.018],
      { hang: 'head', patch: tie, around: 8, rows: 3 },
    );
    if (high)
      lock(
        s,
        strands(0.1, 0.1, 2),
        [
          [0, 1.79, -0.03],
          [0, 1.815, -0.07],
          [0, 1.79, -0.12],
        ],
        0.022,
        0.016,
        'head',
        3,
      );
    return;
  }

  if (style === 'ponytail') {
    gather([0, 1.625, -0.168], usual, 5);
    s.ball([0, 1.625, -0.168], [0.03, 0.03, 0.022], {
      hang: 'head',
      patch: tie,
      around: 8,
      rows: 3,
    });
    const tail = strands(0.2, 0.4, 5);
    for (const lean of [-1, 0, 1]) {
      lock(
        s,
        tail,
        [
          [lean * 0.008, 1.63, -0.165],
          [lean * 0.025, 1.6, -0.222],
          [lean * 0.036, 1.46, -0.225],
          [lean * 0.03, 1.28 + Math.abs(lean) * 0.05, -0.2],
        ],
        0.042,
        0.032,
        swing,
        6,
      );
    }
    return;
  }

  if (style === 'braid') {
    gather([0, 1.5, -0.158], usual, 5);
    braid(
      s,
      plait,
      tie,
      [
        [0, 1.5, -0.158],
        [0, 1.4, -0.175],
        [0, 1.27, -0.168],
        [0, 1.14, -0.165],
        [0, 1.02, -0.16],
      ],
      0.036,
      swing,
    );
    return;
  }

  // Twin braids fall in front of the shoulders, from hair parted down the middle.
  for (const side of [-1, 1]) {
    drape(s, {
      colour,
      grey,
      roots: middleParting,
      from: side > 0 ? 0.05 : Math.PI + 0.02,
      to: side > 0 ? Math.PI - 0.02 : Math.PI * 2 - 0.05,
      tie: [side * 0.138, 1.5, 0.0],
      out: 0.016,
      fold: 0.006,
      locks: 8,
      hatted: !all,
      salt: 6 + side,
      hang: 'head',
    });
    braid(
      s,
      plait,
      tie,
      [
        [side * 0.135, 1.5, 0.0],
        [side * 0.152, 1.42, 0.03],
        [side * 0.135, 1.32, 0.085],
        [side * 0.122, 1.2, 0.125],
        [side * 0.116, 1.09, 0.125],
      ],
      0.029,
      swingSide(side),
    );
    yield;
  }
}

/** How far a beard hangs below the chin, in metres. */
const BEARD_LONG = { short: 0.024, full: 0.09 } as const;
/** How far round the face it grows, as an angle from the front, and its columns of points. */
const BEARD_REACH = 1.5;
const BEARD_COLUMNS = 20;

/** A goatee: how far round the chin it grows, as an angle, and how far it hangs, in metres. */
const GOATEE = { reach: 0.44, long: 0.034, columns: 10 } as const;

/** A goatee: one small mass that grows out of the chin and comes to a ragged point. */
function goatee(s: Sculpt, person: Appearance): void {
  const onFace = faceOf(person);
  s.surface(
    GOATEE.columns,
    5,
    (u, v) => {
      const t = u * 2 - 1;
      const [column, row] = [Math.round(u * GOATEE.columns), Math.round(v * 5)];
      const angle = t * GOATEE.reach;
      const full = 1 - t * t;
      const out = (0.006 + (column % 2 === 0 ? 0.002 : -0.001)) * full;
      if (row === 5) return onFace(1.423 - Math.abs(t) * 0.008, angle * 0.75, -0.001);
      if (row === 4) return onFace(1.414 - Math.abs(t) * 0.008, angle * 0.9, out);
      if (row === 3) return onFace(1.4, angle, out + 0.002 * full);
      if (row === 0) return onFace(1.388, angle * 0.8, -0.006);
      const [x, , z] = onFace(1.396, angle, out);
      const low = 1.388 - GOATEE.long * full + (column % 2 === 0 ? -0.004 : 0.003) * full;
      return row === 2 ? [x * 0.85, (low + 1.396) / 2, z] : [x * 0.4, low, z * 0.97];
    },
    {
      hang: 'head',
      patch: patch(34, 22, tresses({ colour: person.hair.colour, locks: 5, shine: 0.5 })),
    },
  );
}

/** Makes the beard. */
export function beard(s: Sculpt, person: Appearance): void {
  const kind = person.beard;
  if (kind === 'none' || kind === 'stubble') return;
  const { colour } = person.hair;
  const grey = person.hair.grey === 'salted' ? () => 0.45 : undefined;
  const tuft = patch(20, 24, tresses({ colour, grey, locks: 2 }));
  const onFace = faceOf(person);
  const chin = onFace(1.4, 0);
  const lip = onFace(1.447, 0);

  if (kind !== 'goatee') {
    const droop = kind === 'moustache' ? 0.045 : 0.018;
    for (const side of [-1, 1]) {
      lock(
        s,
        tuft,
        [
          [side * 0.001, 1.4505, lip[2] + 0.003],
          [side * 0.022, 1.4515, lip[2] + 0.002],
          onFace(1.439 - droop * 0.4, side * 0.33, 0.006),
          onFace(1.43 - droop, side * 0.43, 0.004),
        ],
        0.0115,
        0.011,
        'head',
        4,
      );
    }
  }
  if (kind === 'moustache') return;

  if (kind === 'goatee') {
    goatee(s, person);
    return;
  }

  const long = BEARD_LONG[kind === 'short' ? 'short' : 'full'];
  const bulge = kind === 'short' ? 0.007 : 0.014;
  s.surface(
    BEARD_COLUMNS,
    6,
    (u, v) => {
      const t = u * 2 - 1;
      const [angle, column] = [t * BEARD_REACH, Math.round(u * BEARD_COLUMNS)];
      const row = Math.round(v * 6);
      // It thins out towards the ears, and strands stand out in turn.
      const full = 1 - Math.pow(Math.abs(t), 5);
      const out = bulge * full + (column % 2 === 0 ? 0.0022 : -0.0012) * full;
      const top = 1.416 + Math.pow(Math.abs(t), 1.5) * 0.095;
      if (row === 6) return onFace(top, angle, -0.001);
      if (row === 5) return onFace(top - 0.008, angle, out * 0.6);
      if (row === 4) return onFace((top + 1.4) / 2, angle, out);
      if (row === 3) return onFace(1.4, angle * 0.97, out + 0.004 * full);
      if (row === 0) return onFace(1.385, angle * 0.9, -0.006);
      // The hanging edge: longest at the chin, and ragged.
      const [x, , z] = onFace(1.4, angle * 0.93, out + 0.004);
      const ragged = (column % 2 === 0 ? -0.007 : 0.006) + (hash(column, 3) - 0.5) * 0.012;
      const low = 1.394 - long * Math.pow(full, 2) * (1 - Math.abs(t) * 0.7) + ragged * full;
      return row === 2
        ? [x * 0.95, (low + 1.4) / 2, z * 0.985]
        : [x * 0.8, low, z * (kind === 'short' ? 0.93 : 0.9)];
    },
    {
      hang: kind === 'short' ? 'head' : swingBeard,
      patch: patch(100, 40, tresses({ colour, grey, locks: 14, shine: 0.5 })),
    },
  );
  if (kind === 'braided') {
    const tie = patch(6, 3, plain(person.cloth.second));
    for (const side of [-1, 1]) {
      braid(
        s,
        tuft,
        tie,
        [
          [side * 0.03, 1.35, chin[2] + 0.002],
          [side * 0.032, 1.29, chin[2] + 0.004],
          [side * 0.03, 1.22, chin[2] + 0.002],
        ],
        0.021,
        swingBeard,
      );
    }
  }
}
