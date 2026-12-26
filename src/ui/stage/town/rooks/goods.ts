/**
 * What the Rooks have taken, and what they fight and frighten with: marked
 * grain, bundled tools, the Ketches' wheel, loot of other villages, the heap
 * of weapons, the drum, and the banner.
 *
 * Things stand in the middle of the current frame and face +z.
 *
 * Depends on: craft.ts, camp.ts (types), and the building kit (mason, clutter,
 * parts, skins, site).
 */
import { barrel, crate, heap, pot, sack, WOOD } from '../clutter';
import type { Coat, P3 } from '../mason';
import { IRON } from '../parts';
import { SACK_MARK } from '../sackMark';
import type { Site } from '../site';
import type { Maker } from './camp';
import {
  BOARD,
  bone,
  CORD,
  feather,
  foot,
  HIDES,
  lashing,
  POLE,
  pole,
  RAGS,
  sheet,
  skull,
} from './craft';

/** The wheels of the Ketches' cart, as they painted them. */
const BLUE: Coat = { skin: 'painted', tint: '#4a78a8' };
const STEEL: Coat = { skin: 'iron', tint: '#b4b8bd' };
const SACKING = '#cdb98e';

/** A full sack of grain lying on its back, with the mark of the village it came from on its front. */
function markedSack(site: Site, x: number, y: number, z: number, turn: number, lean = 0.5): void {
  const m = site.mason;
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  m.at(x, y, z, turn, () =>
    m.placed(0, 0.02, 0, [1, 0, 0], [0, c, -s], () => {
      m.lathe(
        [
          [0.27, 0],
          [0.35, 0.12],
          [0.35, 0.56],
          [0.25, 0.74],
          [0.09, 0.82],
          [0.15, 0.93],
          [0.001, 0.9],
        ],
        8,
        { skin: 'cloth', tint: SACKING, low: 0.78 },
        { squash: 0.72, boxy: 2.7 },
      );
      m.box(0, 0.8, 0, 0.2, 0.045, 0.16, CORD);
      m.quad([-0.29, 0.1, 0.272], [0.29, 0.1, 0.272], [0.29, 0.58, 0.272], [-0.29, 0.58, 0.272], {
        skin: 'sackMark',
        tint: SACKING,
        part: SACK_MARK,
      });
    }),
  );
}

/** Grain of Ashfield, thrown down where there was room, with one sack slit open. */
const markedSacks: Maker = (site) => {
  const at = (x: number, z: number): number => foot(site, x, z, 0.03);
  markedSack(site, -0.55, at(-0.55, 0), 0.05, 0.25, 0.35);
  markedSack(site, 0.18, at(0.18, 0.1), 0.12, -0.12, 0.5);
  markedSack(site, 0.9, at(0.9, 0), -0.05, -0.4, 0.25);
  markedSack(site, -0.15, at(0, -0.55) + 0.02, -0.55, 0.1, 0.12);
  markedSack(site, 0.55, at(0.5, -0.6) + 0.02, -0.6, -0.2, 0.18);
  markedSack(site, 0.2, at(0.2, -0.4) + 0.72, -0.42, 0.1, 1.1);
  site.mason.at(1.2, at(1.2, 0.55), 0.55, 0.4, () =>
    site.mason.lathe(
      [
        [0.42, 0],
        [0.22, 0.09],
        [0.001, 0.13],
      ],
      9,
      { skin: 'soil', tint: '#e8c878' },
      { squash: 0.7 },
    ),
  );
};

