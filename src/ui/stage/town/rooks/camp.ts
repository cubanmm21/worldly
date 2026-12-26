/**
 * The Rooks' camp, lived in for months: shelters, the big fire with its spit
 * and pot, washing, the goat pen, floors in trees, crow-feather stakes, bones,
 * and ash. A shelter is two things, so that it can burn: its frame, which
 * stands and is in the way always, and what covers the frame.
 *
 * Things stand in the middle of the current frame and face +z.
 *
 * Depends on: craft.ts and the building kit (mason, clutter, site).
 */
import { firewood, pot, sack } from '../clutter';
import type { Coat, P3 } from '../mason';
import type { Site } from '../site';
import {
  BOARD,
  BONE,
  bone,
  CANVAS,
  CORD,
  feather,
  flames,
  foot,
  HIDES,
  lashing,
  nest,
  patch,
  POLE,
  pole,
  RAGS,
  sheet,
  skull,
} from './craft';

/** What builds one thing. */
export type Maker = (site: Site) => void;

const CHARRED: Coat = { skin: 'bark', tint: '#3a3430' };
/** Half the width, half the depth, and the height at the front and at the back of a shelter. */
const SHELTER = { wide: 1.9, deep: 1.45, front: 1.75, back: 0.5 } as const;

/** The posts and rails of a shelter, or what a fire left of them. */
function frame(site: Site, coat: Coat, isWhole: boolean): void {
  const { wide, deep, front, back } = SHELTER;
  for (const s of [-1, 1]) {
    const tall = isWhole || s > 0 ? front : front * 0.6;
    const x = s * wide;
    pole(
      site,
      [x, foot(site, x, deep, 0.3), deep],
      [x * 0.96, tall + 0.2, deep - 0.06],
      0.11,
      coat,
    );
    pole(site, [x, foot(site, x, -deep, 0.3), -deep], [x, back + 0.18, -deep], 0.1, coat);
    if (!isWhole) continue;
    pole(site, [x * 0.98, front, deep + 0.18], [x, back, -deep - 0.25], 0.08, coat);
    lashing(site.mason, [x * 0.96, front, deep - 0.05]);
  }
  if (isWhole) {
    pole(site, [-wide - 0.25, front + 0.04, deep], [wide + 0.3, front, deep], 0.1, coat);
    pole(site, [-wide - 0.15, back + 0.05, -deep], [wide + 0.2, back, -deep], 0.09, coat);
  } else {
    pole(site, [wide, front, deep], [-wide * 0.4, foot(site, -0.8, 0.6, 0), 0.6], 0.09, coat);
    pole(site, [-wide, 0.14, -deep], [wide * 0.7, 0.1, -deep + 0.5], 0.09, coat);
  }
}

/** The poles of a shelter, with a bed and what somebody owns under them. */
const shelterFrame: Maker = (site) => {
  frame(site, POLE, true);
  nest(site, -0.75, -0.35);
  nest(site, 0.85, -0.45, 0.9);
  if (site.chance(0.5)) sack(site.mason, 1.5, foot(site, 1.5, 0.5), 0.5, 0.8);
  else pot(site.mason, 1.45, foot(site, 1.45, 0.6), 0.6, 0.8, undefined, '#7a5a48');
  bone(site, 0.2, 1.1, 0.3, site.between(0, 3));
};

