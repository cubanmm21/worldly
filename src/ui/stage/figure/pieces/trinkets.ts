/**
 * Small things: charms and pouches on the belt, amulets and torcs at the
 * neck, and rings. Small on the road, but clear when the camera comes close.
 *
 * Depends on: body.ts, clothes.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts.
 */
import { torsoAt } from '../body';
import { creases, fur, leather, metal, near, plain, ramp, tone, wood } from '../paint';
import { moved, pick, turned, type Piece, type Workshop } from '../piece';
import { along, patch, type Hang, type Point } from '../sculpt';
import { handSpace } from '../skeleton';
import { fitting } from './clothes';

const SHINY = { metal: 1 };
/** Where the belt sits, and where its three hooks are around the body. */
const BELT = 0.925;
const HOOKS: Readonly<Record<number, number>> = { 1: 1.02, 2: -1.02, 3: 2.35 };

/** Sculpts something hanging from a belt hook: the hook is the origin, +Z points outwards. */
function onBelt(shop: Workshop, work: (hang: string) => void): void {
  const angle = HOOKS[shop.hook] ?? 1;
  const ring = torsoAt(shop.body, BELT, shop.bulk + 0.026);
  const z = Math.cos(angle) * (Math.cos(angle) < 0 ? (ring.back ?? ring.z) : ring.z);
  const space = moved(Math.sin(angle) * ring.x, BELT, z).multiply(turned(0, angle, 0));
  shop.sculpt.within(space, () => {
    work(`belt${shop.hook}`);
  });
}

/** How a flap bends over a pouch from behind, seen from the side: height and how far out, in metres. */
const FLAP: readonly Point[] = [
  [0, 0.004, 0.003],
  [0, 0.0115, 0.018],
  [0, 0.001, 0.041],
  [0, -0.024, 0.0565],
  [0, -0.05, 0.0625],
  [0, -0.074, 0.0615],
];

/** A leather pouch with a sewn flap, closed with a strap and a stud. */
const pouch: Piece = {
  colours: ['#6e4526', '#d0a044'],
  make: (shop, colours) => {
    const [hide, brass] = [pick(colours, 0), colours[1] ?? '#d0a044'];
    const s = shop.sculpt;
    const main = ramp(hide);
    onBelt(shop, (hang) => {
      s.loft(
        [
          { y: -0.118, x: 0.02, z: 0.01, cz: 0.022, square: 3 },
          { y: -0.105, x: 0.045, z: 0.026, cz: 0.026, square: 3 },
          { y: -0.06, x: 0.048, z: 0.03, cz: 0.028, square: 3 },
          { y: -0.012, x: 0.038, z: 0.02, cz: 0.018, square: 3 },
          { y: 0.004, x: 0.024, z: 0.01, cz: 0.01 },
        ],
        {
          around: 10,
          hang,
          patch: patch(
            64,
            36,
            leather(hide, false, 0.44, {
              bend: (at) => creases(at, 0.3, 0.3, 2, 12) * 0.7,
              worn: (at) => near(at.v, 0.16, 0.14) * 0.6,
              // The front is sewn to the back along both sides.
              seams: (at) => [[(Math.abs(at.u - 0.5) - 0.23) * at.w]],
            }),
          ),
        },
      );
      // Pushes the outermost points past the edge, where they turn in to show the thickness.
      const edge = (t: number, reach: number): number => Math.min(1, t * reach);
      const side = (u: number): number => Math.sign(u - 0.5) * edge(Math.abs(u - 0.5) * 2, 1.32);
      const strap = 4;
      s.surface(
        8,
        7,
        (u, v) => {
          const across = side(u);
          const down = edge(v, 7 / 6);
          const { y, z } = along(FLAP, down);
          const cut = Math.abs(u - 0.5) > 0.47 || v > 0.97 ? 0.0045 : 0;
          // Rounded at its lower corners, and bent back at the sides like what it covers.
          const short = down * down * Math.pow(Math.abs(across), 3) * 0.02;
          return [
            across * (0.046 + Math.sin(down * Math.PI) * 0.005),
            y + short,
            z - Math.pow(Math.abs(across), 4) * 0.02 * down - cut,
          ];
        },
        {
          hang,
          across: (u) => 0.5 + side(u) / 2,
          rise: (v) => edge(v, 7 / 6),
          patch: patch(
            26,
            32,
            leather(hide, false, 0.56, {
              sewn: { high: 3, sides: 3 },
              worn: (at) => near(at.v, 0.45, 0.2) * 0.6,
              over: (at, value) => {
                const off = Math.abs(at.x + 0.5 - at.w / 2);
                if (off > strap || at.v < 0.3) return null;
                if (off > strap - 1) return { shades: main, value: value - 0.36, high: 0.6 };
                return { shades: main, value: value - 0.1, high: 2.6, rough: 0.7 };
              },
            }),
          ),
        },
      );
      fitting(s, 'stud', [brass, hide], hang, ([x, y, z]) => [x, y - 0.061, z + 0.0625]);
    });
  },
};

