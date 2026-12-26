/**
 * What Stowbridge and Kingstead have and Ashfield does not: the parapets of a
 * bridge, a town's great scales, stalls that nobody came to fill, planks over
 * what is shut, a village pond, racks of fish, boats, and goats on pegs. Each
 * kind is one entry in `NEIGHBOURS`, which fixtures.ts adds to its own table.
 * They stand at the middle of the current frame, facing +z, with the ground at
 * y = 0.
 *
 * Depends on: the building kit (mason, parts, clutter, site, style).
 */
import type { FixtureKind } from '../../../core/townPlan';
import { crate, WOOD } from './clutter';
import { darker, type Coat, type Mason, type P3 } from './mason';
import { bush, IRON } from './parts';
import type { Site } from './site';
import type { Style } from './style';

type Maker = (site: Site, style: Style) => void;

const ROPE: Coat = { skin: 'cloth', tint: '#b09a70' };
const OLD_STONE: Coat = { skin: 'ashlar', tint: '#cfc6b0', low: 0.7 };
const RUBBLE: Coat = { skin: 'rubble', tint: '#c9c0aa', low: 0.6 };
const DARK: Coat = { skin: 'plain', tint: '#2a251e' };

/** Length of one side of the bridge, how deep it is founded, and how high its arches spring, in metres. */
const BRIDGE = { long: 13, foot: 0.6, spring: 0.75 } as const;
/** The arches of one side: where the middle of each is, and its half width. */
const ARCHES = [
  [-4.2, 1.45],
  [0, 2.05],
  [4.2, 1.45],
] as const;
/** How high an arch is over where it springs, for each metre of half its width. */
const ARCH_RISE = 0.95;

/**
 * One side of an old stone bridge: a parapet on the road, and under it the wall
 * down into the river bed, with three low arches. Its front looks out over the bed.
 */