/** Tools of farmers, tied in a bundle and never used. */
const toolBundle: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0) + 0.12;
  for (let i = 0; i < 7; i++) {
    const [z, up] = [(i % 4) * 0.09 - 0.14, i > 3 ? 0.09 : 0];
    const slip = site.between(-0.16, 0.16);
    const end = 0.85 + slip;
    m.beam([-0.8 + slip, y + up, z], [end, y + up + 0.02, z * 1.5], 0.045, WOOD);
    if (i % 3 === 0) m.box(end, y + up - 0.05, z * 1.5, 0.05, 0.12, 0.26, STEEL);
    else if (i % 3 === 1) {
      for (const t of [-0.07, 0, 0.07]) {
        m.beam([end, y + up, z * 1.5 + t], [end + 0.26, y + up + 0.05, z * 1.5 + t], 0.022, STEEL);
      }
    } else m.beam([end, y + up, z * 1.5], [end + 0.12, y + up + 0.02, z + 0.42], 0.03, STEEL, 0.08);
  }
  for (const x of [-0.4, 0.35]) m.box(x, y - 0.09, 0, 0.07, 0.26, 0.5, CORD, 'sides');
};

/** A cart wheel with blue on its hub and one green spoke, leaning, with a wet shirt over it. */
const blueWheel: Maker = (site) => {
  const m = site.mason;
  const radius = 0.62;
  const wood: Coat = { skin: 'timber', tint: '#a5825c' };
  const lean = 0.34;
  // The wheel lies in a leaning frame: x along the ground, y up its face.
  m.placed(0, foot(site, 0, 0, 0.03), 0.25, [1, 0, 0], [0, Math.cos(lean), -Math.sin(lean)], () => {
    const at = (i: number, r: number): P3 => {
      const turn = (i / 12) * Math.PI * 2;
      return [Math.cos(turn) * r, radius + Math.sin(turn) * r, 0];
    };
    for (let i = 0; i < 12; i++) {
      m.beam(
        at(i, radius),
        at(i + 1, radius),
        0.1,
        i % 2 ? wood : { ...wood, tint: '#97764f' },
        0.1,
      );
      if (i % 2) continue;
      m.beam(
        [0, radius, 0],
        at(i, radius),
        0.055,
        i === 4 ? { skin: 'painted', tint: '#5f8a4c' } : wood,
      );
    }
    m.placed(0, radius, -0.09, [1, 0, 0], [0, 0, 1], () =>
      m.lathe(
        [
          [0.17, 0],
          [0.17, 0.17],
          [0.1, 0.25],
          [0.001, 0.26],
        ],
        10,
        (ring) => (ring === 2 ? IRON : BLUE),
      ),
    );
    m.thin(() => {
      const shirt: Coat = { skin: 'cloth', tint: '#8d9aa0' };
      const top = radius * 2 + 0.07;
      m.quad(
        [-0.52, 0.62, 0.09],
        [0, 0.55, 0.1],
        [0.05, top, 0.08],
        [-0.45, top - 0.2, 0.08],
        shirt,
      );
      m.quad(
        [-0.45, top - 0.2, 0.08],
        [0.05, top, 0.08],
        [0.02, top - 0.16, -0.14],
        [-0.4, top - 0.4, -0.14],
        shirt,
      );
      m.quad(
        [-0.66, 0.5, 0.1],
        [-0.52, 0.48, 0.1],
        [-0.36, top - 0.2, 0.08],
        [-0.48, top - 0.25, 0.08],
        shirt,
      );
    });
  });
};

