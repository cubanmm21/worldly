/**
 * Hair and beards. A cap of painted strands covers the skull, and thick
 * sculpted locks give each style its outline. Long hair hangs on its own
 * bones so it swings. Headwear can ask for the crown of the hair to be left
 * out, so nothing pokes through.
 *
 * Depends on: core/appearance.ts, sculpt.ts, head.ts, paint.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { hash } from '../random';
import { headAt, onHead } from './head';
import { hair as hairPaint, plain } from './paint';
import { patch, ringPoint, type Hang, type Patch, type Point, type Sculpt } from './sculpt';

/** How much of the hair headwear leaves showing. */
export type HairShown =
  /** All of it. */
  | 'all'
  /** Only what hangs below a hat: sides, back, and tails. */
  | 'below'
  /** None, as under a hood or coif. */
  | 'none';

/** Which bones move hair at a point: the head on top, swinging bones below. */
const swing: Hang = ([, y, z]) => {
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

/** Which bones move the locks and braids at the sides: the head on top, two swinging bones below. */
const swingSide =
  (side: number): Hang =>
  ([, y]) => {
    const at = side > 0 ? 'L' : 'R';
    const free = Math.max(0, Math.min(1, (1.5 - y) / 0.09));
    const low = Math.max(0, Math.min(1, (1.35 - y) / 0.1));
    return [
      ['head', 1 - free],
      [`lockA${at}`, free * (1 - low)],
      [`lockB${at}`, free * low],
    ];
  };

/** Which bones move a beard: the head at the chin, a swinging bone below. */
const swingBeard: Hang = ([, y]) => {
  const free = Math.max(0, Math.min(1, (1.395 - y) / 0.07));
  return [
    ['head', 1 - free],
    ['beard', free],
  ];
};

/** A cap over the skull. `line` gives the height of the hairline at an angle. */
function cap(
  s: Sculpt,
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
    { hang: 'head', patch: worn, closed: true },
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
    { hang, patch: worn, rows, around: 5, side: [middle[2], 0, -middle[0]] },
  );
}

