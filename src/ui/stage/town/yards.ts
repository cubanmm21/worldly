/**
 * What stands in the yards, gardens, and fields of a farming town, and before
 * the doors of its trades. Each kind is one entry in `YARD`, which fixtures.ts
 * adds to its own table. They stand at the middle of the current frame, facing
 * +z, with the ground at y = 0.
 *
 * Depends on: the building kit (mason, parts, clutter, roofs, site, style).
 */
import type { FixtureKind } from '../../../core/townPlan';
import { heap, pot, WOOD } from './clutter';
import { darker, type Coat, type Mason, type P3 } from './mason';
import { bush, IRON } from './parts';
import { layRoof } from './roofs';
import type { Site } from './site';
import type { Style } from './style';

type Maker = (site: Site, style: Style) => void;

const STRAW: Coat = { skin: 'thatch', tint: '#ecd592', low: 0.72 };
const ROPE: Coat = { skin: 'cloth', tint: '#b09a70' };
const LINEN = ['#efe8d6', '#e4dac2', '#d8b8a0', '#a9b8c4', '#c9a25e', '#b56a58'] as const;

/** Four metres of clipped hedge, thick at the foot, with a ragged top. */
const hedge: Maker = (site) => {
  const { mason: m, rand } = site;
  const pieces = 4;
  const at = (i: number): P3[] => {
    const x = -2.06 + (i / pieces) * 4.12;
    const end = i === 0 || i === pieces;
    // Ends match those of any other hedge, so that a row has no steps.
    const [wide, high] = end ? [0.46, 1.25] : [0.42 + rand() * 0.14, 1.12 + rand() * 0.36];
    const y = site.ground(x, 0) - 0.15;
    return [
      [x, y, wide * 0.8],
      [x, y + high * 0.55, wide * 1.05],
      [x, y + high, wide * 0.45],
      [x, y + high * 1.02, -wide * 0.4],
      [x, y + high * 0.5, -wide * 1.05],
      [x, y, -wide * 0.8],
    ];
  };
  const rings = Array.from({ length: pieces + 1 }, (_, i) => at(i));
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [rings[i] as P3[], rings[i + 1] as P3[]];
    const tint = darker('#6a8440', 0.86 + rand() * 0.24);
    for (let k = 0; k < 5; k++) {
      m.quad(a[k] as P3, b[k] as P3, b[k + 1] as P3, a[k + 1] as P3, {
        skin: 'leaves',
        tint: k === 2 ? darker(tint, 1.18) : tint,
        low: k === 0 ? 0.55 : k === 4 ? 1 : 0.9,
      });
    }
  }
  m.polygon([...(rings[0] as P3[])].reverse(), { skin: 'leaves', tint: '#56703a' });
  m.polygon(rings[pieces] as P3[], { skin: 'leaves', tint: '#56703a' });
  // Twigs that the shears have missed, on the top and both sides.
  m.detail(() =>
    m.thin(() => {
      for (let i = 0; i < 64; i++) {
        const x = -2 + (i / 64) * 4 + rand() * 0.06;
        const place = rand();
        const side = rand() < 0.5 ? 1 : -1;
        const y = site.ground(x, 0) - 0.15 + (place < 0.45 ? 1.16 : 0.35 + rand() * 0.75);
        const z = place < 0.45 ? (rand() - 0.5) * 0.4 : side * 0.4;
        const turn = rand() * Math.PI;
        const [dx, dz] = [Math.cos(turn) * 0.1, Math.sin(turn) * 0.1];
        const [lean, up] = place < 0.45 ? [side * 0.2, 0.1 + rand() * 0.06] : [side * 0.16, 0.14];
        m.quad(
          [x - dx, y, z - dz],
          [x + dx, y, z + dz],
          [x + dx * 0.4, y + up, z + dz * 0.4 + lean],
          [x - dx * 0.4, y + up, z - dz * 0.4 + lean],
          { skin: 'leaves', tint: rand() < 0.5 ? '#86a04e' : '#6c8840', low: 0.75, sway: 0.03 },
        );
      }
    }),
  );
};

