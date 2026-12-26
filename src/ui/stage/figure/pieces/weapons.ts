/**
 * Weapons, shields, and other things held in the hands. They are sculpted
 * around the grip: +Y runs along the handle past the thumb, and +Z points
 * the way the knuckles do, so an axe bites and a shield faces that way.
 *
 * Depends on: three.js, paint.ts, piece.ts, sculpt.ts, and content/assets.ts for those
 * made in Blender.
 */
import { Matrix4 } from 'three';
import { partNames, partsOf } from '../models';
import { cloth, leather, metal, near, plain, ramp, tone, wood, type Painter } from '../paint';
import { inHand, moved, pick, turned, type Piece, type Workshop } from '../piece';
import { patch, PIXELS, type Hang, type Patch, type Point, type Sculpt } from '../sculpt';

const STEEL = { metal: 1 };

/** Steel with a bright edge, a dark fuller, and a gleam. */
function bladePaint(hex: string, options: { fuller?: boolean; wave?: boolean } = {}): Painter {
  const main = ramp(hex);
  return (at) => {
    const out = Math.abs(((at.u * 2) % 1) - 0.5) * 2;
    if (options.wave && at.u < 0.5 !== at.x % 2 > 5) {
      return tone(main, out > 0.5 + Math.sin(at.y * 1.1) * 0.16 ? 0.98 : 0.6, at, 0);
    }
    if (options.fuller && out < 0.34 && at.v < 0.72) return tone(main, 0.34, at, 0);
    const gleam = near((at.v * 3 + at.u) % 1, 0.5, 0.14) * 0.25;
    return tone(main, (out > 0.62 ? 0.88 : 0.62) + gleam, at, 0);
  };
}

/** A flat blade along a path, widest in Z, with a diamond section and a point. */
function blade(
  s: Sculpt,
  hang: Hang,
  path: readonly Point[],
  wide: (v: number) => number,
  thick: number,
  painter: Painter,
  rows = 5,
): void {
  const long = Math.hypot(
    ...[0, 1, 2].map(
      (i) => ((path[path.length - 1] as Point)[i] ?? 0) - ((path[0] as Point)[i] ?? 0),
    ),
  );
  s.tube(path, (v) => [wide(v), thick * (1 - v * 0.55)], {
    hang,
    patch: patch(8, long * PIXELS.held, painter, STEEL),
    rows,
    around: 4,
    side: [0, 0, 1],
    flat: true,
  });
}

/** A round handle. */
function handle(
  s: Sculpt,
  hang: Hang,
  from: number,
  to: number,
  thick: number,
  painter: Painter,
  rows = 3,
): void {
  s.tube(
    [
      [0, from, 0],
      [0, (from + to) / 2, 0],
      [0, to, 0],
    ],
    () => [thick, thick],
    {
      hang,
      patch: patch(6, (to - from) * PIXELS.held, painter),
      rows,
      around: 6,
    },
  );
}

const wrapped = (hex: string): Painter => {
  const main = ramp(hex);
  return (at) => tone(main, (at.y + (at.x >> 1)) % 3 === 0 ? 0.2 : 0.62, at, 0);
};
const knob = (hex: string): Patch => patch(7, 6, metal(hex, { base: 0.62 }), STEEL);

/** Puts a model made in Blender in the hand. */
function fromModel(shop: Workshop, id: string, colours: readonly string[]): void {
  const put = partsOf(shop.sculpt, id, colours);
  inHand(shop, () => {
    for (const name of partNames(id)) put(name, `grip${shop.side}`);
  });
}

/** Makes a straight sword with a cross guard. */
function sword(
  shop: Workshop,
  colours: readonly string[],
  size: {
    readonly long: number;
    readonly wide: number;
    readonly guard: number;
    readonly grip: number;
  },
): void {
  const [steel, brass, hide] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#5a3a24'];
  const { sculpt: s, side } = shop;
  const hang = `grip${side}`;
  const { long, wide, guard, grip } = size;
  inHand(shop, () => {
    handle(s, hang, -grip, 0.05, 0.0135, wrapped(hide));
    s.ball([0, -grip - 0.014, 0], [0.018, 0.022, 0.022], {
      hang,
      patch: knob(brass),
      around: 7,
      rows: 4,
    });
    s.tube(
      [
        [0, 0.07, -guard],
        [0, 0.056, 0],
        [0, 0.07, guard],
      ],
      (v) => [0.011 + Math.abs(v - 0.5) * 0.008, 0.011],
      {
        hang,
        patch: patch(6, 14, metal(brass, { base: 0.6 }), STEEL),
        rows: 4,
        around: 5,
        side: [1, 0, 0],
      },
    );
    blade(
      s,
      hang,
      [
        [0, 0.06, 0],
        [0, 0.06 + long / 2, 0],
        [0, 0.06 + long, 0],
      ],
      (v) => wide * (v > 0.82 ? 1 - (v - 0.82) / 0.19 : 1 - v * 0.24),
      0.009,
      bladePaint(steel, { fuller: true }),
      6,
    );
  });
}

