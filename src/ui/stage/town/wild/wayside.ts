/**
 * What stands beside the roads and out in the open land: milestones, a small
 * shrine, wagons drawn up, and what is left of people who were here before.
 * Each is one entry in `WAYSIDE`. They stand at the middle of the current
 * frame, facing +z, on the ground.
 *
 * Depends on: the building kit (clutter, mason, parts, site), rooks/craft.ts.
 */
import { barrel, crate, sack } from '../clutter';
import type { Coat, Mason, P3 } from '../mason';
import { IRON, lantern } from '../parts';
import { CORD, foot, patch, pole } from '../rooks/craft';
import type { Site } from '../site';

type Maker = (site: Site) => void;

const WOOD: Coat = { skin: 'timber', tint: '#b89a74' };
const OLD_WOOD: Coat = { skin: 'timber', tint: '#8f8474', low: 0.75 };
const STONE: Coat = { skin: 'stucco', tint: '#b3ad9f', low: 0.75 };
const MOSS: Coat = { skin: 'turf', tint: '#7f9a58' };
const CHAR: Coat = { skin: 'timber', tint: '#3b342e' };

/** A wheel standing upright, its axle along x. */
function wheel(m: Mason, x: number, y: number, z: number, radius: number): void {
  const at = (turn: number, r: number): P3 => [x, y + Math.cos(turn) * r, z + Math.sin(turn) * r];
  for (let i = 0; i < 12; i++) {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
    m.beam(at(a, radius), at(b, radius), 0.09, OLD_WOOD, 0.1);
    if (i % 2 === 0) m.beam(at(a, 0.05), at(a, radius), 0.055, WOOD);
  }
  m.box(x, y - 0.1, z, 0.24, 0.2, 0.2, IRON);
}

/** A covered wagon of the army, its shafts on the ground and its load under canvas. */
const wagon: Maker = (site) => {
  const m = site.mason;
  const bed: Coat = { skin: 'planks', tint: '#a88763', low: 0.8 };
  m.box(0, 0.78, 0, 1.7, 0.12, 3.6, bed);
  for (const s of [-1, 1]) {
    m.box(s * 0.85, 0.84, 0, 0.09, 0.62, 3.6, bed);
    wheel(m, s * 1.02, 0.66, -1.15, 0.66);
    wheel(m, s * 1.02, 0.52, 1.2, 0.52);
    m.beam([s * 0.5, 0.75, 1.8], [s * 0.42, site.ground(s * 0.42, 4.1) + 0.06, 4.1], 0.1, WOOD);
  }
  m.box(0, 0.84, -1.78, 1.7, 0.62, 0.08, bed);
  // Canvas over five hoops, open before and behind.
  const cloths = ['#d5c8a8', '#cdbf9d'] as const;
  const steps = 8;
  const hoop = (i: number, z: number): P3 => {
    const turn = Math.PI * (i / steps);
    return [-Math.cos(turn) * 0.92, 1.42 + Math.sin(turn) * 1.02, z];
  };
  m.thin(() => {
    for (let k = 0; k < 4; k++) {
      const [z0, z1] = [-1.8 + k * 0.85, -1.8 + (k + 1) * 0.85];
      for (let i = 0; i < steps; i++) {
        const tint = k % 2 ? cloths[0] : cloths[1];
        m.quad(hoop(i, z1), hoop(i, z0), hoop(i + 1, z0), hoop(i + 1, z1), { skin: 'cloth', tint });
      }
    }
  });
  crate(m, -0.35, 0.9, 1.1, 0.8);
  sack(m, 0.4, 0.88, 1.15);
  barrel(m, 0.3, 0.88, 0.2);
  // A sun in gold on the canvas, so that nobody asks whose it is.
  for (const s of [-1, 1]) {
    m.at(s * 0.93, 1.5, -0.1, (s * Math.PI) / 2, () => {
      m.box(0, 0, 0, 0.34, 0.34, 0.03, { skin: 'gold' });
      m.placed(0, 0.17, 0, [0.707, 0.707, 0], [-0.707, 0.707, 0], () =>
        m.box(0, -0.17, 0.005, 0.34, 0.34, 0.03, { skin: 'gold' }),
      );
    });
  }
};

