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
import { leather, metal, near, plain, ramp, tone, type Painter } from '../paint';
import { inHand, pick, turned, type Piece, type Workshop } from '../piece';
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
    fromModel(shop, 'model.dagger', colours);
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

/** A long, gently curved sword with a pierced guard and a grip wrapped over ray skin. */
const katana: Piece = {
  colours: ['#c4ccd4', '#d0a044', '#33405e', '#e8dcc0'],
  hold: 'long',
  handle: 0.0145,
  make: (shop, colours) => {
    const [steel, brass, wrap] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    fromModel(shop, 'model.katana', [steel, brass, wrap, colours[3] ?? '#e8dcc0', steel]);
  },
};

/** A slender thrusting sword with a swept hilt: rings beside the blade and a guard for the knuckles. */
const rapier: Piece = {
  // Its blade and the wire of its grip, its hilt, and the leather under the wire.
  colours: ['#c4ccd4', '#d0a044', '#453024'],
  hold: 'blade',
  make: (shop, colours) => {
    fromModel(shop, 'model.rapier', colours);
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
  // Its haft, its steel, the ribbons, and the leather around the grip.
  colours: ['#85592f', '#c4ccd4', '#a8472f', '#5a3a24'],
  hold: 'pole',
  make: (shop, colours) => {
    fromModel(shop, 'model.spear', colours);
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
  // Its wood, the cord wound around it, the leather of the grip, and the horn of its tips.
  colours: ['#85592f', '#d8c8a0', '#5a3a24', '#5c5046'],
  hold: 'bow',
  make: (shop, colours) => {
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const put = partsOf(s, 'model.bow', colours);
    const tip: Point = [0, 0.6, -0.12];
    inHand(shop, () => {
      put('grip', hang);
      put('limb', hang);
      // The lower limb is the upper one turned about.
      s.within(turned(0, 0, Math.PI), () => put('limb', hang));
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

/** A tall staff with a head of twisted roots, bound in metal. */
const staff: Piece = {
  // Its wood, its fittings, and the leather around the grip.
  colours: ['#85592f', '#d0a044', '#5a3a24'],
  hold: 'pole',
  make: (shop, colours) => {
    fromModel(shop, 'model.staff', colours);
  },
};

/** A burning torch. Its flame shines by itself; the stage adds real light. */
const torch: Piece = {
  // Its wood, the flame, the iron collar, the rags, and the cord around them.
  colours: ['#85592f', '#ff9a3c', '#6e6a66', '#5a4632', '#a8895a'],
  hold: 'torch',
  make: (shop, colours) => {
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const flame = ramp(pick(colours, 1));
    const [wood, , ...bindings] = colours;
    fromModel(shop, 'model.torch', [wood ?? '#85592f', ...bindings]);
    inHand(shop, () => {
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
  // Its steel, its gilt band and rivets, and the leather around the bar behind it.
  colours: ['#aab2ba', '#d0a044', '#5a3a24'],
  hold: 'shield',
  make: (shop, colours) => {
    fromModel(shop, 'model.buckler', colours);
  },
};

/** All shields, by id. */
export const SHIELDS: Readonly<Record<string, Piece>> = { roundShield, heaterShield, buckler };
