/**
 * What the wood holds: the cairn and the traces of the camp at its edge, the
 * signs that somebody passed and did not want it known, and a few things that
 * have lain there for a hundred years. Each is one entry in `WOOD_THINGS`.
 * They stand at the middle of the current frame, facing +z, on the ground.
 *
 * Depends on: the building kit (clutter, mason, site), rooks/craft.ts.
 */
import { hash } from '../../random';
import { sack } from '../clutter';
import type { Coat, P3 } from '../mason';
import { bone, BONE, CORD, foot, patch, pole, RAGS } from '../rooks/craft';
import type { Site } from '../site';

type Maker = (site: Site) => void;

const BARK: Coat = { skin: 'bark', tint: '#8d7a64', low: 0.7 };
const MOSS: Coat = { skin: 'turf', tint: '#7c9a56' };
const END: Coat = { skin: 'logEnd', tint: '#c9ad84' };
const STONES = ['#a7a296', '#8f8b80', '#b9b2a2', '#9a9588'] as const;

/** A stone lying at a spot, roughly squared by the weather. */
function stone(site: Site, [x, y, z]: P3, size: P3, tint: string): void {
  site.mason.at(x, y, z, site.between(-0.5, 0.5) + x, () =>
    site.mason.box(0, 0, 0, ...size, { skin: 'boulders', tint, low: 0.8 }),
  );
}

/** A round trunk lying from one spot to another. With `mossy`, moss has the top of it. */
export function lyingTrunk(
  site: Site,
  from: P3,
  to: P3,
  r0: number,
  r1: number,
  mossy = false,
): void {
  const m = site.mason;
  const way: P3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(...way);
  const up: P3 = [way[0] / long, way[1] / long, way[2] / long];
  const flat = Math.hypot(up[0], up[2]) || 1;
  const right: P3 = [-up[2] / flat, 0, up[0] / flat];
  const round = (grow: number, lift: number, coat: Coat): void =>
    m.placed(from[0], from[1] + lift, from[2], right, up, () =>
      m.lathe(
        [
          [r0 * grow, 0],
          [((r0 + r1) / 2) * grow * 1.04, long / 2],
          [r1 * grow, long],
        ],
        11,
        coat,
      ),
    );
  round(1, 0, { ...BARK, upright: true });
  if (mossy) round(0.86, r1 * 0.2, MOSS);
}

/** Loose stones piled waist-high by whoever goes in. One of them is flat, and reddish. */
const cairn: Maker = (site) => {
  const rings = [
    [0.72, 9, 0.3],
    [0.56, 7, 0.26],
    [0.38, 5, 0.22],
    [0.2, 3, 0.18],
  ] as const;
  let y = foot(site, 0, 0, 0.1);
  for (const [radius, count, tall] of rings) {
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2 + y * 3;
      const wide = site.between(0.3, 0.46);
      stone(
        site,
        [Math.sin(turn) * radius, y + site.between(-0.03, 0.03), Math.cos(turn) * radius],
        [wide, tall + 0.05, wide * 0.8],
        site.pick(STONES),
      );
    }
    site.mason.box(0, y, 0, radius * 1.5, tall, radius * 1.5, {
      skin: 'boulders',
      tint: '#6d685e',
    });
    y += tall;
  }
  // Theirs goes on top.
  stone(site, [0.03, y, 0.02], [0.44, 0.09, 0.34], '#b0614a');
  stone(site, [1.1, foot(site, 1.1, 0.5, 0.05), 0.5], [0.3, 0.18, 0.24], STONES[1]);
};

