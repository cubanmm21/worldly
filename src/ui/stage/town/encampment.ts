/**
 * An army's things: tents, a pavilion, banners on lances, horse lines, fires,
 * stores, and what stands by a checkpoint; and the little a hidden camp has.
 * Each is one entry in `ARMY`, which fixtures.ts adds to its own table. They
 * stand at the middle of the current frame, facing +z, on the ground.
 *
 * Canvas is laid with `thin`, because its inside is seen as well.
 *
 * Depends on: the building kit (mason, parts, clutter, site, style).
 */
import type { FixtureKind } from '../../../core/townPlan';
import { barrel, crate, heap, sack, WOOD } from './clutter';
import { darker, type Coat, type P3 } from './mason';
import { banner, flag, IRON, lantern } from './parts';
import type { Site } from './site';
import type { Style } from './style';

/** The army's crimson, as cloth is dyed with it. */
const CRIMSON = '#8f2a28';
const CANVAS = ['#d8ccb0', '#cfc3a8', '#e0d5bb', '#c9bda4'] as const;
const POLE: Coat = { skin: 'timber', tint: '#a58a68' };
const GOLD: Coat = { skin: 'gold' };
const ROPE: Coat = { skin: 'cloth', tint: '#b09a70' };
/** Inside a tent: dark, or with a candle burning. */
const inside = (isLit: boolean): Coat =>
  isLit ? { skin: 'glow', tint: '#8f5f36', lit: 0.35 } : { skin: 'cloth', tint: '#3a322a' };

type Maker = (site: Site, style: Style) => void;

/** A rope from a tent down to a peg. */
function guy(site: Site, from: P3, x: number, z: number): void {
  const { mason: m } = site;
  const y = site.ground(x, z);
  m.beam(from, [x, y + 0.04, z], 0.025, ROPE, 0.025, 'sides');
  m.box(x, y - 0.1, z, 0.05, 0.22, 0.05, POLE, 'sides');
}

/** A soldiers' tent: canvas over a ridge pole, closed behind, with one flap tied back. */
const tent: Maker = (site) => {
  const { mason: m } = site;
  const canvas: Coat = { skin: 'cloth', tint: site.pick(CANVAS), low: 0.78 };
  const [half, front, top] = [1.28, 1.66, 2.05 + site.between(-0.05, 0.05)];
  const eave = 0.42;
  const low = (x: number, z: number): number => site.ground(x, z) - 0.06;
  m.thin(() => {
    for (const way of [-1, 1]) {
      const x = way * half;
      // The low wall, dyed along its foot, and the slope, which hangs a little.
      m.quad(
        [x * 1.04, low(x, front), front],
        [x * 1.04, low(x, -front), -front],
        [x, eave, -front],
        [x, eave, front],
        { ...canvas, tint: darker(CRIMSON, 1.05) },
      );
      const [mx, my] = [x * 0.49, eave + (top - eave) * 0.46];
      for (const [z0, z1] of [
        [front, 0],
        [0, -front],
      ] as const) {
        const [y0, y1] = [z0 === 0 ? top - 0.05 : top, z1 === 0 ? top - 0.05 : top];
        m.quad([x, eave, z0], [x, eave, z1], [mx, my, z1], [mx, my, z0], canvas);
        m.quad([mx, my, z0], [mx, my, z1], [0, y1, z1], [0, y0, z0], canvas);
      }
    }
    m.polygon(
      [
        [half, low(half, -front), -front],
        [-half, low(-half, -front), -front],
        [-half, eave, -front],
        [0, top, -front],
        [half, eave, -front],
      ],
      canvas,
    );
    const dark = front - 0.12;
    m.polygon(
      [
        [-half * 0.94, low(-1, dark), dark],
        [half * 0.94, low(1, dark), dark],
        [half * 0.94, eave, dark],
        [0, top - 0.08, dark],
        [-half * 0.94, eave, dark],
      ],
      inside(site.chance(0.4)),
    );
    const side = site.chance(0.5) ? 1 : -1;
    const flap: Coat = { ...canvas, tint: darker(canvas.tint ?? '#ffffff', 0.93) };
    // One flap closed, one drawn aside.
    m.polygon(
      [
        [0, low(0, front), front + 0.02],
        [side * half, low(side, front), front],
        [side * half, eave, front],
        [0, top, front],
      ],
      flap,
    );
    m.polygon(
      [
        [-side * half * 0.72, low(-side, front), front + 0.16],
        [-side * half, low(-side, front), front],
        [-side * half, eave, front],
        [0, top, front],
      ],
      flap,
    );
  });
  for (const z of [front - 0.03, -front + 0.03]) {
    m.box(0, -0.1, z, 0.07, top + 0.22, 0.07, POLE, 'sides');
    guy(site, [0, top, z], 0, z * 1.58);
  }
};