const bridgeSide: Maker = (site) => {
  const { mason: m, rand } = site;
  const half = BRIDGE.long / 2;
  // The road over it rises a little; the parapet follows the middle of it.
  const deck = (x: number): number => site.ground(x, -2.75);
  const bed = site.ground(0, 2);
  const foot = bed - BRIDGE.foot;
  const spring = bed + BRIDGE.spring;
  const wall = (a: number, b: number, ya: number, yb: number): void => {
    const top = 0.1;
    m.polygon(
      [
        [a, ya, 0.3],
        [b, yb, 0.3],
        [b, deck(b) + top, 0.3],
        [a, deck(a) + top, 0.3],
      ],
      OLD_STONE,
    );
  };
  // Piers down to the bed, and between them what is over each arch.
  let pier = -half;
  for (const [at, wide] of ARCHES) {
    wall(pier, at - wide, foot, foot);
    pier = at + wide;
    const steps = 12;
    const edge = (i: number): [number, number] => {
      const angle = (i / steps) * Math.PI;
      return [at - Math.cos(angle) * wide, spring + Math.sin(angle) * wide * ARCH_RISE];
    };
    for (let i = 0; i < steps; i++) {
      const [[xa, ya], [xb, yb]] = [edge(i), edge(i + 1)];
      wall(xa, xb, ya, yb);
    }
  }
  wall(pier, half, foot, foot);
  for (const [at, wide] of ARCHES) {
    // The arch goes back into the dark, and a ring of cut stones stands out around it.
    m.box(
      at,
      foot,
      -0.55,
      wide * 2 + 0.1,
      spring - foot + wide * ARCH_RISE + 0.1,
      0.1,
      DARK,
      'post',
    );
    const stones = 9;
    const on = (i: number, r: number): P3 => {
      const angle = (i / stones) * Math.PI;
      return [
        at - Math.cos(angle) * wide * r,
        spring + Math.sin(angle) * wide * ARCH_RISE * r,
        0.36,
      ];
    };
    for (let i = 0; i < stones; i++) {
      const tint = darker('#ded4bc', 0.9 + rand() * 0.16);
      m.quad(on(i + 1, 1), on(i, 1), on(i, 1.24), on(i + 1, 1.24), { skin: 'ashlar', tint });
      const [p, q] = [on(i, 1), on(i + 1, 1)];
      m.quad(p, q, [q[0], q[1], -0.5], [p[0], p[1], -0.5], RUBBLE);
    }
    for (const way of [-1, 1]) {
      m.box(at + way * (wide + 0.2), foot, 0.3, 0.36, spring - foot, 0.5, OLD_STONE);
    }
  }
  // The parapet, in lengths, with one coping stone gone.
  const lengths = 8;
  for (let i = 0; i < lengths; i++) {
    const [a, b] = [-half + (i / lengths) * BRIDGE.long, -half + ((i + 1) / lengths) * BRIDGE.long];
    const [mid, slope] = [(a + b) / 2, (deck(b) - deck(a)) / (b - a)];
    m.placed(mid, (deck(a) + deck(b)) / 2, 0, [1, slope, 0], [0, 1, 0], () => {
      m.box(0, -0.4, 0, b - a + 0.02, 1.12, 0.5, RUBBLE, 'noBottom');
      // A kerb, and paving to the middle, over the earth that the road lies on.
      const kerb: Coat = { ...OLD_STONE, tint: '#b5a88f' };
      m.box(0, -0.5, -0.5, b - a + 0.02, 0.6, 0.56, kerb, 'noBottom');
      m.box(
        0,
        -0.5,
        -1.76,
        b - a + 0.02,
        0.54,
        2.02,
        { skin: 'rubble', tint: '#b9a27e' },
        'noBottom',
      );
      if (i !== 5) m.box(0, 0.72, 0, b - a - 0.03, 0.17, 0.66, OLD_STONE);
    });
  }
  for (const way of [-1, 1]) {
    const x = way * half;
    m.box(x, deck(x) - 1.2, 0, 0.8, 2.25, 0.85, OLD_STONE);
    m.box(x, deck(x) + 1.05, 0, 0.96, 0.18, 1, { ...OLD_STONE, tint: '#ded4bc' });
  }
  m.detail(() => {
    // Nettles where the water was.
    for (let i = 0; i < 9; i++) {
      const [x, z] = [(rand() - 0.5) * 11, 0.8 + rand() * 1.3];
      const green = site.pick(['#6d8f50', '#7f9a4a', '#5f8038']);
      bush(m, x, site.ground(x, z) + 0.1, z, 0.16 + rand() * 0.14, green, i);
    }
  });
};

/** A market stall with nothing on it: posts, a bare counter, and a rag of its old cloth. */
const bareStall: Maker = (site, style) => {
  const { mason: m } = site;
  const wood: Coat = { ...style.wood, tint: darker(style.wood.tint ?? '#ffffff', 1.12) };
  for (const x of [-1.5, 1.5]) {
    for (const z of [-0.85, 0.85]) {
      m.box(x, site.ground(x, z) - 0.2, z, 0.1, (z > 0 ? 2.15 : 2.45) + 0.2, 0.1, wood);
    }
    m.beam([x, 2.45, -0.85], [x, 2.15, 0.85], 0.08, wood);
  }
  for (const [y, z] of [
    [2.4, -0.85],
    [2.1, 0.85],
  ] as const) {
    m.beam([-1.55, y, z], [1.55, y, z], 0.08, wood);
  }
  m.box(0, 0.76, 0.3, 2.9, 0.07, 0.95, { skin: 'planks', tint: '#b59a76' });
  for (const x of [-1.2, 1.2]) m.box(x, 0, 0.3, 0.09, 0.76, 0.8, wood);
  m.detail(() => {
    m.thin(() => {
      const [cloth] = site.pick(style.cloths);
      const coat: Coat = { skin: 'cloth', tint: darker(cloth, 0.85), sway: 0.14 };
      m.quad([0.7, 1.35, 0.87], [1.35, 1.5, 0.87], [1.45, 2.12, 0.87], [0.6, 2.12, 0.87], coat);
    });
    if (site.chance(0.6)) crate(m, site.between(-0.9, 0.7), 0, -0.45, 0.55);
  });
};