/** The bark of a beech cut away, and chalk on the white: the foot of a trunk, for a beech planted on the same spot. */
const blaze: Maker = (site) => {
  const m = site.mason;
  const base = foot(site, 0, 0, 0.3);
  const trunk = (from: number, to: number, r0: number, r1: number, coat: Coat): void =>
    m.lathe(
      [
        [r0, from],
        [r1, to],
      ],
      12,
      coat,
    );
  const grey: Coat = { skin: 'stucco', tint: '#a39b8d' };
  trunk(base, base + 0.5, 0.62, 0.42, { ...grey, low: 0.7 });
  trunk(base + 0.5, 3.2, 0.42, 0.33, grey);
  // Where the axe went in, the wood lies bare: a plane across the round of the trunk.
  m.box(0, 1.16, 0.37, 0.46, 0.66, 0.08, { skin: 'plain', tint: '#e8dcc0' });
  for (const y of [1.13, 1.8])
    m.box(0, y, 0.37, 0.5, 0.05, 0.07, { skin: 'bark', tint: '#6f6252' });
  const chalk: Coat = { skin: 'plain', tint: '#ffffff', lit: 0.12 };
  for (let row = 0; row < 3; row++) {
    let x = -0.18;
    while (x < 0.16) {
      const wide = 0.03 + hash(row, Math.round(x * 100), 7) * 0.05;
      m.box(x + wide / 2, 1.64 - row * 0.16, 0.413, wide, 0.075, 0.006, chalk);
      x += wide + 0.028;
    }
  }
};

/** Turf cut out and put back, with its seams still showing. */
const turf: Maker = (site) => {
  for (let i = 0; i < 9; i++) {
    const [x, z] = [((i % 3) - 1) * 0.62, (Math.floor(i / 3) - 1) * 0.62];
    site.mason.at(x, foot(site, x, z, 0.03), z, site.between(-0.12, 0.12), () =>
      site.mason.box(0, 0, 0, 0.57, site.between(0.07, 0.1), 0.57, {
        skin: 'turf',
        tint: site.pick(['#8c9a55', '#7d8d4c', '#99a05e']),
      }),
    );
  }
};

/** A rope on pegs around something, waist-high. Eight metres of it. */
const ropeLine: Maker = (site) => {
  const m = site.mason;
  const top = (x: number): number => site.ground(x, 0) + 0.92;
  for (let i = 0; i <= 4; i++) {
    const x = -4 + i * 2;
    m.beam([x, foot(site, x, 0, 0.25), 0], [x, top(x) + 0.08, 0], 0.07, {
      skin: 'timber',
      tint: '#a58a68',
    });
    if (i === 4) break;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [x + k / 2, x + (k + 1) / 2];
      const hang = (at: number): number => 0.16 * (1 - (((at - x) / 2) * 2 - 1) ** 2);
      m.beam([a, top(a) - hang(a), 0], [b, top(b) - hang(b), 0], 0.035, CORD, 0.035, 'sides');
    }
  }
};

/** A young tree's top bent down and tied to its own foot with grass, and what is left in it. */
const tiedBranch: Maker = (site) => {
  const m = site.mason;
  const twig: Coat = { skin: 'bark', tint: '#7a6a54' };
  const spine: P3[] = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    spine.push([
      -0.9 + 2.3 * t ** 1.3,
      foot(site, 0, 0, 0.2) + 3.6 * t * (1.75 - 1.32 * t),
      0.1 * t,
    ]);
  }
  spine.slice(1).forEach((to, i) => {
    m.beam(spine[i] as P3, to, 0.1 - i * 0.011, twig);
    if (i < 2) return;
    // Side shoots, stripped of all they bore.
    for (const way of [-1, 1]) {
      const long = site.between(0.35, 0.7);
      m.beam(to, [to[0] + 0.2, to[1] + 0.12, to[2] + way * long], 0.028, twig);
      m.thin(() =>
        m.quad(
          [to[0], to[1], to[2] + way * long * 0.5],
          [to[0] + 0.24, to[1], to[2] + way * long * 0.5],
          [to[0] + 0.24, to[1] + 0.2, to[2] + way * long * 0.9],
          [to[0], to[1] + 0.2, to[2] + way * long * 0.9],
          { skin: 'leaves', tint: '#93a05a', sway: 0.03 },
        ),
      );
    }
  });
  const tip = spine[7] as P3;
  const peg: P3 = [tip[0] + 0.25, foot(site, tip[0] + 0.25, 0, 0.1), 0.1];
  m.beam(tip, peg, 0.03, { skin: 'thatch', tint: '#b9a95c' }, 0.03, 'sides');
  m.box(peg[0], peg[1], peg[2], 0.07, 0.4, 0.07, twig);
  for (const at of [spine[4] as P3, tip]) {
    m.box(at[0], at[1] - 0.06, at[2], 0.13, 0.13, 0.13, { skin: 'thatch', tint: '#b9a95c' });
  }
};

