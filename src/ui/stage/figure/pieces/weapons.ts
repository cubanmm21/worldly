/**
 * Weapons, shields, and other things held in the hands. They are sculpted
 * around the grip: +Y runs along the handle past the thumb, and +Z points
 * the way the knuckles do, so an axe bites and a shield faces that way.
 *
 * Depends on: paint.ts, piece.ts, sculpt.ts, and content/assets.ts for those
 * made in Blender.
 */
import { assetModel } from '../../../../content/assets';
import { STEEPEST, type ModelPart } from '../../../../content/model';
import {
  cloth,
  leather,
  metal,
  near,
  plain,
  ramp,
  tone,
  touched,
  wood,
  type Painter,
} from '../paint';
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

/** Models are painted a little darker than their tones say, because relief adds light of its own. */
const DEEP = 0.78;

/** Paints a part of a model in an item's own colour. */
function modelPaint(part: ModelPart, hex: string, metal: number, rough: number): Painter {
  const main = ramp(hex);
  const { width, tones, leans } = part;
  const bright = ({ x, y }: { x: number; y: number }): number => (tones[y * width + x] ?? 0) / 255;
  return touched(
    // Hides are a little uneven; polished metal is not.
    (at) => tone(main, bright(at) * DEEP, at, metal > 0 ? 0 : 0.35),
    (at) => {
      const i = (at.y * width + at.x) * 2;
      return {
        lean: [((leans[i] ?? 0) / 127) * STEEPEST, ((leans[i + 1] ?? 0) / 127) * STEEPEST],
        metal,
        // Hollows keep their dirt, and shine less than what hands and cloths reach.
        rough: Math.min(1, rough + (1 - bright(at)) * 0.18),
      };
    },
  );
}

/** Puts a model made in Blender in the hand. */
function fromModel(shop: Workshop, id: string, colours: readonly string[]): void {
  const { materials, parts } = assetModel(id);
  const { sculpt: s, side } = shop;
  inHand(shop, () => {
    for (const part of parts) {
      const { metal = 0, rough = 1 } = materials[part.material] ?? {};
      const painter = modelPaint(part, pick(colours, part.material), metal, rough);
      s.model(s.far ? part.far : part.near, {
        hang: `grip${side}`,
        patch: patch(part.width, part.height, painter, { metal }),
      });
    }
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
    sword(shop, colours, { long: 0.66, wide: 0.034, guard: 0.095, grip: 0.06 });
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
  colours: ['#aab2ba', '#85592f', '#d0a044'],
  hold: 'blade',
  make: (shop, colours) => {
    const [steel, haft, brass] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#d0a044'];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    inHand(shop, () => {
      handle(s, hang, -0.1, 0.42, 0.014, (at) =>
        at.v < 0.34 ? wrapped('#5a3a24')(at) : wood(haft)(at),
      );
      s.ball([0, -0.11, 0], [0.018, 0.014, 0.018], {
        hang,
        patch: knob(brass),
        around: 6,
        rows: 3,
      });
      s.ball([0, 0.45, 0], [0.036, 0.062, 0.036], {
        hang,
        patch: patch(12, 8, metal(steel), STEEL),
        around: 8,
        rows: 5,
      });
      const flange = patch(5, 9, (at) => tone(ramp(steel), at.x === 4 ? 0.98 : 0.5, at, 0), STEEL);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        s.surface(
          2,
          4,
          (u, v) => {
            const out = 0.024 + u * 0.048 * Math.sin(v * Math.PI * 0.86 + 0.24);
            return [Math.sin(a) * out, 0.385 + v * 0.13, Math.cos(a) * out];
          },
          { hang, patch: flange },
        );
      }
      s.ball([0, 0.52, 0], [0.013, 0.024, 0.013], { hang, patch: knob(brass), around: 6, rows: 4 });
    });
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
  colours: ['#a8472f', '#e2c078', '#aab2ba'],
  hold: 'shield',
  make: (shop, colours) => {
    const [main, second, iron] = [
      ramp(pick(colours, 0)),
      ramp(pick(colours, 1)),
      ramp(pick(colours, 2)),
    ];
    const { sculpt: s, side } = shop;
    const hang = `grip${side}`;
    const front: Painter = (at) => {
      if (at.x < 1 || at.x >= at.w - 1 || at.y >= at.h - 1 || at.y < 1)
        return tone(iron, 0.7, at, 0);
      const x = Math.abs(at.u - 0.5) * 2;
      // A broad chevron, with a small star above it.
      const chevron = Math.abs(at.v - (0.58 - x * 0.3)) < 0.085;
      const value =
        0.52 +
        (at.v - 0.5) * 0.26 +
        near(at.u, 0.34, 0.12) * 0.12 -
        ((at.x * 7 + at.y * 13) % 37 === 0 ? 0.3 : 0);
      return tone(chevron ? second : main, value, at, 0.25);
    };
    const shape =
      (z: number) =>
      (u: number, v: number): Point => {
        const y = -0.3 + v * 0.53;
        const half =
          v > 0.62 ? 0.205 : 0.205 * Math.pow(Math.sin((v / 0.62) * Math.PI * 0.5), 0.72);
        const x = (u - 0.5) * 2 * half;
        return [x, y, z - x * x * 1.7];
      };
    inHand(shop, () => {
      s.within(moved(0, 0.02, 0.05), () => {
        s.surface(8, 9, shape(0.016), { hang, patch: patch(28, 34, front, { metal: 0.15 }) });
        s.surface(6, 7, shape(0), { hang, patch: patch(20, 26, leather('#7a5532')) });
        const rim: Point[] = [];
        for (let i = 0; i <= 9; i++) rim.push(shape(0.008)(0, i / 9));
        for (let i = 1; i <= 4; i++) rim.push(shape(0.008)(i / 4, 1));
        for (let i = 8; i >= 0; i--) rim.push(shape(0.008)(1, i / 9));
        s.tube(rim, () => [0.0105, 0.0105], {
          hang,
          patch: patch(4, 60, (at) => tone(iron, at.y % 7 === 0 ? 0.98 : 0.55, at, 0), STEEL),
          rows: 30,
          around: 4,
          side: [0, 0, 1],
        });
      });
      shieldGrip(s, hang, 0.1);
    });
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