/** A low rack, as high as a man's belt, with small weapons on it and in a heap before it. */
const weaponHeap: Maker = (site) => {
  const m = site.mason;
  for (const x of [-0.9, 0.9]) {
    pole(site, [x, foot(site, x, 0, 0.3), -0.1], [x, 1, -0.1], 0.09);
    m.beam([x, 0.9, -0.1], [x, 1.06, 0.08], 0.05, POLE);
  }
  pole(site, [-1.1, 0.95, -0.02], [1.1, 0.93, -0.02], 0.08);
  for (let i = 0; i < 8; i++) {
    const x = -0.8 + i * 0.23;
    const tall = site.between(1, 1.35);
    const base = foot(site, x, 0.35, 0);
    m.beam([x + site.between(-0.1, 0.1), base, 0.34], [x, base + tall, -0.12], 0.04, WOOD);
    const tip: P3 = [x, base + tall - 0.02, -0.12];
    if (i % 3 === 0) m.beam(tip, [x, tip[1] + 0.24, -0.2], 0.05, STEEL);
    else if (i % 3 === 1) m.box(x + 0.08, tip[1] - 0.12, -0.12, 0.2, 0.16, 0.03, STEEL);
    else m.box(x, tip[1] - 0.05, -0.12, 0.11, 0.16, 0.11, { skin: 'boulders', tint: '#8a857c' });
  }
  for (let i = 0; i < 9; i++) {
    const turn = i * 1.9;
    const [x, z] = [site.between(-0.7, 0.7), 0.75 + site.between(-0.2, 0.25)];
    const y = foot(site, x, z, -0.05 - (i % 3) * 0.05);
    const [dx, dz] = [Math.cos(turn) * 0.22, Math.sin(turn) * 0.22];
    m.beam([x - dx, y, z - dz], [x, y + 0.02, z], 0.04, WOOD);
    m.beam([x, y + 0.02, z], [x + dx * 1.4, y + 0.03, z + dz * 1.4], 0.02, STEEL, 0.07);
  }
  // Two small shields with a crow's foot on them.
  for (const [x, tint] of [
    [-0.55, '#5f4634'],
    [0.6, '#46423e'],
  ] as const) {
    m.placed(x, foot(site, x, 0.5, -0.02), 0.52, [1, 0, 0], [0, 0.92, -0.39], () => {
      m.placed(0, 0.27, 0, [1, 0, 0], [0, 0, 1], () =>
        m.lathe(
          [
            [0.27, 0],
            [0.25, 0.04],
            [0.001, 0.07],
          ],
          9,
          { skin: 'planks', tint },
        ),
      );
      for (const dx of [-0.13, 0, 0.13]) {
        m.beam([0, 0.12, 0.08], [dx, 0.42, 0.075], 0.02, { skin: 'plain', tint: '#d8cdb0' }, 0.03);
      }
    });
  }
};

/** The war drum: a cask with a hide over it, on a frame of its own, and two thigh bones to beat it. */
const warDrum: Maker = (site) => {
  const m = site.mason;
  for (const turn of [0.5, 2.6, 4.7]) {
    const [x, z] = [Math.sin(turn) * 0.62, Math.cos(turn) * 0.62];
    pole(site, [x, foot(site, x, z), z], [x * 0.75, 0.95, z * 0.75], 0.08);
  }
  m.lathe(
    [
      [0.42, 0.2],
      [0.56, 0.5],
      [0.54, 0.95],
    ],
    12,
    { skin: 'planks', tint: '#7d5b40', upright: true, low: 0.7 },
  );
  m.lathe(
    [
      [0.59, 0.84],
      [0.57, 0.99],
      [0.001, 1.01],
    ],
    12,
    (ring) => ({ skin: ring ? 'plain' : 'felt', tint: ring ? '#c9b48c' : '#8a6a4a' }),
  );
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2;
    const other = ((i + 0.5) / 12) * Math.PI * 2;
    m.beam(
      [Math.sin(turn) * 0.6, 0.86, Math.cos(turn) * 0.6],
      [Math.sin(other) * 0.5, 0.36, Math.cos(other) * 0.5],
      0.022,
      CORD,
    );
  }
  for (const z of [-0.1, 0.14]) {
    m.beam([-0.25, 1.05, z], [0.28, 1.06, z * 2.2], 0.05, { skin: 'plain', tint: '#d9cfb4' });
    m.box(0.29, 1.01, z * 2.2, 0.1, 0.1, 0.1, { skin: 'plain', tint: '#d9cfb4' });
  }
  for (const s of [-1, 1]) feather(m, [s * 0.6, 0.85, 0.1], -0.5, s * 0.08, 0);
};