/** A scrap of sacking, caught higher than a man reaches, on a dead limb. */
const sackingScrap: Maker = (site) => {
  const m = site.mason;
  pole(site, [0, foot(site, 0, 0, 0.3), 0], [0.12, 3.5, 0], 0.13);
  m.beam([0.1, 3, 0], [1, 3.35, 0.1], 0.06, BARK);
  m.beam([0.08, 2.4, 0], [-0.7, 2.9, -0.1], 0.05, BARK);
  m.thin(() =>
    m.quad([0.52, 2.72, 0.12], [0.86, 2.78, 0.12], [0.84, 3.3, 0.08], [0.48, 3.17, 0.06], {
      skin: 'cloth',
      tint: '#c0a878',
      sway: 0.07,
      low: 0.75,
    }),
  );
};

/** Prints in mud: many small feet, and the cloven ones of goats between them. */
const prints: Maker = (site) => {
  for (let i = 0; i < 34; i++) {
    const [x, z] = [site.between(-1.7, 1.7), site.between(-2.2, 2.2)];
    const isGoat = i % 3 === 0;
    const turn = site.between(-0.35, 0.35);
    site.mason.at(x, site.ground(x, z) + 0.012, z, turn, () => {
      const dark: Coat = { skin: 'soil', tint: '#4a3f33' };
      if (isGoat) {
        for (const s of [-1, 1]) site.mason.box(s * 0.035, 0, 0, 0.045, 0.012, 0.11, dark);
      } else {
        site.mason.box(0, 0, 0, 0.1, 0.012, 0.15, dark);
        for (const s of [-1, 0, 1]) site.mason.box(s * 0.045, 0, 0.12, 0.028, 0.012, 0.07, dark);
      }
    });
  }
};

/** Boot prints, all going the way it faces, by the score. */
const bootPrints: Maker = (site) => {
  for (let i = 0; i < 40; i++) {
    const [x, z] = [((i % 4) - 1.5) * 0.8 + (i % 8 < 4 ? 0.13 : -0.13), -2.5 + i * 0.128];
    site.mason.at(x, site.ground(x, z) + 0.012, z, site.between(-0.08, 0.08), () => {
      const dark: Coat = { skin: 'soil', tint: '#4d4134' };
      site.mason.box(0, 0, 0.06, 0.12, 0.012, 0.19, dark);
      site.mason.box(0, 0, -0.1, 0.1, 0.012, 0.09, dark);
    });
  }
};

/** Two long scrapes side by side, as of wheels that were not turning. */
const wheelScrapes: Maker = (site) => {
  for (const x of [-0.72, 0.72]) {
    for (let i = 0; i < 12; i++) {
      const z = -3 + i * 0.5;
      const drift = Math.sin(i * 0.7) * 0.05;
      const y = site.ground(x + drift, z + 0.25) + 0.008;
      site.mason.at(x + drift, y, z + 0.25, 0, () =>
        site.mason.box(0, 0, 0, 0.17, 0.014, 0.52, {
          skin: 'soil',
          tint: i % 2 ? '#51453a' : '#463b31',
        }),
      );
    }
  }
};

