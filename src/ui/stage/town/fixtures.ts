/**
 * Fixtures: the small things standing about a settlement. Each kind is one
 * entry in the table; they stand at the middle of the current frame, facing
 * +z, with the ground at y = 0. An army's things are in
 * encampment.ts, those of yards and fields in yards.ts, furniture in indoors.ts
 * and greatRoom.ts.
 *
 * Depends on: the building kit (mason, parts, clutter, roofs, site, style),
 * encampment.ts, yards.ts, indoors.ts, greatRoom.ts, neighbours.ts, oldGate.ts, rooks/, wild/.
 */
import type { FixtureKind } from '../../../core/townPlan';
import { barrel, crate, firewood, GOODS, heap, jar, pot, sack, WOOD } from './clutter';
import { darker, type Coat, type Mason } from './mason';
import { ARMY } from './encampment';
import { GREAT_ROOM } from './greatRoom';
import { FURNITURE } from './indoors';
import { OLD_GATE } from './oldGate';
import { IRON, lantern } from './parts';
import { NEIGHBOURS } from './neighbours';
import { layRoof } from './roofs';
import { ROOKS } from './rooks';
import type { Site } from './site';
import type { Style } from './style';
import { WILD } from './wild';
import { YARD } from './yards';

/** A spoked wheel standing upright, its axle along x. */
export function wheel(m: Mason, x: number, y: number, z: number, radius: number): void {
  const spokes = 10;
  const at = (i: number, r: number): readonly [number, number] => {
    const a = (i / spokes) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const wood: Coat = { skin: 'timber', tint: '#a5825c' };
  for (let i = 0; i < spokes; i++) {
    const [a, b] = [at(i, radius), at(i + 1, radius)];
    m.beam(
      [x, y + a[1], z + a[0]],
      [x, y + b[1], z + b[0]],
      0.1,
      i % 2 ? wood : { ...wood, tint: '#97764f' },
      0.1,
    );
    if (i % 2 === 0) m.beam([x, y, z], [x, y + a[1], z + a[0]], 0.055, wood);
  }
  m.box(x, y - 0.1, z - 0.0, 0.2, 0.2, 0.2, IRON);
}

function well(site: Site, style: Style): void {
  const { mason: m } = site;
  const low =
    Math.min(site.ground(1, 1), site.ground(-1, 1), site.ground(1, -1), site.ground(-1, -1), 0) -
    0.3;
  m.lathe(
    [
      [1.12, low],
      [1.08, 0.72],
      [1.2, 0.72],
      [1.2, 0.9],
      [0.82, 0.9],
      [0.8, 0.3],
      [0.001, 0.3],
    ],
    14,
    (ring) =>
      ring === 0
        ? { ...style.stone, low: 0.7 }
        : ring === 5
          ? { skin: 'water' }
          : ring === 4
            ? { ...style.stone, low: 0.4 }
            : { skin: 'ashlar', tint: '#efe4cf' },
  );
  for (const way of [-1, 1]) {
    m.box(way * 0.98, 0.7, 0, 0.17, 1.75, 0.17, style.wood);
    m.beam([way * 0.98, 1.95, 0.05], [way * 0.98, 2.4, 0.55], 0.09, style.wood);
    m.beam([way * 0.98, 1.95, -0.05], [way * 0.98, 2.4, -0.55], 0.09, style.wood);
  }
  m.beam([-1.15, 1.75, 0], [1.25, 1.75, 0], 0.15, style.wood);
  m.beam([1.25, 1.75, 0], [1.25, 1.45, 0], 0.06, IRON);
  m.beam([1.25, 1.45, 0], [1.45, 1.45, 0], 0.06, IRON);
  m.box(0.1, 1.05, 0, 0.035, 0.65, 0.035, { skin: 'cloth', tint: '#b89a68' });
  m.at(0.1, 0.78, 0, 0, () =>
    m.lathe(
      [
        [0.13, 0],
        [0.17, 0.3],
        [0.13, 0.28],
        [0.001, 0.2],
      ],
      8,
      { skin: 'planks', tint: '#c09a6c', upright: true },
    ),
  );
  m.at(0, 2.42, 0, 0, () =>
    layRoof(m, {
      kind: 'gable',
      width: 2.1,
      depth: 1.5,
      rise: 0.72,
      over: 0.26,
      ends: 0.25,
      sag: 0.06,
      thick: 0.1,
      rows: 3,
      step: 0.05,
      shag: 0.03,
      coat: style.roof,
      edge: style.wood,
      ridge: {
        coat: { ...style.wood, tint: darker(style.wood.tint ?? '#ffffff', 0.8) },
        size: 0.11,
      },
      barge: style.wood,
      gable: { skin: 'planks', tint: style.wood.tint ?? '#ffffff', upright: true },
    }),
  );
  pot(m, -1.35, site.ground(-1.35, 0.7), 0.7, 0.8);
}

function stall(site: Site, style: Style): void {
  const { mason: m } = site;
  const [light, dark] = site.pick(style.cloths);
  const { wood } = style;
  for (const x of [-1.5, 1.5]) {
    for (const z of [-0.85, 0.85])
      m.box(x, site.ground(x, z) - 0.2, z, 0.1, (z > 0 ? 2.15 : 2.45) + 0.2, 0.1, wood);
  }
  // The counter, with cloth hanging in front and goods heaped on a tilted top.
  m.box(
    0,
    0.05,
    0.3,
    2.9,
    0.78,
    0.95,
    { skin: 'planks', tint: wood.tint ?? '#ffffff', low: 0.7 },
    'sides',
  );
  m.box(0, 0.8, 0.32, 3.1, 0.07, 1.08, wood);
  m.thin(() => {
    for (let i = 0; i < 7; i++) {
      const [x0, x1] = [-1.5 + i * 0.43, -1.5 + (i + 1) * 0.43];
      const y = i % 2 ? 0.34 : 0.4;
      m.quad([x0, y, 0.87], [x1, y, 0.87], [x1, 0.86, 0.87], [x0, 0.86, 0.87], {
        skin: 'cloth',
        tint: darker(dark, 0.95),
        sway: 0.03,
      });
    }
  });
  const kind = site.rand();
  for (let i = 0; i < 4; i++) {
    const x = -1.12 + i * 0.75;
    if (kind < 0.62) {
      const colour = site.pick(GOODS);
      m.at(x, 0.87, 0.36, 0, () => {
        m.placed(0, 0, 0, [1, 0, 0], [0, 0.96, 0.28], () => {
          m.box(0, 0, 0, 0.66, 0.2, 0.72, { skin: 'planks', tint: '#d8bc90' }, 'sides');
          heap(m, 0, 0.13, 0, 0.27, 0.17, colour);
        });
      });
    } else if (kind < 0.82) {
      jar(
        m,
        x,
        0.87,
        0.2,
        site.between(0.5, 0.8),
        site.pick(['#b5673f', '#5f8a94', '#d8c49a', '#7a5a86']),
      );
      pot(m, x + 0.3, 0.87, 0.55, 0.6, undefined, site.pick(['#c07a4c', '#4f7f8c', '#cdb98c']));
    } else {
      // Bolts of cloth.
      for (let j = 0; j < 3; j++) {
        m.beam([x - 0.26 + j * 0.24, 0.98, 0], [x - 0.26 + j * 0.24, 0.98, 0.7], 0.2, {
          skin: 'cloth',
          tint: site.pick(['#a8362c', '#3f6690', '#d09a38', '#5c7c4a', '#7a4a78', '#e8dcc0']),
        });
      }
    }
  }
  // A striped cover sloping to the front, with a scalloped edge all round.
  const stripes = 9;
  m.thin(() => {
    const at = (t: number): readonly [number, number] => [
      -1.15 + t * 2.4,
      2.66 - t * 0.62 - Math.sin(t * Math.PI) * 0.1,
    ];
    for (let i = 0; i < stripes; i++) {
      const tint = i % 2 ? dark : light;
      const [x0, x1] = [-1.72 + (i * 3.44) / stripes, -1.72 + ((i + 1) * 3.44) / stripes];
      for (let j = 0; j < 3; j++) {
        const [a, b] = [at(j / 3), at((j + 1) / 3)];
        m.quad([x0, b[1], b[0]], [x1, b[1], b[0]], [x1, a[1], a[0]], [x0, a[1], a[0]], {
          skin: 'cloth',
          tint,
        });
      }
      for (const [z, y] of [at(1), at(0)]) {
        const mid = (x0 + x1) / 2;
        const hang: Coat = { skin: 'cloth', tint: darker(tint, 0.9), sway: 0.07 };
        m.quad([x0, y - 0.16, z], [mid, y - 0.28, z], [mid, y, z], [x0, y, z], hang);
        m.quad([mid, y - 0.28, z], [x1, y - 0.16, z], [x1, y, z], [mid, y, z], hang);
      }
    }
  });
  for (const z of [-0.85, 0.85])
    m.beam([-1.6, z > 0 ? 2.12 : 2.42, z], [1.6, z > 0 ? 2.12 : 2.42, z], 0.07, wood);
  crate(m, -1.05, site.ground(-1.05, -0.65), -0.65, 0.6, site.pick(GOODS));
  sack(m, 0.9, site.ground(0.9, -0.6), -0.6);
  sack(m, 0.35, site.ground(0.35, -0.7), -0.7, 0.8);
}

function lamp(site: Site, style: Style): void {
  const { mason: m } = site;
  if (style.lamp === 'stone') {
    // A stone lantern: foot, stem, light box, and a broad cap.
    const stone: Coat = { skin: 'boulders', tint: '#e8e6dc' };
    m.lathe(
      [
        [0.42, -0.3],
        [0.42, 0.12],
        [0.2, 0.24],
        [0.15, 1.05],
        [0.36, 1.22],
        [0.36, 1.34],
        [0.001, 1.34],
      ],
      6,
      stone,
      { sharp: true },
    );
    m.box(0, 1.34, 0, 0.34, 0.4, 0.34, { skin: 'glow', lit: 0.85, tint: '#ffd890' }, 'sides');
    for (const dx of [-0.19, 0.19])
      for (const dz of [-0.19, 0.19]) m.box(dx, 1.34, dz, 0.1, 0.4, 0.1, stone);
    m.at(0, 1.74, 0, Math.PI / 4, () =>
      m.lathe(
        [
          [0.42, 0.1],
          [0.62, 0],
          [0.6, 0.12],
          [0.2, 0.32],
          [0.08, 0.42],
          [0.11, 0.54],
          [0.001, 0.68],
        ],
        4,
        stone,
        { sharp: true },
      ),
    );
    site.lamp(0, 1.55, 0);
    return;
  }
  const wood = style.wood;
  m.box(0, -0.3, 0, 0.36, 0.55, 0.36, { ...style.stone, low: 0.8 });
  m.box(0, 0.2, 0, 0.15, 2.7, 0.15, wood);
  if (style.lamp === 'post') {
    m.beam([0, 2.75, 0], [0.62, 2.75, 0], 0.09, wood);
    m.beam([0, 2.3, 0], [0.42, 2.72, 0], 0.07, wood);
    lantern(site, 0.52, 2.68, 0, 0.32);
  } else {
    m.beam([-0.6, 2.8, 0], [0.6, 2.8, 0], 0.09, wood);
    for (const way of [-1, 1]) lantern(site, way * 0.5, 2.74, 0, 0.26);
    m.at(0, 2.9, 0, 0, () =>
      m.lathe(
        [
          [0.1, 0],
          [0.13, 0.1],
          [0.001, 0.3],
        ],
        6,
        { skin: 'gold' },
      ),
    );
  }
}

/** Half the width of a cart from wheel to wheel, and how high its axle is, how far back, and how big its wheels are, in metres. */
export const AXLE = { wide: 0.8, high: 0.55, back: -0.1, wheel: 0.55 } as const;

/** The bed of a cart with its shafts and its load, without axle and wheels. */
export function cartBody(site: Site, style: Style): void {
  const { mason: m } = site;
  const load = site.rand();
  m.placed(0, 0.72, 0, [1, 0, 0], [0, 0.995, -0.1], () => {
    m.box(0, 0, 0, 1.25, 0.1, 2.1, { skin: 'planks', tint: '#cfae82' });
    for (const way of [-1, 1]) {
      m.box(way * 0.62, 0.1, 0, 0.07, 0.42, 2.1, { skin: 'planks', tint: '#c09c70' });
      m.beam([way * 0.5, 0.03, 0.9], [way * 0.42, -0.1, 2.25], 0.09, style.wood);
      m.box(way * 0.62, 0, 0.9, 0.1, 0.6, 0.1, style.wood);
      m.box(way * 0.62, 0, -0.9, 0.1, 0.6, 0.1, style.wood);
    }
    m.box(0, 0.1, -1.02, 1.25, 0.42, 0.07, { skin: 'planks', tint: '#c09c70' });
    if (load < 0.45) {
      m.at(0, 0.3, -0.1, 0, () =>
        m.lathe(
          [
            [0.72, 0],
            [0.8, 0.3],
            [0.55, 0.72],
            [0.001, 0.9],
          ],
          9,
          { skin: 'thatch', tint: '#ffeeb8' },
          { sharp: true, squash: 1.3, boxy: 3 },
        ),
      );
    } else if (load < 0.75) {
      sack(m, -0.25, 0.1, -0.5);
      sack(m, 0.3, 0.1, -0.4, 0.9);
      sack(m, 0, 0.1, 0.15, 1.05);
      crate(m, 0.2, 0.1, 0.7, 0.5, site.pick(GOODS));
    } else {
      barrel(m, -0.26, 0.1, -0.5, 0.85);
      barrel(m, 0.32, 0.1, 0.05, 0.85);
      crate(m, -0.25, 0.1, 0.55, 0.55);
    }
  });
}

function cart(site: Site, style: Style): void {
  const { mason: m } = site;
  const { wide, high, back, wheel: size } = AXLE;
  cartBody(site, style);
  m.beam([-wide, high, back], [wide, high, back], 0.1, style.wood);
  for (const way of [-1, 1]) wheel(m, way * wide, high, back, size);
  m.box(0, 0, 1.3, 0.09, 0.55, 0.09, style.wood);
}

function board(site: Site, style: Style): void {
  const { mason: m } = site;
  const { wood } = style;
  for (const x of [-0.85, 0.85]) m.box(x, -0.4, 0, 0.14, 2.55, 0.14, wood);
  m.box(0, 0.8, 0, 1.6, 1.05, 0.1, wood);
  for (const turn of [0, Math.PI]) {
    m.at(0, 0, 0, turn, () =>
      m.quad([-0.78, 0.85, 0.055], [0.78, 0.85, 0.055], [0.78, 1.8, 0.055], [-0.78, 1.8, 0.055], {
        skin: 'papers',
        part: [0, 0, 36, 20],
      }),
    );
  }
  m.at(0, 2.08, 0, 0, () =>
    layRoof(m, {
      kind: 'gable',
      width: 1.9,
      depth: 0.5,
      rise: 0.26,
      over: 0.2,
      ends: 0.12,
      thick: 0.08,
      rows: 2,
      step: 0.04,
      coat: style.roof,
      edge: wood,
      gable: wood,
      ridge: { coat: wood, size: 0.08 },
    }),
  );
}

function trough(site: Site, style: Style): void {
  const { mason: m } = site;
  const wood: Coat = { skin: 'planks', tint: '#b8946a', low: 0.75 };
  m.box(0, -0.1, 0.36, 2.1, 0.7, 0.1, wood);
  m.box(0, -0.1, -0.36, 2.1, 0.7, 0.1, wood);
  for (const way of [-1, 1]) {
    m.box(way * 1.02, -0.1, 0, 0.1, 0.74, 0.86, wood);
    m.box(way * 0.6, -0.12, 0, 0.12, 0.3, 0.98, style.wood);
  }
  m.box(0, 0, 0, 2, 0.46, 0.66, { skin: 'water' }, 'noBottom');
  heap(m, 1.3, site.ground(1.3, 0.2) - 0.04, 0.2, 0.3, 0.22, '#d8c070');
}

function fence(site: Site, style: Style): void {
  const { mason: m } = site;
  for (const x of [-1, 0, 1]) m.box(x, site.ground(x, 0) - 0.3, 0, 0.12, 1.3, 0.12, style.wood);
  for (const y of [0.42, 0.78])
    m.beam(
      [-1.15, site.ground(-1, 0) + y, 0.07],
      [1.15, site.ground(1, 0) + y + 0.03, 0.07],
      0.09,
      style.wood,
      0.05,
    );
}

const KINDS: Readonly<Record<FixtureKind, (site: Site, style: Style) => void>> = {
  ...ARMY,
  ...YARD,
  ...FURNITURE,
  ...GREAT_ROOM,
  ...OLD_GATE,
  ...ROOKS,
  ...NEIGHBOURS,
  ...WILD,
  well,
  stall,
  lamp,
  cart,
  board,
  trough,
  fence,
  barrels: ({ mason: m, rand }) => {
    barrel(m, -0.32, -0.04, -0.16);
    barrel(m, 0.38, -0.04, -0.2, 0.95, rand() < 0.5);
    barrel(m, 0.08, -0.04, 0.36, 0.8);
    sack(m, -0.52, -0.04, 0.4, 0.8);
  },
  woodpile: (site, style) => {
    const { mason: m } = site;
    firewood(site, 0, 0, 0.4, 2, 5);
    for (const way of [-1, 1]) m.box(way * 1.1, -0.3, 0, 0.1, 1.55, 0.1, style.wood);
    m.at(-0.75, 0, 0.75, 0.4, () => {
      m.lathe(
        [
          [0.26, -0.1],
          [0.24, 0.42],
          [0.001, 0.42],
        ],
        8,
        (ring) => (ring ? { skin: 'logEnd' } : { skin: 'bark', upright: true }),
      );
      m.beam([0, 0.42, 0], [0.32, 0.95, 0.1], 0.05, WOOD);
      m.box(0.02, 0.4, 0, 0.2, 0.13, 0.05, IRON);
    });
  },
};

/** Puts a small thing where the site is. */
export function placeFixture(site: Site, kind: FixtureKind, style: Style): void {
  KINDS[kind](site, style);
}