/** Four metres of ditch: two low banks with standing water and rushes between them. */
const ditch: Maker = (site) => {
  const { mason: m, rand } = site;
  const [x0, x1] = [-2.05, 2.05];
  const y0 = site.ground(x0, 0);
  const y1 = site.ground(x1, 0);
  const turf: Coat = { skin: 'turf', tint: '#e4ecc6' };
  const mud: Coat = { skin: 'soil', tint: '#a8927a' };
  const strip = (z0: number, h0: number, z1: number, h1: number, coat: Coat): void =>
    m.quad([x0, y0 + h0, z0], [x1, y1 + h0, z0], [x1, y1 + h1, z1], [x0, y0 + h1, z1], coat);
  strip(1.15, -0.1, 0.78, 0.2, turf);
  strip(0.78, 0.2, 0.42, 0.03, mud);
  strip(0.42, 0.05, -0.42, 0.05, { skin: 'water', tint: '#b9c4b0' });
  strip(-0.42, 0.03, -0.78, 0.2, mud);
  strip(-0.78, 0.2, -1.15, -0.1, turf);
  m.detail(() => {
    m.thin(() => {
      for (let i = 0; i < 9; i++) {
        const [x, z] = [x0 + rand() * 4.1, (rand() < 0.5 ? 1 : -1) * (0.36 + rand() * 0.2)];
        const y = y0 + ((y1 - y0) * (x - x0)) / 4.1;
        const [lean, tall] = [(rand() - 0.5) * 0.3, 0.5 + rand() * 0.5];
        const tip = [x + lean, y + tall, z + lean * 0.4] as const;
        m.quad([x - 0.05, y, z], [x + 0.05, y, z], tip, tip, {
          skin: 'leaves',
          tint: rand() < 0.5 ? '#8ea052' : '#a8ac62',
          low: 0.6,
          sway: 0.1,
        });
      }
    });
  });
};

/** Straw arms, an old coat, and a hat. */
const scarecrow: Maker = (site) => {
  const { mason: m } = site;
  const coat = site.pick(['#8a6a4c', '#6c7058', '#7c5048', '#5f6a78']);
  const pole: Coat = { skin: 'timber', tint: '#b09470' };
  m.box(0, -0.3, 0, 0.09, 2.1, 0.09, pole);
  m.beam([-0.75, 1.45, 0], [0.75, 1.5, 0], 0.08, pole);
  m.lathe(
    [
      [0.3, 0.75],
      [0.24, 1.2],
      [0.14, 1.55],
    ],
    6,
    { skin: 'cloth', tint: coat },
    { sharp: true, squash: 0.7 },
  );
  for (const way of [-1, 1]) {
    m.beam([way * 0.15, 1.45, 0], [way * 0.6, 1.47, 0], 0.17, { skin: 'cloth', tint: coat });
    m.beam([way * 0.6, 1.47, 0], [way * 0.82, 1.42, 0], 0.12, { skin: 'thatch' });
  }
  m.at(0, 1.58, 0, 0, () => {
    m.lathe(
      [
        [0.08, 0],
        [0.17, 0.12],
        [0.13, 0.28],
      ],
      7,
      { skin: 'cloth', tint: '#e0c890' },
    );
    m.lathe(
      [
        [0.36, 0.22],
        [0.15, 0.3],
        [0.1, 0.52],
        [0.001, 0.54],
      ],
      8,
      { skin: 'thatch', tint: '#d8b878' },
    );
    m.lathe(
      [
        [0.15, 0.26],
        [0.36, 0.22],
      ],
      8,
      { skin: 'thatch', tint: '#a08050' },
    );
  });
};

/** A rick of hay around its pole, combed smooth to shed the rain. */
const haystack: Maker = (site) => {
  const { mason: m } = site;
  const size = site.between(0.9, 1.12);
  const lean = site.between(-0.08, 0.08);
  m.placed(0, 0, 0, [1, 0, 0], [lean, Math.sqrt(1 - lean * lean), 0], () => {
    m.lathe(
      [
        [1.25 * size, -0.25],
        [1.42 * size, 0.7],
        [1.3 * size, 1.6 * size],
        [0.78 * size, 2.4 * size],
        [0.16, 3 * size],
      ],
      11,
      (ring) => ({
        ...STRAW,
        tint: ['#d8bf7c', '#e6cd88', '#eed898', '#e2c988'][ring] ?? '#e6cd88',
      }),
      { sharp: true },
    );
    m.box(0, 2.7 * size, 0, 0.09, 0.8, 0.09, WOOD);
  });
  m.detail(() => {
    heap(m, 1.35 * size, site.ground(1.4, 0.5) - 0.05, 0.5, 0.42, 0.2, '#e0c67e');
    if (site.chance(0.5)) {
      // A fork left in it.
      m.beam([0.9 * size, 1, 1.25 * size], [1.3 * size, 2.3, 1.9 * size], 0.05, WOOD);
    }
  });
};

