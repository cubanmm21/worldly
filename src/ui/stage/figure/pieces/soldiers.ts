/**
 * What the Royal Army's soldiers wear: a plain tabard over quilting, a felt
 * cap, breeches, and what tells a squad leader: scale with crimson shoulders,
 * a neck cloth, and a braided cord. Nothing here shines but the edges of steel.
 *
 * Depends on: three.js, body.ts, models.ts, paint.ts, piece.ts, sculpt.ts,
 * skeleton.ts, wrap.ts, clothes.ts, officers.ts, plate.ts,
 * regalia.ts, scales.ts.
 */
import { armRing, hangTorso, leggings, skirt, torso, torsoAt } from '../body';
import { partsOf } from '../models';
import {
  cloth,
  leather,
  near,
  ramp,
  tone,
  touched,
  worked,
  type Dab,
  type Painter,
} from '../paint';
import { inHand, moved, pick, turned, type Piece, type Workshop } from '../piece';
import { patch, ringPoint, type Point } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { aroundArm, lifted, overShoulder } from '../wrap';
import { belt, onBody } from './clothes';
import { ARMY, HALFPLATE } from './officers';
import { shared } from './plate';
import { tucked } from './regalia';
import { scaleCoat } from './scales';

/** How many times finer than usual the cloth of a uniform is painted. */
const FINE = 4;
const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

/** Where the sides of a tabard are open, as shares of the way round from the front, and how high the slits reach up its skirt. */
const SIDE = { from: 0.4, to: 0.62, slit: 0.72 } as const;

/** A sleeveless tabard in one plain colour, belted, and slit at the sides, with the quilting showing there. */
const tabard: Piece = {
  colours: [ARMY.crimson, ARMY.charcoal, ARMY.hide, '#7a7f86'],
  bulk: 0.007,
  flare: 0.18,
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, second] = [pick(colours, 0), pick(colours, 1)];
    const [wool, side] = [ramp(main), ramp(second)];
    const woven = cloth(main, { folds: 8, depth: 0.7, woven: 4, salt: 41 });
    const beside = (at: Dab): boolean => around(at) > SIDE.from && around(at) < SIDE.to;
    /** The sewn edge beside each slit. */
    const edge = (at: Dab): number =>
      Math.min(Math.abs(around(at) - SIDE.from), Math.abs(around(at) - SIDE.to)) * (at.w / 2);
    const cut = (open: boolean): Painter =>
      touched(
        (at) => {
          if (beside(at)) {
            if (open && at.v < SIDE.slit) return null;
            return tone(
              side,
              0.4 + (at.x % 8 === 0 ? -0.24 : 0) + near(at.x % 8, 4, 4) * 0.16,
              at,
              0,
            );
          }
          const off = edge(at);
          if (off < 1.5) return tone(wool, 0.2, at, 0);
          return woven(at);
        },
        (at) =>
          beside(at)
            ? { high: Math.sin(((at.x % 8) / 8) * Math.PI) * 1.4 }
            : (woven.touch?.(at) ?? {}),
      );
    torso(s, m, { from: 0.92, to: 1.318, grow: 0.007, fine: FINE, painter: cut(false) });
    skirt(s, m, {
      hem: 0.54,
      flare: 0.06,
      grow: 0.008,
      waves: [0.013, 6],
      fine: FINE,
      painter: cut(true),
    });
    belt(s, m, 0.011, colours[2] ?? ARMY.hide, { metal: colours[3] ?? '#7a7f86' });
  },
};

/** Garments worn over everything, by id. */
export const SOLDIERS_OVERS: Readonly<Record<string, Piece>> = { tabard };

/** Close breeches of strong cloth, creased at the knee. */
const breeches: Piece = {
  colours: ['#303034'],
  make: ({ sculpt: s, body: m }, colours) => {
    leggings(s, m, {
      grow: (y) => 0.006 + near(y, 0.6, 0.22) * 0.012,
      fine: FINE,
      rows: 9,
      painter: cloth(pick(colours, 0), {
        folds: 3,
        depth: 0.6,
        woven: 3,
        salt: 43,
        seams: (at) => [[at.x - at.w * 0.25, at.y]],
      }),
    });
  },
};

/** Legwear, by id. */
export const SOLDIERS_LEGS: Readonly<Record<string, Piece>> = { breeches };