/** A stone by the road with strokes cut into it, five and five. */
const milestone: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0.3);
  m.placed(0, y, 0, [0.998, 0.06, 0], [-0.06, 0.998, 0], () => {
    m.box(0, 0, 0, 0.62, 1.15, 0.34, STONE);
    m.at(0, 1.15, 0, 0, () => m.box(0, 0, 0, 0.46, 0.14, 0.28, STONE));
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5; i++) {
        const x = -0.2 + i * 0.085;
        m.box(x, 0.95 - row * 0.2, 0.172, 0.018, 0.13, 0.012, { skin: 'plain', tint: '#5c574d' });
      }
      m.beam([-0.24, 0.97 - row * 0.2, 0.18], [0.18, 1.06 - row * 0.2, 0.18], 0.016, {
        skin: 'plain',
        tint: '#5c574d',
      });
    }
  });
  m.box(0.3, y + 0.24, 0.22, 0.5, 0.16, 0.3, MOSS);
};

/** A box with a little roof on a post, a light in it, and what people left. */
const waysideShrine: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0.2);
  m.box(0, y, 0, 1.1, 0.42, 0.9, STONE);
  m.box(0, y + 0.4, 0, 0.2, 1.05, 0.2, WOOD);
  m.box(0, y + 1.4, -0.2, 0.78, 0.86, 0.06, WOOD);
  for (const s of [-1, 1]) m.box(s * 0.37, y + 1.4, 0, 0.07, 0.86, 0.42, WOOD);
  m.box(0, y + 1.38, 0, 0.86, 0.07, 0.5, WOOD);
  for (const s of [-1, 1]) {
    m.beam(
      [s * 0.58, y + 2.16, 0],
      [0, y + 2.62, 0],
      0.07,
      { skin: 'shingle', tint: '#8a7458' },
      0.72,
    );
  }
  // The Lamp-bearer, worn by many hands to a shape with no face.
  m.at(0, y + 1.45, -0.03, 0, () =>
    m.lathe(
      [
        [0.13, 0],
        [0.1, 0.3],
        [0.12, 0.4],
        [0.05, 0.48],
        [0.075, 0.56],
        [0.001, 0.65],
      ],
      8,
      { skin: 'plain', tint: '#c9b48c' },
    ),
  );
  lantern(site, 0.22, y + 1.72, 0.1, 0.15);
  site.lamp(0.1, y + 1.7, 0.4);
  for (const [x, z, tint] of [
    [-0.3, 0.3, '#d8b04a'],
    [-0.1, 0.34, '#c5563c'],
    [0.28, 0.3, '#e3dcc4'],
  ] as const) {
    m.at(x, y + 0.42, z, x * 9, () =>
      m.lathe(
        [
          [0.05, 0],
          [0.09, 0.05],
          [0.001, 0.13],
        ],
        6,
        { skin: 'plain', tint },
      ),
    );
  }
};

/** One stone taller than a man, set on its end by nobody knows whom. */
const standingStone: Maker = (site) => {
  const m = site.mason;
  const tall = site.between(2.1, 3.1);
  const lean = site.between(-0.13, 0.13);
  const long = Math.hypot(1, lean);
  m.placed(
    0,
    foot(site, 0, 0, 0.4),
    0,
    [1 / long, lean / long, 0],
    [-lean / long, 1 / long, 0],
    () => {
      m.lathe(
        [
          [0.66, 0],
          [0.6, tall * 0.45],
          [0.5, tall * 0.82],
          [0.26, tall],
          [0.001, tall + 0.08],
        ],
        7,
        { skin: 'stucco', tint: site.pick(['#a5a398', '#979488', '#b0aa9c']), low: 0.7 },
        { squash: 0.55 },
      );
    },
  );
  m.at(0.3, foot(site, 0.3, 0.3, 0.06), 0.3, 0.5, () =>
    m.lathe(
      [
        [0.5, 0],
        [0.34, 0.14],
        [0.001, 0.2],
      ],
      8,
      MOSS,
    ),
  );
};

/** One that fell. */
const fallenStone: Maker = (site) => {
  site.mason.at(0, foot(site, 0, 0, 0.16), 0, 0.3, () => {
    site.mason.box(0, 0, 0, 2.5, 0.5, 0.95, { skin: 'stucco', tint: '#9f9b8e', low: 0.8 });
    site.mason.box(-0.4, 0.48, 0.1, 1.3, 0.05, 0.6, MOSS);
  });
};