/** Sheaves leaned together to dry: one stook. A row of them is a harvested strip. */
const stooks: Maker = (site) => {
  const { mason: m, rand } = site;
  for (let i = 0; i < 6; i++) {
    const [x, z] = [((i % 3) - 1) * 0.42, i < 3 ? 0.26 : -0.26];
    const tilt = i < 3 ? -0.26 : 0.26;
    m.placed(x, site.ground(x, z) - 0.04, z, [1, 0, 0], [0, 0.966, tilt], () =>
      m.lathe(
        [
          [0.2, 0],
          [0.1, 0.55],
          [0.24, 1],
          [0.001, 1.08],
        ],
        6,
        (ring) => ({ skin: 'thatch', tint: ring === 1 ? '#f4dd94' : '#dcc27c', low: 0.8 }),
        { sharp: true, turn: rand() },
      ),
    );
  }
};

/** Washing between two posts: shirts, sheets, and stockings, moving in the wind. */
const washingLine: Maker = (site) => {
  const { mason: m, rand } = site;
  const [half, high] = [2.6, 2.05];
  const y = (x: number): number => high - 0.16 * (1 - (x / half) ** 2);
  for (const way of [-1, 1]) {
    m.box(way * half, site.ground(way * half, 0) - 0.3, 0, 0.11, high + 0.4, 0.11, WOOD);
    m.box(way * half, high - 0.02, 0, 0.09, 0.08, 0.7, WOOD);
  }
  for (const z of [-0.28, 0.28]) {
    for (let i = 0; i < 4; i++) {
      const [a, b] = [-half + (i * half) / 2, -half + ((i + 1) * half) / 2];
      m.beam([a, y(a), z], [b, y(b), z], 0.022, ROPE, 0.022, 'sides');
    }
    m.thin(() => {
      for (let x = -half + 0.35; x < half - 0.6;) {
        const sheet = rand() < 0.35;
        const wide = sheet ? 1.05 : 0.42 + rand() * 0.25;
        const long = sheet ? 1.15 : 0.6 + rand() * 0.35;
        if (x + wide > half - 0.15) break;
        const tint = site.pick(LINEN);
        const mid = (y(x) + y(x + wide)) / 2;
        const top: Coat = { skin: 'cloth', tint, sway: 0.03 };
        const low: Coat = { skin: 'cloth', tint: darker(tint, 0.94), sway: 0.16 };
        m.quad(
          [x, mid - long * 0.5, z],
          [x + wide, mid - long * 0.5, z],
          [x + wide, y(x + wide), z],
          [x, y(x), z],
          top,
        );
        m.quad(
          [x + 0.02, mid - long, z],
          [x + wide - 0.02, mid - long, z],
          [x + wide, mid - long * 0.5, z],
          [x, mid - long * 0.5, z],
          low,
        );
        // Sleeves, if it is a shirt.
        if (!sheet && wide > 0.52) {
          for (const way of [-1, 1]) {
            const s = way < 0 ? x : x + wide;
            m.quad(
              [s, y(s) - 0.24, z],
              [s + way * 0.24, y(s) - 0.5, z],
              [s + way * 0.26, y(s) - 0.3, z],
              [s, y(s), z],
              low,
            );
          }
        }
        x += wide + 0.1 + rand() * 0.3;
      }
    });
  }
  m.detail(() => pot(m, -half + 0.5, site.ground(-half + 0.5, 0.6), 0.6, 0.9));
};

