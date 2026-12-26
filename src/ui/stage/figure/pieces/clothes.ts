/**
 * Everyday clothes for the body: tunic, dress, robe, kimono, deel, doublet,
 * and the plain shirt worn under everything.
 *
 * Depends on: body.ts, models.ts, paint.ts, piece.ts, sculpt.ts.
 */
import {
  band,
  bustAt,
  hangTorso,
  offSkin,
  skirt,
  sleeves,
  torso,
  torsoAt,
  type Measures,
} from '../body';
import { cloth, leather, near, plain, ramp, tone, touched, type Dab, type Painter } from '../paint';
import { pick, type Piece, type Workshop } from '../piece';
import { hangArm } from '../body';
import { partsOf } from '../models';
import { patch, ringPoint, type Hang, type Point, type Sculpt } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';

/** Height above the ground of a pixel on a full torso painting. */
const torsoY = (at: Dab): number => 0.74 + at.v * 0.612;
/** How far around from the front a pixel is: 0 at the front, 1 at the back. */
const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

/** A narrow raised band following points on the body, for collars, facings, and straps. */
export function strip(
  s: Sculpt,
  points: readonly Point[],
  wide: number,
  painter: Painter,
  options: { thick?: number; rows?: number; metal?: number } = {},
): void {
  const { thick = 0.008, rows = points.length * 2, metal = 0 } = options;
  const middle = points[Math.floor(points.length / 2)] as Point;
  s.tube(points, () => [wide, thick], {
    hang: hangTorso,
    patch: patch(4, 24, painter, { metal }),
    rows,
    around: 6,
    square: 3,
    side: Math.abs(middle[2]) > Math.abs(middle[0]) ? [1, 0.3, 0] : [0, 0.3, 1],
  });
}

/** A point on the clothed torso at a height and angle. */
export function onBody(m: Measures, y: number, angle: number, grow: number): Point {
  const [x, high, z] = ringPoint(torsoAt(m, y, grow), angle);
  return [x, high, z > 0 ? z + bustAt(m, x, y, offSkin(m, grow)) : z];
}

/** The hard parts of leather gear, made in Blender (tools/blender/leather.py). */
const FITTINGS = 'model.leather';
/** Pixels per metre on belts and straps. */
const STRAP_PIXELS = 215;

/** Puts a small hard part on a figure. `on` takes a point across, up, and off the surface to its place. */
export function fitting(
  s: Sculpt,
  name: 'buckle' | 'stud' | 'shin' | 'knee',
  colours: readonly [metal: string, hide: string],
  hang: Hang,
  on: (point: Point) => Point,
): void {
  partsOf(s, FITTINGS, colours)(name, hang, on);
}

/** Places on the clothed trunk around a spot, for things that lie on it: across, up, and off it in metres. */
export function onTrunk(
  m: Measures,
  y: number,
  angle: number,
  grow: number,
  size = 1,
): (point: Point) => Point {
  const round = torsoAt(m, y, grow).x;
  return ([across, up, off]) =>
    onBody(m, y + up * size, angle + (across * size) / round, grow + off * size);
}

/** A buckle at the front of a belt, on a strap of a colour. */
export function buckle(
  s: Sculpt,
  m: Measures,
  y: number,
  grow: number,
  colour: string,
  options: { angle?: number; size?: number; hide?: string } = {},
): void {
  const { angle = 0, size = 1, hide = '#4a3020' } = options;
  fitting(s, 'buckle', [colour, hide], hangTorso, onTrunk(m, y, angle, grow, size));
}

/** Gives the broad face of a flat tube most of its picture. `face` is how far its corners are from the middle. */
export const flatFace =
  (face: number) =>
  (u: number): number => {
    const from = u - 0.5;
    const far = Math.abs(from);
    const at = far <= face ? (far / face) * 0.38 : 0.38 + ((far - face) / (0.5 - face)) * 0.12;
    return 0.5 + Math.sign(from) * at;
  };

