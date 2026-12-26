/**
 * Protection for the body, in two layers: padding (gambeson, leather jerkin,
 * and mail) and armour (scale, plate, lamellar, and samurai armour). Each
 * piece makes only itself, shaped over whatever is worn beneath it.
 *
 * Depends on: body.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts, clothes.ts.
 */
import {
  armSize,
  band,
  hangSkirt,
  offArm,
  skirt,
  sleeves,
  torso,
  torsoAt,
  type Measures,
} from '../body';
import {
  cloth,
  leather,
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

/** Rounded scales, each row hiding the top of the one below it. */
function roundScales(hex: string, gap: string): Painter {
  const main = ramp(hex);
  const dark = ramp(gap);
  return (at) => {
    const row = Math.floor(at.y / 4);
    const down = at.y % 4;
    const across = (at.x + (row % 2) * 2) % 4;
    const light = (at.v - 0.5) * 0.16 - near(around(at), 0.5, 0.14) * 0.08;
    // The lower corners are cut away, which makes the edge round.
    if (across === 0)
      return tone(down === 0 ? dark : main, [0.1, 0.3, 0.44, 0.2][down] ?? 0, at, 0);
    const lip = across === 2 ? 0.92 : 0.7;
    return tone(main, ([lip, 0.66, 0.5, 0.22][down] ?? 0.5) + light, at, 0);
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
        const r = armSize(m, 0.03) + offArm(m) + out;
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
  bulk: 0.018,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, strap] = [pick(colours, 0), pick(colours, 1)];
    const quilted = quilt(main, 4);
    const dark = ramp(main);
    const lace = ramp('#e0cfa2');
    torso(s, m, {
      grow: 0.018,
      painter: (at) => {
        const a = around(at);
        if (a < 0.02) return at.y % 3 === 0 ? tone(lace, 0.7, at, 0) : tone(dark, 0.08, at, 0);
        return quilted(at);
      },
    });
    sleeves(s, m, {
      to: 0.42,
      grow: 0.012,
      painter: quilt(main, 3, 5),
    });
    skirt(s, m, {
      hem: 0.56,
      flare: 0.06,
      grow: 0.018,
      waves: [0.006, 8],
      open: [0.02, 0.26],
      painter: (at) => (at.y < 2 ? tone(dark, 0.25 + at.y * 0.2, at, 0) : quilt(main, 4)(at)),
    });
    if (!covered) belt(s, m, 0.022, strap, { metal: '#b9bfc4' });
    collar(s, quilt(main, 3), { high: 1.392, wide: 0.076 });
  },
};

/** A close vest of thick leather, laced up the front, with a short split skirt. */
const jerkin: Piece = {
  colours: ['#8a6a3e', '#4a3020'],
  bulk: 0.012,
  flare: 0.12,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, strap] = [pick(colours, 0), pick(colours, 1)];
    const hide = leather(main, true);
    const dark = ramp(strap);
    torso(s, m, {
      to: 1.3,
      grow: 0.012,
      painter: (at) => {
        const a = around(at);
        // Laced over a gap at the front, with a seam down each side.
        if (a < 0.05) return tone(dark, at.y % 3 === 0 ? 0.85 : 0.18, at, 0);
        if (a < 0.075 || Math.abs(a - 0.5) < 0.012) return tone(dark, 0.4, at, 0);
        return hide(at);
      },
    });
    // Caps over the shoulders.
    sleeves(s, m, { to: 0.07, grow: 0.012, rows: 4, painter: hide });
    skirt(s, m, {
      hem: 0.66,
      flare: 0.04,
      grow: 0.012,
      waves: [0.003, 6],
      open: [0.02, 0.2],
      painter: hide,
    });
    if (!covered) belt(s, m, 0.014, strap);
  },
};

