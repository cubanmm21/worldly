/**
 * What makes the elder's great room the heart of the village: a garland of ten
 * harvests along the wall, woven hangings, the harvest crown over the hearth,
 * boards with the names of all who were born here and how tall they grew, long
 * tables, prizes of old fairs, candle stands, a chest, and rushes on the floor.
 *
 * What hangs on the back wall is made of faces that only look into the room.
 * Seen from behind, once that wall is cut away, they are not there, and nothing
 * floats before the room. What stands along the walls between rooms stays below
 * the height at which those are cut (`PARTITION_CUT`).
 *
 * Each kind is one entry in `GREAT_ROOM`, which fixtures.ts adds to its table.
 * They stand at the middle of the current frame, facing +z, on the floor at y = 0.
 *
 * Depends on: the building kit (mason, clutter, site), indoors.ts (candles).
 */
import type { FixtureKind } from '../../../core/townPlan';
import { bench, crate, jar } from './clutter';
import { candle } from './indoors';
import { darker, type Coat, type Mason, type P3 } from './mason';
import { IRON } from './parts';
import type { Site } from './site';

type Maker = (site: Site) => void;

const OAK: Coat = { skin: 'timber', tint: '#8f6c4c' };
const OLD_OAK: Coat = { skin: 'timber', tint: '#6f5138' };
const BOARDS: Coat = { skin: 'planks', tint: '#a07e5a' };
const STRAW = '#d9b45c';
const plain = (tint: string): Coat => ({ skin: 'plain', tint });

/** Half the length of the garland, and how far apart its nails are, in metres. */
const GARLAND = { half: 4.75, step: 1.9, high: 2.52, sags: 0.42 } as const;
/** How many rushes lie on the floor, and half of the ground they cover, in metres. */
const RUSHES = { many: 900, wide: 4.6, deep: 5.2 } as const;

/** A flat shape that is only seen from the front, with its lower left corner at x, y. */
const flat = (
  m: Mason,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  coat: Coat,
): void => {
  m.quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], coat);
};

/** A few ears of corn hanging from a spot, spread like a fan, seen from the front. */
function ears(m: Mason, x: number, y: number, z: number, long: number, tint: string): void {
  for (const lean of [-0.42, -0.2, 0, 0.2, 0.42]) {
    const [tx, ty] = [x + Math.sin(lean) * long, y - Math.cos(lean) * long];
    const [sx, sy] = [Math.cos(lean), Math.sin(lean)];
    const blade = (from: number, to: number, wide: number, coat: Coat, out: number): void => {
      const at = (t: number, side: number): P3 => [
        x + (tx - x) * t + sx * side,
        y + (ty - y) * t + sy * side,
        z + out,
      ];
      m.quad(at(to, -wide), at(to, wide), at(from, wide), at(from, -wide), coat);
    };
    blade(0, 0.6, 0.007, plain(darker(tint, 0.8)), 0);
    blade(0.55, 1, 0.024, plain(lean === 0 ? tint : darker(tint, 0.92)), 0.004);
  }
}

