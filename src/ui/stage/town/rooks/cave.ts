/**
 * The cave of the Rooks: what frames its mouth, the lamps they burn fat in,
 * where they sleep, and what was there long before them. Rock is cut off two
 * metres above the floor while somebody is inside, so nothing here is higher.
 *
 * Things stand in the middle of the current frame and face +z.
 *
 * Depends on: craft.ts, camp.ts (types), and the building kit (mason, site).
 */
import type { Coat, P3 } from '../mason';
import type { Maker } from './camp';
import {
  bone,
  feather,
  flames,
  foot,
  HIDES,
  lashing,
  nest,
  POLE,
  pole,
  sheet,
  skull,
} from './craft';

const STONE: Coat = { skin: 'ashlar', tint: '#8f9290' };
const DARK: Coat = { skin: 'plain', tint: '#2c2d2e' };

/** Trunks that hold up the lip of rock over the way in, with a hide tied aside. */
const mouthProps: Maker = (site) => {
  const m = site.mason;
  const [half, high] = [1.75, 2.75];
  for (const s of [-1, 1]) {
    const x = s * half;
    pole(site, [x, foot(site, x, 0, 0.3), 0], [x * 0.94, high, 0], 0.24);
    pole(site, [x * 1.12, foot(site, x, 0.5, 0.3), 0.6], [x * 0.95, high * 0.8, 0.02], 0.15);
    lashing(m, [x * 0.94, high - 0.1, 0], 0.32);
    for (let i = 0; i < 3; i++) feather(m, [x * 0.94, high - 0.25, 0.14], -0.55, (i - 1) * 0.14, 0);
  }
  pole(site, [-half - 0.5, high, 0], [half + 0.55, high + 0.08, 0], 0.26);
  skull(m, 0, high + 0.14, 0.1, 2.3);
  // Blocks that came down long ago lean on each other over the trunks and beside them.
  for (const [x, y, z, size, turn] of [
    [-2.7, -0.4, 0.3, 1.25, 0.3],
    [-3.1, 1.1, -0.2, 1.1, 1.4],
    [-2.5, 2.1, -0.3, 0.95, 2.2],
    [-1.5, 2.9, -0.35, 0.9, 0.7],
    [-0.4, 3.15, -0.45, 0.95, 1.9],
    [0.75, 3.05, -0.4, 0.9, 2.8],
    [1.8, 2.75, -0.35, 1, 0.2],
    [2.7, 1.9, -0.25, 1.05, 1.1],
    [3.1, 0.8, -0.1, 1.15, 2.5],
    [2.8, -0.4, 0.4, 1.2, 1.7],
    [-1.9, 3.9, -0.8, 1.05, 1.2],
    [0.2, 4.2, -0.9, 1.2, 0.4],
    [2, 3.8, -0.8, 1.05, 2],
  ] as const) {
    m.at(x, y, z, turn, () =>
      m.lathe(
        [
          [size * 0.7, 0],
          [size, size * 0.4],
          [size * 0.85, size * 0.95],
          [size * 0.4, size * 1.25],
          [0.001, size * 1.28],
        ],
        6,
        { skin: 'boulders', tint: site.pick(['#a09c92', '#8e8b84', '#aba698']), low: 0.7 },
        { squash: 0.78, sharp: true },
      ),
    );
  }
  sheet(
    site,
    [
      [half * 0.62, 0.35, 0.12],
      [half * 0.98, 0.1, 0.14],
      [half * 0.96, high - 0.1, 0.12],
      [half * 0.2, high - 0.08, 0.12],
    ],
    HIDES,
    { across: 3, up: 4, sag: 0, ragged: 0.12 },
  );
};

/** A bowl of burning fat on a stump or a stone. */
const fatLamp: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0.08);
  if (site.chance(0.5)) {
    m.lathe(
      [
        [0.2, y],
        [0.17, 0.62],
        [0.001, 0.63],
      ],
      8,
      (ring) => (ring ? { skin: 'logEnd' } : { skin: 'bark', tint: '#8a745c', upright: true }),
    );
  } else {
    m.at(0, y, 0, 0.4, () =>
      m.box(0, 0, 0, 0.46, 0.4 - y, 0.4, { skin: 'boulders', tint: '#8f8a82' }),
    );
    m.at(0.02, 0.38, 0, 1.1, () =>
      m.box(0, 0, 0, 0.36, 0.24, 0.34, { skin: 'boulders', tint: '#9a958c' }),
    );
  }
  m.lathe(
    [
      [0.09, 0.61],
      [0.19, 0.7],
      [0.16, 0.7],
      [0.001, 0.66],
    ],
    9,
    { skin: 'plain', tint: '#7a5a42' },
  );
  flames(site, 0.67, 0.36, 2);
  site.lamp(0, 1.15, 0);
};

