/**
 * What is worn on the back: cloaks, a pack, and a quiver. Cloaks hang on
 * their own chain of bones, so they swing and trail.
 *
 * Depends on: body.ts, fur.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts.
 */
import { torsoAt, type Measures } from '../body';
import { tilingNoise } from '../../pixels';
import { frosted, furTrim } from '../fur';
import { cloth, fur, leather, metal, ramp, tone, wood, type Painter } from '../paint';
import { moved, pick, turned, type Piece, type Workshop } from '../piece';
import { patch, type Hang, type Point, type Sculpt } from '../sculpt';
import { CLOAK_LINK, JOINT } from '../skeleton';
import { onBody, strip } from './clothes';

/** Which bones move a cloak: the chest on top, three swinging columns below. */
export const hangCloak: Hang = ([x, y]) => {
  const free = Math.max(0, Math.min(1, (JOINT.cloak + 0.03 - y) / 0.1));
  const across = Math.max(0, Math.min(2, 1 - x / 0.17));
  const left = Math.min(1, Math.floor(across));
  const t = across - left;
  const down = Math.max(0, Math.min(2, (JOINT.cloak - y) / CLOAK_LINK - 0.5));
  const row = Math.min(1, Math.floor(down));
  const k = down - row;
  const main: (readonly [string, number])[] = [
    [`cloak${left}${row}`, (1 - t) * (1 - k)],
    [`cloak${left + 1}${row}`, t * (1 - k)],
    [`cloak${left}${row + 1}`, (1 - t) * k],
    [`cloak${left + 1}${row + 1}`, t * k],
  ];
  return free >= 1
    ? main
    : [['chest', 1 - free], ...main.map(([bone, w]) => [bone, w * free] as const)];
};

/** Makes the cloth of a cloak, from the collar over the shoulders to its hem. */
function drapeCloak(
  shop: Workshop,
  painter: Painter,
  options: {
    readonly hem: number;
    readonly flare: number;
    readonly thick?: number;
    readonly waves?: number;
  },
): void {
  const { sculpt: s, body: m, bulk } = shop;
  const { hem, flare, thick = 0, waves = 0.02 } = options;
  const top = 1.37;
  const wide = m.shoulder + 0.092 + bulk * 0.6 + thick;
  const deep = (torsoAt(m, 1.2).back ?? 0.1) + bulk + 0.022 + thick;
  s.surface(
    22,
    9,
    (u, v) => {
      // Rows bunch over the shoulders, where the cloth bends most.
      const t = Math.pow(1 - v, 1.35);
      const y = top - (top - hem) * t;
      const down = (1.3 - y) / (1.3 - hem);
      const shoulder = Math.max(0, Math.min(1, (top - y) / 0.13));
      const round = Math.sin(shoulder * Math.PI * 0.5);
      // Open at the throat, then drawn back behind the arms.
      const gap = 0.62 + 0.98 * Math.min(1, Math.max(0, (top - y) / 0.3));
      const angle = Math.PI + (u - 0.5) * 2 * (Math.PI - gap);
      const fall = Math.max(0, down);
      const ripple = Math.sin((u - 0.5) * 6.5 * Math.PI * 2) * waves * Math.pow(fall, 0.7);
      const x = 0.078 + (wide - 0.078) * round + flare * fall + ripple;
      const z = 0.084 + (deep - 0.084) * round + flare * 0.62 * fall + ripple * 1.4;
      return [Math.sin(angle) * x, y - 0.004 * Math.cos(u * 40) * fall, Math.cos(angle) * z];
    },
    { hang: hangCloak, patch: patch(64, (top - hem) * 48, painter) },
  );
}

/** A clasp and cord at the throat. */
function clasp(s: Sculpt, m: Measures, bulk: number, colour: string): void {
  const z = torsoAt(m, 1.285, bulk + 0.018).z;
  for (const side of [-1, 1]) {
    s.ball([side * 0.056, 1.288, z - 0.004], [0.017, 0.017, 0.01], {
      hang: 'chest',
      patch: patch(5, 5, metal(colour, { base: 0.66 }), { metal: 1 }),
      around: 8,
      rows: 4,
    });
  }
  s.tube(
    [
      [-0.05, 1.288, z],
      [0, 1.276, z + 0.006],
      [0.05, 1.288, z],
    ],
    () => [0.005, 0.005],
    {
      hang: 'chest',
      patch: patch(3, 8, metal(colour), { metal: 1 }),
      rows: 4,
      around: 4,
      side: [0, 1, 0],
    },
  );
}