/** The beam along the wall, and on it the garland: a rope of straw from nail to nail, with a sheaf, apples, and ribbons at each. */
const harvestGarland: Maker = (site) => {
  const { mason: m } = site;
  const { half, step, high, sags } = GARLAND;
  const rope = plain('#b8913f');
  // The beam the roof rests on, and the braces that carry it at every post.
  flat(m, -half - 0.1, high + 0.04, 0.09, half * 2 + 0.2, 0.13, OLD_OAK);
  for (const x of [-4.56, -1.52, 1.52, 4.56]) {
    for (const way of [-1, 1]) {
      const [ax, bx] = [x + way * 0.08, x + way * 0.62];
      const [left, right] = way < 0 ? [bx, ax] : [ax, bx];
      const [ly, ry] = way < 0 ? [high + 0.06, high - 0.55] : [high - 0.55, high + 0.06];
      m.quad(
        [left, ly - 0.09, 0.08],
        [right, ry - 0.09, 0.08],
        [right, ry + 0.09, 0.08],
        [left, ly + 0.09, 0.08],
        OAK,
      );
    }
  }
  const count = Math.round((half * 2) / step);
  const wide = (half * 2) / count;
  for (let i = 0; i < count; i++) {
    const from = -half + i * wide;
    const at = (t: number): readonly [number, number] => [
      from + t * wide,
      high - sags * 4 * t * (1 - t),
    ];
    for (let k = 0; k < 10; k++) {
      const [[ax, ay], [bx, by]] = [at(k / 10), at((k + 1) / 10)];
      m.quad(
        [ax, ay - 0.035, 0.1],
        [bx, by - 0.035, 0.1],
        [bx, by + 0.03, 0.1],
        [ax, ay + 0.03, 0.1],
        rope,
      );
      m.detail(() => {
        // Leaves and berries stuck into it, each year's on top of the last.
        const tint = site.pick(['#7d8a45', '#96823c', '#8a5a34', '#a8452f', '#c98f3a']);
        const size = site.between(0.05, 0.1);
        flat(m, ax + site.between(0, 0.1), ay - size, 0.11, size, size * 1.3, plain(tint));
      });
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = -half + i * wide;
    if (Math.abs(x) > half - 0.1) continue;
    ears(m, x, high + 0.04, 0.12, 0.5, STRAW);
    flat(m, x - 0.05, high - 0.06, 0.135, 0.1, 0.09, plain('#a23c2c'));
    for (const [way, long] of [
      [-1, 0.3],
      [1, 0.36],
    ] as const) {
      m.quad(
        [x + way * 0.1 - 0.03, high - long, 0.13],
        [x + way * 0.1 + 0.03, high - long, 0.13],
        [x + 0.02, high - 0.02, 0.13],
        [x - 0.02, high - 0.02, 0.13],
        plain('#8f2f25'),
      );
    }
  }
};

/** A woven hanging: the village as its grandmothers saw it, with fields, a sun, and a row of houses. */
const hallHanging: Maker = (site) => {
  const { mason: m } = site;
  const [wide, high, low] = [0.94, 1.62, 0.72];
  const cloth = (tint: string): Coat => ({ skin: 'cloth', tint });
  const winter = site.chance(0.5);
  flat(m, -wide / 2, low, 0.06, wide, high, cloth(winter ? '#41546b' : '#7a3a2e'));
  flat(
    m,
    -wide / 2 + 0.07,
    low + 0.1,
    0.066,
    wide - 0.14,
    high - 0.2,
    cloth(winter ? '#c9c3b0' : '#d8bf86'),
  );
  const [left, base, inner] = [-wide / 2 + 0.07, low + 0.1, wide - 0.14];
  // Furrows below, houses in the middle, the sun above.
  for (let i = 0; i < 5; i++) {
    const tint = winter ? ['#8b97a0', '#dcd8cc'][i % 2] : ['#8a9a4a', '#c89a3c'][i % 2];
    flat(m, left, base + i * 0.09, 0.072, inner, 0.09, plain(tint ?? '#8a9a4a'));
  }
  for (const [x, w, tint] of [
    [0.06, 0.17, '#8f4a34'],
    [0.31, 0.2, '#6b4a34'],
    [0.58, 0.16, '#8f4a34'],
  ] as const) {
    flat(m, left + x, base + 0.45, 0.078, w, 0.16, plain('#e6d8b4'));
    m.quad(
      [left + x - 0.03, base + 0.6, 0.08],
      [left + x + w + 0.03, base + 0.6, 0.08],
      [left + x + w * 0.55, base + 0.76, 0.08],
      [left + x + w * 0.45, base + 0.76, 0.08],
      plain(tint),
    );
    flat(m, left + x + w * 0.38, base + 0.45, 0.082, w * 0.26, 0.09, plain('#4a3426'));
  }
  const [cx, cy] = [left + inner / 2, base + 1.08];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const at = (turn: number, far: number): P3 => [
      cx + Math.cos(turn) * far,
      cy + Math.sin(turn) * far,
      0.08,
    ];
    m.quad(at(a - 0.2, 0.1), at(a, 0.24), at(a, 0.24), at(a + 0.2, 0.1), plain('#c8862e'));
    m.quad([cx, cy, 0.084], at(a - 0.4, 0.11), at(a, 0.115), at(a + 0.4, 0.11), plain('#e0a83c'));
  }
  // The rod it hangs from, and a fringe.
  flat(m, -wide / 2 - 0.09, low + high - 0.01, 0.09, wide + 0.18, 0.05, OLD_OAK);
  m.detail(() => {
    for (let i = 0; i < 14; i++)
      flat(m, -wide / 2 + 0.012 + i * (wide / 14), low - 0.08, 0.06, 0.035, 0.08, plain('#c7a55a'));
  });
};