/** A turnip with a face cut in it and a light inside. */
const turnipLantern: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0.02);
  m.box(0, y, 0, 0.34, 0.16, 0.3, STONE);
  m.at(0, y + 0.15, 0, site.between(-0.4, 0.4), () => {
    m.lathe(
      [
        [0.06, 0],
        [0.16, 0.08],
        [0.17, 0.18],
        [0.09, 0.27],
        [0.03, 0.31],
      ],
      9,
      (ring) => ({ skin: 'plain', tint: ring < 2 ? '#e6dcc0' : '#9c6a8c' }),
    );
    const glow: Coat = { skin: 'glow', lit: 0.8, tint: '#f0b058' };
    for (const s of [-1, 1]) m.box(s * 0.06, 0.16, 0.16, 0.045, 0.045, 0.02, glow);
    m.box(0, 0.08, 0.158, 0.12, 0.03, 0.02, glow);
  });
  site.lamp(0, 0.5, 0.2);
};

/** The way into a mound: two stones and a third across them, and dark behind. */
const barrowDoor: Maker = (site) => {
  const m = site.mason;
  const y = foot(site, 0, 0, 0.3);
  for (const s of [-1, 1])
    m.box(s * 0.85, y, 0, 0.55, 1.95, 0.7, { skin: 'stucco', tint: '#a09b8e' });
  m.box(0, y + 1.9, 0, 2.6, 0.5, 0.85, { skin: 'stucco', tint: '#aaa497' });
  m.box(0, y, -0.18, 1.25, 1.95, 0.3, { skin: 'stucco', tint: '#6f6b62' });
  m.box(0, y + 2.38, -0.05, 2.3, 0.12, 0.75, MOSS);
};

/** What the weather and somebody's need for good stone left of a watchtower. */
const brokenTower: Maker = (site) => {
  const m = site.mason;
  const coat: Coat = { skin: 'rubble', tint: '#aaa394', low: 0.8 };
  const base = Math.min(
    site.ground(-2.4, 0),
    site.ground(2.4, 0),
    site.ground(0, 2.4),
    site.ground(0, -2.4),
  );
  // Eight sides. The door is in front, and the wall is highest behind it.
  const heights = [2.3, 3.4, 5.2, 7.6, 8.4, 6.9, 4.1, 2.9] as const;
  heights.forEach((tall, i) => {
    const turn = (i / 8) * Math.PI * 2;
    m.at(Math.sin(turn) * 2.3, base - 0.4, Math.cos(turn) * 2.3, turn, () => {
      if (i === 0) {
        for (const s of [-1, 1]) m.box(s * 0.82, 0, 0, 0.42, tall + 0.4, 0.8, coat);
        m.box(0, 2.35, 0, 2.05, 0.4, 0.8, coat);
        return;
      }
      m.box(0, 0, 0, 2.06, tall + 0.4, 0.8, coat, 'noBottom');
      m.box(-0.45, tall + 0.35, 0, 0.85, 0.42, 0.72, coat, 'noBottom');
      if (tall > 6)
        m.box(0.1, tall * 0.62, 0.36, 0.26, 0.95, 0.12, { skin: 'plain', tint: '#2b2822' });
    });
  });
  // The ends of the beams that held a floor.
  for (const x of [-0.9, 0, 0.9]) m.beam([x, 3.1, -1.9], [x, 3.05, -0.7], 0.2, OLD_WOOD);
  for (let i = 0; i < 9; i++) {
    const turn = -0.9 + i * 0.27;
    const out = site.between(3.1, 4.4);
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    m.at(x, foot(site, x, z, 0.12), z, i, () =>
      m.box(0, 0, 0, site.between(0.4, 0.8), site.between(0.25, 0.45), 0.45, coat),
    );
  }
};

/** A low ring of mossy stones round black water, and coins on its rim. */
const coinWell: Maker = (site) => {
  const m = site.mason;
  for (let i = 0; i < 11; i++) {
    const turn = (i / 11) * Math.PI * 2;
    const [x, z] = [Math.sin(turn) * 0.95, Math.cos(turn) * 0.95];
    m.at(x, foot(site, x, z, 0.15), z, turn, () => {
      m.box(0, 0, 0, 0.58, 0.62 + (i % 3) * 0.05, 0.42, {
        skin: 'stucco',
        tint: '#9d998d',
        low: 0.75,
      });
      if (i % 3 === 1) m.box(0, 0.66, 0, 0.5, 0.06, 0.36, MOSS);
    });
  }
  m.lathe(
    [
      [0.82, 0.12],
      [0.001, 0.12],
    ],
    12,
    { skin: 'water', tint: '#4c5a58' },
  );
  for (let i = 0; i < 6; i++) {
    const turn = 0.2 + i * 0.13;
    m.box(Math.sin(turn) * 0.95, 0.56 + (i % 2) * 0.03, Math.cos(turn) * 0.95, 0.07, 0.015, 0.07, {
      skin: i % 3 ? 'iron' : 'gold',
      tint: i % 3 ? '#c4c6c8' : '#e2c060',
    });
  }
};