/** A squad leader's coat of dark scale, with cloth over the shoulders. Colours: scales, leather, toggles, and the cloth. */
const squadScale: Piece = {
  ...scaleCoat((s, m, colours) => {
    const main = colours[3] ?? ARMY.crimson;
    const cloths = [main, main, main, main, main];
    const DULL = { metal: 0, rough: 0.92 };
    const put = partsOf(s, HALFPLATE, cloths, { 0: DULL, 1: DULL, 3: DULL });
    for (const side of SIDES) {
      const upper = `upperArm${side}`;
      s.within(armSpace(side, m.shoulder), () => {
        for (const [down, off] of [
          [0.068, 0.019],
          [0.096, 0.016],
        ] as const) {
          put('lame', upper, lifted(aroundArm(m, down), off));
        }
        put('cap', shared([upper, 0.7], ['chest', 0.3]), lifted(overShoulder(m), 0.02));
      });
    }
  }),
  colours: ['#46474c', '#3a2a20', '#8a8f96', ARMY.crimson],
};

/** Armour, by id. */
export const SOLDIERS_ARMOUR: Readonly<Record<string, Piece>> = { squadScale };

/** A cord of three strands, laid over each other. */
function braided(hex: string): Painter {
  const main = ramp(hex);
  return worked((at) => {
    // Two families of strands cross: whichever is higher shows.
    const [a, b] = [(at.x + at.y) % 8, (((at.x - at.y) % 8) + 8) % 8];
    const over = (at.y >> 2) % 2 === 0;
    const at0 = over ? a : b;
    const round = Math.sin(((at0 + 0.5) / 8) * Math.PI);
    return { shades: main, value: 0.2 + round * 0.56, high: round * 1.8, rough: 0.8 };
  });
}

/** How thick a squad cord is, in metres. */
const CORD = 0.0085;

/** The cord of a squad leader: two loops of crimson braid from the left shoulder, one before the arm and one under it. */
const squadCord: Piece = {
  colours: ['#a62c36'],
  bulk: 0,
  open: true,
  make: ({ sculpt: s, body: m }, colours) => {
    const painter = braided(pick(colours, 0));
    const start: Point = [m.shoulder * 0.72, 1.335 + m.under * 0.7, 0.03];
    const loops: readonly (readonly (readonly [number, number])[])[] = [
      [
        [1.27, 0.86],
        [1.215, 0.6],
        [1.165, 0.62],
        [1.14, 0.86],
        [1.15, 1.18],
      ],
      [
        [1.265, 0.74],
        [1.19, 0.44],
        [1.12, 0.44],
        [1.085, 0.78],
        [1.105, 1.2],
      ],
    ];
    for (const [i, loop] of loops.entries()) {
      const lift = CORD + 0.008 - i * 0.004;
      s.tube([start, ...loop.map(([y, angle]) => onBody(m, y, angle, lift))], () => [CORD, CORD], {
        hang: hangTorso,
        patch: patch(12, 110, painter),
        rows: 14,
        around: 6,
      });
    }
    // The knot it is sewn on with, and two ends that hang free.
    s.ball(start, [0.021, 0.016, 0.021], {
      hang: 'chest',
      patch: patch(16, 12, painter),
      around: 7,
      rows: 4,
    });
    for (const [x, long] of [
      [0.012, 0.085],
      [-0.016, 0.105],
    ] as const) {
      const [sx, , sz] = start;
      const front = onBody(m, 1.24, 0.95, 0.03);
      s.tube(
        [
          [sx + x, start[1] - 0.004, sz + 0.02],
          [front[0] + x, 1.29, front[2]],
          [front[0] + x, 1.29 - long, front[2] + 0.004],
        ],
        (v) => [CORD * (v > 0.82 ? 1.35 : 0.85), CORD * (v > 0.82 ? 1.35 : 0.85)],
        { hang: 'chest', patch: patch(12, 60, painter), rows: 7, around: 5 },
      );
    }
  },
};

/** Things worn over the shoulders and chest, by id. */
export const SOLDIERS_STRAPS: Readonly<Record<string, Piece>> = { squadCord };

/** A cloth wound twice round the neck, its end tucked in front. */
const neckCloth: Piece = {
  colours: [ARMY.crimson],
  make: (shop, colours) => {
    wound(shop, pick(colours, 0), { low: 1.292, high: 1.39, out: 0.026, turns: 2, dip: 0.022 });
  },
};