/** A short strap lying on something, with a buckle in its middle. `on` is as for `fitting`. */
export function buckled(
  s: Sculpt,
  options: {
    readonly on: (point: Point) => Point;
    readonly hang: Hang;
    readonly long: number;
    readonly high: number;
    readonly metal: string;
    readonly hide: string;
  },
): void {
  const { on, hang, long, high, metal, hide } = options;
  const THICK = 0.0035;
  s.surface(
    6,
    4,
    (u, v) => {
      // The outermost rows are the cut edges, which run down to what is beneath.
      const up = Math.max(-1, Math.min(1, (v - 0.5) * 3.9));
      const cut = v < 0.02 || v > 0.98 || u < 0.02 || u > 0.98;
      return on([(u - 0.5) * long, (up * high) / 2, cut ? -0.002 : THICK]);
    },
    {
      hang,
      rise: (v) => Math.max(0, Math.min(1, 0.5 + (v - 0.5) * 1.95)),
      patch: patch(
        long * STRAP_PIXELS,
        Math.max(7, high * STRAP_PIXELS),
        leather(hide, false, 0.5, { sewn: { low: 1, high: 1 } }),
      ),
    },
  );
  const size = high / 0.036;
  fitting(s, 'buckle', [metal, hide], hang, ([x, y, z]) =>
    on([x * size, y * size, z * size + THICK]),
  );
}

/** The leather of a belt all the way round: cut edges, a line of stitches along both, and holes for the tongue. */
function beltPaint(colour: string, edge: number, face: number): Painter {
  const main = ramp(colour);
  const hide = leather(colour, false, 0.44, {
    over: (at, value) => {
      const up = at.y - edge;
      if (up < 0 || up >= face) return { shades: main, value: value - 0.2, high: 0 };
      const rim = Math.min(up, face - 1 - up);
      if (rim === 0) return { shades: main, value: value + 0.12, high: 1.2, rough: 0.66 };
      if (rim === 1 && face > 7) {
        const thread = at.x % 4 < 3;
        return { shades: main, value: value + (thread ? 0.2 : -0.16), high: thread ? 2 : 0.8 };
      }
      const from = at.x - at.w / 2;
      const hole = from > 9 && from < 46 && from % 6 === 0 && up === face >> 1;
      return hole ? { shades: main, value: 0.02, high: -1 } : null;
    },
  });
  return hide;
}

/** A leather belt with a buckle, and its end looped over and hanging. */
export function belt(
  s: Sculpt,
  m: Measures,
  grow: number,
  colour: string,
  options: { y?: number; high?: number; metal?: string } = {},
): void {
  const { y = 0.935, high = 0.042, metal = '#d0a044' } = options;
  // Over both edges and the face, as `band` lays out its picture.
  const EDGE = 0.0246;
  const [edge, face] = [Math.round(EDGE * STRAP_PIXELS), Math.round(high * STRAP_PIXELS)];
  band(s, m, {
    painter: beltPaint(colour, edge, face),
    y,
    high,
    grow,
    size: [192, edge * 2 + face],
  });
  buckle(s, m, y, grow + 0.012, metal, { size: (high * 1.28) / 0.047, hide: colour });
  const z = torsoAt(m, y, grow).z;
  const steel = ramp(metal);
  const TIP = 0.86;
  const hide = leather(colour, false, 0.46, {
    sewn: { sides: 3 },
    // It ends in a metal tip, riveted on.
    over: (at) => {
      if (at.v < TIP) return null;
      const rivet = Math.abs(at.v - TIP - 0.05) < 0.025 && Math.abs(at.u - 0.5) < 0.09;
      const rim = at.v < TIP + 0.035;
      return {
        shades: steel,
        value: rivet ? 0.85 : rim ? 0.3 : 0.55,
        high: rivet ? 3.4 : rim ? 1.6 : 2.4,
        metal: 1,
        rough: 0.4,
      };
    },
  });
  s.tube(
    [
      [0.036, y + high / 2 + 0.003, z + 0.006],
      [0.037, y + high / 2 - 0.006, z + 0.0155],
      [0.04, y - high / 2 - 0.004, z + 0.017],
      [0.043, y - 0.075, z + 0.022],
      [0.046, y - 0.13, z + 0.026],
    ],
    () => [0.0125, 0.003],
    {
      hang: ([, py]) =>
        py > y - 0.04
          ? [['hips', 1]]
          : [
              ['skirtA0', 0.7],
              ['skirtA1', 0.3],
            ],
      patch: patch(12, 34, hide),
      rows: 4,
      around: 8,
      square: 5,
      // Its broad face, and the middle of its picture, turned outwards.
      side: [-1, 0, 0],
      across: flatFace(0.125),
    },
  );
}