/** A fire no bigger than a hat, down in a hole, and the sods that were lifted for it. */
const hatFire: Maker = (site) => {
  const m = site.mason;
  patch(site, 0.52, ['#3c332b', '#55483a']);
  for (let i = 0; i < 9; i++) {
    const turn = (i / 9) * Math.PI * 2;
    const [x, z] = [Math.sin(turn) * 0.34, Math.cos(turn) * 0.34];
    stone(site, [x, foot(site, x, z, 0.03), z], [0.17, 0.14, 0.13], STONES[i % 4] as string);
  }
  m.lathe(
    [
      [0.26, 0.05],
      [0.001, 0.09],
    ],
    8,
    { skin: 'fire', lit: 1, tint: '#b2552c' },
  );
  for (let i = 0; i < 3; i++) {
    m.at(Math.sin(i * 2.1) * 0.07, 0.07, Math.cos(i * 2.1) * 0.07, i, () =>
      m.lathe(
        [
          [0.07, 0],
          [0.05, 0.1],
          [0.001, 0.27 - i * 0.05],
        ],
        5,
        { skin: 'fire', lit: 1, tint: '#ffd9a0' },
        { sharp: true },
      ),
    );
  }
  for (const [x, z] of [
    [0.8, 0.35],
    [0.95, 0.05],
  ] as const) {
    m.at(x, foot(site, x, z, 0.04), z, x, () => m.box(0, 0, 0, 0.36, 0.14, 0.3, MOSS));
  }
  site.lamp(0, 0.6, 0);
};

/** Earth that was turned over and smoothed, with what somebody meant to hide showing through it. */
const buriedEmbers: Maker = (site) => {
  patch(site, 1.15, ['#4b3d30', '#6a5845']);
  site.mason.at(0.1, 0, 0, 0.6, () =>
    site.mason.lathe(
      [
        [0.36, 0.03],
        [0.2, 0.075],
        [0.001, 0.08],
      ],
      9,
      { skin: 'fire', lit: 0.55, tint: '#8a3a22' },
      { squash: 0.7 },
    ),
  );
  for (let i = 0; i < 11; i++) {
    const turn = i * 2.39;
    const out = 0.3 + (i / 11) * 0.8;
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    bone(site, x, z, site.between(0.14, 0.34), i * 1.7);
  }
};

/** The split tailboard of a cart, half in the earth: a blue wheel, with one spoke green. */
const tailboard: Maker = (site) => {
  const m = site.mason;
  m.placed(0, foot(site, 0, 0, 0.12), 0, [0.97, 0.2, 0.1], [-0.1, 0.62, -0.78], () => {
    const wood: Coat = { skin: 'planks', tint: '#a4835e', low: 0.72 };
    m.box(-0.36, 0, 0, 0.74, 0.86, 0.05, wood);
    m.box(0.42, -0.05, 0.02, 0.72, 0.8, 0.05, { ...wood, tint: '#997a57' });
    for (const y of [0.12, 0.66]) m.box(0, y, 0.035, 1.5, 0.07, 0.03, wood);
    const paint = { blue: '#2f5fa8', green: '#4f8f3a' } as const;
    const blue: Coat = { skin: 'plain', tint: paint.blue };
    const at = (turn: number, r: number): P3 => [
      Math.sin(turn) * r,
      0.42 + Math.cos(turn) * r,
      0.065,
    ];
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
      m.beam(at(a, 0.3), at(b, 0.3), 0.045, blue, 0.02);
    }
    for (let i = 0; i < 8; i++) {
      const tint = i === 1 ? paint.green : paint.blue;
      m.beam(at(0, 0), at((i / 8) * Math.PI * 2, 0.3), 0.032, { skin: 'plain', tint }, 0.02);
    }
    m.box(0, 0.37, 0.065, 0.1, 0.1, 0.03, blue);
  });
};

