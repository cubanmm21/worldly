/**
 * Weapons, shields, and other things held in the hands. They are sculpted
 * around the grip: +Y runs along the handle past the thumb, and +Z points
 * the way the knuckles do, so an axe bites and a shield faces that way.
 *
 * Depends on: paint.ts, piece.ts, sculpt.ts, and content/assets.ts for those
 * made in Blender.
 */
import { partNames, partsOf } from '../models';
import { leather, metal, near, plain, ramp, tone, wood, type Painter } from '../paint';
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

/** A slender thrusting sword with a swept hilt: rings beside the blade and a guard for the knuckles. */
const rapier: Piece = {
  // Its blade and the wire of its grip, its hilt, and the leather under the wire.
  colours: ['#c4ccd4', '#d0a044', '#453024'],
  hold: 'blade',
  make: (shop, colours) => {
    fromModel(shop, 'model.rapier', colours);
  },
};

/** A bearded axe with a brass-bound haft. */
const axe: Piece = {
  colours: ['#b4bcc4', '#85592f', '#d0a044'],
  hold: 'blade',
  make: (shop, colours) => {
    const [steel, haft, brass] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#d0a044'];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const main = ramp(steel);
    const gold = ramp(brass);
    inHand(shop, () => {
      const grain = wood(haft);
      handle(
        s,
        hang,
        -0.22,
        0.52,
        0.0145,
        (at) =>
          at.y < 2 || Math.abs(at.v - 0.62) < 0.02
            ? tone(gold, 0.66, at, 0)
            : at.v > 0.18 && at.v < 0.4
              ? wrapped('#5a3a24')(at)
              : grain(at),
        4,
      );
      s.block([0, 0.44, 0], [0.021, 0.042, 0.027], {
        hang,
        patch: patch(8, 5, metal(steel, { base: 0.5 }), STEEL),
      });
      // The head: thick at the haft, thin and broad at the edge, with a beard below.
      for (const x of [-1, 1]) {
        s.surface(
          5,
          5,
          (u, v) => {
            const z = 0.02 + u * 0.165;
            const top = 0.478 + u * u * 0.055;
            const low = 0.405 - Math.pow(u, 1.8) * 0.135;
            const curve = Math.sin(v * Math.PI) * 0.024 * u * u;
            return [x * 0.019 * (1 - Math.pow(u, 0.8) * 0.96), low + (top - low) * v, z + curve];
          },
          {
            hang,
            patch: patch(
              11,
              14,
              (at) => {
                if (at.x >= 9) return tone(main, 0.98, at, 0);
                if (at.x === 8) return tone(main, 0.4, at, 0);
                const knot =
                  (at.x + at.y) % 4 === 0 && at.x > 2 && at.x < 7 && at.y > 3 && at.y < 11;
                return knot ? tone(gold, 0.6, at, 0) : tone(main, 0.42 + at.v * 0.22, at, 0.3);
              },
              STEEL,
            ),
          },
        );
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

/** A round wooden shield, painted in quarters, with an iron boss and rim. */
const roundShield: Piece = {
  colours: ['#4d6b82', '#e2d2a6', '#858c94'],
  hold: 'shield',
  make: (shop, colours) => {
    const [main, second, iron] = [ramp(pick(colours, 0)), ramp(pick(colours, 1)), pick(colours, 2)];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const board = patch(40, 40, (at) => {
      const [x, y] = [at.x - 19.5, at.y - 19.5];
      const far = Math.hypot(x, y);
      if (far > 20.4) return tone(ramp(iron), 0.5, at, 0);
      const turn = Math.atan2(y, x) + far * 0.045;
      const quarter = Math.floor((turn / (Math.PI * 2) + 1) * 8) % 2 === 0;
      const plank = at.x % 7 === 0 ? -0.24 : ((at.x * 13) % 7) * 0.012;
      const wear = ((at.x * 31 + at.y * 17) % 29 === 0 ? -0.25 : 0) + (y / 20) * 0.12;
      return tone(quarter ? main : second, 0.54 + plank + wear, at, 0.2);
    });
    const r = 0.3;
    inHand(shop, () => {
      s.within(moved(0, 0, 0.035), () => {
        const disc =
          (z: number, dome: number) =>
          (u: number, v: number): Point => {
            // A square grid bent into a disc keeps the painted boards straight.
            const [a, b] = [u * 2 - 1, v * 2 - 1];
            const x = a * Math.sqrt(1 - (b * b) / 2);
            const y = b * Math.sqrt(1 - (a * a) / 2);
            return [x * r, y * r, z + dome * (1 - x * x - y * y)];
          };
        s.surface(8, 8, disc(0.012, 0.03), { hang, patch: board });
        s.surface(6, 6, disc(0, 0.028), { hang, patch: patch(24, 24, wood('#7a5532')) });
        s.surface(
          24,
          4,
          (u, v) => {
            const [a, t] = [u * Math.PI * 2, v * Math.PI * 2];
            return [
              Math.sin(a) * (r + Math.cos(t) * 0.012),
              Math.cos(a) * (r + Math.cos(t) * 0.012),
              0.008 + Math.sin(t) * 0.013,
            ];
          },
          {
            hang,
            closed: true,
            patch: patch(
              72,
              4,
              (at) => tone(ramp(iron), at.x % 9 === 0 ? 0.95 : 0.5 + at.v * 0.15, at, 0),
              STEEL,
            ),
          },
        );
        s.surface(
          12,
          5,
          (u, v) => {
            const a = u * Math.PI * 2;
            const out = v < 0.21 ? 0.084 : 0.062 * Math.cos(((v - 0.2) / 0.8) * Math.PI * 0.5);
            return [
              Math.sin(a) * out,
              Math.cos(a) * out,
              0.042 + (v < 0.21 ? 0 : 0.045 * Math.sin(((v - 0.2) / 0.8) * Math.PI * 0.5)),
            ];
          },
          { hang, closed: true, patch: patch(20, 8, metal(iron, { base: 0.58 }), STEEL) },
        );
      });
      shieldGrip(s, hang, 0.09);
    });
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