/** A long woollen cloak with a border. */
const cloak: Piece = {
  cloak: 0.03,
  colours: ['#a8472f', '#e2c078'],
  make: (shop, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    const edge = ramp(trim);
    drapeCloak(
      shop,
      cloth(main, {
        folds: 7,
        depth: 1,
        salt: 21,
        hem: { colour: trim, pixels: 3 },
        over: (at, value) => (at.x < 2 || at.x > at.w - 3 ? tone(edge, value, at, 0) : null),
      }),
      { hem: 0.2, flare: 0.075 },
    );
    clasp(shop.sculpt, shop.body, shop.bulk, '#d0a044');
  },
};

/** A short cape to the hips. */
const capelet: Piece = {
  cloak: 0.03,
  colours: ['#3a2a34', '#93304a'],
  make: (shop, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    drapeCloak(
      shop,
      cloth(main, { folds: 7, depth: 0.9, salt: 23, hem: { colour: trim, pixels: 3 } }),
      { hem: 0.72, flare: 0.07, waves: 0.016 },
    );
    clasp(shop.sculpt, shop.body, shop.bulk, '#d0a044');
  },
};

/** A heavy cloak with a great collar of fur. */
const furCloak: Piece = {
  cloak: 0.075,
  colours: ['#7a5f46', '#4d6b82'],
  make: (shop, colours) => {
    const { sculpt: s, body: m, bulk } = shop;
    const [hide, wool] = [pick(colours, 0), pick(colours, 1)];
    drapeCloak(
      shop,
      (at) => {
        if (at.y < 6) return fur(hide, 5)(at);
        return cloth(wool, { folds: 7, depth: 1, salt: 25 })(at);
      },
      { hem: 0.24, flare: 0.08, thick: 0.008 },
    );
    // The collar: a lumpy roll of fur lying on the shoulders.
    const wide = m.shoulder + 0.02 + bulk * 0.5;
    const roll = (u: number, t: number, swell: number): Point => {
      const angle = (u - 0.5) * Math.PI * 2;
      const lump = 0.85 + tilingNoise(u * 14, (t / Math.PI) * 2, 14, 6) * 0.34;
      const back = Math.cos(angle) < 0 ? 1.12 : 1;
      const out = Math.cos(t) * 0.088 * lump * back * swell;
      const lift = Math.sin(t) * 0.07 * lump * back * swell;
      const slope = Math.abs(Math.sin(angle)) * 0.052;
      const front = Math.max(0, Math.cos(angle));
      return [
        Math.sin(angle) * (wide * 0.88 + out),
        1.332 - slope + lift - front * 0.03 - out * 0.42,
        Math.cos(angle) * (0.108 + bulk * 0.7 + out),
      ];
    };
    furTrim(s, roll, {
      colour: hide,
      tips: frosted(hide),
      round: 1.15,
      girth: 0.42,
      long: 0.078,
      rings: 7,
      pieces: 26,
      hang: 'chest',
    });
    clasp(s, m, bulk + 0.128, '#d0a044');
  },
};

/** A leather pack with a bedroll on top. */
const pack: Piece = {
  colours: ['#6e4526', '#9c7f4c'],
  make: ({ sculpt: s, body: m, bulk }, colours) => {
    const [hide, roll] = [pick(colours, 0), pick(colours, 1)];
    const back = -((torsoAt(m, 1.12).back ?? 0.1) + bulk);
    const dark = ramp(hide);
    s.loft(
      [
        { y: 0.93, x: 0.05, z: 0.03, square: 3, cz: back - 0.06 },
        { y: 0.94, x: 0.115, z: 0.06, square: 3.5, cz: back - 0.062 },
        { y: 1.05, x: 0.13, z: 0.075, square: 3.5, cz: back - 0.07 },
        { y: 1.16, x: 0.125, z: 0.066, square: 3.5, cz: back - 0.062 },
        { y: 1.205, x: 0.105, z: 0.05, square: 3, cz: back - 0.052 },
        { y: 1.215, x: 0, z: 0, cz: back - 0.05 },
      ],
      {
        around: 16,
        hang: 'back',
        patch: patch(44, 18, (at) => {
          const flap = at.v > 0.5 ? 0.12 : 0;
          if (at.y === 8) return tone(dark, 0.12, at, 0);
          const strap = Math.min(at.u, 1 - at.u);
          if (Math.abs(strap - 0.07) < 0.018)
            return tone(ramp('#3a281c'), at.y === 6 ? 0.9 : 0.4, at, 0);
          return leather(hide, false, 0.48 + flap)(at);
        }),
      },
    );
    const blanket = cloth(roll, { folds: 6, depth: 0.5 });
    s.tube(
      [
        [-0.165, 1.255, back - 0.056],
        [0, 1.262, back - 0.06],
        [0.165, 1.255, back - 0.056],
      ],
      () => [0.05, 0.05],
      {
        hang: 'back',
        patch: patch(20, 26, (at) =>
          at.y === 7 || at.y === 18 ? tone(ramp('#3a281c'), 0.5, at, 0) : blanket(at),
        ),
        rows: 6,
        around: 9,
        side: [0, 1, 0],
      },
    );
    s.tube(
      [
        [0.128, 1.12, back - 0.07],
        [0.15, 1.02, back - 0.08],
        [0.13, 0.96, back - 0.07],
      ],
      (v) => [0.026 + Math.sin(v * 3) * 0.014, 0.022],
      { hang: 'back', patch: patch(8, 8, leather('#8a5a34')), rows: 5, around: 7 },
    );
    straps(s, m, bulk, '#4a3020');
  },
};