/** A round tent on one pole, with a dyed edge: an officer's. */
const bellTent: Maker = (site) => {
  const { mason: m } = site;
  const canvas: Coat = { skin: 'cloth', tint: '#ded3ba', low: 0.8 };
  const foot = Math.min(
    site.ground(2, 0),
    site.ground(-2, 0),
    site.ground(0, 2),
    site.ground(0, -2),
    0,
  );
  const [r, wall, top] = [2.15, 1.35, 3.5];
  m.lathe(
    [
      [r, foot - 0.1],
      [r, wall],
    ],
    12,
    canvas,
    { sharp: true },
  );
  m.lathe(
    [
      [r + 0.14, wall - 0.3],
      [r + 0.16, wall],
      [r * 0.5, wall + (top - wall) * 0.46],
      [0.05, top],
    ],
    12,
    (ring) => (ring === 0 ? { skin: 'cloth', tint: CRIMSON } : canvas),
    { sharp: true },
  );
  // The way in stands out from the round wall under a small hood.
  const z = r + 0.05;
  const y = site.ground(0, z) - 0.05;
  m.polygon(
    [
      [-0.5, y, z],
      [0.5, y, z],
      [0.5, wall - 0.1, z],
      [-0.5, wall - 0.1, z],
    ],
    inside(true),
  );
  m.thin(() => {
    for (const way of [-1, 1]) {
      m.quad(
        [way * 0.3, y, z + 0.1],
        [way * 0.72, y, z + 0.02],
        [way * 0.66, wall, z - 0.02],
        [way * 0.5, wall, z + 0.06],
        { ...canvas, tint: '#d2c6ab' },
      );
    }
    m.quad(
      [-0.8, wall + 0.02, z + 0.5],
      [0.8, wall + 0.02, z + 0.5],
      [0.62, wall + 0.42, z - 0.5],
      [-0.62, wall + 0.42, z - 0.5],
      {
        skin: 'cloth',
        tint: CRIMSON,
        sway: 0.03,
      },
    );
  });
  for (const x of [-0.78, 0.78]) m.beam([x, y, z + 0.5], [x, wall + 0.02, z + 0.5], 0.05, POLE);
  m.box(0, top - 0.1, 0, 0.09, 0.4, 0.09, POLE);
  m.box(0, top + 0.3, 0, 0.16, 0.16, 0.16, GOLD);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    if (dz > 0.8) continue;
    guy(site, [dx * r, wall, dz * r], dx * (r + 1.1), dz * (r + 1.1));
  }
  lantern(site, 0.95, wall + 0.25, z + 0.5, 0.22);
};

