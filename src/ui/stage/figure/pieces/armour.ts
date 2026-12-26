/**
 * Armour for the body: gambeson, mail, plate, lamellar, and samurai armour.
 *
 * Depends on: body.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts, clothes.ts.
 */
import {
  armSize,
  hangSkirt,
  hangTorso,
  skirt,
  sleeves,
  torso,
  torsoAt,
  type Measures,
} from '../body';
import {
  cloth,
  mail as mailPaint,
  metal,
  near,
  ramp,
  scales,
  tone,
  type Dab,
  type Painter,
} from '../paint';
import { moved, pick, turned, type Piece } from '../piece';
import { patch, type Sculpt } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { belt, collar, onBody, strip, tail } from './clothes';

const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

/** Cloth stitched into padded channels. */
function quilt(hex: string, wide: number, high = 0): Painter {
  const main = ramp(hex);
  return (at) => {
    const across = at.x % wide;
    const channel = across === 0 ? -0.34 : near(across, (wide + 1) / 2, wide / 2) * 0.2;
    const stitch = high > 0 && at.y % high === 0 ? -0.2 : 0;
    return tone(
      main,
      0.5 + channel + stitch + (at.v - 0.5) * 0.24 + near(around(at), 0.5, 0.14) * -0.08,
      at,
      0.2,
    );
  };
}

/** Curved plates over the shoulder, one lapping the next. */
function pauldrons(
  s: Sculpt,
  m: Measures,
  painter: Painter,
  options: { size?: number; plates?: number; shine?: number; trim?: string },
): void {
  const { size = 1, plates = 3, shine = 1, trim } = options;
  const worn = patch(20, 8, trim ? edged(painter, trim) : painter, { metal: shine });
  for (const side of SIDES) {
    s.within(armSpace(side, m.shoulder), () => {
      for (let i = plates - 1; i >= 0; i--) {
        const out = 0.03 * size - i * 0.0045;
        const top = i === 0 ? 0.075 : 0.03 - i * 0.034;
        const low = -0.03 - i * 0.036;
        const r = armSize(m, 0.03) + out;
        s.loft(
          i === 0
            ? [
                { y: low, x: r + 0.008, z: r + 0.02 },
                { y: low + 0.02, x: r + 0.008, z: r + 0.022 },
                { y: 0.02, x: r * 0.96, z: r + 0.012 },
                { y: 0.052, x: r * 0.66, z: r * 0.76 },
                { y: top, x: 0, z: 0 },
              ]
            : [
                { y: low, x: r + 0.006, z: r + 0.012 },
                { y: (low + top) / 2, x: r + 0.002, z: r + 0.008 },
                { y: top, x: r - 0.008, z: r },
              ],
          { around: 12, hang: `upperArm${side}`, patch: worn },
        );
      }
    });
  }
}

/** A painter with a bright border along the bottom edge. */
function edged(painter: Painter, trim: string): Painter {
  const edge = ramp(trim);
  return (at) => (at.y === 0 ? tone(edge, 0.72, at, 0.2) : painter(at));
}

/** A thick quilted coat, split at the front for riding and walking. */
const gambeson: Piece = {
  colours: ['#a8472f', '#6e4526'],
  bulk: 0.026,
  hides: ['arms'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, strap] = [pick(colours, 0), pick(colours, 1)];
    const quilted = quilt(main, 4);
    const dark = ramp(main);
    const lace = ramp('#e0cfa2');
    torso(s, m, {
      grow: 0.026,
      painter: (at) => {
        const a = around(at);
        if (a < 0.02) return at.y % 3 === 0 ? tone(lace, 0.7, at, 0) : tone(dark, 0.08, at, 0);
        return quilted(at);
      },
    });
    sleeves(s, m, {
      grow: (d) => 0.02 + (d > 0.4 ? -0.005 : 0),
      painter: quilt(main, 3, 5),
    });
    skirt(s, m, {
      hem: 0.53,
      flare: 0.06,
      grow: 0.026,
      waves: [0.006, 8],
      open: [0.02, 0.26],
      painter: (at) => (at.y < 2 ? tone(dark, 0.25 + at.y * 0.2, at, 0) : quilt(main, 4)(at)),
    });
    belt(s, m, 0.03, strap, { metal: '#b9bfc4' });
    collar(s, quilt(main, 3), { high: 1.392, wide: 0.076 });
  },
};