/** A boat drawn up and turned over, tarred black, with its oars beside it. */
const rowingBoat: Maker = (site) => {
  const m = site.mason;
  const hull: Coat = { skin: 'planks', tint: '#5b4e42', low: 0.7 };
  const ribs = [-2.2, -1.4, -0.4, 0.6, 1.5, 2.2];
  const wide = [0.12, 0.62, 0.84, 0.82, 0.56, 0.06];
  const high = [0.5, 0.62, 0.7, 0.69, 0.62, 0.5];
  const ring = (i: number, k: number): P3 => {
    const turn = Math.PI * (k / 6);
    const z = ribs[i] ?? 0;
    const x = -Math.cos(turn) * (wide[i] ?? 0);
    return [x, site.ground(0, z) + 0.05 + Math.sin(turn) * (high[i] ?? 0), z];
  };
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k < 6; k++) {
      m.quad(ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1), hull);
    }
  }
  m.beam([0, 0.8, -2.2], [0, 0.8, 2.2], 0.08, WOOD);
  for (const x of [1.15, 1.4]) {
    m.beam(
      [x, site.ground(x, -1.4) + 0.06, -1.4],
      [x + 0.1, site.ground(x, 1.3) + 0.06, 1.3],
      0.06,
      WOOD,
    );
    m.box(x + 0.1, site.ground(x, 1.5) + 0.02, 1.55, 0.2, 0.05, 0.6, WOOD);
  }
};

/** A charcoal burner's stack under its sods, with smoke that finds its own way out. */
const charcoalStack: Maker = (site) => {
  const m = site.mason;
  patch(site, 3, ['#34302b', '#4e463c']);
  m.lathe(
    [
      [1.75, -0.2],
      [1.6, 0.6],
      [1.15, 1.35],
      [0.5, 1.8],
      [0.2, 1.84],
      [0.001, 1.72],
    ],
    12,
    (at) => ({ skin: at % 2 ? 'turf' : 'soil', tint: at % 2 ? '#6d7148' : '#594c3e' }),
    { sharp: true },
  );
  for (let i = 0; i < 7; i++) {
    const turn = i * 0.9;
    pole(
      site,
      [Math.sin(turn) * 1.85, 0, Math.cos(turn) * 1.85],
      [Math.sin(turn) * 1.1, 1.4, Math.cos(turn) * 1.1],
      0.08,
      CHAR,
    );
  }
  site.smoke(0, 1.9, 0);
};

/** Posts of a fence, or of a causeway, that the wet has nearly had. */
const drownedPosts: Maker = (site) => {
  for (let i = 0; i < 4; i++) {
    const x = -2.4 + i * 1.6;
    const lean = site.between(-0.25, 0.25);
    const tall = site.between(0.5, 1.15);
    site.mason.beam(
      [x, foot(site, x, 0, 0.6), 0],
      [x + lean, site.ground(x, 0) + tall, lean * 0.6],
      0.15,
      OLD_WOOD,
    );
  }
  const y = Math.max(0.12, site.ground(0, 0) + 0.35);
  site.mason.beam([-2.4, y + 0.1, 0], [-0.7, y - 0.12, 0.05], 0.08, OLD_WOOD);
};

/** Planks laid end to end over soft ground. Four metres of them. */
const plankWalk: Maker = (site) => {
  for (let i = 0; i < 4; i++) {
    const z = -1.5 + i;
    const y = Math.max(0.08, site.ground(0, z) + 0.05);
    for (const x of [-0.32, 0.02, 0.34]) {
      site.mason.box(x, y - site.between(0, 0.03), z, 0.3, 0.06, 0.98, {
        skin: 'planks',
        tint: site.pick(['#8c8069', '#7c725f', '#998a70']),
      });
    }
    if (i % 2 === 0) site.mason.box(0, y - 0.12, z, 1.2, 0.1, 0.14, OLD_WOOD);
  }
};