/** A hen, pecking or looking about. */
function hen(
  m: Mason,
  x: number,
  y: number,
  z: number,
  turn: number,
  tint: string,
  pecks: boolean,
): void {
  m.at(x, y, z, turn, () => {
    m.at(0, 0.13, 0, 0, () =>
      m.lathe(
        [
          [0.05, 0],
          [0.13, 0.08],
          [0.11, 0.19],
          [0.001, 0.25],
        ],
        6,
        { skin: 'cloth', tint, low: 0.7 },
        { sharp: true, squash: 1.45 },
      ),
    );
    for (const way of [-1, 1])
      m.box(way * 0.045, 0, 0, 0.02, 0.15, 0.02, { skin: 'plain', tint: '#d09a3c' });
    const [hy, hz] = pecks ? [0.08, 0.27] : [0.38, 0.18];
    m.beam([0, 0.28, 0.1], [0, hy + 0.05, hz], 0.075, { skin: 'cloth', tint });
    m.box(0, hy, hz, 0.075, 0.09, 0.09, { skin: 'cloth', tint });
    m.box(0, hy + 0.03, hz + 0.07, 0.025, 0.03, 0.06, { skin: 'plain', tint: '#e0a83c' });
    m.box(0, hy + 0.08, hz, 0.02, 0.05, 0.08, { skin: 'plain', tint: '#b8322a' });
    m.beam([0, 0.3, -0.14], [0, 0.44, -0.24], 0.07, { skin: 'cloth', tint: darker(tint, 0.75) });
  });
}

/** A henhouse on legs, with its ladder, and hens about it. */
const coop: Maker = (site, style) => {
  const { mason: m, rand } = site;
  const walls: Coat = { skin: 'planks', tint: '#a98a66', upright: true, low: 0.8 };
  for (const [x, z] of [
    [-0.8, 0.5],
    [0.8, 0.5],
    [-0.8, -0.5],
    [0.8, -0.5],
  ] as const) {
    m.box(x, site.ground(x, z) - 0.2, z, 0.1, 0.75, 0.1, style.wood);
  }
  m.box(0, 0.5, 0, 1.8, 0.95, 1.2, walls);
  m.box(-0.35, 0.56, 0.6, 0.36, 0.42, 0.04, { skin: 'plain', tint: '#241c16' });
  m.box(0.45, 0.8, 0.61, 0.6, 0.34, 0.03, { skin: 'lattice' });
  m.placed(-0.35, 0.52, 0.62, [1, 0, 0], [0, -0.45, 0.89], () =>
    m.box(0, 0, 0, 0.32, 1.15, 0.04, walls),
  );
  m.at(0, 1.45, 0, 0, () =>
    layRoof(m, {
      kind: 'gable',
      width: 1.8,
      depth: 1.2,
      rise: 0.5,
      over: 0.2,
      ends: 0.16,
      thick: 0.09,
      rows: 3,
      step: 0.03,
      coat: style.roof,
      edge: style.wood,
      gable: walls,
      ridge: { coat: style.wood, size: 0.08 },
    }),
  );
  const tints = ['#b8643a', '#e8dcc4', '#6b4a38', '#c98a4a', '#8a4030'];
  m.detail(() => {
    for (let i = 0; i < 5; i++) {
      const [x, z] = [(rand() - 0.5) * 3.4, 1.4 + rand() * 1.9];
      hen(m, x, site.ground(x, z), z, rand() * 6.3, tints[i] as string, rand() < 0.5);
    }
  });
};

/** A pig, lying or standing. */
function pig(
  m: Mason,
  x: number,
  y: number,
  z: number,
  turn: number,
  tint: string,
  lies: boolean,
): void {
  const up = lies ? 0 : 0.24;
  m.at(x, y + up, z, turn, () => {
    m.placed(0, 0.26, -0.5, [1, 0, 0], [0, 0, 1], () =>
      m.lathe(
        [
          [0.1, 0],
          [0.27, 0.14],
          [0.29, 0.62],
          [0.2, 0.92],
          [0.09, 1.22],
          [0.001, 1.23],
        ],
        8,
        { skin: 'plain', tint },
      ),
    );
    for (const way of [-1, 1]) {
      m.beam(
        [way * 0.1, 0.42, 0.42],
        [way * 0.17, 0.52, 0.5],
        0.09,
        { skin: 'plain', tint: darker(tint, 0.85) },
        0.04,
      );
      if (lies) continue;
      for (const lz of [-0.32, 0.28])
        m.box(way * 0.14, -0.26, lz, 0.09, 0.34, 0.09, { skin: 'plain', tint: darker(tint, 0.8) });
    }
  });
}