/** The harvest crown on the breast of the chimney: a ring of ears, over a scythe and a flail. */
const harvestCrown: Maker = (site) => {
  const { mason: m } = site;
  const [y, z] = [2.17, 0.07];
  const stroke = (
    a: readonly [number, number],
    b: readonly [number, number],
    w: number,
    coat: Coat,
  ): void => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(-(b[1] - a[1]) / long) * w, ((b[0] - a[0]) / long) * w];
    m.quad(
      [a[0] - nx, a[1] - ny, z],
      [b[0] - nx, b[1] - ny, z],
      [b[0] + nx, b[1] + ny, z],
      [a[0] + nx, a[1] + ny, z],
      coat,
    );
  };
  stroke([-0.72, y - 0.38], [0.62, y + 0.36], 0.022, OLD_OAK);
  stroke([-0.62, y + 0.36], [0.72, y - 0.38], 0.022, OLD_OAK);
  // The blade of the scythe, worn thin.
  const blade: readonly (readonly [number, number])[] = [
    [0.62, 0.36],
    [0.4, 0.44],
    [0.12, 0.42],
    [-0.12, 0.33],
  ];
  blade.forEach((from, i) => {
    const to = blade[i + 1];
    if (to) stroke([from[0], y + from[1]], [to[0], y + to[1]], 0.034 - i * 0.009, plain('#9aa0a0'));
  });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const at = (turn: number, far: number, out: number): P3 => [
      Math.cos(turn) * far,
      y + Math.sin(turn) * far * 0.95,
      z + 0.01 + out,
    ];
    const tint = i % 2 ? STRAW : darker(STRAW, 0.84);
    m.quad(
      at(a, 0.2, 0),
      at(a + 0.12, 0.2, 0),
      at(a + 0.42, 0.36, 0.01),
      at(a + 0.26, 0.37, 0.01),
      plain(tint),
    );
    if (i % 3 === 0) {
      m.quad(
        at(a - 0.1, 0.24, 0.02),
        at(a, 0.2, 0.02),
        at(a + 0.1, 0.24, 0.02),
        at(a, 0.28, 0.02),
        plain('#a23c2c'),
      );
    }
  }
};

/**
 * Boards with a name for everyone born here, cut by each new elder in his own
 * hand, and beside them a post with the heights of children.
 */
const nameBoard: Maker = (site) => {
  const { mason: m } = site;
  const [wide, low, high] = [2.5, 0.28, 1.12];
  m.box(0, low, 0.03, wide, high, 0.06, BOARDS);
  m.box(0, low + high - 0.04, 0.05, wide + 0.1, 0.07, 0.12, OLD_OAK);
  m.box(0, low - 0.05, 0.05, wide + 0.1, 0.07, 0.12, OLD_OAK);
  const columns = 6;
  const cut = plain('#d9c096');
  m.detail(() => {
    for (let c = 0; c < columns; c++) {
      const left = -wide / 2 + 0.1 + c * ((wide - 0.2) / columns);
      // The last column has room left. It was meant to go on.
      const rows = c === columns - 1 ? 7 : 16;
      for (let r = 0; r < rows; r++) {
        const y = low + high - 0.12 - r * 0.062;
        const long = site.between(0.13, 0.31);
        flat(m, left, y, 0.0615, long * 0.42, 0.019, cut);
        flat(m, left + long * 0.48, y, 0.0615, long * 0.52, 0.019, cut);
      }
    }
  });
  // The post: notches at the heights of children, some with a mark of colour.
  m.box(wide / 2 + 0.32, 0, 0.06, 0.16, 1.46, 0.12, OLD_OAK);
  m.detail(() => {
    for (let i = 0; i < 13; i++) {
      const y = 0.72 + i * 0.052 + site.between(-0.012, 0.012);
      const long = i % 3 === 0 ? 0.12 : 0.07;
      flat(m, wide / 2 + 0.245, y, 0.1225, long, 0.012, plain('#d8c49a'));
      if (i % 4 === 1)
        flat(
          m,
          wide / 2 + 0.34,
          y - 0.01,
          0.1225,
          0.03,
          0.03,
          plain(site.pick(['#a23c2c', '#4f7a94', '#7a9a4a'])),
        );
    }
  });
};