/** A shirt of mail to the elbow and the thigh, edged with brass. */
const mail: Piece = {
  colours: ['#858c94', '#d0a044', '#6e4526'],
  bulk: 0.012,
  flare: 0.17,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [steel, edge, strap] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#6e4526'];
    const links = mailPaint(steel, 0.46, edge);
    torso(s, m, { grow: 0.012, painter: mailPaint(steel), finish: { metal: 0.55 } });
    sleeves(s, m, {
      to: 0.26,
      grow: (d) => 0.01 + Math.max(0, d - 0.15) * 0.08,
      rows: 7,
      painter: links,
      finish: { metal: 0.55 },
    });
    skirt(s, m, {
      hem: 0.62,
      flare: 0.042,
      grow: 0.012,
      waves: [0.008, 8],
      open: [0.01, 0.2],
      painter: links,
      finish: { metal: 0.55 },
    });
    collar(s, mailPaint(steel), { low: 1.3, high: 1.376, wide: 0.079 });
    if (!covered) belt(s, m, 0.018, strap, { high: 0.05 });
  },
};

/** A coat of rounded scales with short sleeves, on a leather backing. */
const scale: Piece = {
  colours: ['#c09a4a', '#6e4526'],
  bulk: 0.016,
  flare: 0.14,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [plates, back] = [pick(colours, 0), pick(colours, 1)];
    const rows = roundScales(plates, back);
    const bound = ramp(back);
    const finish = { metal: 0.6 };
    const edge =
      (painter: Painter): Painter =>
      (at) =>
        at.y === 0 ? tone(bound, 0.45, at, 0) : painter(at);
    torso(s, m, {
      to: 1.31,
      grow: 0.016,
      finish,
      painter: (at) => (at.y >= at.h - 2 ? tone(bound, 0.6, at, 0) : rows(at)),
    });
    sleeves(s, m, { to: 0.15, grow: 0.014, rows: 5, finish, painter: edge(rows) });
    skirt(s, m, {
      hem: 0.6,
      flare: 0.04,
      grow: 0.016,
      waves: [0.003, 8],
      open: [0.01, 0.22],
      finish,
      painter: edge(rows),
    });
    if (!covered) belt(s, m, 0.02, back, { high: 0.05 });
  },
};

/** A steel breastplate, shoulders, arms, and hoops around the hips. */
const plate: Piece = {
  colours: ['#aab2ba', '#e2c078'],
  bulk: 0.02,
  flare: 0.1,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [steel, trim] = [pick(colours, 0), pick(colours, 1)];
    const shiny = metal(steel, { base: 0.56 });
    const edge = ramp(trim);
    // The breastplate swells over the chest and comes to a gentle ridge.
    torso(s, m, {
      from: 0.985,
      to: 1.3,
      grow: (y) => 0.008 + near(y, 1.13, 0.16) * 0.014,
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
    // Plates on the upper arm, elbow, and forearm.
    for (const [from, to, more] of [
      [0.1, 0.185, 0.012],
      [0.285, 0.42, 0.007],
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
        const r = armSize(m, 0.235) + offArm(m);
        s.ball([0.004, -0.235, -0.012], [r + 0.008, 0.044, r + 0.012], {
          hang: `foreArm${side}`,
          patch: patch(14, 8, metal(steel), { metal: 1 }),
          around: 10,
          rows: 5,
        });
        s.ball([r + 0.012, -0.235, -0.006], [0.012, 0.034, 0.034], {
          hang: `foreArm${side}`,
          patch: patch(8, 8, metal(steel, { base: 0.62 }), { metal: 1 }),
          around: 8,
          rows: 4,
        });
      });
    }
    pauldrons(s, m, metal(steel, { base: 0.6 }), { size: 0.9, trim });
    // Hoops of steel around the hips, the upper ones over the lower.
    for (let i = 2; i >= 0; i--) {
      skirt(s, m, {
        top: 0.985 - i * 0.045,
        hem: 0.92 - i * 0.052,
        flare: 0.012,
        grow: 0.008 + i * 0.005,
        waves: [0, 1],
        rows: 1,
        around: 20,
        painter: edged(metal(steel, { base: 0.55 }), trim),
        finish: { metal: 1 },
      });
    }
    if (!covered) belt(s, m, 0.016, '#5a3a24', { y: 0.965, high: 0.036 });
    collar(s, metal(steel, { base: 0.6 }), { low: 1.295, high: 1.388, wide: 0.086 });
  },
};