/** A pigsty: a low house in a pen of rails, with mud and two pigs. */
const sty: Maker = (site, style) => {
  const { mason: m, rand } = site;
  const { wood } = style;
  m.box(0, -0.12, 0.35, 3.3, 0.16, 2.2, { skin: 'soil', tint: '#8a7460' }, 'noBottom');
  m.box(0, -0.2, -1, 2.6, 1.1, 0.95, style.stone);
  m.box(-0.5, 0, -0.51, 0.75, 0.7, 0.04, { skin: 'plain', tint: '#1f1813' });
  m.quad([-1.45, 0.86, -0.35], [1.45, 0.86, -0.35], [1.45, 1.3, -1.6], [-1.45, 1.3, -1.6], {
    skin: 'thatch',
    tint: '#d8c08c',
  });
  m.quad([-1.45, 0.68, -0.35], [1.45, 0.68, -0.35], [1.45, 0.86, -0.35], [-1.45, 0.86, -0.35], {
    skin: 'strawEnds',
  });
  for (const [x0, z0, x1, z1] of [
    [-1.7, -1.4, -1.7, 1.4],
    [1.7, -1.4, 1.7, 1.4],
    [-1.7, 1.4, 1.7, 1.4],
  ] as const) {
    for (const t of [0, 0.5, 1]) {
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      m.box(x, site.ground(x, z) - 0.3, z, 0.12, 1.25, 0.12, wood);
    }
    for (const y of [0.3, 0.68]) m.beam([x0, y, z0], [x1, y + 0.02, z1], 0.09, wood, 0.05);
  }
  m.detail(() => {
    pig(m, -0.7, 0.04, 0.5, 1.2 + rand(), '#dca894', false);
    pig(m, 0.8, 0.02, 0.3, 4 + rand(), '#c99684', true);
    m.box(0.9, 0, 1.1, 1, 0.3, 0.34, { skin: 'planks', tint: '#8a6c4c' });
  });
};

/** A bench of straw hives. */
const beehives: Maker = (site) => {
  const { mason: m } = site;
  m.box(0, 0.42, 0, 2.5, 0.08, 0.62, WOOD);
  for (const x of [-1.05, 1.05]) m.box(x, site.ground(x, 0) - 0.3, 0, 0.12, 0.72, 0.5, WOOD);
  for (const x of [-0.82, 0, 0.82]) {
    m.at(x, 0.5, 0, x, () => {
      m.lathe(
        [
          [0.3, 0],
          [0.32, 0.18],
          [0.25, 0.4],
          [0.1, 0.54],
          [0.001, 0.57],
        ],
        9,
        { skin: 'thatch', tint: '#e8cd8c' },
      );
      m.detail(() => m.box(0, 0.05, 0.31, 0.12, 0.05, 0.04, { skin: 'plain', tint: '#241c16' }));
    });
  }
};

/** A kitchen garden: a few beds of greens, herbs, and flowers behind a wattle edge. */
const garden: Maker = (site) => {
  const { mason: m, rand } = site;
  const [w, d] = [4.4, 3.2];
  const edge: Coat = { skin: 'planks', tint: '#8c7050', low: 0.8 };
  for (let bed = 0; bed < 3; bed++) {
    const x = -w / 2 + 0.75 + bed * 1.45;
    const y = site.ground(x, 0);
    m.box(x, y - 0.2, 0, 1.1, 0.34, d - 0.3, { skin: 'soil', tint: '#e8d6c0' }, 'noBottom');
    for (const way of [-1, 1]) m.box(x + way * 0.56, y - 0.2, 0, 0.06, 0.4, d - 0.25, edge);
    for (const way of [-1, 1]) m.box(x, y - 0.2, (way * (d - 0.25)) / 2, 1.16, 0.4, 0.06, edge);
    const kind = Math.floor(rand() * 4);
    m.detail(() => {
      for (let z = -d / 2 + 0.42; z < d / 2 - 0.3; z += 0.46) {
        for (const dx of [-0.26, 0.26]) {
          const [px, pz] = [x + dx + (rand() - 0.5) * 0.08, z + (rand() - 0.5) * 0.1];
          const green = ['#7fa35c', '#5f8038', '#8ea052', '#6d8f50'][kind] as string;
          bush(m, px, y + 0.12, pz, kind === 1 ? 0.24 : 0.18, green, bed * 40 + z * 10);
          if (kind === 2) {
            m.at(px, y + 0.38, pz, z, () =>
              m.lathe(
                [
                  [0.08, 0],
                  [0.001, 0.1],
                ],
                5,
                { skin: 'plain', tint: site.pick(['#a78ac8', '#e0b84a', '#c86a6a', '#e8e0d0']) },
                { sharp: true },
              ),
            );
          }
        }
      }
      if (kind === 1) {
        for (let z = -d / 2 + 0.5; z < d / 2; z += 1.1) {
          m.beam([x - 0.3, y, z], [x, y + 1.5, z], 0.045, WOOD);
          m.beam([x + 0.3, y, z], [x, y + 1.5, z], 0.045, WOOD);
          bush(m, x, y + 0.6, z, 0.28, '#5f8038', z);
          bush(m, x, y + 1, z, 0.22, '#6f8f42', z + 1);
        }
      }
    });
  }
};

