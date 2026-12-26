/**
 * Indoors: the rooms of a building one can walk into (floors, the inner faces
 * of its walls, walls between rooms), and what stands in them. Furniture is
 * one entry each in `FURNITURE`, which fixtures.ts adds to its own table.
 *
 * While the hero is inside, the material of towns leaves out the roof and
 * whatever is above `CUT`, and cuts the walls nearest the camera down to
 * `LOW_CUT` (surface.ts). The walls end in a flat cap at both heights, always
 * there and otherwise never seen, so that a cut wall looks solid.
 *
 * Depends on: the building kit (mason, parts, clutter, site, style),
 * core/interior.ts (how thick walls are).
 */
import { PARTITION, WALL } from '../../../core/interior';
import type { FixtureKind } from '../../../core/townPlan';
import { bench, heap, herbBunch, jar, pot, sack, WOOD } from './clutter';
import { darker, type Coat, type Mason } from './mason';
import { IRON } from './parts';
import type { Rooms, Site } from './site';
import type { Style } from './style';

/** How high rooms are seen while someone looks in, and what is left of the walls in front. */
export const CUT = 2.7;
export const LOW_CUT = 0.95;
/** How high walls between rooms are left standing. */
export const PARTITION_CUT = 1.5;

type Maker = (site: Site, style: Style) => void;

const PLASTER: Coat = { skin: 'plaster', tint: '#ead9b6', low: 0.82 };
const CAP: Coat = { skin: 'plain', tint: '#4a3a2c' };
const OAK: Coat = { skin: 'timber', tint: '#8f6c4c' };
const PAPER: Coat = { skin: 'plain', tint: '#e8dab4' };

/** Lays the rooms of a building of this size: x to the right of whoever looks at its front. */
export function buildRooms(site: Site, rooms: Rooms, wood: Coat): void {
  const { mason: m, width, depth } = site;
  const [w, d] = [width / 2 - WALL, depth / 2 - WALL];
  m.as('room', () => {
    // Boards from wall to wall, and stone in the doorway.
    m.box(0, -0.1, 0, w * 2, 0.105, d * 2, { skin: 'planks', tint: '#a07e5a' }, 'noBottom');
    m.box(0, -0.1, d + WALL / 2, rooms.door, 0.1, WALL + 0.1, { skin: 'ashlar', tint: '#dccfb4' });
    for (const side of ['back', 'left', 'right', 'front'] as const) {
      const turn = { back: 0, left: Math.PI / 2, right: -Math.PI / 2, front: Math.PI }[side];
      const [long, out] = side === 'back' || side === 'front' ? [w * 2, d] : [d * 2, w];
      m.at(0, 0, 0, turn, () => {
        const wall = (x0: number, x1: number, y0 = 0): void => {
          m.quad([x0, y0, -out], [x1, y0, -out], [x1, CUT, -out], [x0, CUT, -out], PLASTER);
          m.box((x0 + x1) / 2, y0, -out + 0.03, x1 - x0, 0.16, 0.06, wood, 'rail');
          for (const y of [LOW_CUT, CUT - 0.01]) {
            m.quad(
              [x0, y, -out],
              [x1, y, -out],
              [x1, y, -out - WALL + 0.02],
              [x0, y, -out - WALL + 0.02],
              CAP,
            );
          }
        };
        if (side === 'front') {
          wall(-long / 2, -rooms.door / 2);
          wall(rooms.door / 2, long / 2);
          wall(-rooms.door / 2, rooms.door / 2, 2.4);
        } else wall(-long / 2, long / 2);
        // The windows, from within: by day they are the light of the room.
        const windows = Math.round(long / 2.4);
        for (let i = 0; i < windows; i++) {
          const x = ((i + 0.5) / windows - 0.5) * long;
          if (side === 'front' && Math.abs(x) < 3.1) continue;
          m.box(x, 0.95, -out + 0.02, 1.15, 1.55, 0.05, wood, 'post');
          m.box(x, 1.05, -out + 0.05, 0.92, 1.35, 0.02, { skin: 'glow', tint: '#a8b8b4' }, 'post');
          m.box(x, 0.9, -out + 0.1, 1.3, 0.08, 0.2, wood);
        }
        const posts = Math.round(long / 3);
        for (let i = 0; i <= posts; i++) {
          const x = -long / 2 + (i * long) / posts;
          if (side === 'front' && Math.abs(x) < rooms.door / 2 + 0.1) continue;
          m.box(x, 0, -out + 0.05, 0.2, CUT, 0.1, wood, 'post');
        }
      });
    }
  });
  m.as('partition', () => {
    for (const [x0, z0, x1, z1] of rooms.partitions) {
      const long = Math.hypot(x1 - x0, z1 - z0);
      m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0), () => {
        m.box(0, 0, 0, long, CUT, PARTITION, PLASTER, 'sides');
        m.box(0, PARTITION_CUT - 0.03, 0, long, 0.02, PARTITION - 0.01, CAP);
        for (const way of [-1, 1]) {
          m.box((way * (long - 0.16)) / 2, 0, 0, 0.18, CUT, PARTITION + 0.08, wood, 'sides');
          m.box(
            (way * (long - 0.16)) / 2,
            PARTITION_CUT - 0.03,
            0,
            0.18,
            0.025,
            PARTITION + 0.08,
            CAP,
          );
        }
      });
    }
  });
}