/** Two straps over the shoulders. */
function straps(s: Sculpt, m: Measures, bulk: number, colour: string): void {
  for (const x of [-1, 1]) {
    const path: Point[] = [
      onBody(m, 1.02, x * 1.05, bulk + 0.002),
      onBody(m, 1.14, x * 0.72, bulk + 0.004),
      onBody(m, 1.24, x * 0.72, bulk + 0.006),
      [x * 0.108, 1.322 + bulk * 0.6, 0.01],
      onBody(m, 1.24, Math.PI - x * 0.72, bulk + 0.006),
      onBody(m, 1.12, Math.PI - x * 0.72, bulk),
    ];
    strip(s, path, 0.017, leather(colour, false, 0.5), { thick: 0.006, rows: 12 });
  }
}

/** A broad shoulder bag, worn across the body, with books sticking out of it. */
const satchel: Piece = {
  colours: ['#6e4526', '#8c3b46', '#3f6a5a'],
  make: ({ sculpt: s, body: m, bulk }, colours) => {
    const hide = pick(colours, 0);
    const main = ramp(hide);
    const angle = 1.95;
    const hip = torsoAt(m, 0.86, bulk + 0.045);
    const space = moved(
      Math.sin(angle) * hip.x,
      0.8,
      Math.cos(angle) * (hip.back ?? hip.z),
    ).multiply(turned(0, angle, 0));
    // It rests against the skirts on the left hip, so it swings with them.
    const resting: Hang = () => [
      ['hips', 0.55],
      ['skirtA2', 0.45],
    ];
    s.within(space, () => {
      s.loft(
        [
          { y: -0.1, x: 0.05, z: 0.012, square: 3.5 },
          { y: -0.095, x: 0.098, z: 0.034, square: 3.5 },
          { y: 0.0, x: 0.104, z: 0.042, square: 3.5 },
          { y: 0.075, x: 0.098, z: 0.036, square: 3.5 },
          { y: 0.082, x: 0.08, z: 0.02, square: 3.5 },
          { y: 0.07, x: 0, z: 0 },
        ],
        {
          around: 14,
          hang: resting,
          patch: patch(36, 14, (at) => {
            const front = Math.abs(at.u - 0.5) * 2;
            const flap = 0.34 + front * front * 0.5;
            if (Math.abs(at.v - flap) < 0.045) return tone(main, 0.08, at, 0);
            if (front < 0.06 && at.v < flap + 0.2 && at.v > flap - 0.12) {
              return tone(ramp('#d0a044'), at.v > flap ? 0.85 : 0.5, at, 0);
            }
            return leather(hide, false, at.v > flap ? 0.6 : 0.44)(at);
          }),
        },
      );
      // Two books and a rolled paper.
      const paper = ramp('#e6d8b4');
      [pick(colours, 1), pick(colours, 2)].forEach((cover, i) => {
        s.within(
          moved(-0.03 + i * 0.05, 0.1 + i * 0.012, -0.002).multiply(
            turned(0.05, 0, 0.16 - i * 0.26),
          ),
          () => {
            s.block([0, 0, 0], [0.036, 0.05, 0.015 + i * 0.003], {
              hang: resting,
              patch: patch(16, 12, (at) => {
                const spine = at.x % 4 === 0 || at.y < 2;
                return at.y > 8
                  ? tone(paper, at.x % 2 ? 0.5 : 0.75, at, 0)
                  : tone(ramp(cover), spine ? 0.35 : 0.6, at, 0);
              }),
            });
          },
        );
      });
      s.tube(
        [
          [0.07, 0.03, 0.004],
          [0.088, 0.17, 0.004],
        ],
        () => [0.014, 0.014],
        {
          hang: resting,
          patch: patch(6, 10, (at) => tone(paper, at.y === 5 ? 0.2 : 0.72, at, 0.2)),
          rows: 1,
          around: 7,
        },
      );
    });
    strip(
      s,
      [
        onBody(m, 0.95, 1.75, bulk + 0.024),
        onBody(m, 1.05, 0.95, bulk + 0.006),
        onBody(m, 1.15, 0.1, bulk + 0.006),
        onBody(m, 1.24, -0.75, bulk + 0.006),
        [-0.118, 1.302 + bulk * 0.6, -0.005],
        onBody(m, 1.2, Math.PI + 0.7, bulk + 0.006),
        onBody(m, 1.08, Math.PI - 0.2, bulk + 0.006),
        onBody(m, 0.95, 2.1, bulk + 0.024),
      ],
      0.017,
      leather(hide, false, 0.56),
      { thick: 0.006, rows: 20 },
    );
  },
};