/** A tree that came down before anybody now alive was born, its roots in the air over a dry hollow. */
const fallenGiant: Maker = (site) => {
  const m = site.mason;
  // The trunk lies along x, thick end at -x, and the moss has the top of it.
  const line = [-5, -2.6, 0, 2.6, 5.4].map((x, i): P3 => [
    x,
    site.ground(x, 0) + 0.9 - i * 0.1,
    i * 0.06,
  ]);
  line.slice(1).forEach((to, i) => {
    const from = line[i] as P3;
    lyingTrunk(site, from, to, 1.12 - i * 0.11, 1.12 - (i + 1) * 0.11, i !== 2);
    m.at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.92 - i * 0.1, 0.25, i, () =>
      m.lathe(
        [
          [0.62, 0],
          [0.4, 0.16],
          [0.001, 0.22],
        ],
        8,
        MOSS,
      ),
    );
  });
  const end = line[4] as P3;
  m.placed(end[0], end[1], end[2], [0, 0, -1], [1, 0, 0], () =>
    m.lathe(
      [
        [0.68, 0],
        [0.001, 0.05],
      ],
      11,
      END,
      { sharp: true },
    ),
  );
  // The root plate: a wall of earth and roots, with a dark way in under it.
  const root: Coat = { skin: 'bark', tint: '#6d5b48' };
  const base = foot(site, -5.4, 0, 0.2);
  m.placed(-5.5, base + 1.7, 0, [0, 0, 1], [0.1, 0.99, 0], () => {
    m.lathe(
      [
        [0.001, -0.3],
        [1.5, -0.2],
        [1.3, 0.25],
        [0.001, 0.4],
      ],
      9,
      { skin: 'soil', tint: '#6a5642' },
    );
  });
  for (let i = 0; i < 15; i++) {
    const turn = (i / 15) * Math.PI * 2 + site.between(-0.1, 0.1);
    const long = site.between(1.7, 2.7);
    const y = Math.cos(turn) * long;
    if (y < -1.5) continue;
    const mid: P3 = [-5.6, base + 1.8 + y * 0.6, Math.sin(turn) * long * 0.62];
    m.beam([-5.4, base + 1.8, 0], mid, 0.28, root);
    m.beam(mid, [-5.9 - site.between(0, 0.5), base + 1.8 + y, Math.sin(turn) * long], 0.13, root);
  }
  for (const [x, z, tall] of [
    [-1.2, 1.25, 1.5],
    [2.2, -1.1, 1.9],
    [3.6, 0.95, 1.2],
  ] as const) {
    m.beam([x, 1.1, z * 0.5], [x + 0.5, tall + 0.8, z * 1.7], 0.2, BARK);
  }
};

/** Whose den it is: dry leaves pressed round, a few bones, and tufts of grey hair. */
const den: Maker = (site) => {
  site.mason.lathe(
    [
      [0.95, 0.02],
      [0.8, 0.17],
      [0.45, 0.1],
      [0.001, 0.06],
    ],
    10,
    { skin: 'thatch', tint: '#8f7a55', low: 0.7 },
    { squash: 0.8, sharp: true },
  );
  for (let i = 0; i < 5; i++) bone(site, Math.sin(i * 2.2) * 1.1, Math.cos(i * 2.2) * 0.9, 0.24, i);
  for (let i = 0; i < 4; i++) {
    const [x, z] = [Math.sin(i * 1.7) * 0.6, Math.cos(i * 1.7) * 0.5];
    site.mason.box(x, 0.14, z, 0.12, 0.05, 0.08, { skin: 'felt', tint: '#8f9094' });
  }
};