/** A mail shirt over a padded coat, with a cloth hem below. */
const mail: Piece = {
  colours: ['#858c94', '#86402c', '#6e4526'],
  bulk: 0.024,
  hides: ['arms'],
  flare: 0.12,
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, under, strap] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#6e4526'];
    torso(s, m, { grow: 0.022, painter: mailPaint(steel), finish: { metal: 0.55 } });
    sleeves(s, m, {
      from: 0.18,
      grow: 0.009,
      rows: 7,
      painter: cloth(under, { folds: 3, hem: { colour: strap, pixels: 2 } }),
    });
    sleeves(s, m, {
      to: 0.26,
      grow: (d) => 0.02 + Math.max(0, d - 0.15) * 0.08,
      rows: 7,
      painter: mailPaint(steel, 0.46, '#d0a044'),
      finish: { metal: 0.55 },
    });
    skirt(s, m, {
      top: 0.9,
      hem: 0.46,
      flare: 0.062,
      grow: 0.012,
      waves: [0.012, 8],
      painter: cloth(under, { folds: 10, depth: 0.9, hem: { colour: '#d8bd84', pixels: 2 } }),
    });
    skirt(s, m, {
      hem: 0.62,
      flare: 0.055,
      grow: 0.024,
      waves: [0.008, 8],
      open: [0.01, 0.2],
      painter: mailPaint(steel, 0.46, '#d0a044'),
      finish: { metal: 0.55 },
    });
    collar(s, mailPaint(steel), { low: 1.3, high: 1.37, wide: 0.076 });
    belt(s, m, 0.028, strap, { high: 0.05 });
  },
};

/** A steel breastplate and shoulders over mail, with a cloth in the wearer's colours. */
const plate: Piece = {
  colours: ['#aab2ba', '#a8472f', '#e2c078'],
  bulk: 0.034,
  hides: ['arms'],
  flare: 0.1,
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, main, trim] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const shiny = metal(steel, { base: 0.56 });
    const edge = ramp(trim);
    torso(s, m, { grow: 0.014, painter: mailPaint(steel, 0.38), finish: { metal: 0.5 } });
    // The breastplate swells over the chest and comes to a gentle ridge.
    torso(s, m, {
      from: 0.985,
      to: 1.3,
      grow: (y) => 0.024 + near(y, 1.13, 0.16) * 0.016,
      finish: { metal: 1 },
      painter: (at) => {
        const a = around(at);
        if (at.y >= at.h - 2 || at.y === 0)
          return tone(edge, 0.6 + (at.y === 0 ? -0.2 : 0.15), at, 0);
        if (Math.abs(a - 0.47) < 0.02) return tone(ramp(steel), 0.1, at, 0);
        const ridge = a < 0.02 ? 0.95 : a < 0.05 ? 0.42 : null;
        return ridge === null ? shiny(at) : tone(ramp(steel), ridge, at, 0);
      },
      warp: ([x, y, z]) => [x, y, z + (z > 0 ? 0.016 * near(x, 0, 0.09) : 0)],
    });
    sleeves(s, m, { grow: 0.01, painter: mailPaint(steel, 0.4), finish: { metal: 0.5 } });
    // Plates on the upper arm, elbow, and forearm.
    for (const [from, to, more] of [
      [0.1, 0.185, 0.02],
      [0.285, 0.42, 0.017],
    ] as const) {
      sleeves(s, m, {
        from,
        to,
        grow: more,
        rows: 3,
        painter: edged(metal(steel), trim),
        finish: { metal: 1 },
      });
    }
    for (const side of SIDES) {
      s.within(armSpace(side, m.shoulder), () => {
        s.ball([0.004, -0.235, -0.012], [0.058, 0.044, 0.062], {
          hang: `foreArm${side}`,
          patch: patch(14, 8, metal(steel), { metal: 1 }),
          around: 10,
          rows: 5,
        });
        s.ball([0.062, -0.235, -0.006], [0.012, 0.034, 0.034], {
          hang: `foreArm${side}`,
          patch: patch(8, 8, metal(steel, { base: 0.62 }), { metal: 1 }),
          around: 8,
          rows: 4,
        });
      });
    }
    pauldrons(s, m, metal(steel, { base: 0.6 }), { size: 1.35, trim });
    // Cloth below, mail over it, then hoops of steel around the hips.
    skirt(s, m, {
      hem: 0.4,
      flare: 0.075,
      waves: [0.016, 8],
      painter: cloth(main, {
        folds: 10,
        depth: 0.9,
        hem: { colour: trim, pixels: 3 },
      }),
    });
    skirt(s, m, {
      hem: 0.66,
      flare: 0.05,
      grow: 0.022,
      waves: [0.004, 8],
      painter: mailPaint(steel, 0.42),
      finish: { metal: 0.5 },
    });
    for (let i = 2; i >= 0; i--) {
      skirt(s, m, {
        top: 0.985 - i * 0.045,
        hem: 0.92 - i * 0.052,
        flare: 0.012,
        grow: 0.028 + i * 0.006,
        waves: [0, 1],
        rows: 1,
        around: 20,
        painter: edged(metal(steel, { base: 0.55 }), trim),
        finish: { metal: 1 },
      });
    }
    belt(s, m, 0.036, '#5a3a24', { y: 0.965, high: 0.036 });
    collar(s, metal(steel, { base: 0.6 }), { low: 1.295, high: 1.385, wide: 0.082 });
  },
};