/** Rows of laced plates with broad shoulder flaps. */
const lamellar: Piece = {
  colours: ['#8a5638', '#e0a83c'],
  bulk: 0.018,
  flare: 0.16,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [plates, trim] = [pick(colours, 0), pick(colours, 1)];
    const rows = scales(plates, trim, { wide: 3, high: 4 });
    const edge = ramp(trim);
    torso(s, m, {
      from: 0.9,
      to: 1.27,
      grow: (y) => 0.014 + near(y, 1.13, 0.14) * 0.006,
      finish: { metal: 0.5 },
      painter: (at) => (at.y >= at.h - 1 || at.y === 0 ? tone(edge, 0.62, at, 0) : rows(at)),
    });
    skirt(s, m, {
      top: 0.93,
      hem: 0.55,
      flare: 0.06,
      grow: 0.018,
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
        const r = armSize(m, 0.05) + offArm(m) + 0.016;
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
    if (!covered) belt(s, m, 0.022, '#4a3020', { y: 0.955 });
  },
};

/** Lacquered plates and bright lacing: cuirass, hanging skirts, and great square shoulder guards. */
const samuraiArmour: Piece = {
  colours: ['#a83a34', '#33302f', '#d0a044', '#e8dcc0'],
  bulk: 0.022,
  flare: 0.2,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [lace, lacquer, gold, sash] = [
      pick(colours, 0),
      pick(colours, 1),
      pick(colours, 2),
      colours[3] ?? '#e8dcc0',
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

    torso(s, m, {
      from: 0.955,
      to: 1.26,
      grow: (y) => 0.014 + near(y, 1.1, 0.16) * 0.012,
      finish: { metal: 0.25 },
      painter: (at) => {
        // A lacquered panel across the upper chest, with a crest.
        const a = around(at);
        if (at.y >= at.h - 1 || at.y === 0) return tone(bright, 0.62, at, 0);
        if (at.v > 0.66 && a < 0.42) {
          const crest = Math.hypot(a * 24, (at.v - 0.82) * 17);
          if (crest < 2.3 && crest > 0.9) return tone(bright, 0.75, at, 0);
          return tone(black, 0.42 + near(a, 0.2, 0.1) * 0.3, at, 0);
        }
        return laced(at);
      },
    });
    for (const x of [-1, 1]) {
      strip(
        s,
        [
          onBody(m, 1.24, x * 0.5, 0.02),
          onBody(m, 1.3, x * 0.85, 0.014),
          onBody(m, 1.24, Math.PI - x * 0.5, 0.02),
        ].map((p, i) => (i === 1 ? [x * 0.105, 1.338, 0] : p)),
        0.022,
        () => black[4] ?? null,
        { thick: 0.01, rows: 8 },
      );
    }
    // Splints on the forearm.
    sleeves(s, m, {
      from: 0.27,
      grow: 0.005,
      rows: 4,
      finish: { metal: 0.5 },
      painter: (at) => tone(black, at.x % 3 === 0 ? 0.12 : 0.5 + (at.y % 4 === 0 ? 0.3 : 0), at, 0),
    });
    // Seven hanging panels, each on the cloth bones below it.
    const panel = patch(9, 15, framed, { metal: 0.25 });
    for (let i = 0; i < 7; i++) {
      const middle = (i / 7) * Math.PI * 2 + 0.0001;
      const half = 0.4;
      const top = torsoAt(m, 0.93, 0.016);
      s.surface(
        3,
        4,
        (u, v) => {
          const angle = middle + (u - 0.5) * 2 * half;
          const out = (1 - v) * Math.max(0.05, m.spread * 0.33);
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
          .multiply(moved(0.014 + offArm(m) * 0.6, 0.035, 0))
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
    if (!covered) {
      band(s, m, {
        painter: cloth(sash, { folds: 12, depth: 0.7 }),
        y: 0.942,
        high: 0.055,
        grow: 0.02,
      });
      tail(s, m, sash, 0.0, 0.94);
    }
  },
};

/** Everything worn between clothes and armour, by id. Mail goes here, so that plate can cover it. */
export const PADDING: Readonly<Record<string, Piece>> = { gambeson, jerkin, mail };

/** All body armour, by id. */
export const ARMOUR: Readonly<Record<string, Piece>> = {
  scale,
  plate,
  lamellar,
  samuraiArmour,
};