/** The great scales of a grain market: a beam on a post, and two pans with nothing in them. */
const grainScales: Maker = (site, style) => {
  const { mason: m } = site;
  const { wood } = style;
  m.box(0, -0.3, 0, 2.7, 0.42, 1.5, OLD_STONE, 'noBottom');
  m.box(0, 0.1, 0, 0.24, 2.7, 0.24, wood);
  for (const way of [-1, 1]) m.beam([way * 0.75, 0.12, 0], [0, 1.05, 0], 0.14, wood);
  m.box(0, 2.72, 0, 0.34, 0.18, 0.34, IRON);
  m.box(0, 2.42, 0.15, 2.9, 0.16, 0.12, { ...wood, skin: 'timber' });
  m.box(0, 2.36, 0.22, 0.05, 0.34, 0.04, IRON);
  for (const way of [-1, 1]) {
    const x = way * 1.35;
    for (const [dx, dz] of [
      [-0.42, 0],
      [0.42, 0],
      [0, 0.42],
      [0, -0.42],
    ] as const) {
      m.beam([x, 2.42, 0.15], [x + dx, 0.88, 0.15 + dz], 0.025, IRON);
    }
    m.at(x, 0.72, 0.15, 0, () =>
      m.lathe(
        [
          [0.001, 0],
          [0.3, 0.02],
          [0.48, 0.16],
          [0.44, 0.16],
          [0.28, 0.07],
          [0.001, 0.06],
        ],
        12,
        { skin: 'iron', tint: '#b08a54' },
      ),
    );
  }
};

/** Planks nailed across what is behind them. Stands against a wall, two metres wide. */
const boarded: Maker = (site) => {
  const { mason: m, rand } = site;
  for (let i = 0; i < 4; i++) {
    const y = 0.45 + i * 0.52;
    const tilt = (rand() - 0.5) * 0.24;
    const tint = darker('#b89c78', 0.85 + rand() * 0.25);
    m.beam([-0.95, y - tilt, 0.05], [0.95, y + tilt, 0.05], 0.24, { skin: 'planks', tint }, 0.05);
    m.detail(() => {
      for (const way of [-1, 1])
        m.box(way * 0.8, y + way * tilt * 0.84 - 0.14, 0.085, 0.05, 0.05, 0.02, IRON);
    });
  }
};

/** A village pond, ringed with stones that somebody has scrubbed. */
const pond: Maker = (site) => {
  const { mason: m, rand } = site;
  const count = 26;
  const rim = (i: number, out: number): P3 => {
    const a = (i / count) * Math.PI * 2;
    const r = out * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 2));
    return [Math.cos(a) * 4 * r, 0.06, Math.sin(a) * 2.9 * r];
  };
  const low = Math.max(...Array.from({ length: count }, (_, i) => site.ground(...ends(rim(i, 1)))));
  const water = Array.from({ length: count }, (_, i): P3 => {
    const [x, , z] = rim(count - i, 0.97);
    return [x, low + 0.06, z];
  });
  m.polygon(water, { skin: 'water', tint: '#9db4ac' });
  for (let i = 0; i < count; i++) {
    const [x, , z] = rim(i, 1.03);
    m.at(x, low - 0.35, z, -(i / count) * Math.PI * 2, () =>
      m.box(0, 0, 0, 0.5, 0.52 + rand() * 0.05, 0.86, {
        skin: 'ashlar',
        tint: '#e6dfcc',
        low: 0.8,
      }),
    );
  }
  m.detail(() => {
    for (let i = 0; i < 5; i++) {
      const [x, z] = [-2.6 + rand() * 1.5, -1.2 + rand() * 1.2];
      m.at(x, low + 0.075, z, rand() * 6, () =>
        m.lathe(
          [
            [0.24, 0],
            [0.001, 0.012],
          ],
          7,
          { skin: 'plain', tint: '#6f9150' },
        ),
      );
    }
    for (const [x, z, turn] of [
      [1.2, 0.5, 0.6],
      [1.9, -0.1, 0.9],
    ] as const) {
      duck(m, x, low + 0.05, z, turn);
    }
  });
};

/** The two numbers of a point that lie on the ground. */
const ends = ([x, , z]: P3): [number, number] => [x, z];