/** Covers the frame of a shelter: a slope, a hanging lip in front, and a side against the wind. */
const cover =
  (tints: readonly string[], skin: Coat['skin']): Maker =>
  (site) => {
    const { wide, deep, front, back } = SHELTER;
    const w = wide + 0.22;
    const low = back - 0.34;
    const top: readonly [P3, P3] = [
      [w, front + 0.12, deep + 0.12],
      [-w, front + 0.14, deep + 0.12],
    ];
    sheet(site, [[-w, low, -deep - 0.4], [w, low, -deep - 0.4], ...top], tints, {
      skin,
      across: 6,
      up: 4,
      sag: 0.2,
    });
    const lip = site.between(0.32, 0.5);
    sheet(
      site,
      [[-w, front + 0.14 - lip, deep + 0.22], [w, front + 0.12 - lip, deep + 0.22], top[0], top[1]],
      tints,
      { skin, across: 6, up: 1, sag: 0, ragged: 0.14 },
    );
    for (const s of [-1, 1]) {
      const x = s * (wide + 0.07);
      const ends = s > 0 ? 0.2 : deep;
      const high = back + ((front - back) * (ends + deep)) / (deep * 2);
      sheet(
        site,
        [
          [x, foot(site, x, -deep), -deep],
          [x, foot(site, x, ends), ends],
          [x, high, ends],
          [x, back, -deep],
        ],
        tints,
        { skin, across: 3, up: 2, sag: 0, ragged: 0.08 },
      );
    }
    // Poles laid on top, so that the wind does not take it.
    for (const x of [-0.8, 0.7]) {
      pole(site, [x, back - 0.05, -deep - 0.25], [x + 0.15, front + 0.2, deep + 0.2], 0.06);
    }
    if (site.chance(0.6)) {
      skull(site.mason, 0.1, front + 0.18, deep + 0.2, 1.1);
      for (const s of [-1, 1])
        feather(site.mason, [s * 0.2, front + 0.2, deep + 0.15], 0.45, s * 0.12, 0);
    }
  };

/** What a fire leaves on the frame of a shelter: black rags, ash, and smoke. */
const shelterBurnt: Maker = (site) => {
  patch(site, 2.7, ['#3b3633', '#6d6154']);
  frame(site, CHARRED, false);
  const { wide, deep, front } = SHELTER;
  sheet(
    site,
    [
      [wide * 0.2, 0.5, 0.1],
      [wide + 0.1, 0.4, -0.2],
      [wide + 0.1, front, deep],
      [wide * 0.45, front * 0.86, deep],
    ],
    ['#2e2926', '#443a33'],
    { across: 3, up: 2, ragged: 0.3 },
  );
  site.smoke(0, 0.3, 0);
};

/** A low wall of stones round a big fire pit, with forked posts for the spit. It is there always. */
const firePit: Maker = (site) => {
  const m = site.mason;
  for (let i = 0; i < 13; i++) {
    const turn = (i / 13) * Math.PI * 2;
    const [x, z] = [Math.sin(turn) * 1.05, Math.cos(turn) * 1.05];
    m.at(x, foot(site, x, z, 0.1), z, turn, () =>
      m.box(0, 0, 0, site.between(0.38, 0.52), site.between(0.26, 0.42), 0.3, {
        skin: 'boulders',
        tint: '#8d857b',
        low: 0.55,
      }),
    );
  }
  m.lathe(
    [
      [0.95, 0.03],
      [0.5, 0.12],
      [0.001, 0.16],
    ],
    10,
    { skin: 'soil', tint: '#8c8883' },
  );
  for (const s of [-1, 1]) {
    const x = s * 1.35;
    pole(site, [x, foot(site, x, 0, 0.3), 0], [x, 1.2, 0], 0.11);
    for (const way of [-1, 1]) m.beam([x, 1.12, 0], [x, 1.4, way * 0.17], 0.06, POLE);
  }
  pole(site, [-1.75, 1.24, 0], [1.75, 1.24, 0], 0.07, { skin: 'timber', tint: '#6a5a4a' });
  // The pot hangs at one end of the spit.
  m.beam([-0.62, 1.22, 0], [-0.62, 0.95, 0], 0.03, { skin: 'iron', tint: '#55555a' });
  m.at(-0.62, 0.5, 0, 0, () =>
    m.lathe(
      [
        [0.16, 0],
        [0.33, 0.13],
        [0.34, 0.34],
        [0.27, 0.46],
        [0.23, 0.44],
        [0.001, 0.36],
      ],
      10,
      (ring) =>
        ring === 4 ? { skin: 'plain', tint: '#7a5c34' } : { skin: 'iron', tint: '#4c4a4c' },
    ),
  );
  firewood(site, 0.2, foot(site, 0, -2.2), -1.9, 1.7, 3);
  for (const [x, z, long] of [
    [1.5, 1.6, 1.5],
    [-1.7, 1.5, 1.3],
  ] as const) {
    const y = site.ground(x, z) + 0.15;
    m.beam([x - long / 2, y, z + 0.2], [x + long / 2, y, z - 0.2], 0.34, {
      skin: 'bark',
      tint: '#8d7a64',
    });
  }
  // Somebody's goat, as the bible has it, or what is left of it.
  m.at(0.45, 1.24, 0, 0, () =>
    m.placed(-0.42, 0, 0, [0, -1, 0], [1, 0, 0], () =>
      m.lathe(
        [
          [0.05, 0],
          [0.16, 0.14],
          [0.19, 0.4],
          [0.13, 0.68],
          [0.06, 0.84],
        ],
        7,
        { skin: 'plain', tint: '#8a4f2c' },
      ),
    ),
  );
};