/** Where a good part of the band sleeps, in one heap of furs and straw. */
const sleepers: Maker = (site) => {
  for (const [x, z, size] of [
    [-1.5, -0.7, 1.1],
    [-0.4, -1.2, 1],
    [0.9, -0.9, 1.15],
    [1.7, 0.2, 0.95],
    [-1.7, 0.7, 0.9],
    [0.2, 0.1, 1.05],
  ] as const) {
    nest(site, x, z, size);
  }
  const m = site.mason;
  // Somebody small has a doll of straw, and keeps it.
  m.at(1.72, site.ground(1.72, 0.3) + 0.25, 0.3, 0.7, () => {
    m.box(0, 0, 0, 0.1, 0.2, 0.07, { skin: 'thatch', tint: '#e6cf8f' });
    m.beam([-0.11, 0.14, 0], [0.11, 0.14, 0], 0.04, { skin: 'thatch', tint: '#e6cf8f' });
    m.box(0, 0.19, 0, 0.09, 0.09, 0.08, { skin: 'thatch', tint: '#f0dca4' });
  });
  bone(site, -0.9, 0.9, 0.3, 1.2);
  bone(site, 1, 1.1, 0.24, 2.6);
};

/** Strokes scratched low on a rock: the days they have been here, five by five. */
const tallyStone: Maker = (site) => {
  const m = site.mason;
  m.placed(0, foot(site, 0, 0, 0.1), -0.05, [1, 0, 0], [0, 0.98, -0.2], () => {
    m.polygon(
      [
        [-0.85, 0, 0],
        [0.8, 0, 0],
        [0.9, 0.7, 0],
        [0.55, 1.25, 0],
        [-0.3, 1.38, 0],
        [-0.8, 0.95, 0],
      ],
      { skin: 'boulders', tint: '#a8a49a' },
    );
    for (let row = 0; row < 4; row++) {
      for (let five = 0; five < 4 - (row === 3 ? 2 : 0); five++) {
        const [x, y] = [-0.62 + five * 0.36, 0.95 - row * 0.22];
        for (let i = 0; i < 4; i++) {
          m.beam(
            [x + i * 0.055, y, 0.012],
            [x + i * 0.055 + 0.01, y + 0.14, 0.012],
            0.018,
            DARK,
            0.012,
          );
        }
        m.beam([x - 0.03, y + 0.03, 0.014], [x + 0.2, y + 0.11, 0.014], 0.018, DARK, 0.012);
      }
    }
  });
};

/** Dark water that stands in the floor of the last room, a hand deep. */
const stillPool: Maker = (site) => {
  const m = site.mason;
  const sides = 18;
  const edge = (i: number, out: number): P3 => {
    const turn = (i / sides) * Math.PI * 2;
    const reach = out * (1 + 0.1 * Math.sin(turn * 3 + 1) + 0.05 * Math.sin(turn * 5));
    return [Math.sin(turn) * reach, 0.3, Math.cos(turn) * reach];
  };
  m.polygon(
    Array.from({ length: sides }, (_, i) => edge(i, 3.2)),
    { skin: 'water', tint: '#6f8f96' },
  );
};

/**
 * A doorway cut into the living rock by somebody with great patience. Behind it
 * is only rock. Its step is worn hollow by feet. Nobody says anything about it.
 */