/** A white duck on the water. */
function duck(m: Mason, x: number, y: number, z: number, turn: number): void {
  const white: Coat = { skin: 'plain', tint: '#f2eee2' };
  m.at(x, y, z, turn, () => {
    m.lathe(
      [
        [0.08, -0.03],
        [0.15, 0.06],
        [0.1, 0.16],
        [0.001, 0.19],
      ],
      7,
      white,
      { squash: 1.6 },
    );
    m.beam([0, 0.12, 0.18], [0, 0.32, 0.23], 0.07, white);
    m.box(0, 0.29, 0.25, 0.09, 0.09, 0.12, white);
    m.box(0, 0.3, 0.34, 0.06, 0.03, 0.09, { skin: 'plain', tint: '#dc9a34' });
  });
}

/** Split fish drying on poles, evenly spaced. */
const fishRack: Maker = (site) => {
  const { mason: m } = site;
  const pole: Coat = { skin: 'timber', tint: '#b8a284' };
  for (const x of [-1.6, 1.6]) {
    for (const way of [-1, 1]) {
      m.beam([x, site.ground(x, way * 0.75) - 0.2, way * 0.75], [x, 2.05, -way * 0.1], 0.09, pole);
    }
  }
  for (const [y, z] of [
    [1.9, 0],
    [1.35, 0.34],
    [1.35, -0.34],
  ] as const) {
    m.beam([-1.85, y, z], [1.85, y, z], 0.06, pole);
    m.thin(() => {
      for (let x = -1.45; x <= 1.46; x += 0.29) {
        const tint = site.pick(['#c9c0a8', '#b8ac92', '#d6cdb6']);
        for (const way of [-1, 1]) {
          m.polygon(
            [
              [x - 0.03, y - 0.5, z + way * 0.05],
              [x + 0.03, y - 0.5, z + way * 0.05],
              [x + 0.09, y - 0.3, z + way * 0.06],
              [x + 0.05, y, z],
              [x - 0.05, y, z],
              [x - 0.09, y - 0.3, z + way * 0.06],
            ],
            { skin: 'plain', tint, low: 0.75, sway: 0.02 },
          );
        }
      }
    });
  }
};

/** A small boat turned keel up on two logs, with its oars under it. */
const boat: Maker = (site) => {
  const { mason: m } = site;
  const paint = site.pick(['#5c7f92', '#c9bfa4', '#7d9478']);
  for (const x of [-1, 1]) m.box(x, site.ground(x, 0) - 0.1, 0, 0.2, 0.32, 1.5, WOOD);
  const steps = 8;
  const ring = (i: number): P3[] => {
    const t = (i / steps) * 2 - 1;
    const wide = 0.72 * Math.sqrt(Math.max(0.004, 1 - Math.abs(t) ** 2.6));
    const high = 0.62 - 0.1 * t * t;
    return [
      [t * 1.95, 0.22, wide],
      [t * 1.95, 0.22 + high * 0.55, wide * 0.86],
      [t * 1.9, 0.22 + high, 0.03],
      [t * 1.9, 0.22 + high, -0.03],
      [t * 1.95, 0.22 + high * 0.55, -wide * 0.86],
      [t * 1.95, 0.22, -wide],
    ];
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [ring(i), ring(i + 1)];
    for (let k = 0; k < 5; k++) {
      const coat: Coat =
        k === 2 ? WOOD : { skin: 'planks', tint: k === 0 || k === 4 ? darker(paint, 0.86) : paint };
      m.quad(a[k] as P3, b[k] as P3, b[k + 1] as P3, a[k + 1] as P3, coat);
    }
  }
  m.beam([-1.5, 0.1, 1], [1.4, 0.12, 1.05], 0.06, WOOD);
};