/** The commander's: panelled walls, a hipped roof with a gold-edged fringe, and an open porch. */
const pavilion: Maker = (site) => {
  const { mason: m } = site;
  const [w, d, wall, top] = [4.5, 3, 2.35, 4.7];
  const ridge = 1.7;
  const pale: Coat = { skin: 'cloth', tint: '#e4d9bf', low: 0.8 };
  const dyed: Coat = { skin: 'cloth', tint: CRIMSON, low: 0.8 };
  const low = -0.45;
  m.box(0, low, 0, w * 2 + 0.1, 0.47, d * 2 + 0.1, { skin: 'planks', tint: '#a88a64' });
  /** One wall in upright panels, crimson and pale by turns. */
  const panels = (long: number, out: number, skip?: number): void => {
    const count = Math.round((long * 2) / 0.9);
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [-long + (i * long * 2) / count, -long + ((i + 1) * long * 2) / count];
      if (skip !== undefined && Math.abs((x0 + x1) / 2) < skip) continue;
      m.quad([x0, 0, out], [x1, 0, out], [x1, wall, out], [x0, wall, out], i % 2 ? pale : dyed);
    }
  };
  panels(w, d, 1);
  for (const [turn, long, out] of [
    [Math.PI / 2, d, w],
    [Math.PI, w, d],
    [-Math.PI / 2, d, w],
  ] as const) {
    m.at(0, 0, 0, turn, () => panels(long, out));
  }
  // Warm light within, behind the open front.
  m.quad([-1, 0.02, d - 0.5], [1, 0.02, d - 0.5], [1, wall, d - 0.5], [-1, wall, d - 0.5], {
    skin: 'glow',
    tint: '#d89a54',
    lit: 0.3,
  });
  const over = 0.22;
  const roof = (points: readonly [P3, P3, P3, P3], coat: Coat): void => m.quad(...points, coat);
  const [ex, ez] = [w + over, d + over];
  const slope: Coat = { skin: 'cloth', tint: '#dccfb2' };
  // Each slope hangs inward a little halfway up.
  const mid = (a: number, b: number): number => a + (b - a) * 0.52;
  const my = wall + (top - wall) * 0.42;
  for (const way of [1, -1]) {
    m.at(0, 0, 0, way === 1 ? 0 : Math.PI, () => {
      const [hx, hz] = [mid(ex, ridge), mid(ez, 0)];
      roof(
        [
          [-ex, wall, ez],
          [ex, wall, ez],
          [hx, my, hz],
          [-hx, my, hz],
        ],
        slope,
      );
      roof(
        [
          [-hx, my, hz],
          [hx, my, hz],
          [ridge, top, 0],
          [-ridge, top, 0],
        ],
        slope,
      );
      roof(
        [
          [ex, wall, ez],
          [ex, wall, -ez],
          [hx, my, -hz],
          [hx, my, hz],
        ],
        dyed,
      );
      roof(
        [
          [hx, my, hz],
          [hx, my, -hz],
          [ridge, top, 0],
          [ridge, top, 0],
        ],
        dyed,
      );
    });
  }
  /** A fringe of tongues below an edge, with a gold hem along it. */
  const fringe = (long: number, z: number, y: number): void => {
    m.box(0, y - 0.07, z, long * 2, 0.08, 0.05, GOLD);
    const count = Math.round((long * 2) / 0.62);
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [-long + (i * long * 2) / count, -long + ((i + 1) * long * 2) / count];
      const hang: Coat = { skin: 'cloth', tint: i % 2 ? '#e0d4b8' : CRIMSON, sway: 0.04 };
      const middle = (x0 + x1) / 2;
      m.quad([x0, y - 0.3, z], [middle, y - 0.46, z], [middle, y, z], [x0, y, z], hang);
      m.quad([middle, y - 0.46, z], [x1, y - 0.3, z], [x1, y, z], [middle, y, z], hang);
    }
  };
  const [porch, side, lip] = [3.3, 3.1, 2.55];
  m.thin(() => {
    for (const [turn, long, out] of [
      [0, ex, ez],
      [Math.PI / 2, ez, ex],
      [Math.PI, ex, ez],
      [-Math.PI / 2, ez, ex],
    ] as const) {
      m.at(0, 0, 0, turn, () => fringe(long, out + 0.02, wall));
    }
    // The porch roof, in stripes.
    const stripes = 7;
    for (let i = 0; i < stripes; i++) {
      const [x0, x1] = [-side + (i * side * 2) / stripes, -side + ((i + 1) * side * 2) / stripes];
      const coat = i % 2 ? slope : { ...dyed, low: 1 };
      const [z0, z1, zm] = [d + porch, d + 0.1, d + porch * 0.5];
      m.quad([x0, lip, z0], [x1, lip, z0], [x1, lip + 0.1, zm], [x0, lip + 0.1, zm], coat);
      m.quad([x0, lip + 0.1, zm], [x1, lip + 0.1, zm], [x1, 2.95, z1], [x0, 2.95, z1], coat);
    }
    fringe(side, d + porch, lip);
  });
  for (const x of [-side, side]) {
    const z = d + porch;
    m.box(x, site.ground(x, z) - 0.2, z, 0.12, lip - site.ground(x, z) + 0.2, 0.12, POLE);
    m.box(x, lip, z, 0.18, 0.18, 0.18, GOLD);
    guy(site, [x, lip, z], x * 1.25, z + 1.1);
    lantern(site, x * 0.86, lip - 0.12, z - 0.35, 0.3);
  }
  for (const way of [-1, 1]) flag(m, way * ridge, top - 0.1, 0, 2.3, 'army', CRIMSON, POLE);
};