/** Little bells on ribbons. */
const charmBell: Piece = {
  colours: ['#d0a044', '#a8472f'],
  make: (shop, colours) => {
    const [brass, ribbon] = [pick(colours, 0), pick(colours, 1)];
    const s = shop.sculpt;
    const gold = ramp(brass);
    const bell = patch(
      8,
      7,
      (at) => (at.y === 1 ? tone(gold, 0.12, at, 0) : tone(gold, 0.5 + at.v * 0.4, at, 0)),
      SHINY,
    );
    onBelt(shop, (hang) => {
      for (const [x, long] of [
        [-0.02, 0.09],
        [0.018, 0.125],
      ] as const) {
        s.tube(
          [
            [x * 0.3, 0, 0.012],
            [x, -long * 0.5, 0.022],
            [x, -long, 0.022],
          ],
          () => [0.006, 0.0035],
          { hang, patch: patch(3, 7, plain(ribbon, 0.6)), rows: 3, around: 4 },
        );
        s.loft(
          [
            { y: -long - 0.036, x: 0.004, z: 0.004, cx: x, cz: 0.022 },
            { y: -long - 0.033, x: 0.022, z: 0.022, cx: x, cz: 0.022 },
            { y: -long - 0.012, x: 0.016, z: 0.016, cx: x, cz: 0.022 },
            { y: -long + 0.003, x: 0.008, z: 0.008, cx: x, cz: 0.022 },
            { y: -long + 0.006, x: 0, z: 0, cx: x, cz: 0.022 },
          ],
          { around: 7, hang, patch: bell },
        );
      }
    });
  },
};

/** Teeth, bone, and a tuft of fur on a cord. */
const boneCharm: Piece = {
  colours: ['#e6dcc0', '#86402c'],
  make: (shop, colours) => {
    const [bone, cord] = [pick(colours, 0), pick(colours, 1)];
    const s = shop.sculpt;
    const ivory = patch(4, 8, plain(bone, 0.6));
    onBelt(shop, (hang) => {
      s.tube(
        [
          [0, 0, 0.012],
          [0, -0.035, 0.022],
          [0, -0.06, 0.022],
        ],
        () => [0.0055, 0.0055],
        { hang, patch: patch(3, 5, plain(cord, 0.55)), rows: 3, around: 4 },
      );
      s.ball([0, -0.062, 0.024], [0.015, 0.013, 0.013], {
        hang,
        patch: patch(5, 4, plain(cord, 0.6)),
        around: 6,
        rows: 3,
      });
      for (const [x, long, curl] of [
        [-0.022, 0.07, -0.012],
        [0, 0.092, 0],
        [0.022, 0.066, 0.012],
      ] as const) {
        s.tube(
          [
            [x * 0.5, -0.062, 0.024],
            [x, -0.062 - long * 0.5, 0.032],
            [x + curl, -0.062 - long, 0.022],
          ],
          (v) => [0.0105 * (1 - v * 0.75), 0.0095 * (1 - v * 0.75)],
          { hang, patch: ivory, rows: 4, around: 5 },
        );
      }
      s.tube(
        [
          [0.012, -0.05, 0.014],
          [0.03, -0.1, 0.012],
          [0.034, -0.16, 0.01],
        ],
        (v) => [0.014 + Math.sin(v * 3) * 0.007, 0.012],
        { hang, patch: patch(7, 9, fur('#7a5f46')), rows: 4, around: 6 },
      );
    });
  },
};