/** Rows of laced plates over a coat, with broad shoulder flaps. */
const lamellar: Piece = {
  colours: ['#8a5638', '#33688c', '#e0a83c'],
  bulk: 0.03,
  hides: ['arms'],
  flare: 0.12,
  make: ({ sculpt: s, body: m }, colours) => {
    const [plates, coat, trim] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const rows = scales(plates, trim, { wide: 3, high: 4 });
    const edge = ramp(trim);
    torso(s, m, { grow: 0.014, painter: cloth(coat, { folds: 4 }) });
    torso(s, m, {
      from: 0.9,
      to: 1.27,
      grow: (y) => 0.028 + near(y, 1.13, 0.14) * 0.006,
      finish: { metal: 0.5 },
      painter: (at) => (at.y >= at.h - 1 || at.y === 0 ? tone(edge, 0.62, at, 0) : rows(at)),
    });
    sleeves(s, m, {
      grow: (d) => 0.014 + (d > 0.1 && d < 0.38 ? 0.008 : 0),
      painter: cloth(coat, { folds: 3, depth: 0.8, hem: { colour: trim, pixels: 3 } }),
    });
    skirt(s, m, {
      hem: 0.3,
      flare: 0.085,
      waves: [0.014, 7],
      open: [0.01, 0.2],
      painter: cloth(coat, { folds: 9, depth: 0.9, hem: { colour: trim, pixels: 3 } }),
    });
    skirt(s, m, {
      top: 0.93,
      hem: 0.55,
      flare: 0.06,
      grow: 0.032,
      waves: [0.003, 6],
      open: [0.16, 0.42],
      finish: { metal: 0.5 },
      painter: (at) =>
        at.y < 1 || at.x < 1 || at.x >= at.w - 1
          ? tone(edge, 0.6, at, 0)
          : scales(plates, trim, { wide: 3, high: 4 })(at),
    });
    // Flaps over the shoulders, wrapped a little around the arm.
    const flap = patch(
      18,
      16,
      (at) =>
        at.y === 0 || at.x === 0 || at.x === at.w - 1
          ? tone(edge, 0.62, at, 0)
          : scales(plates, trim, { wide: 3, high: 4 })(at),
      { metal: 0.5 },
    );
    for (const side of SIDES) {
      s.within(armSpace(side, m.shoulder), () => {
        const r = armSize(m, 0.05) + 0.026;
        s.surface(
          8,
          5,
          (u, v) => {
            const angle = Math.PI / 2 + (u - 0.5) * 2.9;
            const y = 0.062 - (1 - v) * 0.2;
            const close = y > 0.01 ? Math.cos(((y - 0.01) / 0.06) * 1.25) : 1;
            const wide = r + (1 - v) * 0.02;
            return [Math.sin(angle) * wide * close, y, Math.cos(angle) * (wide + 0.012) * close];
          },
          { hang: `upperArm${side}`, patch: flap },
        );
      });
    }
    collar(s, cloth(trim, { folds: 2 }), { high: 1.385, wide: 0.074, open: 0.25 });
    belt(s, m, 0.036, '#4a3020', { y: 0.955 });
  },
};

