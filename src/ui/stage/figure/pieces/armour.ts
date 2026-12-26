/**
 * Protection for the body, in two layers: padding (gambeson, leather jerkin,
 * and mail), and armour, which has files of its own. Each piece makes only
 * itself, shaped over whatever is worn beneath it.
 *
 * Depends on: body.ts, paint.ts, piece.ts, clothes.ts, plate.ts,
 * samurai.ts, scales.ts.
 */
import { hangTorso, skirt, sleeves, torso } from '../body';
import {
  creases,
  leather,
  mail as mailPaint,
  MAIL_FINE,
  near,
  quilting,
  ramp,
  type Dab,
  type Grain,
  type Ramp,
  type Seam,
} from '../paint';
import { pick, type Piece } from '../piece';
import { belt, buckled, collar, onTrunk } from './clothes';
import { plate } from './plate';
import { samuraiArmour } from './samurai';
import { lamellar, scale } from './scales';

const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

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

/** Everything worn between clothes and armour, by id. Mail goes here, so that plate can cover it. */
export const PADDING: Readonly<Record<string, Piece>> = { gambeson, jerkin, mail };

/** All body armour, by id. */
export const ARMOUR: Readonly<Record<string, Piece>> = {
  scale,
  plate,
  lamellar,
  samuraiArmour,
};