/** A knife in a sheath. */
const knife: Piece = {
  colours: ['#453024', '#d0a044'],
  make: (shop, colours) => {
    const [hide, brass] = [pick(colours, 0), pick(colours, 1)];
    const s = shop.sculpt;
    const gold = ramp(brass);
    onBelt(shop, (hang) => {
      s.within(turned(0, 0, 0.34), () => {
        s.tube(
          [
            [0, 0.012, 0.016],
            [0, -0.09, 0.022],
            [0, -0.19, 0.018],
          ],
          (v) => [0.021 * (1 - v * 0.55), 0.012 * (1 - v * 0.3)],
          {
            hang,
            patch: patch(7, 13, (at) =>
              at.y < 2 || at.y > 10 ? tone(gold, 0.66, at, 0) : leather(hide, false, 0.52)(at),
            ),
            rows: 4,
            around: 6,
          },
        );
        s.tube(
          [
            [0, 0.012, 0.016],
            [0, 0.05, 0.018],
            [0, 0.092, 0.02],
          ],
          (v) => [0.012 + v * 0.004, 0.011],
          { hang, patch: patch(5, 6, wood('#a8784a')), rows: 3, around: 6 },
        );
        s.ball([0, 0.016, 0.016], [0.026, 0.007, 0.012], {
          hang,
          patch: patch(6, 3, metal(brass, { base: 0.62 }), SHINY),
          around: 6,
          rows: 3,
        });
      });
    });
  },
};

/** A small clasped book on a strap. */
const book: Piece = {
  colours: ['#5a3040', '#d0a044'],
  make: (shop, colours) => {
    const [hide, brass] = [ramp(pick(colours, 0)), ramp(pick(colours, 1))];
    const s = shop.sculpt;
    const paper = ramp('#e6d8b4');
    const pages = patch(12, 9, (at) => tone(paper, at.y % 2 === 0 ? 0.4 : 0.7, at, 0));
    const cover = patch(28, 12, (at) => {
      // Four faces side by side, each seven pixels wide, with gilt corners and a stud.
      const x = at.x % 7;
      const corner = (x < 1 || x > 5) && (at.y === 4 || at.y === 7);
      const stud = x === 3 && at.y === 5;
      return tone(
        corner || stud ? brass : hide,
        corner || stud ? 0.75 : 0.5 + (at.v - 0.5) * 0.3,
        at,
        0.2,
      );
    });
    onBelt(shop, (hang) => {
      const strap = patch(3, 5, leather('#4a3020'));
      s.block([0, -0.02, 0.014], [0.007, 0.03, 0.004], { hang, patch: strap });
      s.within(turned(0, 0, -0.08), () => {
        s.block([0, -0.095, 0.026], [0.037, 0.05, 0.013], { hang, patch: pages });
        for (const z of [0.011, 0.041]) {
          s.block([0.002, -0.095, z], [0.042, 0.055, 0.0035], { hang, patch: cover });
        }
      });
    });
  },
};

/** Things for the belt, by id. */
export const BELT_THINGS: Readonly<Record<string, Piece>> = {
  book,
  pouch,
  charmBell,
  boneCharm,
  knife,
};

/** The way a necklace lies on the chest: down one side, across, and up the other. */
function necklaceLine({ body, bulk }: Workshop, drop: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * 2 - 1;
    const y = 1.335 - drop * (1 - t * t);
    const ring = torsoAt(body, y, bulk + 0.007);
    const angle = t * 1.35;
    return [Math.sin(angle) * Math.min(ring.x, 0.1), y, Math.cos(angle) * ring.z] as const;
  });
}

/** Which bones move a necklace: the chest at the neck, a swinging bone at its lowest. */
const hangNecklace: Hang = ([, y]) => {
  const free = Math.max(0, Math.min(1, (1.3 - y) / 0.06));
  return [
    ['chest', 1 - free],
    ['necklace', free],
  ];
};

/** A pendant with a stone, on a chain. */
const amulet: Piece = {
  colours: ['#d0a044', '#3a7a8a'],
  make: (shop, colours) => {
    const [gold, gem] = [pick(colours, 0), pick(colours, 1)];
    const s = shop.sculpt;
    const line = necklaceLine(shop, 0.125, 10);
    s.tube(line, () => [0.0055, 0.0055], {
      hang: hangNecklace,
      patch: patch(3, 40, (at) => tone(ramp(gold), at.y % 2 === 0 ? 0.88 : 0.32, at, 0), SHINY),
      rows: 14,
      around: 4,
      side: [0, 0, 1],
    });
    const [, y, z] = line[5] as Point;
    const stone = ramp(gem);
    s.ball([0, y - 0.022, z + 0.006], [0.027, 0.03, 0.01], {
      hang: hangNecklace,
      patch: patch(8, 8, metal(gold, { base: 0.68 }), SHINY),
      around: 8,
      rows: 5,
    });
    s.ball([0, y - 0.022, z + 0.012], [0.016, 0.019, 0.01], {
      hang: hangNecklace,
      patch: patch(
        6,
        6,
        (at) => tone(stone, at.x === 2 && at.y === 4 ? 1 : 0.3 + at.v * 0.45, at, 0),
        { metal: 0.6 },
      ),
      around: 8,
      rows: 5,
    });
  },
};