/** A ring of locks around part of the head, falling from the crown outwards. */
function mop(
  s: Sculpt,
  worn: Patch,
  options: {
    readonly count: number;
    readonly from: number;
    readonly to: number;
    readonly start: number;
    /** Height at which each lock ends. */
    readonly end: (angle: number) => number;
    readonly out: number;
    readonly wide: number;
    readonly salt: number;
    readonly hang?: Hang;
    /** Leans the tips sideways. */
    readonly sweep?: number;
  },
): void {
  const { count, from, to, start, end, out, wide, salt, hang = 'head', sweep = 0 } = options;
  for (let i = 0; i < count; i++) {
    const wobble = (hash(i, salt) - 0.5) * 0.5;
    const angle = from + ((to - from) * (i + 0.5 + wobble * 0.5)) / count;
    const low = end(angle) + (hash(i, salt, 2) - 0.5) * 0.03;
    const path: Point[] = [0, 0.33, 0.66, 1].map((t) => {
      const y = start + (low - start) * t;
      const bulge = out * (0.55 + 0.6 * Math.sin(t * Math.PI * 0.75));
      const at = angle + sweep * t + wobble * 0.1 * t;
      if (y >= 1.37) return onHead(y, at, bulge);
      const [x, , z] = onHead(1.44, at, bulge + 0.004);
      return [x, y, z];
    });
    lock(s, worn, path, wide * (0.85 + hash(i, salt, 3) * 0.35), 0.02, hang);
  }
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

/** Makes the hair. `shown` says how much of it headwear leaves. */
export function hair(s: Sculpt, person: Appearance, shown: HairShown): void {
  const { style, colour } = person.hair;
  if (style === 'bald' || shown === 'none') return;
  const strands = patch(80, 26, hairPaint(colour, { ragged: 2 }));
  const tuft = patch(9, 24, hairPaint(colour, { shine: 0.62 }));
  const tie = patch(6, 3, plain(person.cloth.second));
  const all = shown === 'all';

  const usual = hairline(1.655, 1.53, 1.41);
  if (style === 'shavedSides') {
    if (all) {
      cap(
        s,
        patch(64, 20, hairPaint(colour, { shine: 2 })),
        hairline(1.665, 1.56, 1.45),
        () => 0.003,
      );
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const y = 1.7 + Math.sin(t * Math.PI) * 0.035;
        const z = 0.1 - t * 0.2;
        for (const side of [-1, 1]) {
          lock(
            s,
            tuft,
            [
              [side * 0.022, y - 0.012, z + 0.03],
              [side * 0.045, y + 0.035, z],
              [side * 0.05, y + 0.02, z - 0.06],
              [side * 0.03, y - 0.03 - t * 0.02, z - 0.12],
            ],
            0.036,
            0.024,
            'head',
            4,
          );
        }
      }
    }
    braid(
      s,
      tuft,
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

  // Under a hat the cap stays thin, so the hat still fits.
  const full = {
    cropped: 0.008,
    topknot: 0.012,
    bun: 0.014,
    ponytail: 0.015,
    braid: 0.015,
  } as const;
  const thick = style in full ? full[style as keyof typeof full] : 0.022;
  cap(s, strands, usual, () => (all ? thick : 0.006));

  if (style === 'cropped') return;

  if (style === 'short' || style === 'shaggy') {
    const wild = style === 'shaggy' ? 1 : 0;
    if (all) {
      mop(s, tuft, {
        count: 6,
        from: -0.95,
        to: 0.95,
        start: 1.735,
        end: (a) => 1.622 - Math.abs(a) * 0.03 - wild * 0.018,
        out: 0.03,
        wide: 0.04,
        salt: 4 + wild,
        sweep: 0.3,
      });
      mop(s, tuft, {
        count: 9,
        from: 1.2,
        to: Math.PI * 2 - 1.2,
        start: 1.735,
        end: () => 1.6,
        out: 0.034,
        wide: 0.05,
        salt: 8,
        sweep: 0.15,
      });
    }
    mop(s, tuft, {
      count: 8 + wild * 2,
      from: 1.45,
      to: Math.PI * 2 - 1.45,
      start: 1.62,
      end: (a) => 1.45 - wild * 0.05 + 0.04 * Math.abs(Math.cos(a / 2)),
      out: 0.022 + wild * 0.012,
      wide: 0.044,
      salt: 11,
    });
    return;
  }

  if (all) {
    // Hair parted and swept to both sides of the brow.
    for (const side of [-1, 1]) {
      const part = 0.12;
      lock(
        s,
        tuft,
        [
          onHead(1.738, side * 0.4 + part, 0.012),
          onHead(1.7, side * 0.3 + part, 0.024),
          onHead(1.645, side * 0.7, 0.022),
          onHead(1.585, side * 1.12, 0.014),
        ],
        0.05,
        0.02,
      );
      lock(
        s,
        tuft,
        [
          onHead(1.74, side * 0.9, 0.012),
          onHead(1.69, side * 0.85, 0.024),
          onHead(1.62, side * 1.18, 0.022),
          onHead(1.55, side * 1.38, 0.012),
        ],
        0.045,
        0.02,
      );
    }
  }

  if (style === 'bob' || style === 'long') {
    const long = style === 'long';
    mop(s, tuft, {
      count: 4,
      from: 1.12,
      to: 1.62,
      start: 1.65,
      end: () => (long ? 1.34 : 1.43),
      out: 0.024,
      wide: 0.036,
      salt: 21,
      hang: swingSide(1),
    });
    mop(s, tuft, {
      count: 4,
      from: -1.62,
      to: -1.12,
      start: 1.65,
      end: () => (long ? 1.34 : 1.43),
      out: 0.024,
      wide: 0.036,
      salt: 22,
      hang: swingSide(-1),
    });
    mop(s, tuft, {
      count: 9,
      from: 1.65,
      to: Math.PI * 2 - 1.65,
      start: 1.66,
      end: () => (long ? 1.12 : 1.4),
      out: 0.034,
      wide: long ? 0.062 : 0.056,
      salt: 23,
      hang: swing,
    });
    return;
  }

  if (style === 'topknot' || style === 'bun') {
    const high = style === 'topknot';
    if (!all && high) return;
    const at: Point = high ? [0, 1.775, -0.045] : [0, 1.6, -0.19];
    s.ball(at, high ? [0.036, 0.034, 0.042] : [0.062, 0.058, 0.05], {
      hang: 'head',
      patch: tuft,
      around: 8,
      rows: 6,
    });
    s.ball(
      high ? [0, 1.75, -0.04] : [0, 1.6, -0.158],
      high ? [0.03, 0.012, 0.032] : [0.045, 0.045, 0.018],
      { hang: 'head', patch: tie, around: 8, rows: 3 },
    );
    if (high)
      lock(
        s,
        tuft,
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
    s.ball([0, 1.625, -0.168], [0.03, 0.03, 0.022], {
      hang: 'head',
      patch: tie,
      around: 8,
      rows: 3,
    });
    for (const lean of [-1, 0, 1]) {
      lock(
        s,
        tuft,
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
    braid(
      s,
      tuft,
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

  // Twin braids fall in front of the shoulders.
  for (const side of [-1, 1]) {
    braid(
      s,
      tuft,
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
  }
}

/** Makes the beard. */
export function beard(s: Sculpt, person: Appearance): void {
  const kind = person.beard;
  if (kind === 'none' || kind === 'stubble') return;
  const { colour } = person.hair;
  const tuft = patch(8, 12, hairPaint(colour, { shine: 0.5 }));
  const chin = onHead(1.4, 0, 0);

  if (kind !== 'goatee') {
    const droop = kind === 'moustache' ? 0.045 : 0.018;
    for (const side of [-1, 1]) {
      lock(
        s,
        tuft,
        [
          [side * 0.001, 1.449, chin[2] + 0.014],
          [side * 0.026, 1.45, chin[2] + 0.017],
          [side * 0.05, 1.438 - droop * 0.4, chin[2] + 0.006],
          [side * 0.06, 1.428 - droop, chin[2] - 0.008],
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
    lock(
      s,
      tuft,
      [
        [0, 1.408, chin[2] + 0.004],
        [0, 1.385, chin[2] + 0.014],
        [0, 1.35, chin[2] + 0.006],
      ],
      0.028,
      0.02,
      'head',
      4,
    );
    return;
  }

  const long = kind === 'short' ? 0.028 : 0.085;
  const count = 9;
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * 2 - 1;
    const angle = t * 1.32;
    const low = 1.392 - long * (1 - Math.abs(t) * 0.75) + (hash(i, 3) - 0.5) * 0.012;
    const top = 1.415 + Math.pow(Math.abs(t), 1.5) * 0.095;
    const bulge = kind === 'short' ? 0.006 : 0.013;
    const [x, , z] = onHead(1.4, angle * 0.9, bulge + 0.008);
    lock(
      s,
      tuft,
      [
        onHead(top, angle, 0.002),
        onHead((top + 1.4) / 2, angle, bulge),
        onHead(1.4, angle * 0.96, bulge + 0.004),
        [x * 0.82, low, z * 0.95],
      ],
      0.034,
      0.018,
      kind === 'short' ? 'head' : swingBeard,
      4,
    );
  }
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