/** The banner of the Rooks: crow feathers sewn on canvas that was a soldier's tent. */
const crowBanner: Maker = (site) => {
  const m = site.mason;
  const top = 4.1;
  pole(site, [0, foot(site, 0, 0, 0.4), 0], [0.05, top + 0.35, 0], 0.13);
  pole(site, [-0.95, top, 0.08], [0.98, top + 0.06, 0.08], 0.08);
  lashing(m, [0.04, top + 0.02, 0.05], 0.2);
  skull(m, 0.05, top + 0.3, 0, 1.3);
  m.thin(() => {
    const [wide, long, rows] = [1.55, 2.2, 4];
    for (let j = 0; j < rows; j++) {
      const [y0, y1] = [top - (long * (j + 1)) / rows, top - (long * j) / rows];
      const canvas: Coat = { skin: 'cloth', tint: j === 3 ? '#a99b7e' : '#bfb294', sway: 0.05 };
      m.quad([-wide / 2, y0, 0.1], [0, y0, 0.12], [0, y1, 0.12], [-wide / 2, y1, 0.1], canvas);
      m.quad([0, y0, 0.12], [wide / 2, y0, 0.1], [wide / 2, y1, 0.1], [0, y1, 0.12], canvas);
    }
    // What is left of the army's dyed hem, upside down at the foot of it.
    m.quad([-0.77, 1.72, 0.105], [0.77, 1.72, 0.105], [0.77, 1.92, 0.105], [-0.77, 1.92, 0.105], {
      skin: 'cloth',
      tint: '#8f2a28',
      sway: 0.05,
    });
  });
  // A crow of feathers with its wings open: each wing a fan, and a tail.
  for (let i = 0; i < 7; i++) {
    const out = 0.12 + i * 0.085;
    for (const s of [-1, 1]) {
      feather(m, [s * out, 3.42 + i * 0.035, 0.15], -0.72 + i * 0.05, s * (0.1 + i * 0.012), 0);
    }
  }
  for (const lean of [-0.12, 0, 0.12]) feather(m, [lean * 0.5, 2.95, 0.155], -0.62, lean, 0);
  m.box(0, 3.4, 0.15, 0.16, 0.24, 0.03, { skin: 'plain', tint: '#23222b' });
  for (const x of [-0.6, -0.2, 0.25, 0.65]) feather(m, [x, 1.75, 0.12], -0.42, 0.04, 0);
};