/** The big fire burning high. */
const fireHigh: Maker = (site) => {
  for (const turn of [0.4, 1.5, 2.6]) {
    const [x, z] = [Math.sin(turn) * 0.75, Math.cos(turn) * 0.75];
    site.mason.beam([x, 0.12, z], [-x * 0.6, 0.42, -z * 0.6], 0.16, {
      skin: 'bark',
      tint: '#5d5048',
    });
  }
  site.mason.at(0.35, 0, 0, 0, () => flames(site, 0.14, 1.45, 6));
  site.lamp(0, 1.9, 0);
  site.lamp(0.6, 1.7, 0.6);
  site.smoke(0, 1.5, 0);
};

/** The same with nobody left to feed it. */
const fireLow: Maker = (site) => {
  site.mason.lathe(
    [
      [0.7, 0.1],
      [0.35, 0.19],
      [0.001, 0.22],
    ],
    9,
    { skin: 'fire', lit: 1, tint: '#7a3a26' },
  );
  site.mason.at(0.2, 0, 0.1, 0, () => flames(site, 0.15, 0.4, 2));
  site.lamp(0, 0.7, 0);
  site.smoke(0, 0.7, 0);
};

/** Washing on a line between two poles. None of it was theirs. */
const washing: Maker = (site) => {
  const m = site.mason;
  const half = 2.5;
  const line = (x: number): number => 1.82 - 0.22 * (1 - (x / half) ** 2);
  for (const s of [-1, 1]) {
    pole(site, [s * half, foot(site, s * half, 0, 0.3), 0], [s * (half - 0.1), 2, 0], 0.09);
  }
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const [x0, x1] = [-half + (i * half * 2) / steps, -half + ((i + 1) * half * 2) / steps];
    m.beam([x0, line(x0), 0], [x1, line(x1), 0], 0.025, CORD, 0.025, 'sides');
  }
  m.thin(() => {
    let x = -2.1;
    while (x < 1.8) {
      const wide = site.between(0.45, 0.8);
      const long = site.between(0.55, 1);
      const cloth: Coat = { skin: 'cloth', tint: site.pick(RAGS), sway: 0.05 };
      const [y0, y1] = [line(x), line(x + wide)];
      const drop = (y: number): number => y - long;
      m.quad(
        [x + 0.03, drop(y0), 0.05],
        [x + wide - 0.03, drop(y1), 0.05],
        [x + wide, y1, 0],
        [x, y0, 0],
        cloth,
      );
      // Every other piece is a shirt, with its arms hanging.
      if (site.chance(0.5)) {
        for (const [at, y] of [
          [x - 0.02, y0],
          [x + wide - 0.12, y1],
        ] as const) {
          m.quad(
            [at, y - 0.62, 0.09],
            [at + 0.15, y - 0.62, 0.09],
            [at + 0.14, y, 0.02],
            [at, y, 0.02],
            cloth,
          );
        }
      }
      x += wide + site.between(0.12, 0.4);
    }
  });
};