/** A soft folded collar around the neck. */
export function collar(
  s: Sculpt,
  painter: Painter,
  options: { low?: number; high?: number; wide?: number; open?: number; fine?: number } = {},
): void {
  const { low = 1.318, high = 1.372, wide = 0.074, open, fine = 1 } = options;
  s.loft(
    [
      { y: low, x: wide + 0.03, z: wide + 0.012, back: wide + 0.012 },
      { y: (low + high) / 2, x: wide + 0.016, z: wide + 0.006, back: wide + 0.01 },
      { y: high, x: wide + 0.008, z: wide + 0.004, back: wide + 0.006 },
      { y: high - 0.006, x: wide - 0.008, z: wide - 0.01, back: wide - 0.008 },
    ],
    {
      around: 16,
      hang: 'chest',
      patch: patch(32 * fine, 5 * fine, painter),
      ...(open === undefined ? {} : { gap: () => open }),
      // Whatever closes around the neck over it hides it.
      layer: { around: 'neck', thick: () => wide },
    },
  );
}

/** Returned by a painter over cloth where there is none, as at a neckline: the skin itself shows. */
export const OPEN = 'open';

/** Folds that gather at the waist and hang from the shoulders, painted on a torso. */
export function drape(
  hex: string,
  salt: number,
  over?: (at: Dab, value: number) => ReturnType<Painter> | typeof OPEN,
): Painter {
  const main = ramp(hex);
  return (at) => {
    const y = torsoY(at);
    const a = around(at);
    const pinch = near(y, 0.98, 0.14);
    const creases = Math.sin((at.u * 11 + salt) * Math.PI * 2 + y * 5) * 0.2 * pinch;
    const pull = Math.sin((a * 5 - y * 9 + salt) * 2.2) * 0.09 * near(y, 1.14, 0.16);
    const chest = near(y, 1.18, 0.1) * near(a, 0.2, 0.3) * 0.16;
    const under = near(a, 0.5, 0.16) * near(y, 1.12, 0.16) * -0.24;
    const value =
      0.54 + creases + pull + chest + under - near(y, 0.955, 0.035) * 0.24 + (y - 1.05) * 0.24;
    const drawn = over?.(at, value);
    return drawn === OPEN ? null : (drawn ?? tone(main, value, at));
  };
}

/** The lowest height at which skin shows above the plain shirt. */
export const SHIRT_NECK = 1.272;

/** The shirt and braies worn when there is nothing else. */
export function undershirt({ sculpt: s, body: m }: Workshop): void {
  const shirt = '#ddd0b2';
  torso(s, m, {
    grow: 0.006,
    painter: drape(shirt, 2, (at) => {
      const y = torsoY(at);
      return y > SHIRT_NECK + 0.015 + around(at) * 0.045 ? OPEN : null;
    }),
  });
  sleeves(s, m, { to: 0.31, grow: 0.01, painter: cloth(shirt, { folds: 3, salt: 3 }) });
  skirt(s, m, { top: 0.95, hem: 0.7, flare: 0.012, painter: cloth(shirt, { folds: 8, salt: 4 }) });
}

/** A knee-length tunic with trimmed neck, cuffs, and hem, belted at the waist. */
const tunic: Piece = {
  colours: ['#a8472f', '#e2c078', '#6e4526'],
  neckline: 1.235,
  bulk: 0.012,
  flare: 0.15,
  hides: ['arms'],
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim, strap] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#6e4526'];
    const edge = ramp(trim);
    torso(s, m, {
      grow: 0.012,
      painter: drape(main, 1, (at, value) => {
        const y = torsoY(at);
        const a = around(at);
        // A round neck with a short slit, bordered with trim.
        const line = 1.305 - near(a, 0, 0.035) * 0.06 + a * 0.05;
        if (y > line) return OPEN;
        if (y > line - 0.03) return tone(edge, value + 0.1 + (at.x % 2) * 0.12, at, 0);
        return null;
      }),
    });
    sleeves(s, m, {
      grow: (d) => 0.012 + (d > 0.12 && d < 0.4 ? 0.006 : 0),
      painter: cloth(main, { folds: 3, depth: 0.7, salt: 5, hem: { colour: trim, pixels: 3 } }),
    });
    skirt(s, m, {
      hem: 0.5,
      flare: 0.055,
      waves: [0.016, 7],
      painter: cloth(main, {
        folds: 9,
        depth: 0.85,
        salt: 2,
        hem: { colour: trim, pixels: 3 },
      }),
    });
    if (!covered) belt(s, m, 0.018, strap);
  },
};