/** Winds a cloth round the neck, in turns that lie over each other. */
export function wound(
  { sculpt: s, body: m, bulk }: Workshop,
  colour: string,
  shape: {
    readonly low: number;
    readonly high: number;
    /** How far it stands off the neck at its widest, in metres. */
    readonly out: number;
    readonly turns: number;
    /** How much lower it hangs in front. */
    readonly dip: number;
  },
): void {
  const { low, high, out, turns, dip } = shape;
  const main = ramp(colour);
  const base = cloth(colour, { folds: 2, woven: 2, salt: 47 });
  const rest = torsoAt(m, 1.3, bulk);
  const place = (u: number, v: number): Point => {
    const angle = (u - 0.5) * Math.PI * 2;
    // Each turn climbs a little on its way round, so the rolls slant.
    const climb = v + Math.sin(angle + 0.7) * 0.05;
    const roll = Math.abs(Math.sin(Math.max(0, Math.min(1, climb)) * Math.PI * turns)) ** 0.7;
    const flare = (1 - v) ** 2;
    const crease = Math.sin(angle * 5 + v * 9) * 0.0025;
    const wide = 0.062 * m.neck + 0.012 + out * roll + flare * (0.02 + bulk) + crease;
    const front = Math.max(0, Math.cos(angle));
    const z = Math.cos(angle) < 0 ? wide * 1.03 : wide + flare * Math.max(0, rest.z - 0.1);
    return [
      Math.sin(angle) * wide * 1.03,
      low + (high - low) * v - front * dip * (1 - v * 0.6),
      Math.cos(angle) * z,
    ];
  };
  s.surface(20, turns * 4 + 1, place, {
    hang: ([, y]) => {
      const t = Math.max(0, Math.min(1, (y - 1.325) / 0.05));
      return [
        ['chest', 1 - t],
        ['neck', t],
      ];
    },
    closed: true,
    patch: patch(
      150,
      52,
      touched(
        (at) => {
          const roll = Math.abs(
            Math.sin((at.v + Math.sin(at.u * 6.28 - 2.4) * 0.05) * Math.PI * turns),
          );
          const pull = Math.sin(at.v * 34 + Math.sin(at.u * 25) * 1.6);
          if (roll < 0.16) return tone(main, 0.06, at, 0);
          return tone(
            main,
            0.26 + roll * 0.3 + pull * 0.07 * roll + near(at.u, 0.5, 0.2) * 0.06,
            at,
            0.1,
          );
        },
        (at) => ({
          ...(base.touch?.(at) ?? {}),
          high: Math.sin(at.v * 34 + Math.sin(at.u * 25) * 1.6) * 0.7,
        }),
      ),
    ),
  });
}

/** Things round the neck, by id. */
export const SOLDIERS_NECK: Readonly<Record<string, Piece>> = { neckCloth };

/** How far down the arm a wrist cord sits, in metres from the shoulder. */
const WRIST = 0.437;

/** A braided leather cord round the wrist, with a small token on it. Colours: the leather, and the token. */
const wristCord: Piece = {
  colours: ['#6a4630', '#c2b08a'],
  make: ({ sculpt: s, body: m, side }, colours) => {
    const [hide, token] = [pick(colours, 0), pick(colours, 1)];
    // Over whatever is worn on the arm, bracers among them.
    const ring = armRing(m, WRIST, 0.012);
    const hang = `foreArm${side}`;
    s.within(armSpace(side, m.shoulder), () => {
      const line = Array.from({ length: 13 }, (_, i): Point => {
        const angle = (i / 12) * Math.PI * 2;
        const [x, y, z] = ringPoint(ring, angle);
        return [x, y - 0.006 * Math.cos(angle * 1), z];
      });
      s.tube(line, () => [0.0058, 0.0058], {
        hang,
        patch: patch(10, 90, braided(hide)),
        rows: 12,
        around: 5,
        side: [0, 1, 0],
      });
      const [x, y, z] = ringPoint(ring, 0.9);
      s.within(moved(x * 1.12, y - 0.018, z * 1.12).multiply(turned(0, 0.9, 0)), () => {
        s.ball([0, 0, 0], [0.0125, 0.0155, 0.004], {
          hang,
          patch: patch(14, 14, (at) => {
            const far = Math.hypot(at.u - 0.5, at.v - 0.5);
            return tone(ramp(token), far < 0.1 ? 0.16 : far < 0.3 ? 0.62 : 0.46, at, 0);
          }),
          around: 8,
          rows: 4,
        });
      });
    });
  },
};

/** Small things for a hand or a wrist, by id. Worn as the second ring, they are on the left. */
export const SOLDIERS_WRIST: Readonly<Record<string, Piece>> = { wristCord };