/** One goat. `pose` 0 stands, 1 has its head down in the grass, 2 lies. */
function goat(site: Site, pose: 0 | 1 | 2, tint: string): void {
  const m = site.mason;
  const coat: Coat = { skin: 'felt', tint };
  const dark: Coat = { skin: 'felt', tint: '#4a3f36' };
  const back = pose === 2 ? 0.34 : 0.66;
  // The body lies along z, its head in front.
  m.placed(0, back, -0.42, [1, 0, 0], [0, 0, 1], () =>
    m.lathe(
      [
        [0.05, -0.02],
        [0.17, 0.05],
        [0.2, 0.25],
        [0.19, 0.55],
        [0.15, 0.78],
        [0.06, 0.86],
      ],
      9,
      coat,
      { squash: 1.12 },
    ),
  );
  if (pose === 2) {
    for (const x of [-0.17, 0.17]) m.box(x, 0, 0.22, 0.08, 0.1, 0.34, coat);
  } else {
    for (const x of [-0.11, 0.11]) {
      for (const z of [-0.3, 0.3]) {
        m.beam([x, back, z], [x * 1.05, 0.28, z - 0.02], 0.1, coat);
        m.beam([x * 1.05, 0.3, z - 0.02], [x * 1.05, 0, z + 0.02], 0.055, dark);
      }
    }
  }
  const neck: P3 = [0, back + 0.05, 0.36];
  const head: P3 = pose === 1 ? [0, 0.2, 0.72] : [0.02, back + 0.34, 0.58];
  m.beam(neck, head, 0.16, coat, 0.13);
  m.at(head[0], head[1], head[2], site.between(-0.5, 0.5), () => {
    const nod = pose === 1 ? -0.16 : -0.06;
    m.beam([0, 0.03, -0.05], [0, nod, 0.24], 0.13, coat, 0.11);
    m.box(0, nod - 0.05, 0.24, 0.085, 0.09, 0.05, dark);
    m.beam([0, nod, 0.18], [0, nod - 0.15, 0.17], 0.035, dark);
    for (const s of [-1, 1]) {
      m.beam([s * 0.05, 0.05, 0.02], [s * 0.17, 0.02, -0.02], 0.045, coat, 0.07);
      m.beam([s * 0.035, 0.08, 0], [s * 0.06, 0.24, -0.1], 0.035, {
        skin: 'plain',
        tint: '#6b5f50',
      });
      m.box(s * 0.058, 0.01, 0.07, 0.012, 0.03, 0.03, { skin: 'plain', tint: '#1d1916' });
    }
  });
  m.beam([0, back + 0.1, -0.44], [0, back + 0.2, -0.54], 0.05, coat);
}

/** Three goats of Kingstead, each doing something else. */
const goats: Maker = (site) => {
  for (const [x, z, turn, pose, tint] of [
    [-1.1, 0.4, 0.7, 0, '#cfc6b4'],
    [0.9, -0.7, 2.6, 1, '#8d7a66'],
    [0.7, 1, -1.9, 2, '#e0d9c8'],
  ] as const) {
    site.mason.at(x, site.ground(x, z), z, turn, () => goat(site, pose, tint));
  }
};

/** A pen of stolen rope round crooked posts, with a gap closed by a hurdle, and what goats leave. */
const pen: Maker = (site) => {
  const m = site.mason;
  const posts: P3[] = Array.from({ length: 9 }, (_, i) => {
    const turn = (i / 9) * Math.PI * 2 + 0.2;
    const [x, z] = [Math.sin(turn) * 2.7, Math.cos(turn) * 2.3];
    return [x, site.ground(x, z), z];
  });
  posts.forEach(([x, y, z], i) => {
    const lean = site.between(-0.1, 0.1);
    pole(site, [x, y - 0.3, z], [x + lean, y + 1.12, z], 0.1);
    const next = posts[(i + 1) % posts.length];
    if (!next) return;
    for (const high of [0.45, 0.88]) {
      const mid: P3 = [(x + next[0]) / 2, (y + next[1]) / 2 + high - 0.1, (z + next[2]) / 2];
      m.beam([x, y + high, z], mid, 0.035, CORD, 0.035, 'sides');
      m.beam(mid, [next[0], next[1] + high, next[2]], 0.035, CORD, 0.035, 'sides');
    }
    if (i % 3 === 0) feather(m, [x, y + 1.05, z], 0.4, 0.1, i);
  });
  m.box(-1.6, foot(site, -1.6, -0.9), -0.9, 0.9, 0.3, 0.42, { ...BOARD, low: 0.7 }, 'noBottom');
  m.box(-1.6, foot(site, -1.6, -0.9) + 0.24, -0.9, 0.78, 0.02, 0.3, { skin: 'water' });
  patch(site, 2.2, ['#6b5a45', '#7d6c52']);
};

