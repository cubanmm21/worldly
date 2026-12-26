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
  hangTorso,
  offArm,
  skirt,
  sleeves,
  torso,
  torsoAt,
} from '../body';
import {
  cloth,
  creases,
  leather,
  mail as mailPaint,
  MAIL_FINE,
  near,
  quilting,
  ramp,
  scales,
  tone,
  type Dab,
  type Grain,
  type Painter,
  type Ramp,
  type Seam,
} from '../paint';
import { moved, pick, turned, type Piece } from '../piece';
import { patch } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { belt, buckled, collar, onBody, onTrunk, strip, tail } from './clothes';
import { plate } from './plate';

const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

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

/** How many times finer than usual leather and quilting are painted: about 210 pixels to the metre. */
const FINE = 4;
/** How far up the picture of a sleeve that ends at the wrist its elbow is. */
const ELBOW = 0.46;

/** A strip of leather sewn over an edge, `off` pixels in from it and `wide` pixels broad; null further in. */
function binding(
  hide: Ramp,
  off: number,
  wide: number,
  along: number,
  value: number,
): Grain | null {
  if (off > wide) return null;
  if (off === wide) return { shades: hide, value: 0.08, high: 0 };
  if (off === wide - 2) {
    const thread = ((along % 4) + 4) % 4 < 3;
    return { shades: hide, value: value + (thread ? 0.24 : -0.2), high: thread ? 3 : 1.6 };
  }
  return { shades: hide, value: value + (off === 0 ? -0.14 : 0.04), high: off === 0 ? 1.2 : 2.6 };
}

/** A thick quilted coat bound in leather, split for riding, and closed with buckled straps. */
const gambeson: Piece = {
  colours: ['#a8472f', '#6e4526'],
  bulk: 0.018,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, strap] = [pick(colours, 0), pick(colours, 1)];
    const hide = ramp(strap);
    const iron = '#b9bfc4';
    torso(s, m, {
      grow: 0.018,
      fine: FINE,
      painter: quilting(main, {
        wide: 8,
        // It wrinkles where the belt draws it in.
        bend: (at) => creases(at, 0.34, 0.16, 3, 2) * 0.6,
        // The bound edge of the front, lying over the other side.
        over: (at, value) => {
          const from = at.x - at.w / 2 + 3;
          return from < 0 ? null : binding(hide, from, 6, at.y, value - 0.04);
        },
      }),
    });
    sleeves(s, m, {
      to: 0.42,
      grow: 0.012,
      fine: FINE,
      painter: quilting(main, {
        wide: 8,
        bend: (at) => creases(at, ELBOW, 0.2, 4, 1),
        over: (at, value) => binding(hide, Math.max(0, at.y - 3), 6, at.x, value),
      }),
    });
    skirt(s, m, {
      hem: 0.56,
      flare: 0.06,
      grow: 0.018,
      waves: [0.006, 8],
      open: [0.02, 0.26],
      fine: FINE,
      lip: 0.007,
      painter: quilting(main, {
        wide: 8,
        over: (at, value) => {
          const side = Math.min(at.x, at.w - 1 - at.x);
          return side < at.y
            ? binding(hide, side, 5, at.y, value)
            : binding(hide, at.y, 5, at.x, value);
        },
      }),
    });
    if (!covered) {
      for (const y of [1.03, 1.12, 1.21]) {
        buckled(s, {
          on: onTrunk(m, y, 0, 0.02),
          hang: hangTorso,
          long: 0.115,
          high: 0.024,
          metal: iron,
          hide: strap,
        });
      }
      belt(s, m, 0.022, strap, { metal: iron });
    }
    collar(s, quilting(main, { wide: 8 }), { high: 1.392, wide: 0.076, fine: FINE });
  },
};

/** Half the opening of a jerkin, and how far its facing reaches from the middle, in pixels. */
const LACED = { open: 6, eyelet: 10, facing: 14 } as const;
/** How many pixels there are from one crossing of its lace to the next. */
const CROSSING = 11;