/** A long gown: close at the waist, full at the hem, with a laced front and wide cuffs. */
const dress: Piece = {
  colours: ['#4a6a8c', '#e0d2ac', '#6e4526'],
  neckline: 1.25,
  bulk: 0.01,
  hides: ['arms'],
  flare: 0.24,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    const edge = ramp(trim);
    const linen = ramp('#e8dcc0');
    const lace = ramp(colours[2] ?? '#6e4526');
    torso(s, m, {
      grow: 0.009,
      painter: drape(main, 3, (at, value) => {
        const y = torsoY(at);
        const a = around(at);
        const line = 1.27 + a * a * 0.35;
        if (y > line + 0.024) return OPEN;
        if (y > line) return tone(linen, value + 0.12, at, 0);
        if (y > line - 0.024) return tone(edge, value + 0.12, at, 0);
        // A laced panel down the front.
        const wide = 0.05 + (y - 0.95) * 0.13;
        if (a < wide && y > 0.95) {
          const cross = (at.y + (at.u > 0.5 ? 1 : 0)) % 3 === 0;
          return cross ? tone(lace, 0.5, at, 0) : tone(linen, value + 0.05, at, 0);
        }
        if (a < wide + 0.045 && y > 0.95) return tone(edge, value, at, 0);
        return null;
      }),
    });
    sleeves(s, m, {
      to: 0.4,
      grow: (d) => 0.009 + Math.max(0, d - 0.24) * 0.24,
      painter: cloth(main, { folds: 3, salt: 7, hem: { colour: trim, pixels: 2 } }),
    });
    sleeves(s, m, { from: 0.33, grow: 0.007, rows: 3, painter: cloth('#e8dcc0', { folds: 3 }) });
    skirt(s, m, {
      hem: 0.035,
      flare: 0.17,
      waves: [0.024, 8],
      around: 32,
      pixels: 72,
      painter: cloth(main, {
        folds: 10,
        depth: 1,
        salt: 6,
        hem: { colour: trim, pixels: 3 },
        over: (at, value) => {
          // An apron-like front panel in the trim colour.
          const a = around(at);
          const wide = 0.1 + (1 - at.v) * 0.05;
          if (a < wide) return at.y < 2 ? tone(edge, 0.3, at, 0) : tone(linen, value + 0.02, at);
          return a < wide + 0.03 ? tone(ramp(main), value - 0.32, at, 0) : null;
        },
      }),
    });
    if (!covered)
      band(s, m, { painter: plain(trim, 0.6), y: 0.95, high: 0.03, grow: 0.012, dip: 0.02 });
  },
};

/** A long loose robe with a contrasting front, wide sleeves, and a sash. */
const robe: Piece = {
  colours: ['#3f5a5c', '#e2c078', '#a8472f'],
  neckline: 1.25,
  bulk: 0.018,
  hides: ['arms'],
  flare: 0.15,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim, sash] = [pick(colours, 0), pick(colours, 1), colours[2] ?? pick(colours, 1)];
    const edge = ramp(trim);
    const under = ramp('#e6dabc');
    torso(s, m, {
      grow: 0.018,
      painter: drape(main, 4, (at, value) => {
        const y = torsoY(at);
        const a = around(at);
        const open = Math.max(0, (y - 1.0) * 0.26);
        if (a < open - 0.02) return y > 1.27 ? OPEN : tone(under, value, at);
        if (a < open + 0.055) return tone(edge, value + 0.06, at, 0);
        return null;
      }),
    });
    sleeves(s, m, {
      to: 0.41,
      grow: (d) => 0.02 + Math.max(0, d - 0.14) * 0.2,
      painter: cloth(main, { folds: 3, depth: 0.9, salt: 9, hem: { colour: trim, pixels: 3 } }),
    });
    sleeves(s, m, { from: 0.32, grow: 0.006, rows: 3, painter: cloth('#e6dabc', { folds: 3 }) });
    skirt(s, m, {
      hem: 0.05,
      flare: 0.105,
      waves: [0.02, 7],
      pixels: 66,
      painter: cloth(main, {
        folds: 9,
        depth: 1,
        salt: 8,
        hem: { colour: trim, pixels: 4 },
        over: (at, value) => {
          const a = around(at);
          if (a < 0.035) return tone(ramp(main), value - 0.3, at, 0);
          return a < 0.09 ? tone(edge, value + 0.02, at, 0) : null;
        },
      }),
    });
    if (!covered) {
      band(s, m, {
        painter: cloth(sash, { folds: 9, depth: 0.4 }),
        y: 0.955,
        high: 0.075,
        grow: 0.02,
      });
    }
    if (!covered) tail(s, m, sash, 0.075, 0.955);
    collar(s, cloth(trim, { folds: 2 }), { open: 0.45 });
  },
};