/** A floor nailed up in a tree, whose trunk stands in the middle, with a ladder to it. */
const treeFloor: Maker = (site) => {
  const m = site.mason;
  const [high, half] = [3.3, 1.5];
  for (let i = 0; i < 9; i++) {
    const x = -half + 0.17 + i * 0.333;
    // Boards of any length, with room for the trunk between them.
    const [z0, z1] = [-half + site.between(-0.25, 0.15), half + site.between(-0.2, 0.3)];
    const parts: readonly (readonly [number, number])[] =
      Math.abs(x) < 0.42
        ? [
            [z0, -0.42],
            [0.42, z1],
          ]
        : [[z0, z1]];
    for (const [a, b] of parts) {
      m.box(x, high + site.between(0, 0.03), (a + b) / 2, 0.31, 0.06, b - a, BOARD);
    }
  }
  for (const s of [-1, 1]) {
    pole(site, [-half - 0.2, high - 0.08, s * 0.7], [half + 0.2, high - 0.08, s * 0.7], 0.13);
    for (const x of [-1, 1])
      pole(site, [x * 0.3, high - 1.35, s * 0.3], [x * 1.25, high - 0.1, s * 0.75], 0.1);
  }
  // A rail on three sides, with a hide on it against arrows and wind.
  const post = (x: number, z: number): void => pole(site, [x, high, z], [x, high + 0.85, z], 0.07);
  for (const x of [-half, 0, half]) post(x, -half);
  for (const x of [-half, half]) post(x, half);
  pole(site, [-half, high + 0.8, -half], [half, high + 0.8, -half], 0.06);
  for (const x of [-half, half]) pole(site, [x, high + 0.8, -half], [x, high + 0.8, half], 0.06);
  sheet(
    site,
    [
      [-half, high + 0.02, half],
      [-half, high + 0.02, -half],
      [-half, high + 0.84, -half],
      [-half, high + 0.84, half],
    ],
    HIDES,
    { across: 3, up: 1, sag: 0, ragged: 0.12 },
  );
  // The ladder leans in front.
  const [lx, lz] = [0.65, half + 0.9];
  const ground = foot(site, lx, lz, 0.1);
  for (const x of [lx - 0.24, lx + 0.24]) {
    pole(site, [x, ground, lz], [x, high + 0.55, half - 0.05], 0.07);
  }
  for (let i = 1; i < 10; i++) {
    const t = i / 10.6;
    const [y, z] = [ground + (high + 0.55 - ground) * t, lz + (half - 0.05 - lz) * t];
    m.beam([lx - 0.32, y, z], [lx + 0.32, y + site.between(-0.04, 0.04), z], 0.05, POLE);
  }
  for (const [x, z] of [
    [half, half],
    [-half, half],
  ] as const) {
    feather(m, [x, high + 0.8, z], 0.5, 0.12, x);
  }
  bone(site, -0.9, 1.6, 0.35, 1);
  bone(site, 1.4, 0.9, 0.28, 2.2);
};