/** A flat stone, as good as a table. */
const flatStone: Maker = (site) => {
  const grey: Coat = { skin: 'boulders', tint: '#8d897e', low: 0.7 };
  const m = site.mason;
  m.at(0, foot(site, 0, 0, 0.1), 0, 0.3, () =>
    m.lathe(
      [
        [0.86, 0],
        [0.92, 0.26],
        [0.84, 0.4],
        [0.001, 0.44],
      ],
      7,
      grey,
      { sharp: true },
    ),
  );
  m.at(-0.4, foot(site, -0.4, 0.3, -0.33), 0.35, 1, () =>
    m.lathe(
      [
        [0.34, 0],
        [0.001, 0.05],
      ],
      7,
      MOSS,
    ),
  );
};

/** The blades of one tuft of the rim, and how many tufts stand in one piece of it. */
const RIM = { blades: 9, tufts: 26, wide: 4, deep: 1.4 } as const;

/**
 * Tall dry grass, 4 m along the brow of a hill. The grass of the land grows only around whatever
 * the camera looks at, so where a film looks past the ground before it, this stands there.
 */
const rimGrass: Maker = (site) => {
  const m = site.mason;
  const tints = ['#f2c35c', '#ffd672', '#dba84a', '#ffe490'] as const;
  m.thin(() => {
    for (let i = 0; i < RIM.tufts; i++) {
      const x = site.between(-RIM.wide / 2, RIM.wide / 2);
      const z = site.between(-RIM.deep / 2, RIM.deep / 2);
      const y = foot(site, x, z, 0.05);
      const tint = tints[i % tints.length] ?? tints[0];
      for (let b = 0; b < RIM.blades; b++) {
        const [turn, tall] = [site.between(-1.2, 1.2), site.between(0.45, 1.05)];
        const [dx, dz] = [Math.cos(turn) * 0.022, Math.sin(turn) * 0.022];
        const [bx, lean] = [x + site.between(-0.16, 0.16), site.between(-0.3, 0.36)];
        const back = z + site.between(-0.1, 0.1);
        m.quad(
          [bx - dx, y, back - dz],
          [bx + dx, y, back + dz],
          [bx + lean + dx * 0.4, y + tall, back + dz * 0.4],
          [bx + lean - dx * 0.4, y + tall, back - dz * 0.4],
          { skin: 'plain', tint, low: 0.75, sway: 0.12 },
        );
      }
    }
  });
};

/** A trunk to sit on. */
const logSeat: Maker = (site) => {
  const y = foot(site, 0, 0, -0.2);
  lyingTrunk(site, [-1.05, y, 0], [1.05, y + 0.02, 0.05], 0.24, 0.22);
  for (const s of [-1, 1]) {
    site.mason.placed(s * 1.05, y, s > 0 ? 0.05 : 0, [0, 0, -s], [s, 0, 0], () =>
      site.mason.lathe(
        [
          [0.22, 0],
          [0.001, 0.02],
        ],
        9,
        END,
        { sharp: true },
      ),
    );
  }
};

/** Birds on a cord between two poles: whoever caught them eats today. */
const brace: Maker = (site) => {
  const m = site.mason;
  for (const s of [-1, 1]) {
    pole(site, [s * 0.9, foot(site, s * 0.9, 0, 0.3), 0], [s * 0.82, 1.75, 0], 0.07);
  }
  m.beam([-0.95, 1.7, 0], [0.95, 1.72, 0], 0.05, BARK);
  for (const [x, tint] of [
    [-0.42, '#7a5a3a'],
    [-0.14, '#5d5148'],
    [0.38, '#84694a'],
  ] as const) {
    m.beam([x, 1.7, 0], [x, 1.45, 0], 0.015, CORD);
    m.placed(x, 1.46, 0, [1, 0, 0], [0, -1, 0], () =>
      m.lathe(
        [
          [0.03, 0],
          [0.11, 0.17],
          [0.09, 0.34],
          [0.03, 0.42],
          [0.001, 0.52],
        ],
        7,
        { skin: 'felt', tint, sway: 0.02 },
        { squash: 0.7 },
      ),
    );
  }
  sack(m, 0.95, foot(site, 0.95, 0.45), 0.45, 0.6);
};