const armingSword: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#5a3a24'],
  hold: 'blade',
  make: (shop, colours) => {
    fromModel(shop, 'model.armingsword', colours);
  },
};

const longsword: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#5a3a24'],
  hold: 'long',
  make: (shop, colours) => {
    fromModel(shop, 'model.longsword', colours);
  },
};

const dagger: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#453024'],
  hold: 'blade',
  make: (shop, colours) => {
    sword(shop, colours, { long: 0.27, wide: 0.024, guard: 0.05, grip: 0.055 });
  },
};

/** A curved, single-edged riding sword. */
const sabre: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#5a2a2a'],
  hold: 'blade',
  make: (shop, colours) => {
    const [steel, brass, hide] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    inHand(shop, () => {
      handle(s, hang, -0.055, 0.05, 0.0135, wrapped(hide));
      s.tube(
        [
          [0, -0.05, 0],
          [0, -0.075, 0.012],
          [0, -0.075, 0.036],
        ],
        (v) => [0.016, 0.017 - v * 0.004],
        { hang, patch: knob(brass), rows: 3, around: 6, side: [1, 0, 0] },
      );
      s.tube(
        [
          [0, 0.055, -0.07],
          [0, 0.056, 0],
          [0, 0.055, 0.07],
        ],
        (v) => [0.009 + Math.abs(v - 0.5) * 0.012, 0.01],
        { hang, patch: patch(6, 10, metal(brass), STEEL), rows: 4, around: 5, side: [1, 0, 0] },
      );
      // It swings back, away from the edge, and broadens before the point.
      blade(
        s,
        hang,
        [
          [0, 0.06, 0],
          [0, 0.26, 0.018],
          [0, 0.46, 0.008],
          [0, 0.62, -0.036],
          [0, 0.76, -0.118],
        ],
        (v) => (v < 0.7 ? 0.027 + v * 0.013 : 0.036 * (1 - (v - 0.7) / 0.305)),
        0.008,
        bladePaint(steel),
        9,
      );
    });
  },
};

/** A long, gently curved sword with a round guard and a wrapped hilt. */
const katana: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#33405e'],
  hold: 'long',
  make: (shop, colours) => {
    const [steel, brass, wrap] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    inHand(shop, () => {
      const cord = ramp(wrap);
      const ray = ramp('#e8dcc0');
      handle(s, hang, -0.17, 0.05, 0.0135, (at) =>
        (at.x + at.y) % 4 === 0 ? tone(ray, 0.7, at, 0) : tone(cord, 0.5, at, 0.3),
      );
      s.ball([0, -0.172, 0], [0.015, 0.01, 0.017], {
        hang,
        patch: knob(brass),
        around: 6,
        rows: 3,
      });
      s.ball([0, 0.055, 0], [0.034, 0.007, 0.038], {
        hang,
        patch: patch(12, 4, metal(brass, { base: 0.5 }), STEEL),
        around: 10,
        rows: 3,
      });
      blade(
        s,
        hang,
        [
          [0, 0.06, 0],
          [0, 0.33, 0.012],
          [0, 0.6, 0.004],
          [0, 0.84, -0.032],
        ],
        (v) => (v < 0.93 ? 0.021 - v * 0.003 : 0.018 * (1 - (v - 0.93) / 0.075)),
        0.008,
        bladePaint(steel, { wave: true }),
        10,
      );
    });
  },
};