const blankDoor: Maker = (site) => {
  const m = site.mason;
  const [half, high] = [0.72, 1.5];
  const low = foot(site, 0, 0, 0.1);
  // A smoothed face of rock, and the frame in three steps, each deeper than the last.
  m.box(0, low, -0.35, 2.7, 1.93 - low, 0.5, { skin: 'ashlar', tint: '#7f8280', low: 0.7 });
  for (const [step, tint] of [
    [0, '#9a9d9a'],
    [1, '#888b89'],
    [2, '#74787a'],
  ] as const) {
    const [w, h] = [half + 0.3 - step * 0.15, high + 0.24 - step * 0.12];
    const z = 0.02 - step * 0.05;
    for (const s of [-1, 1]) m.box(s * w, low, z, 0.15, h - low, 0.14, { ...STONE, tint });
    m.box(0, h, z, w * 2 + 0.15, 0.12, 0.14, { ...STONE, tint });
  }
  m.quad(
    [-half + 0.05, 0, -0.085],
    [half - 0.05, 0, -0.085],
    [half - 0.05, high - 0.02, -0.085],
    [-half + 0.05, high - 0.02, -0.085],
    {
      skin: 'plain',
      tint: '#4c5153',
      low: 0.8,
    },
  );
  // The step: high at its ends, and hollow in the middle.
  for (let i = 0; i < 9; i++) {
    const x = -0.88 + i * 0.22;
    const worn = 0.13 * (1 - (x / 0.95) ** 2);
    m.box(x, low, 0.32, 0.222, 0.25 - worn - low, 0.5, { ...STONE, tint: '#a5a8a4' }, 'noBottom');
  }
  // Hands along the lintel, all of the same small size, all left ones.
  for (let i = 0; i < 7; i++) {
    const x = -0.72 + i * 0.24;
    m.box(x, 1.77, -0.095, 0.075, 0.06, 0.012, DARK);
    for (let f = 0; f < 4; f++)
      m.box(x - 0.03 + f * 0.02, 1.825, -0.095, 0.012, 0.045, 0.012, DARK);
    m.box(x + 0.048, 1.785, -0.095, 0.03, 0.013, 0.012, DARK);
  }
};

/** Crow feathers laid out in rows on the floor, very straight, by goblins, who are never tidy. */
const featherRows: Maker = (site) => {
  const m = site.mason;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7; i++) {
      const [x, z] = [-0.78 + i * 0.26, row * 0.42 - 0.4];
      const y = site.ground(x, z) + 0.035;
      m.placed(x, y, z + 0.16, [1, 0, 0], [0, 0, -1], () => feather(m, [0, 0, 0], 0.33, 0.02, 0));
    }
  }
  // Something small in front of them: a cup, a crust, a good knife.
  m.at(0.05, site.ground(0, 0.75), 0.78, 0, () => {
    m.lathe(
      [
        [0.05, 0],
        [0.08, 0.1],
        [0.065, 0.1],
        [0.001, 0.03],
      ],
      8,
      { skin: 'gold', tint: '#a9a39a' },
    );
  });
  m.beam(
    [0.35, site.ground(0.35, 0.8) + 0.03, 0.72],
    [0.62, site.ground(0.6, 0.8) + 0.03, 0.86],
    0.02,
    { skin: 'iron', tint: '#c8ccd0' },
    0.05,
  );
  m.box(-0.34, site.ground(-0.34, 0.8), 0.8, 0.17, 0.08, 0.12, { skin: 'plain', tint: '#b08a55' });
};

/** A few rough steps of planks and poles against the wall, to keep loot off the wet floor. */
const caveShelf: Maker = (site) => {
  const m = site.mason;
  for (const x of [-1.2, 1.2]) {
    pole(site, [x, foot(site, x, 0), 0.25], [x, 1.35, 0.2], 0.1);
    pole(site, [x, foot(site, x, 0), -0.25], [x, 1.4, -0.2], 0.1);
  }
  for (const y of [0.5, 1.1]) m.box(0, y, 0, 2.7, 0.06, 0.62, { skin: 'planks', tint: '#8f7657' });
  for (const [x, y, tint] of [
    [-0.9, 0.56, '#8c4f3a'],
    [-0.3, 0.56, '#6b7a82'],
    [0.5, 0.56, '#a88a58'],
    [-0.6, 1.16, '#7c8a5a'],
    [0.2, 1.16, '#b99a5c'],
    [0.85, 1.16, '#6f4f62'],
  ] as const) {
    m.at(x, y, 0, x, () =>
      m.lathe(
        [
          [0.13, 0],
          [0.17, 0.13],
          [0.1, 0.27],
          [0.12, 0.31],
          [0.001, 0.29],
        ],
        8,
        { skin: 'plain', tint },
      ),
    );
  }
  m.beam([1.05, 0.62, 0.1], [0.75, 0.72, -0.1], 0.1, { ...POLE, tint: '#7a6a58' });
};

/** What is in the cave, by kind. */
export const CAVE = {
  'mouth-props': mouthProps,
  'fat-lamp': fatLamp,
  sleepers,
  'tally-stone': tallyStone,
  'still-pool': stillPool,
  'blank-door': blankDoor,
  'feather-rows': featherRows,
  'cave-shelf': caveShelf,
} satisfies Record<string, Maker>;