/** Four legs under a top. */
function table(m: Mason, wide: number, deep: number, coat: Coat, high = 0.78): void {
  m.box(0, high - 0.08, 0, wide, 0.09, deep, coat);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.box(x * (wide / 2 - 0.12), 0, z * (deep / 2 - 0.12), 0.12, high - 0.08, 0.12, coat);
    }
  }
  m.box(0, 0.14, 0, wide - 0.3, 0.08, 0.1, coat);
}

/** A candle in its dish, with a light of its own. */
export function candle(site: Site, x: number, y: number, z: number, lights = true): void {
  const { mason: m } = site;
  m.box(x, y, z, 0.14, 0.03, 0.14, IRON);
  m.box(x, y + 0.03, z, 0.05, 0.15, 0.05, { skin: 'plain', tint: '#efe6cc' });
  m.box(x, y + 0.18, z, 0.035, 0.08, 0.035, { skin: 'glow', tint: '#ffd27a', lit: 1 });
  if (lights) site.lamp(x, y + 0.35, z);
}

/** A flat sheet lying at a height, turned a little. */
function sheet(
  m: Mason,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  turn: number,
  coat = PAPER,
): void {
  m.at(x, y, z, turn, () =>
    m.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], coat),
  );
}

/** The elder's long table, given over to someone else's maps. */
const elderTable: Maker = (site) => {
  const { mason: m } = site;
  table(m, 3.2, 1.3, OAK);
  sheet(m, -0.35, 0.795, 0, 1.7, 1.05, 0.04);
  // The land on it: a river, a road, a wood, and red marks.
  const ink = (tint: string): Coat => ({ skin: 'plain', tint });
  const line = (
    points: readonly (readonly [number, number])[],
    broad: number,
    tint: string,
  ): void => {
    points.forEach(([x, z], i) => {
      const next = points[i + 1];
      if (!next) return;
      m.beam([x, 0.8, z], [next[0], 0.8, next[1]], 0.004, ink(tint), broad, 'noBottom');
    });
  };
  line(
    [
      [-1.1, -0.36],
      [-0.7, -0.2],
      [-0.5, 0.05],
      [-0.1, 0.16],
      [0.35, 0.42],
    ],
    0.035,
    '#6d8aa0',
  );
  line(
    [
      [-0.4, 0.45],
      [-0.36, 0.1],
      [-0.3, -0.42],
    ],
    0.022,
    '#8a6a48',
  );
  line(
    [
      [-0.36, 0.1],
      [0.4, -0.02],
    ],
    0.018,
    '#8a6a48',
  );
  for (let i = 0; i < 9; i++)
    sheet(
      m,
      -0.75 + (i % 5) * 0.13,
      0.803,
      -0.42 + Math.floor(i / 5) * 0.1,
      0.08,
      0.06,
      i,
      ink('#6f8a58'),
    );
  for (const [x, z] of [
    [-0.3, -0.3],
    [-0.55, -0.12],
    [0.1, 0.05],
  ] as const) {
    m.box(x, 0.8, z, 0.05, 0.07, 0.05, ink('#8f2a28'));
  }
  sheet(m, 0.95, 0.797, -0.2, 0.42, 0.56, -0.3);
  sheet(m, 1.08, 0.8, 0.2, 0.36, 0.5, 0.2);
  // Notches along the front edge: one for every raid, cut by the elder while he waited for an answer.
  m.detail(() => {
    for (let i = 0; i < 17; i++)
      m.box(
        0.2 + i * 0.05 + Math.floor(i / 5) * 0.04,
        0.755,
        0.648,
        0.014,
        0.04,
        0.012,
        ink('#2c1f16'),
      );
  });
  // Rolled maps, an inkwell, and a dagger that holds a corner down.
  m.beam([0.72, 0.84, 0.44], [1.42, 0.84, 0.5], 0.09, PAPER);
  m.beam([0.66, 0.84, 0.54], [1.3, 0.84, 0.6], 0.07, { ...PAPER, tint: '#d8c89c' });
  m.box(0.62, 0.79, -0.36, 0.09, 0.09, 0.09, IRON);
  m.beam([-1.2, 0.81, 0.4], [-0.96, 0.82, 0.48], 0.03, IRON, 0.05);
  candle(site, -1.4, 0.79, -0.3);
  candle(site, 1.42, 0.79, -0.5, false);
};