/** A slender thrusting sword with a swept guard. */
const rapier: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#453024'],
  hold: 'blade',
  make: (shop, colours) => {
    const [steel, brass, hide] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const gold = patch(5, 16, metal(brass, { base: 0.62 }), STEEL);
    inHand(shop, () => {
      handle(s, hang, -0.06, 0.05, 0.012, wrapped(hide));
      s.ball([0, -0.075, 0], [0.018, 0.021, 0.018], {
        hang,
        patch: knob(brass),
        around: 7,
        rows: 4,
      });
      s.tube(
        [
          [0, 0.055, -0.1],
          [0, 0.058, 0],
          [0, 0.055, 0.1],
        ],
        () => [0.0065, 0.0065],
        { hang, patch: gold, rows: 4, around: 5, side: [1, 0, 0] },
      );
      // A knuckle bow, and rings beside the blade.
      s.tube(
        [
          [0, 0.056, 0.03],
          [0, 0.03, 0.062],
          [0, -0.03, 0.062],
          [0, -0.07, 0.014],
        ],
        () => [0.0055, 0.0055],
        { hang, patch: gold, rows: 7, around: 5, side: [1, 0, 0] },
      );
      for (const x of [-1, 1]) {
        s.tube(
          [
            [0, 0.06, 0.045],
            [x * 0.045, 0.074, 0.02],
            [x * 0.045, 0.074, -0.02],
            [0, 0.06, -0.045],
          ],
          () => [0.005, 0.005],
          { hang, patch: gold, rows: 6, around: 4, side: [0, 1, 0] },
        );
      }
      s.surface(
        10,
        2,
        (u, v) => {
          const a = u * Math.PI * 2;
          return [
            Math.sin(a) * 0.045 * (1 - v * 0.7),
            0.06 + v * 0.02,
            Math.cos(a) * 0.045 * (1 - v * 0.7),
          ];
        },
        { hang, closed: true, patch: patch(12, 4, metal(brass, { base: 0.55 }), STEEL) },
      );
      blade(
        s,
        hang,
        [
          [0, 0.06, 0],
          [0, 0.5, 0],
          [0, 0.94, 0],
        ],
        (v) => 0.0145 * (1 - v * 0.75),
        0.008,
        bladePaint(steel),
        4,
      );
    });
  },
};

/** A bearded axe with a knot let into its cheeks, and a grip bound in crossed leather. */
const axe: Piece = {
  // Its head, haft, fittings, and the leather around the grip.
  colours: ['#b4bcc4', '#85592f', '#d0a044', '#5a3a24'],
  hold: 'blade',
  handle: 0.0155,
  make: (shop, colours) => {
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const put = partsOf(s, 'model.axe', colours);
    inHand(shop, () => {
      for (const name of ['haft', 'grip', 'butt']) put(name, hang);
      // The head is one half and its mirror image.
      for (const half of [1, -1]) {
        s.within(new Matrix4().makeScale(half, 1, 1), () => {
          put('head', hang);
        });
      }
    });
  },
};

/** A long spear with a leaf blade and a tassel. */
const spear: Piece = {
  colours: ['#85592f', '#c4ccd4', '#a8472f'],
  hold: 'pole',
  make: (shop, colours) => {
    const [haft, steel, ribbon] = [
      pick(colours, 0),
      pick(colours, 1),
      colours[2] ?? shop.person.cloth.main,
    ];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    inHand(shop, () => {
      handle(s, hang, -0.98, 0.84, 0.0145, wood(haft), 2);
      s.tube(
        [
          [0, 0.78, 0],
          [0, 0.9, 0],
        ],
        (v) => [0.021 - v * 0.007, 0.021 - v * 0.007],
        { hang, patch: knob(steel), rows: 2, around: 6 },
      );
      blade(
        s,
        hang,
        [
          [0, 0.88, 0],
          [0, 1.0, 0],
          [0, 1.12, 0],
        ],
        (v) => 0.05 * Math.sin(Math.pow(1 - v, 0.72) * Math.PI * 0.93 + 0.12),
        0.012,
        bladePaint(steel),
        6,
      );
      s.tube(
        [
          [0, 0.79, 0],
          [0, 0.75, 0],
          [0, 0.68, 0],
        ],
        (v) => [0.02 + v * 0.026, 0.02 + v * 0.026],
        { hang, patch: patch(12, 8, cloth(ribbon, { folds: 6, depth: 1 })), rows: 3, around: 7 },
      );
      s.tube(
        [
          [0, -1.0, 0],
          [0, -0.94, 0],
        ],
        (v) => [0.008 + v * 0.012, 0.008 + v * 0.012],
        { hang, patch: knob(steel), rows: 2, around: 6 },
      );
    });
  },
};

/** A flanged mace. */
const mace: Piece = {
  // Its head, haft, fittings, and the leather around the grip.
  colours: ['#aab2ba', '#85592f', '#d0a044', '#5a3a24'],
  hold: 'blade',
  make: (shop, colours) => {
    fromModel(shop, 'model.mace', colours);
  },
};