/** The loose end of a sash, hanging at one hip. */
export function tail(s: Sculpt, m: Measures, colour: string, x: number, y: number): void {
  const z = torsoAt(m, y, 0.03).z;
  for (const [dx, long] of [
    [0, 0.26],
    [0.03, 0.19],
  ] as const) {
    s.tube(
      [
        [x + dx * 0.5, y, z],
        [x + dx, y - 0.05, z + 0.012],
        [x + dx * 1.3, y - long, z + 0.03],
      ],
      (v) => [0.017 + v * 0.01, 0.006],
      {
        hang: ([, py]) =>
          py > y - 0.03
            ? [['hips', 1]]
            : [
                ['skirtA0', 0.5],
                ['skirtA1', 0.5],
              ],
        patch: patch(5, 12, cloth(colour, { folds: 2 })),
        rows: 4,
        around: 6,
      },
    );
  }
}

/** The hanging sleeve of a kimono: a deep pouch of cloth under the forearm. */
function kimonoSleeves(s: Sculpt, m: Measures, main: string, trim: string): void {
  sleeves(s, m, {
    to: 0.2,
    grow: (d) => 0.016 + Math.max(0, d) * 0.06,
    painter: cloth(main, { folds: 3, salt: 12 }),
  });
  const worn = patch(
    26,
    16,
    cloth(main, {
      folds: 3,
      depth: 0.7,
      salt: 11,
      over: (at, value) => {
        if (at.x < 2 || at.x > 23) return null;
        return at.y < 2 ? tone(ramp(trim), value + 0.06, at, 0) : null;
      },
    }),
  );
  for (const side of SIDES) {
    s.within(armSpace(side, m.shoulder), () => {
      // Rings along the arm; the back edge drops well below the wrist.
      s.loft(
        [
          { y: -0.385, x: 0.03, z: 0.03, back: 0.12 },
          { y: -0.395, x: 0.052, z: 0.052, back: 0.17, square: 2.8 },
          { y: -0.3, x: 0.056, z: 0.056, back: 0.16, square: 2.8 },
          { y: -0.2, x: 0.057, z: 0.058, back: 0.12, square: 2.6 },
          { y: -0.12, x: 0.058, z: 0.06, back: 0.07 },
          { y: -0.09, x: 0.03, z: 0.03 },
        ],
        { around: 12, hang: hangArm(side), patch: worn },
      );
    });
  }
}

/** The bow of a wide sash, behind. */
function bow(s: Sculpt, m: Measures, colour: string): void {
  const back = -(torsoAt(m, 0.99, 0.02).back ?? 0.1);
  const silk = cloth(colour, { folds: 2 });
  for (const side of [-1, 1]) {
    s.ball([side * 0.05, 1.0, back - 0.02], [0.055, 0.036, 0.026], {
      hang: 'spine',
      patch: patch(10, 6, silk),
      around: 8,
      rows: 4,
    });
  }
  s.ball([0, 0.99, back - 0.03], [0.022, 0.03, 0.022], {
    hang: 'spine',
    patch: patch(5, 5, silk),
    around: 6,
    rows: 4,
  });
}