/** An awning on four poles, open all round, for stores and work. */
const fly: Maker = (site) => {
  const { mason: m } = site;
  const canvas: Coat = { skin: 'cloth', tint: '#cabd9f' };
  const [w, d] = [2.6, 1.9];
  m.thin(() => {
    for (const way of [-1, 1]) {
      m.quad([-w, 2.05, way * d], [w, 2.05, way * d], [w, 2.75, 0], [-w, 2.75, 0], canvas);
      m.quad([-w, 1.82, way * d], [w, 1.82, way * d], [w, 2.05, way * d], [-w, 2.05, way * d], {
        skin: 'cloth',
        tint: CRIMSON,
        sway: 0.04,
      });
    }
  });
  for (const x of [-w, w]) {
    for (const z of [-d, d]) {
      const y = site.ground(x, z) - 0.2;
      m.box(x, y, z, 0.08, 2.05 - y, 0.08, POLE, 'sides');
      guy(site, [x, 2.05, z], x * 1.28, z * 1.45);
    }
  }
  m.beam([-w, 2.72, 0], [w, 2.72, 0], 0.07, POLE);
};

/** A banner hanging from a crossbar on a lance. */
const standard: Maker = (site) => {
  const { mason: m } = site;
  m.box(0, -0.3, 0, 0.09, 4.7, 0.09, { skin: 'timber', tint: '#6d4a38' }, 'sides');
  m.at(0, 4.4, 0, 0, () =>
    m.lathe(
      [
        [0.05, 0],
        [0.1, 0.16],
        [0.001, 0.55],
      ],
      4,
      { skin: 'iron', tint: '#c8ccd2' },
      { sharp: true },
    ),
  );
  m.box(0, 4.24, 0, 0.17, 0.13, 0.17, GOLD);
  banner(m, 0, 4.05, 0.95, 2.05, 'army', CRIMSON, 0.1);
  // A mound of stones holds its foot.
  for (const [x, z] of [
    [0.16, 0.12],
    [-0.17, 0.06],
    [0, -0.18],
  ] as const) {
    m.box(x, site.ground(x, z) - 0.06, z, 0.24, 0.2, 0.22, { skin: 'boulders', tint: '#d0c8b8' });
  }
};

/** A rail to tie horses to, with hay before it. */
const horseLine: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-3, 0, 3]) {
    m.box(x, site.ground(x, 0) - 0.35, 0, 0.16, 1.55, 0.16, POLE);
    m.beam([x, 0.9, 0], [x, site.ground(x, -0.5), -0.5], 0.08, POLE);
  }
  m.beam([-3.2, 1.08, 0.02], [3.2, 1.08, 0.02], 0.13, POLE);
  for (let i = 0; i < 5; i++) {
    const x = -2.5 + i * 1.22 + site.between(-0.2, 0.2);
    m.box(x, 0.99, 0.03, 0.09, 0.2, 0.2, ROPE, 'sides');
    if (i % 2) m.beam([x, 1, 0.1], [x + 0.1, 0.5, 0.14], 0.03, ROPE, 0.03, 'sides');
  }
  for (const x of [-2.1, 0.7, 2.3]) {
    const size = site.between(0.8, 1.15);
    m.at(x, site.ground(x, 0.45) - 0.05, 0.42, x, () =>
      m.lathe(
        [
          [0.55 * size, 0],
          [0.42 * size, 0.24 * size],
          [0.001, 0.4 * size],
        ],
        7,
        { skin: 'thatch', tint: '#f0dca0', low: 0.75 },
        { sharp: true, squash: 0.8 },
      ),
    );
  }
};

/** Flames of three leaning cones. They burn day and night. */
function flames(site: Site, y: number, size: number): void {
  const { mason: m } = site;
  for (const [x, z, tall] of [
    [0, 0, 1],
    [0.16, 0.1, 0.7],
    [-0.14, 0.08, 0.6],
  ] as const) {
    m.at(x * size, y, z * size, x * 9, () =>
      m.lathe(
        [
          [0.2 * size, 0],
          [0.15 * size, 0.24 * size * tall],
          [0.001, 0.75 * size * tall],
        ],
        5,
        { skin: 'fire', lit: 1, tint: '#ffd9a0' },
        { sharp: true },
      ),
    );
  }
}