/** A plain bench. */
const bench: Maker = ({ mason: m }) => {
  m.box(0, 0.42, 0, 1.7, 0.08, 0.38, WOOD);
  for (const way of [-1, 1]) m.box(way * 0.65, -0.3, 0, 0.1, 0.72, 0.32, WOOD);
};

/** A post with boards that point the ways. */
const signpost: Maker = (site, style) => {
  const { mason: m } = site;
  m.box(0, -0.4, 0, 0.15, 2.9, 0.15, style.wood);
  for (const [turn, y] of [
    [0.1, 2.1],
    [Math.PI / 2 + 0.1, 1.82],
    [Math.PI - 0.15, 1.54],
  ] as const) {
    m.at(0, y, 0, turn, () => {
      m.box(0.52, 0, 0.09, 0.95, 0.2, 0.05, { skin: 'planks', tint: '#d0b088' });
      m.polygon(
        [
          [1, 0, 0.115],
          [1.18, 0.1, 0.115],
          [1, 0.2, 0.115],
        ],
        { skin: 'planks', tint: '#d0b088' },
      );
    });
  }
  m.at(0, 2.5, 0, 0, () =>
    m.lathe(
      [
        [0.16, 0],
        [0.001, 0.2],
      ],
      4,
      style.wood,
      { sharp: true, turn: Math.PI / 4 },
    ),
  );
};

/** Old headstones, leaning, with flowers on one. */
const gravestones: Maker = (site) => {
  const { mason: m, rand } = site;
  const stone: Coat = { skin: 'ashlar', tint: '#d8d2c0', low: 0.7 };
  for (let i = 0; i < 4; i++) {
    const [x, z] = [(i - 1.5) * 1.15, (rand() - 0.5) * 0.5];
    const lean = (rand() - 0.5) * 0.2;
    const high = 0.65 + rand() * 0.4;
    m.placed(
      x,
      site.ground(x, z) - 0.15,
      z,
      [Math.cos(lean), Math.sin(lean), 0],
      [-Math.sin(lean), Math.cos(lean), 0],
      () => {
        m.box(0, 0, 0, 0.5, high, 0.13, stone);
        if (i % 2) m.box(0, high, 0, 0.32, 0.16, 0.13, stone);
        else {
          m.box(0, high, 0, 0.12, 0.42, 0.11, stone);
          m.box(0, high + 0.14, 0, 0.4, 0.12, 0.11, stone);
        }
      },
    );
    if (i === 2) m.detail(() => bush(m, x, site.ground(x, z + 0.3), z + 0.3, 0.14, '#b86a8a', 3));
  }
};

/** A gate in a hedge or fence, standing open. */
const gate: Maker = (site, style) => {
  const { mason: m } = site;
  for (const way of [-1, 1]) m.box(way * 1.75, -0.35, 0, 0.2, 1.75, 0.2, style.wood);
  m.placed(-1.65, 0.05, 0.06, [0.34, 0, 0.94], [0, 1, 0], () => {
    for (const y of [0.18, 0.52, 0.86, 1.14]) m.box(1.5, y, 0, 3, 0.1, 0.06, style.wood);
    for (const x of [0.05, 1.5, 2.95]) m.box(x, 0.1, 0, 0.1, 1.2, 0.08, style.wood);
    m.beam([0.1, 0.2, 0.05], [2.9, 1.15, 0.05], 0.09, style.wood, 0.05);
  });
};