/** The laced front of a jerkin: a cord crossing over the gap, through eyelets in a doubled edge. */
function lacing(at: Dab, hide: Ramp, value: number): Grain | null {
  const from = at.x + 0.5 - at.w / 2;
  const far = Math.abs(from);
  if (far > LACED.facing) return null;
  // Two cords, one leaning each way.
  const rise = (((at.y % CROSSING) + 0.5) / CROSSING) * 2 - 1;
  const lean = from / LACED.eyelet;
  const corded =
    far <= LACED.eyelet && Math.min(Math.abs(rise - lean), Math.abs(rise + lean)) < 0.17;
  if (corded) {
    const above = Math.abs(rise - lean) < 0.17;
    return { shades: hide, value: (above ? 0.98 : 0.84) - (at.y & 1) * 0.08, high: above ? 4 : 3 };
  }
  if (far <= LACED.open) return { shades: hide, value: far > LACED.open - 1 ? 0.02 : 0.1, high: 0 };
  if (far > LACED.eyelet - 1.6 && far < LACED.eyelet + 1.6 && Math.abs(rise) > 0.76) {
    return { shades: hide, value: 0.04, high: 0.4 };
  }
  const line = Math.abs(far - LACED.facing + 1) < 0.6;
  if (line) {
    const thread = at.y % 4 < 3;
    return { shades: hide, value: value + (thread ? 0.24 : -0.2), high: thread ? 2.8 : 1.4 };
  }
  return { shades: hide, value: value + 0.02, high: 2.4, rough: 0.7 };
}

/** A close vest of thick leather, laced up the front, with layered shoulders and a short split skirt. */
const jerkin: Piece = {
  colours: ['#8a6a3e', '#4a3020'],
  bulk: 0.012,
  flare: 0.12,
  make: ({ sculpt: s, body: m, covered }, colours) => {
    const [main, strap] = [pick(colours, 0), pick(colours, 1)];
    const dark = ramp(strap);
    torso(s, m, {
      to: 1.3,
      grow: 0.012,
      fine: FINE,
      painter: leather(main, true, 0.5, {
        bend: (at) => creases(at, 0.36, 0.15, 3, 4) * (0.35 + around(at) * 0.65),
        worn: (at) => near(around(at), 0.24, 0.16) * near(at.v, 0.72, 0.22) * 0.6,
        // A seam down each side, one shaping the chest, and one across the back of the shoulders.
        seams: (at) => {
          const a = around(at);
          const half = at.w / 2;
          const list: Seam[] = [[(0.5 - a) * half, at.y]];
          if (at.v > 0.36) list.push([(a - 0.2 - (at.v - 0.36) * 0.34) * half, at.y]);
          if (a > 0.5) list.push([at.y - at.h * 0.78, at.x]);
          else if (a > 0.2 && at.v < 0.4) list.push([at.y - at.h * 0.36, at.x]);
          return list;
        },
        over: (at, value) => lacing(at, dark, value),
      }),
    });
    // Two caps over the shoulders, the upper one lying on the lower.
    const caps = [
      { to: 0.074, grow: 0.0075, rows: 4 },
      { to: 0.04, grow: 0.012, rows: 3 },
    ];
    for (const cap of caps) {
      sleeves(s, m, {
        ...cap,
        fine: FINE,
        painter: leather(main, false, 0.53, {
          sewn: { low: 6 },
          worn: (at) => near(at.v, 0.5, 0.3) * 0.5,
        }),
      });
    }
    skirt(s, m, {
      hem: 0.66,
      flare: 0.04,
      grow: 0.012,
      waves: [0.003, 6],
      open: [0.02, 0.2],
      fine: FINE,
      lip: 0.005,
      painter: leather(main, false, 0.5, {
        sewn: { low: 3, sides: 3 },
        bend: (at) => creases(at, 0.8, 0.3, 2, 9) * 0.5,
        // Cut in panels, so that it falls well.
        seams: (at) => [0.18, 0.36, 0.5, 0.64, 0.82].map((u): Seam => [(at.u - u) * at.w, at.y]),
      }),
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
    const links = mailPaint(steel, 0.36, edge, 4);
    torso(s, m, {
      grow: 0.012,
      painter: mailPaint(steel, 0.36),
      finish: { metal: 0.55 },
      fine: MAIL_FINE,
    });
    sleeves(s, m, {
      to: 0.26,
      grow: (d) => 0.01 + Math.max(0, d - 0.15) * 0.08,
      rows: 7,
      painter: links,
      finish: { metal: 0.55 },
      fine: MAIL_FINE,
    });
    skirt(s, m, {
      // Shorter under armour, whose own plates guard the legs.
      hem: covered ? 0.7 : 0.62,
      flare: 0.042,
      grow: 0.012,
      waves: [0.008, 8],
      open: [0.01, 0.2],
      painter: links,
      finish: { metal: 0.55 },
      fine: MAIL_FINE,
    });
    collar(s, mailPaint(steel, 0.36), {
      low: 1.3,
      high: 1.376,
      wide: covered ? 0.064 : 0.079,
      fine: MAIL_FINE,
    });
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