/** A wrapped kimono with a wide sash. */
const kimono: Piece = {
  colours: ['#3f5a80', '#e8dcc0', '#8c3b46'],
  neckline: 1.18,
  bulk: 0.014,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim, obi] = [pick(colours, 0), pick(colours, 1), colours[2] ?? pick(colours, 1)];
    const edge = ramp(trim);
    const inner = ramp('#f0e6d0');
    torso(s, m, {
      grow: 0.014,
      painter: drape(main, 6, (at, value) => {
        const y = torsoY(at);
        const x = (at.u - 0.5) * 2;
        // The left side crosses over the right, leaving a V at the throat.
        const left = (y - 1.06) * 0.36;
        if (Math.abs(x) < left - 0.055 && y > 1.2) return OPEN;
        if (Math.abs(x) < left - 0.02 && y > 1.16) return tone(inner, 0.72, at, 0);
        if (x > left - 0.02 && x < left + 0.06 && y > 1.0) return tone(edge, value + 0.08, at, 0);
        if (x < -left + 0.02 && x > -left - 0.06 && y > 1.09)
          return tone(edge, value - 0.04, at, 0);
        return null;
      }),
    });
    kimonoSleeves(s, m, main, trim);
    skirt(s, m, {
      hem: 0.05,
      flare: 0.045,
      waves: [0.01, 5],
      painter: cloth(main, {
        folds: 6,
        depth: 0.7,
        salt: 13,
        hem: { colour: trim, pixels: 2 },
        over: (at, value) => {
          const x = (at.u - 0.5) * 2;
          const line = 0.06 + (1 - at.v) * 0.05;
          if (x > line && x < line + 0.035) return tone(edge, value, at, 0);
          if (x > line - 0.03 && x <= line) return tone(ramp(main), value - 0.3, at, 0);
          // Scattered flowers near the hem.
          const cell = (at.x * 7 + Math.floor(at.y / 4) * 13) % 23;
          return at.v < 0.4 && at.y % 4 === 1 && cell < 3 ? tone(edge, 0.7, at, 0) : null;
        },
      }),
    });
    if (!covered) {
      band(s, m, {
        painter: cloth(obi, {
          folds: 5,
          depth: 0.25,
          over: (at, value) => (Math.abs(at.v - 0.5) < 0.1 ? tone(edge, value + 0.1, at, 0) : null),
        }),
        y: 0.985,
        high: 0.115,
        grow: 0.016,
      });
    }
    if (!covered) bow(s, m, obi);
    collar(s, cloth(trim, { folds: 1, base: 0.66 }), { low: 1.31, high: 1.375, open: 0.75 });
  },
};

/** A long riding coat that folds across the chest, with a high collar and a bright sash. */
const deel: Piece = {
  colours: ['#33688c', '#e0a83c', '#d2622e'],
  bulk: 0.018,
  hides: ['arms'],
  flare: 0.12,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    const sash = colours[2] === '#6e4526' ? trim : (colours[2] ?? trim);
    const edge = ramp(trim);
    torso(s, m, {
      grow: 0.018,
      painter: drape(main, 8, (at, value) => {
        const y = torsoY(at);
        const x = (at.u - 0.5) * 2;
        // The flap runs from the throat to the right arm, then down the side.
        const across = x <= 0.02 && x > -0.36 ? 1.315 + x * 0.34 : null;
        if (across !== null && Math.abs(y - across) < 0.018) return tone(edge, value + 0.12, at, 0);
        if (across !== null && y < across - 0.018 && y > across - 0.04)
          return tone(ramp(main), value - 0.24, at, 0);
        if (Math.abs(x + 0.37) < 0.03 && y < 1.2) return tone(edge, value, at, 0);
        return null;
      }),
    });
    sleeves(s, m, {
      grow: (d) => 0.016 + (d > 0.38 ? 0.01 : 0),
      painter: cloth(main, { folds: 3, depth: 0.8, salt: 15, hem: { colour: trim, pixels: 4 } }),
    });
    skirt(s, m, {
      hem: 0.27,
      flare: 0.085,
      waves: [0.014, 6],
      painter: cloth(main, {
        folds: 8,
        depth: 0.8,
        salt: 14,
        hem: { colour: trim, pixels: 3 },
        over: (at, value) => {
          const x = (at.u - 0.5) * 2;
          return Math.abs(x + 0.24) < 0.022 ? tone(edge, value, at, 0) : null;
        },
      }),
    });
    if (!covered) {
      band(s, m, {
        painter: cloth(sash, { folds: 11, depth: 0.7 }),
        y: 0.955,
        high: 0.1,
        grow: 0.022,
        thick: 0.016,
      });
    }
    if (!covered) tail(s, m, sash, -0.09, 0.95);
    collar(s, plain(trim, 0.55), { low: 1.31, high: 1.388, wide: 0.07 });
  },
};