/** A stake of the Rooks: crow feathers and small bones on a pole, that turn a little. */
const crowStake: Maker = (site) => {
  const m = site.mason;
  const tall = site.between(1.35, 1.75);
  const lean = site.between(-0.14, 0.14);
  pole(site, [0, foot(site, 0, 0, 0.35), 0], [lean, tall, 0], 0.08);
  lashing(m, [lean, tall - 0.1, 0], 0.13);
  for (let i = 0; i < 6; i++) {
    feather(m, [lean, tall - 0.12, 0], site.between(0.38, 0.55), site.between(0.1, 0.3), i * 1.05);
  }
  for (const [x, long] of [
    [-0.16, 0.24],
    [0.13, 0.32],
  ] as const) {
    m.beam([lean + x * 0.4, tall - 0.15, 0.04], [lean + x, tall - 0.2 - long, 0.05], 0.016, CORD);
    m.beam(
      [lean + x - 0.06, tall - 0.22 - long, 0.05],
      [lean + x + 0.07, tall - 0.25 - long, 0.05],
      0.035,
      BONE,
    );
  }
  if (site.chance(0.4)) skull(m, lean, tall - 0.02, 0.02, 0.6);
};

/** Bones, a broken pot, and rags where somebody sat for many evenings. */
const scraps: Maker = (site) => {
  for (let i = 0; i < 6; i++) {
    const turn = i * 2.3 + site.between(0, 0.8);
    const out = site.between(0.25, 1.2);
    bone(
      site,
      Math.sin(turn) * out,
      Math.cos(turn) * out,
      site.between(0.16, 0.36),
      site.between(0, 6),
    );
  }
  const [x, z] = [site.between(-0.6, 0.6), site.between(-0.6, 0.6)];
  site.mason.at(x, foot(site, x, z, 0.02), z, 1, () =>
    site.mason.box(0, 0, 0, 0.5, 0.05, 0.34, { skin: 'cloth', tint: site.pick(RAGS) }),
  );
};

/** The rubbish of months: ash, bones, staves, and hides that went bad. */
const midden: Maker = (site) => {
  const m = site.mason;
  patch(site, 1.9, ['#6f604c', '#8a7657']);
  m.at(0, foot(site, 0, 0, 0.1), 0, 0, () =>
    m.lathe(
      [
        [1.35, 0],
        [1.05, 0.34],
        [0.5, 0.6],
        [0.001, 0.64],
      ],
      9,
      { skin: 'soil', tint: '#7a6d5c', low: 0.75 },
      { sharp: true, squash: 0.8 },
    ),
  );
  for (let i = 0; i < 9; i++) {
    const turn = i * 2.4;
    const out = 0.35 + (i % 3) * 0.36;
    const y = 0.6 - out * 0.42;
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out * 0.8];
    m.beam(
      [x, y - 0.08, z],
      [x * 1.25, y + site.between(0.02, 0.2), z * 1.3],
      0.05,
      i % 3 ? BONE : BOARD,
    );
  }
  skull(m, 0.45, 0.42, 0.42, 1, 0.5);
  sheet(
    site,
    [
      [-1.2, 0.03, 0.5],
      [-0.3, 0.12, 0.9],
      [-0.2, 0.58, 0],
      [-0.9, 0.4, -0.3],
    ],
    HIDES,
    { across: 2, up: 2, sag: 0.05 },
  );
};

/** The mark of an old fire. */
const ashStain: Maker = (site) => patch(site, site.between(1, 1.7), ['#6e6862', '#8a7c69']);
/** Where something burnt in the fight. */
const scorch: Maker = (site) => patch(site, site.between(1.6, 2.3), ['#3d3733', '#6d5d4c']);

/** What is seen of the camp, by kind. */
export const CAMP = {
  'shelter-frame': shelterFrame,
  'shelter-hides': cover(HIDES, 'felt'),
  'shelter-canvas': cover([...CANVAS, ...CANVAS, '#8a6a4a', '#7c3f35'], 'cloth'),
  'shelter-burnt': shelterBurnt,
  'spit-fire': firePit,
  'fire-high': fireHigh,
  'fire-low': fireLow,
  washing,
  'goat-pen': pen,
  goats,
  'tree-floor': treeFloor,
  'crow-stake': crowStake,
  scraps,
  midden,
  'ash-stain': ashStain,
  scorch,
} satisfies Record<string, Maker>;