/** What other villages miss: a painted chest, pans, a cradle, a spinning wheel, a small bell. */
const lootHeap: Maker = (site) => {
  const m = site.mason;
  const at = (x: number, z: number): number => foot(site, x, z, 0.03);
  // A bride's chest, its lid open.
  m.at(-1.2, at(-1.2, -0.2), -0.2, 0.3, () => {
    m.box(0, 0, 0, 1.05, 0.5, 0.55, { skin: 'planks', tint: '#7d9a8c' }, 'noBottom');
    m.box(0, 0.12, 0.285, 0.5, 0.26, 0.012, { skin: 'painted', tint: '#c98a5a' });
    m.box(0, 0.5, -0.32, 1.08, 0.5, 0.06, { skin: 'planks', tint: '#7d9a8c' });
    heap(m, 0, 0.44, 0, 0.32, 0.2, '#a05a4a');
  });
  // A cradle, on its side.
  m.at(1.15, at(1.15, 0.65), 0.65, -0.5, () => {
    m.box(0, 0.1, 0, 0.85, 0.06, 0.45, { skin: 'planks', tint: '#c8a878' });
    for (const s of [-1, 1]) {
      m.box(s * 0.42, 0.02, 0, 0.05, 0.5, 0.5, { skin: 'planks', tint: '#b8966a' });
      m.box(0, 0.12, s * 0.23, 0.82, 0.3, 0.04, { skin: 'planks', tint: '#c8a878' });
    }
    m.box(0, 0.16, 0, 0.7, 0.1, 0.36, { skin: 'cloth', tint: '#d8cfb8' });
  });
  // A spinning wheel.
  m.at(0.2, at(0.2, -0.75), -0.75, 0.15, () => {
    m.beam([-0.5, 0.38, 0], [0.5, 0.52, 0], 0.09, WOOD);
    for (const [x, z] of [
      [-0.4, 0.16],
      [-0.4, -0.16],
      [0.42, 0],
    ] as const) {
      m.beam([x, 0.4, z * 0.3], [x * 1.1, 0, z], 0.05, WOOD);
    }
    for (let i = 0; i < 12; i++) {
      const [a, b] = [i, i + 1].map((n) => (n / 12) * Math.PI * 2) as [number, number];
      const rim = (t: number): P3 => [0.2 + Math.cos(t) * 0.42, 0.92 + Math.sin(t) * 0.42, 0];
      m.beam(rim(a), rim(b), 0.05, WOOD);
      if (i % 2) m.beam([0.2, 0.92, 0], rim(a), 0.025, WOOD);
    }
  });
  // The bell of a village shrine, set down and left.
  m.at(-0.15, at(-0.15, 0.75), 0.75, 0, () =>
    m.lathe(
      [
        [0.3, 0],
        [0.24, 0.1],
        [0.17, 0.32],
        [0.09, 0.42],
        [0.001, 0.44],
      ],
      11,
      { skin: 'gold', tint: '#b99a5c' },
    ),
  );
  barrel(m, 1.6, at(1.6, -0.6), -0.6);
  crate(m, -1.9, at(-1.9, 0.6), 0.6, 0.62, '#c9a86a');
  sack(m, -0.7, at(-0.7, 0.6), 0.6);
  pot(m, 0.65, at(0.65, 0.25), 0.25, 0.9);
  for (let i = 0; i < 3; i++) {
    m.at(0.55 + i * 0.2, at(0.6, 1.05), 1.05 + i * 0.07, i, () =>
      m.lathe(
        [
          [0.1, 0],
          [0.17, 0.09],
          [0.15, 0.09],
          [0.001, 0.02],
        ],
        9,
        { skin: 'iron', tint: '#8a6a50' },
      ),
    );
  }
};

/** Rolled hides, rags, and a broken crate, kicked into a corner. */
const spoils: Maker = (site) => {
  const m = site.mason;
  crate(m, -0.4, foot(site, -0.4, 0), 0, 0.7, site.pick(['#b8502f', '#c9a86a', '#7f9c3c']));
  for (const [x, z, high] of [
    [0.45, -0.1, 0],
    [0.5, 0.25, 0],
    [0.46, 0.08, 0.24],
  ] as const) {
    const y = site.ground(x, z) + 0.13 + high;
    m.beam([x - 0.42, y, z], [x + 0.42, y, z + 0.06], 0.26, {
      skin: 'felt',
      tint: site.pick(HIDES),
    });
  }
  sheet(
    site,
    [
      [-0.9, 0.04, 0.8],
      [-0.1, 0.05, 0.75],
      [-0.1, 0.5, 0.3],
      [-0.75, 0.46, 0.25],
    ],
    RAGS,
    { across: 2, up: 2, sag: 0, skin: 'cloth' },
  );
  bone(site, 0.2, 0.9, 0.3, 2);
  m.box(0.95, foot(site, 0.95, 0.7), 0.7, 0.6, 0.05, 0.12, BOARD);
};

/** What the Rooks took and what they carry, by kind. */
export const TAKEN = {
  'marked-sacks': markedSacks,
  'tool-bundle': toolBundle,
  'blue-wheel': blueWheel,
  'weapon-heap': weaponHeap,
  'war-drum': warDrum,
  'crow-banner': crowBanner,
  'loot-heap': lootHeap,
  spoils,
} satisfies Record<string, Maker>;