/** A thick twisted neck ring with knobbed ends. */
const torc: Piece = {
  colours: ['#d0a044'],
  make: (shop, colours) => {
    const gold = pick(colours, 0);
    const shades = ramp(gold);
    const s = shop.sculpt;
    const wide = 0.092 + shop.bulk * 0.3;
    const line = Array.from({ length: 15 }, (_, i): Point => {
      const angle = 0.26 + (i / 14) * (Math.PI * 2 - 0.52);
      return [
        Math.sin(angle) * wide,
        1.342 - Math.cos(angle) * 0.022,
        Math.cos(angle) * wide * 1.02 + 0.006,
      ];
    });
    s.tube(line, () => [0.0125, 0.0125], {
      hang: 'chest',
      patch: patch(6, 50, (at) => tone(shades, (at.x + at.y) % 4 < 2 ? 0.88 : 0.38, at, 0), SHINY),
      rows: 20,
      around: 6,
      side: [0, 1, 0],
    });
    for (const end of [line[0], line[14]] as Point[]) {
      s.ball(end, [0.021, 0.021, 0.021], {
        hang: 'chest',
        patch: patch(6, 6, metal(gold, { base: 0.68 }), SHINY),
        around: 8,
        rows: 5,
      });
    }
  },
};

/** A string of beads in two colours. */
const beads: Piece = {
  colours: ['#b8482e', '#e2c078'],
  make: (shop, colours) => {
    const s = shop.sculpt;
    const paints = [0, 1].map((i) => patch(4, 4, plain(pick(colours, i), 0.6)));
    necklaceLine(shop, 0.095, 12).forEach((spot, i) => {
      const size = i === 6 ? 0.017 : 0.0115;
      s.ball(spot, [size, size, size], {
        hang: hangNecklace,
        patch: paints[i % 3 === 0 ? 1 : 0] as (typeof paints)[0],
        around: 5,
        rows: 4,
      });
    });
  },
};

/** Things for the neck, by id. */
export const NECK_THINGS: Readonly<Record<string, Piece>> = { amulet, torc, beads };

/** Makes a ring on the first knuckle of a finger. */
function ringOn(shop: Workshop, colour: string, gem?: string): void {
  const { sculpt: s, body, side } = shop;
  const hang = `fingers${side}`;
  s.within(handSpace(side, body.shoulder).multiply(moved(0.0, -0.102, 0.012)), () => {
    s.loft(
      [
        { y: -0.007, x: 0.017, z: 0.009, square: 2.6 },
        { y: -0.007, x: 0.0245, z: 0.0135, square: 2.6 },
        { y: 0.007, x: 0.0245, z: 0.0135, square: 2.6 },
        { y: 0.007, x: 0.017, z: 0.009, square: 2.6 },
      ],
      { around: 10, hang, patch: patch(10, 3, metal(colour, { base: 0.7 }), SHINY) },
    );
    if (!gem) return;
    s.ball([0.026, 0, 0], [0.009, 0.0115, 0.0115], {
      hang,
      patch: patch(
        4,
        4,
        (at) => tone(ramp(gem), at.x === 2 && at.y === 2 ? 1 : 0.4 + at.v * 0.25, at, 0),
        { metal: 0.6 },
      ),
      around: 6,
      rows: 4,
    });
  });
}

const ring: Piece = {
  colours: ['#d0a044'],
  make: (shop, colours) => {
    ringOn(shop, pick(colours, 0));
  },
};

const jewelRing: Piece = {
  colours: ['#d0a044', '#a8302c'],
  make: (shop, colours) => {
    ringOn(shop, pick(colours, 0), pick(colours, 1));
  },
};

/** Rings, by id. */
export const RINGS: Readonly<Record<string, Piece>> = { ring, jewelRing };