/** A long table on trestles, with its bench on the side of the room. */
function trestle(m: Mason): void {
  m.box(0, 0.7, 0, 2.9, 0.07, 0.72, BOARDS);
  for (const x of [-1.05, 1.05]) {
    for (const way of [-1, 1]) m.beam([x, 0.7, 0], [x, 0, way * 0.3], 0.07, OAK);
    m.box(x, 0.2, 0, 0.05, 0.05, 0.42, OAK);
  }
  m.box(0, 0.22, 0, 2.1, 0.05, 0.05, OAK);
  bench(m, 0, 0, 0.66, 2.6, OAK);
}

/** A cup or a bowl of turned wood or clay. */
const cup = (m: Mason, x: number, y: number, z: number, size: number, tint: string): void => {
  m.at(x, y, z, 0, () =>
    m.lathe(
      [
        [0.04 * size, 0],
        [0.055 * size, 0.09 * size],
        [0.045 * size, 0.09 * size],
        [0.001, 0.03 * size],
      ],
      7,
      plain(tint),
    ),
  );
};

/** The table where the village eats together, with what was left of the last meal. */
const trestleTable: Maker = (site) => {
  const { mason: m } = site;
  trestle(m);
  jar(m, -0.2, 0.77, -0.12, 0.42, '#8a6a4a');
  for (let i = 0; i < 6; i++)
    cup(m, -1.15 + i * 0.46, 0.77, i % 2 ? 0.2 : -0.18, 1, i % 3 ? '#a88a60' : '#8f6a48');
  m.at(0.42, 0.77, 0.06, 0.3, () => {
    m.box(0, 0, 0, 0.42, 0.025, 0.24, OAK);
    m.lathe(
      [
        [0.09, 0.025],
        [0.12, 0.07],
        [0.001, 0.14],
      ],
      7,
      plain('#b9803e'),
      { squash: 1.3 },
    );
  });
  candle(site, -0.75, 0.77, 0.02, false);
  candle(site, 1.02, 0.77, -0.04, false);
};

/** The same table with the prizes of old harvest fairs: a great pumpkin, sheaves, cups, and ribbons. */
const harvestPrizes: Maker = (site) => {
  const { mason: m } = site;
  trestle(m);
  m.box(0, 0.772, 0, 0.5, 0.012, 0.86, { skin: 'cloth', tint: '#8f3a2c' });
  m.at(0, 0.78, 0, 0.3, () => {
    const ribs = 9;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      m.at(Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13, a, () =>
        m.lathe(
          [
            [0.05, 0],
            [0.125, 0.08],
            [0.13, 0.2],
            [0.06, 0.3],
            [0.001, 0.3],
          ],
          6,
          plain(i % 2 ? '#d07a2a' : '#c26a22'),
        ),
      );
    }
    m.beam([0, 0.26, 0], [0.04, 0.42, 0.02], 0.05, plain('#6f7a3c'));
  });
  for (const [x, tint] of [
    [-0.95, STRAW],
    [0.92, '#c99a45'],
  ] as const) {
    m.at(x, 0.77, 0, 0, () =>
      m.lathe(
        [
          [0.1, 0],
          [0.05, 0.22],
          [0.13, 0.5],
          [0.001, 0.58],
        ],
        8,
        { skin: 'thatch', tint },
        { sharp: true },
      ),
    );
    m.box(x, 0.96, 0, 0.13, 0.05, 0.13, plain('#a23c2c'));
  }
  cup(m, -0.45, 0.77, 0.12, 2.2, '#a8a294');
  cup(m, 0.47, 0.77, -0.05, 1.9, '#b08a3c');
  cup(m, 0.62, 0.77, 0.2, 1.4, '#a8a294');
};