/** A long open coat with broad lapels over a buttoned waistcoat, much worn at the elbows. */
const longCoat: Piece = {
  colours: ['#4a4f63', '#8a5a3c', '#e2c078'],
  bulk: 0.022,
  hides: ['arms'],
  flare: 0.12,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, vest, trim] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const inner = ramp(vest);
    const edge = ramp(trim);
    const coat = ramp(main);
    torso(s, m, {
      grow: 0.01,
      painter: drape(vest, 5, (at, value) => {
        const y = torsoY(at);
        const a = around(at);
        if (y > 1.24 && a < (y - 1.2) * 0.9) return tone(ramp('#ece2c8'), value + 0.12, at, 0);
        if (a < 0.022)
          return at.y % 4 === 1 ? tone(edge, 0.85, at, 0) : tone(inner, value - 0.22, at, 0);
        return null;
      }),
    });
    skirt(s, m, {
      hem: 0.62,
      flare: 0.035,
      waves: [0.01, 7],
      painter: cloth(vest, { folds: 8, salt: 19, hem: { colour: trim, pixels: 1 } }),
    });
    if (!covered) belt(s, m, 0.014, '#4a3020', { high: 0.034 });
    // The coat itself, open down the front.
    const open = (y: number): number => 0.36 + Math.max(0, y - 1.12) * 0.9;
    const rows = 9;
    s.surface(
      24,
      rows,
      (u, v) => {
        const y = 0.9 + v * 0.425;
        const angle = Math.PI + (u - 0.5) * 2 * (Math.PI - open(y));
        return onBody(m, y, angle, 0.023);
      },
      {
        hang: hangTorso,
        patch: patch(48, 21, (at) => {
          const value =
            0.52 +
            (at.v - 0.4) * 0.2 +
            Math.sin(at.u * 40 + at.v * 5) * 0.07 * near(at.v, 0.1, 0.4);
          return tone(coat, value, at);
        }),
      },
    );
    for (const side of [-1, 1]) {
      strip(
        s,
        [0.9, 1.0, 1.1, 1.2, 1.27, 1.325].map((y) =>
          onBody(m, y, side * (open(y) + 0.06), 0.026 + near(y, 1.2, 0.1) * 0.006),
        ),
        0.024,
        (at) => tone(at.x === 1 ? edge : coat, 0.62, at, 0.2),
        { thick: 0.007, rows: 10 },
      );
    }
    skirt(s, m, {
      top: 0.92,
      hem: 0.24,
      grow: 0.024,
      flare: 0.085,
      waves: [0.018, 7],
      open: [0.36, 0.72],
      painter: cloth(main, {
        folds: 8,
        depth: 1,
        salt: 20,
        hem: { colour: trim, pixels: 2 },
        over: (at, value) => (at.x < 1 || at.x >= at.w - 1 ? tone(edge, value, at, 0) : null),
      }),
    });
    sleeves(s, m, {
      grow: (d) => 0.017 + (d > 0.36 ? 0.012 : 0),
      painter: cloth(main, {
        folds: 3,
        depth: 0.8,
        salt: 22,
        hem: { colour: trim, pixels: 3 },
        // Leather patches on the elbows.
        over: (at, value) =>
          near(at.v, 0.47, 0.1) > 0 && Math.abs(at.u - 0.5) > 0.36
            ? tone(ramp('#8a5a34'), value, at, 0)
            : null,
      }),
    });
    collar(s, cloth(main, { folds: 2, base: 0.62 }), {
      low: 1.3,
      high: 1.4,
      wide: 0.08,
      open: 0.7,
    });
    collar(s, cloth('#ece2c8', { folds: 3, base: 0.66 }), {
      low: 1.3,
      high: 1.375,
      wide: 0.066,
      open: 0.25,
    });
  },
};

/** A fitted doublet with puffed, slashed sleeves, buttons, and a short skirt. */
const doublet: Piece = {
  colours: ['#93304a', '#e6bd5c'],
  bulk: 0.014,
  flare: 0.24,
  hides: ['arms'],
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    const edge = ramp(trim);
    const main7 = ramp(main);
    torso(s, m, {
      grow: 0.013,
      painter: drape(main, 10, (at, value) => {
        const y = torsoY(at);
        const a = around(at);
        if (a < 0.022) {
          if (at.u < 0.5) return tone(main7, value - 0.3, at, 0);
          if (at.y % 3 === 1) return tone(edge, 0.8, at, 0);
        }
        // Seams of trim from shoulder to waist.
        const seam = 0.16 + (y - 0.95) * 0.32;
        return Math.abs(a - seam) < 0.022 && y < 1.3 ? tone(edge, value - 0.02, at, 0) : null;
      }),
    });
    // The puff: stripes of both colours, gathered above the elbow.
    sleeves(s, m, {
      to: 0.19,
      rows: 7,
      around: 12,
      grow: (d) => 0.01 + 0.036 * Math.sin(Math.max(0, Math.min(1, (d + 0.03) / 0.22)) * Math.PI),
      painter: (at) => {
        const stripe = at.x % 4 < 2;
        const value = 0.5 + near(at.v, 0.6, 0.4) * 0.3 - (at.x % 2) * 0.12;
        return tone(stripe ? main7 : edge, value, at, 0.1);
      },
    });
    sleeves(s, m, {
      from: 0.17,
      grow: 0.009,
      rows: 7,
      painter: cloth(main, { folds: 3, salt: 17, hem: { colour: trim, pixels: 2 } }),
    });
    skirt(s, m, {
      top: 0.955,
      hem: 0.735,
      flare: 0.05,
      waves: [0.014, 9],
      painter: cloth(main, { folds: 12, depth: 0.9, salt: 18, hem: { colour: trim, pixels: 2 } }),
    });
    if (!covered) belt(s, m, 0.016, '#4a3020', { high: 0.032 });
    collar(s, plain(trim, 0.6), { high: 1.385, wide: 0.068, open: 0.3 });
  },
};