/** Where an animal was tied: a stake, a trodden ring, and ropes that were cut and not gnawed. */
const goatStake: Maker = (site) => {
  const m = site.mason;
  patch(site, 1.9, ['#7a6549', '#8d7a55']);
  m.beam([0, foot(site, 0, 0, 0.3), 0], [0.05, 0.78, 0], 0.11, { skin: 'timber', tint: '#a58a68' });
  for (let i = 0; i < 4; i++) {
    const turn = 0.5 + i * 1.45;
    let from: P3 = [0.03, 0.2 + i * 0.07, 0];
    const long = 0.75 + i * 0.12;
    for (let k = 1; k <= 3; k++) {
      const out = (k / 3) * long;
      const bent = turn + k * 0.22;
      const [x, z] = [Math.sin(bent) * out, Math.cos(bent) * out];
      const to: P3 = [x, site.ground(x, z) + 0.05, z];
      m.beam(from, to, 0.035, CORD);
      from = to;
    }
    if (i !== 1) continue;
    // One of them had a name.
    m.at(from[0], from[1], from[2], 0.4, () =>
      m.lathe(
        [
          [0.075, 0],
          [0.06, 0.08],
          [0.001, 0.13],
        ],
        8,
        { skin: 'plain', tint: '#3f6fb5' },
      ),
    );
  }
};

/** Rags and a burnt-out hearth of those who slept here once and went on. */
const coldHearth: Maker = (site) => {
  patch(site, 0.85, ['#4a453f', '#77706a']);
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(turn) * 0.62, Math.cos(turn) * 0.62];
    stone(site, [x, foot(site, x, z, 0.05), z], [0.3, 0.24, 0.22], STONES[i % 4] as string);
  }
  for (const turn of [0.4, 1.9]) {
    const [x, z] = [Math.sin(turn) * 0.35, Math.cos(turn) * 0.35];
    site.mason.beam([-x, 0.08, -z], [x, 0.12, z], 0.09, { skin: 'plain', tint: '#2c2723' });
  }
  site.mason.box(1.1, foot(site, 1.1, 0.4, 0.02), 0.4, 0.5, 0.05, 0.32, {
    skin: 'cloth',
    tint: RAGS[2],
  });
};

/** Bones and small things on a cord that turn a little when nothing else does, hung in a tree. */
const boneCord: Maker = (site) => {
  const m = site.mason;
  pole(site, [-0.6, foot(site, -0.6, 0, 0.3), 0], [0.15, 2.5, 0], 0.1);
  m.beam([0.05, 2.3, 0], [0.9, 2.55, 0], 0.05, BARK);
  for (const [x, long] of [
    [0.4, 0.5],
    [0.62, 0.8],
    [0.84, 0.36],
  ] as const) {
    const y = 2.42 + x * 0.12;
    m.beam([x, y, 0], [x, y - long, 0], 0.014, { ...CORD, sway: 0.03 });
    m.beam([x - 0.07, y - long, 0.02], [x + 0.07, y - long - 0.05, 0], 0.035, {
      ...BONE,
      sway: 0.05,
    });
  }
};

/** The things of the wood, by kind. */
export const WOOD_THINGS = {
  cairn,
  blaze,
  turf,
  'rope-line': ropeLine,
  'tied-branch': tiedBranch,
  'sacking-scrap': sackingScrap,
  prints,
  'boot-prints': bootPrints,
  'wheel-scrapes': wheelScrapes,
  'hat-fire': hatFire,
  'buried-embers': buriedEmbers,
  tailboard,
  'fallen-giant': fallenGiant,
  den,
  'flat-stone': flatStone,
  'rim-grass': rimGrass,
  'log-seat': logSeat,
  brace,
  'goat-stake': goatStake,
  'cold-hearth': coldHearth,
  'bone-cord': boneCord,
} satisfies Record<string, Maker>;