/** A quiver of arrows slung across the back. */
const quiver: Piece = {
  colours: ['#6e4526', '#a8472f'],
  make: ({ sculpt: s, body: m, bulk }, colours) => {
    const [hide, feather] = [pick(colours, 0), pick(colours, 1)];
    const back = -((torsoAt(m, 1.12).back ?? 0.1) + bulk);
    const gold = ramp('#d0a044');
    s.within(moved(-0.02, 1.13, back - 0.045).multiply(turned(0.08, 0, 0.42)), () => {
      s.loft(
        [
          { y: -0.25, x: 0, z: 0 },
          { y: -0.248, x: 0.038, z: 0.03 },
          { y: 0.0, x: 0.047, z: 0.037 },
          { y: 0.17, x: 0.055, z: 0.043 },
          { y: 0.172, x: 0.048, z: 0.037 },
          { y: 0.12, x: 0, z: 0 },
        ],
        {
          around: 10,
          hang: 'back',
          patch: patch(20, 26, (at) =>
            at.y === 22 || at.y === 21 || at.y === 3
              ? tone(gold, 0.66, at, 0)
              : leather(hide, false, 0.52)(at),
          ),
        },
      );
      const shaft = patch(2, 12, wood('#c9a868'));
      const vane = patch(6, 7, (at) =>
        at.x === 2 || at.x === 3
          ? tone(ramp('#c9a868'), 0.6, at, 0)
          : at.y === 0 && (at.x === 0 || at.x === 5)
            ? null
            : tone(ramp(at.x < 2 ? feather : '#eee2c4'), 0.5 + (at.y % 2) * 0.2, at, 0),
      );
      const spots = [
        [-0.026, 0.01, 0],
        [0, -0.014, 0.02],
        [0.026, 0.008, 0.008],
        [-0.008, 0.02, 0.03],
        [0.014, 0.016, -0.014],
      ] as const;
      spots.forEach(([x, z, up], i) => {
        const end = 0.31 + up;
        s.tube(
          [
            [x, 0.1, z],
            [x * 1.25, end, z * 1.2],
          ],
          () => [0.004, 0.004],
          { hang: 'back', patch: shaft, rows: 1, around: 4, capped: false },
        );
        for (const turn of [0, Math.PI / 2]) {
          const [dx, dz] = [Math.cos(turn + i) * 0.019, Math.sin(turn + i) * 0.019];
          s.surface(
            1,
            1,
            (u, v) => [
              x * 1.22 + dx * (u - 0.5) * 2,
              end - 0.078 + v * 0.076,
              z * 1.18 + dz * (u - 0.5) * 2,
            ],
            { hang: 'back', patch: vane },
          );
        }
      });
    });
    strip(
      s,
      [
        onBody(m, 1.0, 1.3, bulk + 0.004),
        onBody(m, 1.08, 0.55, bulk + 0.006),
        onBody(m, 1.17, -0.15, bulk + 0.006),
        onBody(m, 1.25, -0.8, bulk + 0.006),
        [-0.12, 1.322 + bulk * 0.6, -0.01],
        onBody(m, 1.24, Math.PI + 0.7, bulk + 0.004),
      ],
      0.018,
      leather(hide, false, 0.56),
      { thick: 0.006, rows: 14 },
    );
  },
};

/** Everything for the back, by id. */
export const BACKS: Readonly<Record<string, Piece>> = {
  cloak,
  capelet,
  furCloak,
  pack,
  satchel,
  quiver,
};