/** Lacquered plates and bright lacing: cuirass, hanging skirts, and great square shoulder guards. */
const samuraiArmour: Piece = {
  colours: ['#a83a34', '#33302f', '#d0a044', '#3f4a68'],
  bulk: 0.036,
  hides: ['arms'],
  flare: 0.14,
  make: ({ sculpt: s, body: m }, colours) => {
    const [lace, lacquer, gold, coat] = [
      pick(colours, 0),
      pick(colours, 1),
      pick(colours, 2),
      colours[3] ?? '#3f4a68',
    ];
    const black = ramp(lacquer);
    const cord = ramp(lace);
    const bright = ramp(gold);
    // Rows of dark plate showing under bands of upright lacing.
    const laced: Painter = (at) => {
      const down = at.y % 5;
      const light = (at.v - 0.5) * 0.2 - near(around(at), 0.5, 0.1) * 0.1;
      if (down === 4) return tone(black, 0.75 + light, at, 0);
      if (down === 0) return tone(black, 0.3 + light, at, 0);
      return tone(cord, 0.4 + down * 0.1 + light - (at.x % 2) * 0.16, at, 0);
    };
    const framed: Painter = (at) =>
      at.x === 0 || at.x === at.w - 1 || at.y === 0 || at.y === at.h - 1
        ? tone(bright, 0.6, at, 0)
        : laced(at);

    torso(s, m, { grow: 0.014, painter: cloth(coat, { folds: 4 }) });
    torso(s, m, {
      from: 0.955,
      to: 1.26,
      grow: (y) => 0.03 + near(y, 1.1, 0.16) * 0.012,
      finish: { metal: 0.25 },
      painter: (at) => {
        // A lacquered panel across the upper chest, with a crest.
        const a = around(at);
        if (at.y >= at.h - 1 || at.y === 0) return tone(bright, 0.62, at, 0);
        if (at.v > 0.66 && a < 0.42) {
          const crest = Math.hypot(a * 24, (at.v - 0.82) * 17);
          if (crest < 2.4) return tone(bright, 0.8 - crest * 0.1, at, 0);
          return tone(black, 0.42 + near(a, 0.2, 0.1) * 0.3, at, 0);
        }
        return laced(at);
      },
    });
    for (const x of [-1, 1]) {
      strip(
        s,
        [
          onBody(m, 1.24, x * 0.5, 0.036),
          onBody(m, 1.3, x * 0.85, 0.03),
          onBody(m, 1.24, Math.PI - x * 0.5, 0.036),
        ].map((p, i) => (i === 1 ? [x * 0.105, 1.338, 0] : p)),
        0.022,
        () => black[4] ?? null,
        { thick: 0.01, rows: 8 },
      );
    }
    sleeves(s, m, {
      grow: (d) => 0.016 + near(d, 0.2, 0.16) * 0.02,
      painter: cloth(coat, { folds: 3, depth: 0.9 }),
    });
    // Splints on the forearm.
    sleeves(s, m, {
      from: 0.27,
      grow: 0.014,
      rows: 4,
      finish: { metal: 0.5 },
      painter: (at) => tone(black, at.x % 3 === 0 ? 0.12 : 0.5 + (at.y % 4 === 0 ? 0.3 : 0), at, 0),
    });
    skirt(s, m, {
      hem: 0.3,
      flare: 0.085,
      grow: 0.012,
      waves: [0.02, 8],
      painter: cloth(coat, { folds: 10, depth: 1 }),
    });
    // Seven hanging panels, each on the cloth bones below it.
    const panel = patch(9, 15, framed, { metal: 0.25 });
    for (let i = 0; i < 7; i++) {
      const middle = (i / 7) * Math.PI * 2 + 0.0001;
      const half = 0.4;
      const top = torsoAt(m, 0.93, 0.034);
      s.surface(
        3,
        4,
        (u, v) => {
          const angle = middle + (u - 0.5) * 2 * half;
          const out = (1 - v) * 0.075;
          return [
            Math.sin(angle) * (top.x + 0.018 + out),
            0.945 - (1 - v) * 0.33,
            Math.cos(angle) * (top.z + 0.02 + out),
          ];
        },
        { hang: hangSkirt, patch: panel },
      );
    }
    // Great square shoulder guards.
    const guard = patch(15, 16, framed, { metal: 0.25 });
    for (const side of SIDES) {
      s.within(
        armSpace(side, m.shoulder)
          .multiply(moved(0.03, 0.035, 0))
          .multiply(turned(0, 0, -0.08)),
        () => {
          s.surface(
            6,
            5,
            (u, v) => {
              const z = (u - 0.5) * 0.225;
              const bend = 0.058 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.03;
              const top = Math.max(0, v - 0.8) * 5;
              return [bend + (1 - v) * 0.018 - top * 0.035, 0.03 - (1 - v) * 0.24 + top * 0.01, z];
            },
            { hang: `upperArm${side}`, patch: guard },
          );
        },
      );
    }
    collar(s, cloth('#e8dcc0', { folds: 2 }), { high: 1.375, wide: 0.07, open: 0.4 });
    s.loft(
      [
        { y: 0.915, x: torsoAt(m, 0.93, 0.03).x, z: torsoAt(m, 0.93, 0.03).z },
        { y: 0.92, x: torsoAt(m, 0.93, 0.05).x, z: torsoAt(m, 0.93, 0.05).z },
        { y: 0.965, x: torsoAt(m, 0.93, 0.05).x, z: torsoAt(m, 0.93, 0.05).z },
        { y: 0.97, x: torsoAt(m, 0.93, 0.03).x, z: torsoAt(m, 0.93, 0.03).z },
      ],
      {
        around: 18,
        hang: hangTorso,
        patch: patch(40, 4, cloth('#e8dcc0', { folds: 12, depth: 0.7 })),
      },
    );
    tail(s, m, '#e8dcc0', 0.0, 0.94);
  },
};

/** All body armour, by id. */
export const ARMOUR: Readonly<Record<string, Piece>> = {
  gambeson,
  mail,
  plate,
  lamellar,
  samuraiArmour,
};