/** Cloth stitched into narrow channels, with a dark line of stitches between them. */
const quilted = (hex: string): Painter => {
  const main = ramp(hex);
  return touched(
    (at) => {
      const across = at.x % 6;
      if (across === 0) return tone(main, at.y % 3 === 0 ? 0.3 : 0.12, at, 0);
      return tone(main, 0.42 + near(across, 3, 3) * 0.2 + (at.v - 0.5) * 0.16, at, 0.2);
    },
    (at) => ({ high: Math.sin(((at.x % 6) / 6) * Math.PI) * 1.4 }),
  );
};

/** A close padded coat with a short skirt, laced in front: what is worn under mail and plate. */
const armingCoat: Piece = {
  colours: ['#a8472f', '#6e4526'],
  bulk: 0.008,
  hides: ['arms'],
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, cord] = [pick(colours, 0), pick(colours, 1)];
    const padded = quilted(main);
    const lace = ramp(cord);
    torso(s, m, {
      grow: 0.008,
      fine: 2,
      painter: (at) =>
        Math.abs(at.u - 0.5) < 0.012 ? tone(lace, at.y % 4 < 2 ? 0.8 : 0.15, at, 0) : padded(at),
    });
    sleeves(s, m, { grow: 0.006, fine: 2, painter: padded });
    skirt(s, m, {
      hem: 0.68,
      flare: 0.03,
      grow: 0.008,
      waves: [0.004, 8],
      fine: 2,
      painter: padded,
    });
    if (!covered) belt(s, m, 0.014, cord, { high: 0.032 });
    if (!covered) collar(s, padded, { high: 1.375, wide: 0.066, fine: 2 });
  },
};

/**
 * A close suit worn under armour: crossed at the throat, bound at the wrists,
 * and short enough to fight in. It shows wherever the plates leave off.
 */
const underSuit: Piece = {
  colours: ['#3f4a68', '#e8dcc0', '#33302f'],
  neckline: 1.17,
  bulk: 0.012,
  hides: ['arms'],
  flare: 0.16,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, trim, cord] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#33302f'];
    const edge = ramp(trim);
    torso(s, m, {
      grow: 0.012,
      painter: drape(main, 12, (at, value) => {
        const y = torsoY(at);
        const x = (at.u - 0.5) * 2;
        const left = (y - 1.12) * 0.42;
        if (Math.abs(x) < left - 0.03) return OPEN;
        if (Math.abs(x) < left + 0.03) return tone(edge, value + 0.08, at, 0);
        return null;
      }),
    });
    sleeves(s, m, {
      to: 0.34,
      grow: (d) => 0.014 + near(d, 0.22, 0.16) * 0.016,
      painter: cloth(main, { folds: 4, depth: 0.9, salt: 31 }),
    });
    // Wrapped with cord from the forearm to the wrist.
    sleeves(s, m, {
      from: 0.32,
      grow: 0.008,
      rows: 3,
      painter: (at) => tone(at.y % 2 ? ramp(cord) : ramp(main), 0.5 + at.v * 0.2, at, 0),
    });
    skirt(s, m, {
      hem: 0.5,
      flare: 0.055,
      waves: [0.014, 9],
      painter: cloth(main, { folds: 12, depth: 1, salt: 32, hem: { colour: trim, pixels: 1 } }),
    });
    if (!covered) belt(s, m, 0.018, cord);
    collar(s, cloth(trim, { folds: 1, base: 0.66 }), { low: 1.31, high: 1.372, open: 0.7 });
  },
};

/** All everyday clothes, by id. */
export const CLOTHES: Readonly<Record<string, Piece>> = {
  tunic,
  dress,
  robe,
  kimono,
  deel,
  longCoat,
  doublet,
  underSuit,
  armingCoat,
};