/** What a fire leaves of a tree in a windbreak. */
const charredTree: Maker = (site) => {
  const m = site.mason;
  const tall = site.between(3.4, 5.6);
  const lean = site.between(-0.5, 0.5);
  const top: P3 = [lean, tall, lean * 0.4];
  m.beam([0, foot(site, 0, 0, 0.3), 0], [lean * 0.5, tall * 0.5, 0], 0.4, CHAR);
  m.beam([lean * 0.5, tall * 0.48, 0], top, 0.26, CHAR);
  for (let i = 0; i < 5; i++) {
    const turn = i * 2.2;
    const y = tall * (0.45 + i * 0.1);
    const long = site.between(0.7, 1.5);
    const from: P3 = [lean * (y / tall), y, 0];
    m.beam(
      from,
      [from[0] + Math.sin(turn) * long, y + long * 0.5, Math.cos(turn) * long],
      0.1,
      CHAR,
    );
  }
  patch(site, 1.3, ['#2f2b27', '#4a4238']);
};

/** Three boards nailed across a way, and a cord with rags on it. Nobody needs to write it down. */
const shutGate: Maker = (site) => {
  const m = site.mason;
  for (const x of [-2.4, 2.4])
    pole(site, [x, foot(site, x, 0, 0.4), 0], [x, 1.5, 0], 0.18, OLD_WOOD);
  for (const [y0, y1] of [
    [0.5, 0.62],
    [0.95, 0.82],
    [0.4, 1.28],
  ] as const) {
    m.beam([-2.6, y0, 0.1], [2.6, y1, 0.1], 0.15, OLD_WOOD, 0.05);
  }
};

/** The same with a cord across it, and rags tied on, so that nobody walks into it in the dark. */
const barredWay: Maker = (site) => {
  const m = site.mason;
  shutGate(site);
  m.beam([-2.4, 1.42, 0.14], [2.4, 1.36, 0.14], 0.03, CORD, 0.03, 'sides');
  m.thin(() => {
    for (let i = 0; i < 6; i++) {
      const x = -1.9 + i * 0.75;
      m.quad([x, 1.02, 0.16], [x + 0.16, 1.05, 0.16], [x + 0.18, 1.4, 0.14], [x, 1.4, 0.14], {
        skin: 'cloth',
        tint: '#cfc4a6',
        sway: 0.05,
      });
    }
  });
};

/** Rows of herbs behind wattle, a water butt, and a stool: one person's whole estate. */
const herbBeds: Maker = (site) => {
  const m = site.mason;
  for (let row = 0; row < 3; row++) {
    const z = -1.2 + row * 1.2;
    const y = foot(site, 0, z, 0.1);
    m.box(0, y, z, 3.6, 0.26, 0.72, { skin: 'soil', tint: '#6b5540' });
    for (const s of [-1, 1]) m.box(0, y, z + s * 0.38, 3.7, 0.3, 0.05, OLD_WOOD);
    for (let i = 0; i < 9; i++) {
      const tint = (['#7f9a4e', '#a08fc0', '#5f7f45'] as const)[(row + (i > 4 ? 1 : 0)) % 3];
      m.at(-1.6 + i * 0.4, y + 0.24, z + site.between(-0.08, 0.08), i, () =>
        m.lathe(
          [
            [0.1, 0],
            [0.17, 0.12],
            [0.001, site.between(0.26, 0.42)],
          ],
          6,
          { skin: 'leaves', tint: tint ?? '#7f9a4e', sway: 0.02 },
          { sharp: true },
        ),
      );
    }
  }
  barrel(m, 2.5, foot(site, 2.5, -1), -1, 1, true);
};

/** The wayside things, by kind. */
export const WAYSIDE = {
  wagon,
  milestone,
  'wayside-shrine': waysideShrine,
  'standing-stone': standingStone,
  'fallen-stone': fallenStone,
  'turnip-lantern': turnipLantern,
  'barrow-door': barrowDoor,
  'broken-tower': brokenTower,
  'coin-well': coinWell,
  'rowing-boat': rowingBoat,
  'charcoal-stack': charcoalStack,
  'drowned-posts': drownedPosts,
  'plank-walk': plankWalk,
  'charred-tree': charredTree,
  'shut-gate': shutGate,
  'barred-way': barredWay,
  'herb-beds': herbBeds,
} satisfies Record<string, Maker>;