/** A cook fire in a ring of stones, under a kettle on three poles. */
const cookFire: Maker = (site) => {
  const { mason: m } = site;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * 0.62, Math.cos(a) * 0.62];
    m.at(x, site.ground(x, z) - 0.08, z, a, () =>
      m.box(0, 0, 0, 0.36, site.between(0.24, 0.34), 0.24, {
        skin: 'boulders',
        tint: '#a89f94',
        low: 0.6,
      }),
    );
  }
  m.at(0, 0, 0, 0.4, () =>
    m.lathe(
      [
        [0.52, 0],
        [0.001, 0.1],
      ],
      8,
      { skin: 'fire', lit: 1, tint: '#9a4a30' },
    ),
  );
  for (const a of [0.3, 1.7, 2.8]) {
    const [x, z] = [Math.sin(a) * 0.45, Math.cos(a) * 0.45];
    m.beam([x, 0.06, z], [-x * 0.7, 0.24, -z * 0.7], 0.12, { skin: 'bark', tint: '#7a6a5c' });
  }
  flames(site, 0.1, 0.95);
  for (const a of [0, 2.1, 4.2]) {
    const [x, z] = [Math.sin(a) * 0.82, Math.cos(a) * 0.82];
    m.beam([x, site.ground(x, z) - 0.05, z], [-x * 0.08, 1.85, -z * 0.08], 0.06, POLE);
  }
  m.beam([0, 1.8, 0], [0, 1.2, 0], 0.03, IRON);
  m.at(0, 0.82, 0, 0, () =>
    m.lathe(
      [
        [0.14, 0],
        [0.3, 0.12],
        [0.31, 0.3],
        [0.24, 0.4],
        [0.001, 0.36],
      ],
      9,
      IRON,
    ),
  );
  site.lamp(0, 1, 0);
  site.smoke(0, 1.3, 0);
};

/** An iron basket of coals on legs. */
const brazier: Maker = (site) => {
  const { mason: m } = site;
  for (const a of [0.5, 2.6, 4.7]) {
    const [x, z] = [Math.sin(a) * 0.3, Math.cos(a) * 0.3];
    m.beam([x, site.ground(x, z) - 0.05, z], [x * 0.6, 0.72, z * 0.6], 0.05, IRON);
  }
  m.lathe(
    [
      [0.16, 0.62],
      [0.32, 0.92],
      [0.27, 0.92],
      [0.001, 0.84],
    ],
    8,
    (ring) => (ring === 2 ? { skin: 'fire', lit: 1 } : IRON),
  );
  flames(site, 0.84, 0.62);
  site.lamp(0, 1.25, 0);
};

/** What feeds a camp: crates, barrels, and sacks in a stack, half under a cloth. */
const stores: Maker = (site) => {
  const { mason: m } = site;
  const at = (x: number, z: number): number => site.ground(x, z) - 0.04;
  for (const [x, z, size] of [
    [-1.55, -0.55, 0.95],
    [-0.55, -0.6, 0.9],
    [-1.5, 0.45, 0.8],
  ] as const) {
    crate(m, x, at(x, z), z, size);
  }
  crate(m, -1.1, at(-1, -0.5) + 0.67, -0.55, 0.8);
  barrel(m, 0.4, at(0.4, -0.6), -0.6);
  barrel(m, 1.1, at(1.1, -0.65), -0.65, 0.95);
  barrel(m, 0.75, at(0.75, -0.6) + 0.9, -0.6, 0.8);
  sack(m, 0.35, at(0.35, 0.4), 0.4);
  sack(m, 0.95, at(0.95, 0.3), 0.3, 1.1);
  sack(m, 1.6, at(1.6, 0.2), 0.2, 0.95);
  sack(m, -0.55, at(-0.55, 0.45), 0.45, 0.9);
  m.thin(() =>
    m.quad([-2.06, 0.66, 0.02], [-0.5, 0.7, 0.02], [-0.6, 1.3, -1], [-1.72, 1.3, -1], {
      skin: 'cloth',
      tint: '#a59878',
    }),
  );
};