/** A goat on its peg, standing, grazing, or lying down. */
const goat: Maker = (site) => {
  const { mason: m } = site;
  const tint = site.pick(['#ece4d2', '#d8cbb0', '#8a7258', '#c9b492', '#5f5246']);
  const coat: Coat = { skin: 'cloth', tint, low: 0.75 };
  const dark: Coat = { skin: 'plain', tint: darker(tint, 0.6) };
  const lies = site.chance(0.3);
  const grazes = !lies && site.chance(0.55);
  const size = site.between(0.82, 1.05);
  m.at(0, lies ? -0.36 * size : 0, 0, 0, () => {
    // Body, chest, and belly, from tail to shoulders.
    m.placed(0, 0.62 * size, -0.44 * size, [1, 0, 0], [0, 0, 1], () =>
      m.lathe(
        [
          [0.001, -0.03],
          [0.13 * size, 0],
          [0.175 * size, 0.1 * size],
          [0.182 * size, 0.72 * size],
          [0.13 * size, 0.84 * size],
          [0.001, 0.88 * size],
        ],
        8,
        coat,
      ),
    );
    if (!lies) {
      for (const x of [-0.1, 0.1]) {
        for (const z of [-0.36, 0.28]) m.box(x * size, 0, z * size, 0.075, 0.46 * size, 0.08, coat);
      }
    }
    const [hy, hz] = grazes ? [0.14, 0.72] : [0.98, 0.6];
    m.beam([0, 0.68 * size, 0.32 * size], [0, hy * size + 0.06, hz * size - 0.06], 0.14, coat);
    m.box(0, hy * size - 0.02, hz * size, 0.13, 0.16, 0.28, coat);
    m.detail(() => {
      for (const way of [-1, 1]) {
        m.beam(
          [way * 0.05, hy * size + 0.12, hz * size - 0.08],
          [way * 0.1, hy * size + 0.3, hz * size - 0.24],
          0.035,
          dark,
        );
        m.box(way * 0.12, hy * size + 0.06, hz * size - 0.08, 0.12, 0.04, 0.06, coat);
      }
      m.box(0, hy * size - 0.12, hz * size + 0.08, 0.04, 0.12, 0.04, dark);
      m.beam([0, 0.74 * size, -0.44 * size], [0, 0.9 * size, -0.54 * size], 0.06, coat);
    });
  });
  peg(m, 0.75, site.ground(0.75, 0.2), 0.2);
  m.detail(() => m.beam([0.75, 0.1, 0.2], [0.1, 0.5 * size, 0.38 * size], 0.025, ROPE));
};

/** A tethering peg, driven into the ground. */
function peg(m: Mason, x: number, y: number, z: number): void {
  m.box(x, y - 0.2, z, 0.08, 0.52, 0.08, { skin: 'timber', tint: '#c4a47c' });
}

/** A peg with nothing on it, and grass that has been grazed in a ring. */
const emptyPeg: Maker = (site) => {
  peg(site.mason, 0, site.ground(0, 0), 0);
  site.mason.detail(() => {
    site.mason.beam([0, 0.18, 0], [0.3, 0.02, 0.24], 0.03, ROPE);
  });
};

/** Turf laid new and very square, greener than what is around it. */
const newTurf: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-1.2, 0, 1.2]) {
    for (const z of [-1.2, 0, 1.2]) {
      const y = site.ground(x, z);
      const tint = site.pick(['#b9e07a', '#a8d66c', '#c4e68a']);
      m.box(x, y - 0.1, z, 1.15, 0.15, 1.15, { skin: 'turf', tint }, 'noBottom');
    }
  }
};

/** A bucket, with a scrubbing brush laid across it. */
const bucket: Maker = ({ mason: m }) => {
  m.lathe(
    [
      [0.16, -0.03],
      [0.21, 0.32],
      [0.18, 0.32],
      [0.17, 0.24],
      [0.001, 0.24],
    ],
    9,
    (ring) =>
      ring > 2 ? { skin: 'water' } : { skin: 'planks', tint: '#b8946a', upright: true, low: 0.8 },
  );
  m.box(0.02, 0.33, 0, 0.34, 0.05, 0.09, WOOD);
};

/** Everything that only the neighbours of Ashfield have, by kind. */
export const NEIGHBOURS = {
  'bridge-side': bridgeSide,
  'bare-stall': bareStall,
  'grain-scales': grainScales,
  boarded,
  pond,
  'fish-rack': fishRack,
  boat,
  goat,
  'empty-peg': emptyPeg,
  'new-turf': newTurf,
  bucket,
} satisfies Partial<Record<FixtureKind, Maker>>;