/** An iron-bound chest with a rounded lid, and folded blankets on it. */
const chest: Maker = (site) => {
  const { mason: m } = site;
  m.box(0, 0, 0, 1.1, 0.46, 0.56, BOARDS);
  m.at(-0.55, 0.46, 0, -Math.PI / 2, () => {
    // The lid is half a barrel lying along x.
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const at = (k: number, along: number): P3 => {
        const a = (k / steps) * Math.PI;
        return [-Math.cos(a) * 0.28, Math.sin(a) * 0.17, -along];
      };
      m.quad(at(i + 1, 0), at(i, 0), at(i, 1.1), at(i + 1, 1.1), OAK);
    }
  });
  for (const x of [-0.545, 0.545]) m.box(x, 0.02, 0, 0.03, 0.52, 0.5, OLD_OAK);
  for (const x of [-0.34, 0.34]) m.box(x, 0, 0, 0.06, 0.475, 0.585, IRON);
  m.box(0, 0.3, 0.29, 0.13, 0.15, 0.03, IRON);
  m.box(-0.12, 0.62, 0, 0.56, 0.07, 0.4, { skin: 'cloth', tint: '#6d7c8c' });
  m.box(-0.1, 0.69, 0.01, 0.5, 0.06, 0.36, { skin: 'cloth', tint: '#b89a6a' });
};

/** A tall iron stand with three candles, all of them burning. */
const candleStand: Maker = (site) => {
  const { mason: m } = site;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    m.beam([0, 0.16, 0], [Math.sin(a) * 0.24, 0.01, Math.cos(a) * 0.24], 0.035, IRON);
  }
  m.box(0, 0.12, 0, 0.045, 1.12, 0.045, IRON);
  m.beam([-0.2, 1.22, 0], [0.2, 1.22, 0], 0.03, IRON);
  for (const [x, y] of [
    [-0.2, 1.22],
    [0, 1.28],
    [0.2, 1.22],
  ] as const)
    candle(site, x, y, 0, false);
  site.lamp(0, 1.65, 0);
};

/** Where the elder sits now: a crate, and by it the oilskin case with what he wrote down. */
const elderSeat: Maker = (site) => {
  const { mason: m } = site;
  crate(m, 0, 0, 0, 0.5);
  m.box(0, 0.5, 0, 0.42, 0.04, 0.4, { skin: 'cloth', tint: '#7c6a4a' });
  m.placed(-0.5, 0.02, -0.12, [0.97, 0.24, 0], [-0.24, 0.97, 0], () => {
    m.box(0, 0, 0, 0.12, 0.44, 0.58, { skin: 'cloth', tint: '#3f4238' });
    for (const z of [-0.18, 0.18]) m.box(0, -0.005, z, 0.13, 0.455, 0.035, plain('#7a5232'));
  });
};

/** Rushes strewn over the boards, thin where people walk and thick at the walls. */
const rushes: Maker = (site) => {
  const { mason: m } = site;
  const tints = ['#8f7640', '#7f6836', '#9a8450', '#6f6034'].map((tint) => plain(tint));
  m.detail(() => {
    for (let i = 0; i < RUSHES.many; i++) {
      // Trodden aside in the middle, where the table and the door are.
      const side = site.between(-1, 1);
      const x = Math.sign(side) * Math.abs(side) ** 0.42 * RUSHES.wide;
      const z = site.between(-1, 1) * RUSHES.deep;
      const long = site.between(0.07, 0.2);
      m.at(x, 0.012 + (i % 5) * 0.003, z, site.between(0, Math.PI), () =>
        m.quad(
          [-long, 0, 0.008],
          [long, 0, 0.008],
          [long, 0, -0.008],
          [-long, 0, -0.008],
          site.pick(tints),
        ),
      );
    }
  });
};

/** What furnishes the great room, by kind. */
export const GREAT_ROOM = {
  'harvest-garland': harvestGarland,
  'hall-hanging': hallHanging,
  'harvest-crown': harvestCrown,
  'name-board': nameBoard,
  'trestle-table': trestleTable,
  'harvest-prizes': harvestPrizes,
  chest,
  'candle-stand': candleStand,
  'elder-seat': elderSeat,
  rushes,
} satisfies Partial<Record<FixtureKind, Maker>>;