/** Pole arms and shields on a rack. */
const rack: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-0.95, 0.95]) {
    m.beam([x, site.ground(x, 0.28) - 0.1, 0.28], [x, 1.25, 0], 0.09, POLE);
    m.beam([x, site.ground(x, -0.28) - 0.1, -0.28], [x, 1.25, 0], 0.09, POLE);
  }
  m.beam([-1.05, 1.18, 0], [1.05, 1.18, 0], 0.09, POLE);
  for (let i = 0; i < 6; i++) {
    const x = -0.8 + i * 0.32 + site.between(-0.04, 0.04);
    const top = site.between(2.1, 2.3);
    m.beam([x, 0, 0.34], [x, top, -0.14], 0.045, { skin: 'timber', tint: '#8a6a4c' });
    m.beam([x, top - 0.02, -0.14], [x, top + 0.34, -0.21], 0.05, {
      skin: 'iron',
      tint: '#d0d4da',
    });
  }
  for (const x of [-0.5, 0.42]) {
    m.placed(x, 0.42, 0.36, [1, 0, 0], [0, 0.94, -0.34], () => {
      m.box(0, -0.3, 0, 0.52, 0.66, 0.05, { skin: 'painted', tint: CRIMSON });
      m.box(0, -0.02, 0.04, 0.14, 0.14, 0.04, GOLD);
    });
  }
};

/** A post to strike at, wound with straw. */
const pell: Maker = ({ mason: m }) => {
  m.box(0, -0.4, 0, 0.2, 2.25, 0.2, { skin: 'timber', tint: '#8f7352' });
  m.lathe(
    [
      [0.2, 0.75],
      [0.25, 0.95],
      [0.23, 1.45],
      [0.12, 1.55],
    ],
    7,
    { skin: 'thatch', tint: '#e4cf98' },
    { sharp: true },
  );
  m.beam([-0.5, 1.6, 0], [0.5, 1.62, 0], 0.1, WOOD);
  for (const y of [0.85, 1.3]) m.box(0, y, 0, 0.5, 0.05, 0.5, ROPE, 'sides');
};

/** A trestle table of the given size, and what lies on it. */
const trestle =
  (width: number, depth: number, laid: (site: Site, top: number) => void): Maker =>
  (site) => {
    const { mason: m } = site;
    const top = 0.84;
    m.box(0, top - 0.07, 0, width, 0.07, depth, { skin: 'planks', tint: '#b8946c' });
    for (const x of [-width / 2 + 0.3, width / 2 - 0.3]) {
      for (const way of [-1, 1]) {
        const z = way * depth * 0.42;
        m.beam([x, site.ground(x, z) - 0.05, z], [x, top - 0.06, -z * 0.3], 0.07, POLE);
      }
    }
    laid(site, top);
  };

/** Where goods are signed for: ledger, papers, and a strongbox, over a crimson cloth. */
const table = trestle(2.1, 0.85, (site, y) => {
  const { mason: m } = site;
  m.box(0, y, 0, 1.3, 0.012, 0.9, { skin: 'cloth', tint: CRIMSON }, 'noBottom');
  m.thin(() =>
    m.quad(
      [-0.65, y - 0.42, 0.45],
      [0.65, y - 0.42, 0.45],
      [0.65, y + 0.01, 0.45],
      [-0.65, y + 0.01, 0.45],
      {
        skin: 'cloth',
        tint: CRIMSON,
        sway: 0.02,
      },
    ),
  );
  // An open book, facing whoever sits behind.
  m.box(0.02, y + 0.01, -0.05, 0.52, 0.05, 0.36, { skin: 'plain', tint: '#5a3a28' });
  for (const way of [-1, 1]) {
    m.box(0.02 + way * 0.125, y + 0.055, -0.05, 0.23, 0.02, 0.32, {
      skin: 'plain',
      tint: '#eee2c4',
    });
  }
  for (const [x, z] of [
    [-0.45, 0.12],
    [-0.42, -0.2],
  ] as const) {
    m.box(x, y + 0.012, z, 0.22, 0.015, 0.28, { skin: 'plain', tint: '#e6d8b4' });
  }
  m.box(0.8, y, 0, 0.38, 0.26, 0.28, { skin: 'planks', tint: '#8a6440' });
  m.box(0.8, y + 0.1, 0.145, 0.1, 0.12, 0.02, GOLD);
  m.box(-0.85, y, -0.1, 0.07, 0.16, 0.07, { skin: 'plain', tint: '#2f3034' });
});