/** A big bound ledger, held against the side under an arm. Colours: its boards, and its fittings. */
const ledger: Piece = {
  colours: ['#4a2c26', '#8a8f96'],
  hold: 'tuck',
  make: ({ sculpt: s, side, body }, colours) => {
    const [boards, iron] = [ramp(pick(colours, 0)), ramp(pick(colours, 1))];
    const hide = leather(pick(colours, 0), false, 0.46, { sewn: { sides: 4 } });
    const paper = ramp('#e2d6b6');
    s.within(tucked(side, body.shoulder).multiply(turned(0.5, 1.45, 0)), () => {
      const hang = `grip${side}`;
      s.block([0.006, 0, 0], [0.104, 0.142, 0.021], {
        hang,
        patch: patch(48, 40, (at) => tone(paper, at.x % 3 === 0 ? 0.36 : 0.66, at, 0)),
      });
      for (const z of [-0.0255, 0.0255]) {
        s.block([0, 0, z], [0.112, 0.152, 0.0045], {
          hang,
          patch: patch(120, 64, (at) => {
            // Four faces side by side: corners of iron and a pale label on the broad ones.
            const x = (at.x % 30) / 30;
            const [side0, high] = [Math.min(x, 1 - x), Math.min(at.v, 1 - at.v)];
            if (side0 + high < 0.16) return tone(iron, 0.62, at, 0);
            if (Math.abs(x - 0.5) < 0.2 && Math.abs(at.v - 0.72) < 0.07)
              return tone(paper, 0.6, at, 0);
            return side0 < 0.03 || high < 0.03 ? tone(boards, 0.24, at, 0) : hide(at);
          }),
        });
      }
      // The spine, with raised bands.
      s.block([-0.112, 0, 0], [0.007, 0.152, 0.03], {
        hang,
        patch: patch(24, 60, (at) => tone(boards, at.y % 14 < 3 ? 0.7 : 0.4, at, 0)),
      });
    });
  },
};

/** How a banner is made: its pole above and below the hand, where the cloth begins, and its size, in metres. */
const BANNER = { up: 1.75, down: 0.98, top: 1.62, long: 0.98, wide: 0.27 } as const;

/** A banner on a lance: crimson with the crown's sun, hanging from a bar. Colours: cloth, sun, and wood. */
const bannerPole: Piece = {
  colours: [ARMY.crimson, ARMY.gold, '#6a4c34'],
  hold: 'pole',
  style: 'spear',
  make: (shop, colours) => {
    const { sculpt: s, side } = shop;
    const [main, gold] = [ramp(pick(colours, 0)), ramp(pick(colours, 1))];
    const wood = ramp(colours[2] ?? '#6a4c34');
    const { up, down, top, long, wide } = BANNER;
    const hang = `grip${side}` as const;
    const grain = patch(10, 120, (at) =>
      tone(wood, 0.42 + Math.sin(at.x * 2.1 + at.v * 9) * 0.14, at),
    );
    inHand(shop, () => {
      s.tube(
        [
          [0, -down, 0],
          [0, up, 0],
        ],
        (v) => [v > 0.98 ? 0.007 : 0.0135, v > 0.98 ? 0.007 : 0.0135],
        { hang, patch: grain, rows: 4, around: 6 },
      );
      s.ball([0, up + 0.02, 0], [0.03, 0.055, 0.03], {
        hang,
        patch: patch(12, 12, (at) => tone(gold, 0.62, at, 0)),
        around: 6,
        rows: 4,
      });
      // The bar the cloth hangs from stands out to the front, so the cloth is seen from the side of the road.
      s.tube(
        [
          [-wide - 0.03, top, 0.03],
          [wide + 0.03, top, 0.03],
        ],
        () => [0.011, 0.011],
        { hang, patch: grain, rows: 2, around: 5 },
      );
      s.surface(
        6,
        7,
        (u, v) => {
          const across = (u - 0.5) * 2;
          const low = 1 - v;
          // Two tails, and folds that grow toward them.
          const cut =
            low > 0.8 ? Math.max(0, 1 - Math.abs(across) * 2.2) * 0.13 * ((low - 0.8) / 0.2) : 0;
          return [
            across * wide,
            top - low * long + cut,
            0.035 + Math.sin(across * 4.2 + low * 3) * 0.03 * low,
          ];
        },
        {
          hang,
          patch: patch(56, 100, (at) => {
            const [x, y] = [(at.u - 0.5) * wide * 2, (at.v - 0.62) * long];
            const far = Math.hypot(x, y);
            const angle = Math.atan2(x, y);
            const ray = 0.135 + 0.05 * Math.max(0, Math.cos(angle * 12));
            const edge = Math.min(at.x, at.w - 1 - at.x, at.y, at.h - 1 - at.y);
            const fold = 0.46 + Math.sin(at.u * 8.4 + (1 - at.v) * 3) * 0.14 * (1 - at.v * 0.6);
            if (edge < 3) return tone(gold, edge === 1 ? 0.62 : 0.4, at, 0);
            if (far < 0.095 || (far > 0.112 && far < ray)) return tone(gold, fold + 0.14, at, 0.1);
            return tone(main, fold, at);
          }),
        },
      );
    });
  },
};

/** Things held in a hand, by id. */
export const SOLDIERS_HELD: Readonly<Record<string, Piece>> = { ledger, banner: bannerPole };