/** Skins stretched to dry on a frame. */
const hides: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-1.25, 0, 1.25]) m.box(x, site.ground(x, 0) - 0.3, 0, 0.1, 2.35, 0.1, WOOD);
  for (const y of [0.35, 1.85]) m.box(0, y, 0, 2.65, 0.08, 0.08, WOOD);
  m.thin(() => {
    for (const way of [-1, 1]) {
      const x = way * 0.63;
      const tint = site.pick(['#a8784c', '#c8a274', '#8a5c3c', '#d8c0a0']);
      m.polygon(
        [
          [x - 0.42, 0.5, 0.02],
          [x - 0.12, 0.62, 0.02],
          [x + 0.14, 0.6, 0.02],
          [x + 0.44, 0.48, 0.02],
          [x + 0.36, 1.05, 0.02],
          [x + 0.46, 1.66, 0.02],
          [x + 0.12, 1.6, 0.02],
          [x - 0.12, 1.78, 0.02],
          [x - 0.46, 1.68, 0.02],
          [x - 0.34, 1.1, 0.02],
        ],
        { skin: 'cloth', tint },
      );
    }
  });
};

/** A trestle with a trunk half sawn through, boards leaning by it, and sawdust. */
const sawhorse: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-0.7, 0.7]) {
    for (const way of [-1, 1]) m.beam([x, -0.1, way * 0.42], [x, 1.05, -way * 0.2], 0.1, WOOD);
  }
  m.placed(-1.15, 0.9, 0, [0, 1, 0], [1, 0, 0], () =>
    m.lathe(
      [
        [0.001, 0],
        [0.17, 0],
        [0.16, 2.3],
        [0.001, 2.3],
      ],
      8,
      (ring) => (ring === 1 ? { skin: 'bark', upright: true } : { skin: 'logEnd' }),
    ),
  );
  m.detail(() => {
    m.beam([0.25, 0.75, 0.5], [0.25, 1.35, -0.45], 0.03, IRON, 0.12);
    heap(m, 0.3, site.ground(0.3, 0.2) - 0.03, 0.15, 0.42, 0.13, '#e8cc94');
    for (let i = 0; i < 4; i++)
      m.box(-0.6 + i * 0.06, 0.02 + i * 0.07, -0.85, 2.2, 0.06, 0.34, {
        skin: 'planks',
        tint: '#dcbc8c',
      });
  });
};

/** Vats let into the ground, for tanning or for dye, with a paddle. */
const vats: Maker = (site) => {
  const { mason: m } = site;
  for (const [x, tint] of [
    [-0.85, '#7a5230'],
    [0.85, '#a07848'],
  ] as const) {
    m.at(x, 0, 0, 0, () => {
      m.lathe(
        [
          [0.72, -0.3],
          [0.76, 0.62],
          [0.64, 0.62],
          [0.62, 0.42],
          [0.001, 0.42],
        ],
        11,
        (ring) =>
          ring > 2
            ? { skin: 'water', tint }
            : { skin: 'planks', tint: '#a8855c', upright: true, low: 0.75 },
      );
      m.lathe(
        [
          [0.77, 0.36],
          [0.775, 0.44],
        ],
        11,
        IRON,
      );
    });
  }
  m.beam([1, 0.4, 0.1], [0.5, 1.7, 0.5], 0.06, WOOD);
};

/** A board nailed up with one sheet on it: whatever stands behind it is closed. */
const closedNotice: Maker = (site, style) => {
  const { mason: m } = site;
  for (const x of [-0.42, 0.42]) m.box(x, -0.3, 0, 0.09, 1.9, 0.09, style.wood);
  m.box(0, 0.72, 0.03, 1.1, 0.8, 0.07, { skin: 'planks', tint: '#b8966c' });
  m.quad([-0.3, 0.8, 0.075], [0.28, 0.79, 0.075], [0.3, 1.45, 0.075], [-0.29, 1.46, 0.075], {
    skin: 'papers',
    part: [12, 3, 9, 13],
  });
  m.box(0, 0.77, 0.085, 0.09, 0.09, 0.02, { skin: 'plain', tint: '#8f2a28' });
};

/** Everything in yards and fields, by kind. */
export const YARD = {
  hedge,
  ditch,
  scarecrow,
  haystack,
  stooks,
  'washing-line': washingLine,
  coop,
  sty,
  beehives,
  garden,
  bench,
  signpost,
  gravestones,
  gate,
  hides,
  sawhorse,
  vats,
  'closed-notice': closedNotice,
} satisfies Partial<Record<FixtureKind, Maker>>;