/** The commander's map, held down at its corners, with a lantern beside it. */
const mapTable = trestle(2.3, 1.3, (site, y) => {
  const { mason: m } = site;
  m.box(0, y, 0, 1.7, 0.012, 1, { skin: 'plain', tint: '#dcc898' }, 'noBottom');
  const ink: Coat = { skin: 'plain', tint: '#7a5a3c' };
  // A river, roads, and a few places: only shapes.
  const line = (points: readonly (readonly [number, number])[], coat: Coat): void => {
    points.forEach(([x, z], i) => {
      const next = points[i + 1];
      if (next) m.beam([x, y + 0.014, z], [next[0], y + 0.014, next[1]], 0.006, coat, 0.025);
    });
  };
  line(
    [
      [-0.7, -0.4],
      [-0.35, -0.1],
      [-0.2, 0.2],
      [0.1, 0.42],
    ],
    { skin: 'plain', tint: '#5f7f8a' },
  );
  line(
    [
      [-0.1, -0.44],
      [0, 0],
      [0.5, 0.1],
      [0.75, 0.34],
    ],
    ink,
  );
  line(
    [
      [0, 0],
      [-0.55, 0.3],
    ],
    ink,
  );
  for (const [x, z, tint] of [
    [0, 0, CRIMSON],
    [0.5, 0.1, CRIMSON],
    [-0.55, 0.3, '#3c4a5c'],
    [0.3, -0.3, '#3c4a5c'],
  ] as const) {
    m.box(x, y + 0.012, z, 0.07, 0.12, 0.07, { skin: 'plain', tint });
  }
  m.box(-0.98, y, 0.3, 0.2, 0.3, 0.2, { skin: 'glow', lit: 0.85, tint: '#ffd890' }, 'sides');
  m.box(-0.98, y + 0.3, 0.3, 0.24, 0.05, 0.24, IRON);
  site.lamp(-0.98, y + 0.4, 0.3);
});

/** A trestle across half a road, in the army's colours. */
const barrier: Maker = (site) => {
  const { mason: m } = site;
  for (const x of [-0.8, 0.8]) {
    for (const way of [-1, 1]) {
      const z = way * 0.34;
      m.beam([x, site.ground(x, z) - 0.1, z], [x, 1.12, -z * 0.35], 0.1, POLE);
    }
  }
  const parts = 6;
  for (let i = 0; i < parts; i++) {
    const [x0, x1] = [-1.12 + (i * 2.24) / parts, -1.12 + ((i + 1) * 2.24) / parts];
    m.beam([x0, 0.98, 0], [x1, 0.98, 0], 0.15, {
      skin: 'painted',
      tint: i % 2 ? '#e6dcc4' : CRIMSON,
    });
  }
};

/** Sharpened stakes leaning outward along a rail. */
const stakes: Maker = (site) => {
  const { mason: m } = site;
  m.beam([-1.5, 0.52, -0.02], [1.5, 0.52, -0.02], 0.11, POLE);
  for (let i = 0; i < 7; i++) {
    const x = -1.35 + i * 0.45;
    const back = site.ground(x, -0.45);
    const tip: P3 = [x + site.between(-0.07, 0.07), 1.12 + site.between(-0.08, 0.1), 0.55];
    m.beam([x, back - 0.15, -0.5], tip, 0.1, { skin: 'planks', tint: '#c8aa80', upright: true });
  }
};

/** Chains across a pair of doors, with a seal of crimson wax where they meet. */
const seal: Maker = ({ mason: m }) => {
  for (const way of [-1, 1]) {
    m.beam([way * 1.35, 0.75, 0.05], [-way * 1.35, 1.95, 0.05], 0.07, IRON, 0.05);
  }
  m.placed(0, 1.35, 0.08, [1, 0, 0], [0, 0, 1], () => {
    m.lathe(
      [
        [0.23, 0],
        [0.21, 0.05],
        [0.001, 0.05],
      ],
      10,
      { skin: 'plain', tint: '#a02420' },
    );
    m.lathe(
      [
        [0.11, 0.04],
        [0.09, 0.075],
        [0.001, 0.075],
      ],
      8,
      { skin: 'plain', tint: '#c23a30' },
    );
  });
  m.box(0.02, 0.62, 0.08, 0.42, 0.52, 0.015, { skin: 'plain', tint: '#e8dcba' });
  for (let i = 0; i < 5; i++) {
    m.box(0, 1.02 - i * 0.075, 0.09, 0.28 - (i % 2) * 0.07, 0.018, 0.01, {
      skin: 'plain',
      tint: '#6a543c',
    });
  }
};