/** A wide kitchen hearth with a pot over the fire, in front of its chimney. */
const hearth: Maker = (site) => {
  const { mason: m } = site;
  const stone: Coat = { skin: 'rubble', tint: '#dccfb6', low: 0.8 };
  m.box(0, 0, -0.05, 2.4, 0.22, 1, stone);
  for (const way of [-1, 1]) m.box(way * 1, 0.2, -0.15, 0.38, 1.3, 0.7, stone);
  m.box(0, 1.45, -0.15, 2.4, 0.22, 0.8, OAK);
  m.box(0, 1.65, -0.22, 1.9, CUT - 1.68, 0.55, stone);
  m.box(0, 0.2, -0.46, 1.65, 1.25, 0.08, { skin: 'plain', tint: '#2a221c' });
  for (const [x, z, turn] of [
    [-0.2, 0, 0.3],
    [0.22, 0.04, -0.4],
    [0, -0.12, 0.1],
  ] as const) {
    m.at(x, 0.24, z, turn, () => m.box(0, 0, 0, 0.8, 0.13, 0.13, { skin: 'bark' }));
  }
  m.lathe(
    [
      [0.3, 0.26],
      [0.2, 0.5],
      [0.001, 0.78],
    ],
    6,
    { skin: 'fire', lit: 1 },
    { sharp: true },
  );
  m.beam([-0.8, 1.32, 0], [0.8, 1.32, 0], 0.05, IRON);
  m.beam([0, 1.32, 0], [0, 1.04, 0], 0.03, IRON);
  m.at(0, 0.72, 0, 0, () =>
    m.lathe(
      [
        [0.1, 0],
        [0.24, 0.1],
        [0.25, 0.26],
        [0.2, 0.34],
        [0.001, 0.3],
      ],
      9,
      IRON,
    ),
  );
  jar(m, -0.95, 1.67, 0.05, 0.42, '#b5673f');
  jar(m, 0.9, 1.67, 0.05, 0.36, '#5f8a94');
  site.lamp(0, 0.9, 0.6);
};

/** The kitchen table: bread, a bowl, a jug, and work half done. */
const kitchenTable: Maker = (site) => {
  const { mason: m } = site;
  table(m, 2.1, 0.95, { skin: 'planks', tint: '#b8946a' });
  m.at(-0.6, 0.79, 0.05, 0.4, () =>
    m.lathe(
      [
        [0.13, 0],
        [0.17, 0.07],
        [0.001, 0.17],
      ],
      7,
      { skin: 'plain', tint: '#b9803e' },
      { squash: 1.4 },
    ),
  );
  m.at(0.05, 0.79, 0.15, 0, () =>
    m.lathe(
      [
        [0.08, 0],
        [0.17, 0.1],
        [0.15, 0.1],
        [0.001, 0.05],
      ],
      9,
      { skin: 'plain', tint: '#c8b48c' },
    ),
  );
  jar(m, 0.65, 0.79, -0.15, 0.42, '#7a8a5c');
  for (const x of [0.4, 0.55])
    m.box(x, 0.79, 0.25, 0.09, 0.11, 0.09, { skin: 'plain', tint: '#a88a60' });
  bench(m, 0, 0, 0.82, 1.7, WOOD);
};

/** Shelves of ledgers and scrolls: ten years of an orderly man's records. */
const shelves: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-0.98, 0, 0.98]) m.box(x, 0, 0, 0.07, 2.1, 0.42, OAK);
  m.box(0, 0, -0.19, 2, 2.1, 0.04, { ...OAK, tint: '#6a5038' });
  for (let row = 0; row < 5; row++) {
    const y = 0.08 + row * 0.49;
    m.box(0, y, 0, 2, 0.05, 0.42, OAK);
    if (row === 4) break;
    for (let x = -0.9; x < 0.88;) {
      if (Math.abs(x) < 0.07) x = 0.08;
      if (site.chance(0.22)) {
        for (let k = 0; k < 3; k++) {
          m.beam(
            [x + 0.06 + k * 0.08, y + 0.1 + (k % 2) * 0.07, -0.14],
            [x + 0.06 + k * 0.08, y + 0.1 + (k % 2) * 0.07, 0.17],
            0.07,
            PAPER,
          );
        }
        x += 0.32;
        continue;
      }
      const [wide, tall] = [site.between(0.05, 0.11), site.between(0.26, 0.38)];
      m.box(x + wide / 2, y + 0.05, 0.02, wide, tall, 0.26, {
        skin: 'cloth',
        tint: site.pick(['#7a4a34', '#5c5a44', '#8a6c40', '#49525c', '#6e3b34']),
      });
      x += wide + 0.012;
    }
  }
};