/** A curved bow with a string that draws, and an arrow that appears when shooting. */
const bow: Piece = {
  colours: ['#85592f', '#d8c8a0'],
  hold: 'bow',
  make: (shop, colours) => {
    const [limb, wrap] = [pick(colours, 0), pick(colours, 1)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const grain = wood(limb);
    const bound = ramp(wrap);
    const tip: Point = [0, 0.6, -0.12];
    inHand(shop, () => {
      s.tube(
        [
          [0, -0.62, -0.085],
          [0, -0.58, -0.125],
          [0, -0.42, -0.1],
          [0, -0.2, -0.02],
          [0, 0, 0],
          [0, 0.2, -0.02],
          [0, 0.42, -0.1],
          [0, 0.58, -0.125],
          [0, 0.62, -0.085],
        ],
        (v) => {
          const out = Math.abs(v - 0.5) * 2;
          return [0.0165 * (1 - out * 0.55), 0.0125 * (1 - out * 0.4)];
        },
        {
          hang,
          patch: patch(6, 72, (at) => {
            const out = Math.abs(at.v - 0.5) * 2;
            if (out < 0.09) return wrapped('#5a3a24')(at);
            return out < 0.12 || Math.abs(out - 0.55) < 0.025 || out > 0.94
              ? tone(bound, 0.66, at, 0)
              : grain(at);
          }),
          rows: 18,
          around: 6,
        },
      );
      // The string bends at its middle, which has its own bone.
      const string = patch(2, 20, plain('#efe6cc', 0.75));
      for (const up of [-1, 1]) {
        s.tube(
          [
            [0, up * tip[1], tip[2]],
            [0, 0, tip[2]],
          ],
          () => [0.0028, 0.0028],
          {
            hang: (p) => (Math.abs(p[1]) < 0.02 ? [['string', 1]] : [[hang, 1]]),
            patch: string,
            rows: 1,
            around: 3,
          },
        );
      }
      const shaft = patch(3, 36, (at) =>
        at.v > 0.95
          ? tone(ramp('#c4ccd4'), 0.8, at, 0)
          : at.v < 0.12
            ? tone(ramp(shop.person.cloth.main), 0.6, at, 0)
            : tone(ramp('#c9a868'), 0.6, at, 0),
      );
      s.tube(
        [
          [0.014, 0.008, tip[2]],
          [0.014, 0.008, tip[2] + 0.62],
        ],
        () => [0.0045, 0.0045],
        { hang: 'arrow', patch: shaft, rows: 1, around: 4 },
      );
      s.surface(1, 1, (u, v) => [0.014, 0.008 + (u - 0.5) * 0.044, tip[2] + 0.015 + v * 0.07], {
        hang: 'arrow',
        patch: patch(4, 5, plain(shop.person.cloth.main, 0.6)),
      });
    });
  },
};

/** A tall staff with a gnarled head bound in metal. */
const staff: Piece = {
  colours: ['#85592f', '#d0a044'],
  hold: 'pole',
  make: (shop, colours) => {
    const [stick, band] = [pick(colours, 0), pick(colours, 1)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const grain = patch(7, 90, (at) =>
      Math.abs(at.v - 0.88) < 0.012 || Math.abs(at.v - 0.52) < 0.045
        ? tone(ramp(band), 0.62, at, 0)
        : wood(stick)(at),
    );
    inHand(shop, () => {
      s.tube(
        [
          [0.004, -0.98, 0],
          [-0.006, -0.5, 0.004],
          [0, 0, 0],
          [0.006, 0.36, -0.004],
          [0, 0.6, 0],
        ],
        (v) => [0.0135 + v * 0.005 + Math.sin(v * 31) * 0.0012, 0.0135 + v * 0.005],
        { hang, patch: grain, rows: 9, around: 6 },
      );
      // The head curls over like a fern.
      s.tube(
        [
          [0, 0.58, 0],
          [0, 0.7, 0.012],
          [0, 0.785, 0.055],
          [0, 0.775, 0.115],
          [0, 0.715, 0.12],
          [0, 0.7, 0.078],
        ],
        (v) => [0.0195 - v * 0.009, 0.0195 - v * 0.009],
        { hang, patch: patch(6, 22, wood(stick)), rows: 12, around: 6 },
      );
      s.ball([0, 0.735, 0.082], [0.012, 0.014, 0.012], {
        hang,
        patch: knob(band),
        around: 6,
        rows: 4,
      });
    });
  },
};

/** A burning torch. Its flame shines by itself; the stage adds real light. */
const torch: Piece = {
  colours: ['#85592f', '#ff9a3c'],
  hold: 'torch',
  make: (shop, colours) => {
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const flame = ramp(pick(colours, 1));
    inHand(shop, () => {
      handle(s, hang, -0.16, 0.24, 0.015, wood(pick(colours, 0)));
      s.tube(
        [
          [0, 0.2, 0],
          [0, 0.27, 0],
          [0, 0.31, 0],
        ],
        (v) => [0.026 + Math.sin(v * 2.6) * 0.016, 0.026 + Math.sin(v * 2.6) * 0.016],
        { hang, patch: patch(10, 6, cloth('#4a3626', { folds: 4, depth: 1 })), rows: 4, around: 7 },
      );
      for (const [turn, size] of [
        [0, 1],
        [1.2, 0.8],
        [2.3, 0.62],
      ] as const) {
        s.within(turned(0, turn, 0), () => {
          s.surface(
            2,
            5,
            (u, v) => {
              const wide = 0.062 * size * Math.sin(Math.min(1, v * 0.86 + 0.16) * Math.PI);
              return [
                (u - 0.5) * 2 * wide + Math.sin(v * 5 + turn) * 0.014,
                0.27 + v * 0.2 * size,
                0.004,
              ];
            },
            {
              hang,
              patch: patch(
                8,
                13,
                (at) => {
                  const core = 1 - Math.abs(at.u - 0.5) * 2 - at.v * 0.55;
                  if (core < 0.02 + ((at.x * 5 + at.y * 3) % 4) * 0.05) return null;
                  return core > 0.52
                    ? [255, 246, 196]
                    : core > 0.28
                      ? [255, 206, 98]
                      : (flame[4] ?? [255, 150, 60]);
                },
                { glow: 1 },
              ),
            },
          );
        });
      }
    });
  },
};

/** Everything held as a weapon or tool, by id. */
export const WEAPONS: Readonly<Record<string, Piece>> = {
  armingSword,
  longsword,
  dagger,
  sabre,
  katana,
  rapier,
  axe,
  spear,
  mace,
  bow,
  staff,
  torch,
};

/** A straight strip of leather behind a shield, for the hand. */
function shieldGrip(s: Sculpt, hang: Hang, long: number): void {
  s.tube(
    [
      [0, -long, 0.012],
      [0, 0, 0],
      [0, long, 0.012],
    ],
    () => [0.014, 0.009],
    { hang, patch: patch(4, 10, leather('#4a3020')), rows: 4, around: 5 },
  );
}

/** A round shield of planks, painted in a whirl of two colours, with an iron boss and rim. */
const roundShield: Piece = {
  // Its two paints, its iron, and the wood under the paint and behind.
  colours: ['#4d6b82', '#e2d2a6', '#858c94', '#7a5532'],
  hold: 'shield',
  make: (shop, colours) => {
    fromModel(shop, 'model.roundshield', colours);
  },
};

/** A knight's shield: flat on top, pointed below, curved around the body. */
const heaterShield: Piece = {
  // The field, the arms painted on it, its iron, and the hide behind it.
  colours: ['#a8472f', '#e2c078', '#aab2ba', '#7a5532'],
  hold: 'shield',
  make: (shop, colours) => {
    fromModel(shop, 'model.heater', colours);
  },
};

/** A small round fist shield of steel. */
const buckler: Piece = {
  colours: ['#aab2ba', '#d0a044'],
  hold: 'shield',
  make: (shop, colours) => {
    const [steel, brass] = [pick(colours, 0), ramp(pick(colours, 1))];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const shiny = metal(steel, { base: 0.58 });
    inHand(shop, () => {
      s.within(moved(0, 0, 0.03).multiply(turned(Math.PI / 2, 0, 0)), () => {
        s.loft(
          [
            { y: 0.004, x: 0.05, z: 0.05 },
            { y: -0.012, x: 0.155, z: 0.155 },
            { y: -0.002, x: 0.165, z: 0.165 },
            { y: 0.014, x: 0.15, z: 0.15 },
            { y: 0.02, x: 0.066, z: 0.066 },
            { y: 0.056, x: 0.046, z: 0.046 },
            { y: 0.074, x: 0, z: 0 },
          ],
          {
            around: 20,
            hang,
            patch: patch(
              48,
              20,
              (at) =>
                Math.abs(at.v - 0.5) < 0.05
                  ? tone(brass, 0.7, at, 0)
                  : at.v > 0.52 && at.v < 0.72 && at.x % 8 === 0
                    ? tone(brass, 0.85, at, 0)
                    : shiny(at),
              STEEL,
            ),
          },
        );
      });
      shieldGrip(s, hang, 0.05);
    });
  },
};

/** All shields, by id. */
export const SHIELDS: Readonly<Record<string, Piece>> = { roundShield, heaterShield, buckler };