/** A piece of an old field wall: loose courses of flat stones, some fallen from its top. */
const drystone: Maker = (site) => {
  const { mason: m } = site;
  const tints = ['#c4c0b0', '#aca899', '#b8b2a0', '#d0cabb'] as const;
  const low = Math.min(site.ground(-1.6, 0), site.ground(1.6, 0));
  let y = low - 0.25;
  for (let course = 0; course < 5; course++) {
    const tall = course === 0 ? 0.5 : site.between(0.19, 0.27);
    const deep = 0.7 - course * 0.055;
    let x = -1.7 + site.between(0, 0.15);
    while (x < 1.5) {
      const long = site.between(0.4, 0.72);
      // The upper courses have gaps, where stones have come down.
      if (course < 3 || site.chance(course === 3 ? 0.75 : 0.35)) {
        m.at(x + long / 2, y, site.between(-0.04, 0.04), site.between(-0.07, 0.07), () =>
          m.box(
            0,
            0,
            0,
            long + 0.03,
            tall + 0.02,
            deep,
            {
              skin: 'rubble',
              tint: site.pick(tints),
              low: course < 2 ? 0.75 : 1,
            },
            'noBottom',
          ),
        );
      }
      x += long;
    }
    y += tall;
  }
  for (const side of [-1, 1]) {
    const [x, z] = [site.between(-1.3, 1.3), side * site.between(0.5, 0.75)];
    m.at(x, site.ground(x, z) - 0.05, z, site.between(0, 3), () =>
      m.box(0, 0, 0, 0.4, 0.19, 0.28, { skin: 'rubble', tint: site.pick(tints) }, 'noBottom'),
    );
  }
};

/** A dark cloth on two short poles, open to the front and low behind. */
const leanTo: Maker = (site) => {
  const { mason: m } = site;
  const cloth: Coat = { skin: 'cloth', tint: '#4c4a42', low: 0.8 };
  const [w, d] = [1.35, 1];
  m.thin(() => {
    const back = site.ground(0, -d) + 0.05;
    m.quad([-w, back, -d], [w, back, -d], [w, 1.02, 0.1], [-w, 1.02, 0.1], cloth);
    m.quad([-w, 1.02, 0.1], [w, 1.02, 0.1], [w * 0.98, 1.28, d], [-w * 0.98, 1.28, d], cloth);
    for (const way of [-1, 1]) {
      m.polygon(
        [
          [way * w, back, -d],
          [way * w, site.ground(way * w, 0.1), 0.1],
          [way * w, 1.02, 0.1],
        ],
        cloth,
      );
    }
  });
  for (const x of [-w, w]) {
    const y = site.ground(x, d) - 0.1;
    m.box(x, y, d, 0.06, 1.3 - y, 0.06, { skin: 'bark', tint: '#8a7a66' }, 'sides');
  }
  m.at(0, 0, -0.1, 0, () =>
    m.box(-0.3, site.ground(-0.3, 0), 0, 0.75, 0.08, 1.6, { skin: 'felt', tint: '#5c564c' }),
  );
};

/** Blankets rolled up and packs, ready to leave. */
const bedrolls: Maker = (site) => {
  const { mason: m } = site;
  for (const [x, z, tint] of [
    [-0.4, 0.1, '#5a554a'],
    [0.15, -0.2, '#4a4c4c'],
  ] as const) {
    const y = site.ground(x, z) + 0.12;
    m.beam([x - 0.35, y, z], [x + 0.35, y, z + 0.1], 0.24, { skin: 'felt', tint });
    for (const dx of [-0.2, 0.2]) m.box(x + dx, y - 0.14, z + 0.05, 0.05, 0.28, 0.27, ROPE);
  }
  sack(m, 0.65, site.ground(0.65, 0.25) - 0.03, 0.25, 0.75);
  heap(m, -0.2, site.ground(-0.2, 0.6) - 0.02, 0.6, 0.22, 0.12, '#6c665a');
};

/** The things of an army, and of those who hide, by kind. */
export const ARMY = {
  tent,
  'bell-tent': bellTent,
  pavilion,
  fly,
  standard,
  'horse-line': horseLine,
  'cook-fire': cookFire,
  brazier,
  stores,
  rack,
  pell,
  table,
  'map-table': mapTable,
  barrier,
  stakes,
  seal,
  drystone,
  'lean-to': leanTo,
  bedrolls,
} satisfies Partial<Record<FixtureKind, Maker>>;