/** A writing desk with a ledger open on it. */
const desk: Maker = (site) => {
  const { mason: m } = site;
  table(m, 1.5, 0.75, OAK);
  m.box(-0.55, 0.3, 0, 0.36, 0.4, 0.6, OAK);
  for (const way of [-1, 1]) {
    m.placed(way * 0.17, 0.8, 0.02, [0.995, way * 0.08, 0], [0, 0, -1], () =>
      m.quad([-0.16, -0.22, 0], [0.16, -0.22, 0], [0.16, 0.22, 0], [-0.16, 0.22, 0], PAPER),
    );
    for (let k = 0; k < 5; k++)
      m.box(way * 0.17, 0.815, 0.16 - k * 0.07, 0.22, 0.003, 0.012, {
        skin: 'plain',
        tint: '#7a6a50',
      });
  }
  m.box(0.5, 0.79, -0.2, 0.07, 0.08, 0.07, IRON);
  m.beam([0.5, 0.86, -0.2], [0.58, 1.08, -0.16], 0.02, { skin: 'plain', tint: '#f0ead8' });
  candle(site, -0.6, 0.79, -0.18);
};

/** A chair, its back to -z. */
const chair: Maker = ({ mason: m }) => {
  m.box(0, 0.42, 0, 0.5, 0.06, 0.48, OAK);
  for (const x of [-0.21, 0.21]) {
    m.box(x, 0, 0.2, 0.06, 0.43, 0.06, OAK);
    m.box(x, 0, -0.21, 0.06, 1.1, 0.06, OAK);
  }
  m.box(0, 0.68, -0.21, 0.4, 0.32, 0.04, { ...OAK, tint: darker('#8f6c4c', 1.1) });
};

/** A bed with a quilt, its head to -z. */
const bed: Maker = (site) => {
  const { mason: m } = site;
  m.box(0, 0.12, 0, 1.15, 0.24, 2, OAK);
  m.box(0, 0, -1, 1.2, 0.95, 0.08, OAK);
  m.box(0, 0, 1, 1.2, 0.6, 0.08, OAK);
  m.box(0, 0.36, 0, 1.05, 0.16, 1.9, { skin: 'cloth', tint: '#e8dfc8' });
  m.box(0, 0.38, 0.3, 1.12, 0.17, 1.3, {
    skin: 'cloth',
    tint: site.pick(['#7c4a42', '#4f6678', '#6c7a4c']),
  });
  m.box(0, 0.5, -0.72, 0.7, 0.13, 0.36, { skin: 'cloth', tint: '#f2ecdc' });
};

/** A dresser with crockery, and herbs drying over it. */
const dresser: Maker = (site) => {
  const { mason: m } = site;
  m.box(0, 0, 0, 1.6, 0.88, 0.5, OAK);
  for (const x of [-0.39, 0.39])
    m.box(x, 0.1, 0.26, 0.7, 0.64, 0.03, { skin: 'planks', tint: '#9c7850', upright: true });
  m.box(0, 0.88, -0.2, 1.6, 1.1, 0.06, OAK);
  for (const y of [1.25, 1.62]) {
    m.box(0, y, -0.08, 1.55, 0.05, 0.26, OAK);
    for (let i = 0; i < 5; i++) {
      m.placed(-0.6 + i * 0.3, y + 0.17, -0.1, [1, 0, 0], [0, 0.26, 0.966], () =>
        m.lathe(
          [
            [0.12, 0],
            [0.001, 0.02],
          ],
          9,
          { skin: 'plain', tint: i % 2 ? '#c9a878' : '#8fa0a4' },
        ),
      );
    }
  }
  pot(m, -0.5, 0.88, 0.05, 0.6);
  jar(m, 0.45, 0.88, 0.05, 0.4, '#a8603c');
  for (const x of [-0.5, 0, 0.5]) herbBunch(m, x, 2.2, 0.05, x === 0 ? '#a88ab8' : '#8aa04a');
  sack(m, 1.05, 0, 0.1, 0.8);
  heap(m, 0.1, 0.9, 0.08, 0.12, 0.08, '#c8452f');
};

/** Everything that stands in rooms, by kind. */
export const FURNITURE = {
  'elder-table': elderTable,
  hearth,
  'kitchen-table': kitchenTable,
  shelves,
  desk,
  chair,
  bed,
  dresser,
} satisfies Partial<Record<FixtureKind, Maker>>;
