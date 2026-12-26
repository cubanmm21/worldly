/**
 * The command platform: rough timber round a bank of earth, a stair that one
 * shield can hold, the warchief's shelter with the raid map on its wall, and
 * the lean-to beside it that comes down in the fight. The ground itself is
 * shaped by the site (sites.json); this dresses it.
 *
 * Things stand in the middle of the current frame and face +z.
 *
 * Depends on: craft.ts, camp.ts (types), and the building kit (mason, clutter,
 * site).
 */
import { barrel, sack } from '../clutter';
import type { Coat, P3 } from '../mason';
import type { Site } from '../site';
import type { Maker } from './camp';
import {
  BOARD,
  CANVAS,
  feather,
  foot,
  HIDES,
  lashing,
  nest,
  POLE,
  pole,
  RAGS,
  sheet,
  skull,
} from './craft';

/** The size of the platform, as the ground of the site has it: width, depth, and height. */
const DECK = { wide: 14, deep: 9, high: 1.4 } as const;
/** How far the timber stands out from the edge, to hide the bank of earth, in metres. */
const OUT = 0.62;
/** The stair in front: its width, and how far it reaches out. */
const STAIR = { wide: 2.5, long: 3.2, steps: 7 } as const;

/** The timber round the platform, the boards on it, and the stair. */
const timberDeck: Maker = (site) => {
  const m = site.mason;
  const [w, d] = [DECK.wide / 2 + OUT, DECK.deep / 2 + OUT];
  // Boards across, of uneven length, with some missing where the earth shows.
  const rows = 26;
  for (let i = 0; i < rows; i++) {
    const z = -d + ((i + 0.5) * d * 2) / rows;
    const breaks = [
      -w - site.between(0, 0.25),
      site.between(-3, -1.5),
      site.between(1.4, 3.2),
      w + site.between(0, 0.25),
    ];
    for (let k = 0; k < 3; k++) {
      if (site.chance(0.05)) continue;
      const [x0, x1] = [breaks[k] ?? 0, breaks[k + 1] ?? 0];
      const shade = site.pick(['#8f7657', '#806a50', '#9a8262', '#746049']);
      m.box(
        (x0 + x1) / 2,
        site.between(-0.02, 0.02),
        z,
        x1 - x0 - 0.04,
        0.07,
        (d * 2) / rows - 0.03,
        {
          ...BOARD,
          tint: shade,
        },
      );
    }
  }
  // Logs laid on each other hold the sides, with posts before them.
  const wall = (from: P3, to: P3): void => {
    for (let k = 0; k < 5; k++) {
      const y = -0.17 - k * 0.32;
      const slip = site.between(0, 0.3);
      const way: P3 = [Math.sign(to[0] - from[0]) * slip, 0, Math.sign(to[2] - from[2]) * slip];
      m.beam([from[0] - way[0], y, from[2] - way[2]], [to[0] + way[0], y, to[2] + way[2]], 0.33, {
        skin: 'bark',
        tint: k % 2 ? '#8a745c' : '#99826a',
        low: 0.8,
      });
    }
  };
  const door = STAIR.wide / 2 + 0.1;
  wall([-w, 0, d], [-door, 0, d]);
  wall([door, 0, d], [w, 0, d]);
  wall([w, 0, d], [w, 0, -d]);
  wall([-w, 0, -d], [w, 0, -d]);
  wall([-w, 0, -d], [-w, 0, d]);
  for (const x of [-w, -4.4, -door - 0.1, door + 0.1, 4.4, w]) {
    const tall = Math.abs(x) < 2 ? 1.5 : site.between(0.35, 0.8);
    pole(
      site,
      [x, -DECK.high - 0.5, d + 0.2],
      [x + site.between(-0.08, 0.08), tall, d + 0.12],
      0.17,
    );
    if (Math.abs(x) < 2) {
      skull(m, x, 1.5, d + 0.13, 1.2);
      for (const s of [-1, 1]) feather(m, [x + s * 0.06, 1.45, d + 0.2], -0.5, s * 0.14, 0);
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-3, 0.4]) {
      pole(
        site,
        [s * (w + 0.2), -DECK.high - 0.5, z],
        [s * (w + 0.1), site.between(0.3, 0.7), z],
        0.16,
      );
    }
  }
  // Steps of split logs on two leaning beams.
  for (let i = 0; i < STAIR.steps; i++) {
    const z = d - 0.45 + ((i + 0.5) * STAIR.long) / STAIR.steps;
    const y = site.ground(0, z);
    m.box(
      site.between(-0.05, 0.05),
      y - 0.22,
      z,
      STAIR.wide + site.between(-0.15, 0.2),
      0.27,
      0.42,
      {
        ...BOARD,
        tint: i % 2 ? '#87705a' : '#957d60',
      },
    );
  }
  for (const s of [-1, 1]) {
    const x = s * (STAIR.wide / 2 + 0.12);
    const end = d + STAIR.long - 0.3;
    pole(site, [x, 0.1, d - 0.1], [x, foot(site, x, end, 0), end], 0.2);
  }
};

/** Half the width and depth of the big shelter, and how high it is in front and behind. */
const HALL = { wide: 4, deep: 1.45, front: 2.7, back: 1.5 } as const;

/** The raid map: Ashfield and its farms scratched and burnt into a skin, with a tally by each. */
function raidMap(site: Site, x: number, y: number, z: number): void {
  const m = site.mason;
  const hide: Coat = { skin: 'plain', tint: '#c2a071' };
  const ink: Coat = { skin: 'plain', tint: '#3d2618' };
  const red: Coat = { skin: 'plain', tint: '#8a3324' };
  m.at(x, y, z, 0, () => {
    m.polygon(
      [
        [-0.72, -0.5, 0],
        [-0.3, -0.62, 0],
        [0.4, -0.55, 0],
        [0.88, -0.68, 0],
        [0.8, 0.1, 0],
        [0.92, 0.6, 0],
        [0.2, 0.52, 0],
        [-0.5, 0.62, 0],
        [-0.9, 0.5, 0],
        [-0.78, 0, 0],
      ],
      hide,
    );
    const stroke = (
      from: readonly [number, number],
      to: readonly [number, number],
      coat = ink,
      wide = 0.022,
    ): void => m.beam([from[0], from[1], 0.012], [to[0], to[1], 0.012], wide, coat, 0.012);
    // Roads from the south and the east, and the wood as a row of points in the north.
    stroke([0, -0.52], [0.02, -0.12]);
    stroke([0.08, -0.05], [0.72, -0.16]);
    for (let i = 0; i < 9; i++) {
      const at = -0.66 + i * 0.16;
      stroke([at, 0.36], [at + 0.045, 0.47]);
      stroke([at + 0.045, 0.47], [at + 0.09, 0.36]);
    }
    // The village: houses round a square, and the tower of its barn.
    for (const [hx, hy] of [
      [-0.1, 0],
      [0.02, 0.08],
      [0.13, 0.02],
      [0.1, -0.1],
      [-0.08, -0.11],
    ] as const) {
      m.box(hx, hy - 0.025, 0.01, 0.06, 0.05, 0.012, ink);
    }
    // Farms as squares, each with its tally: four strokes and one across.
    for (const [fx, fy, count] of [
      [-0.52, 0.14, 5],
      [-0.5, -0.2, 3],
      [0.45, 0.16, 5],
      [0.36, -0.36, 2],
      [-0.3, -0.42, 4],
    ] as const) {
      stroke([fx - 0.07, fy - 0.05], [fx + 0.07, fy - 0.05]);
      stroke([fx + 0.07, fy - 0.05], [fx + 0.07, fy + 0.06]);
      stroke([fx + 0.07, fy + 0.06], [fx - 0.07, fy + 0.06]);
      stroke([fx - 0.07, fy + 0.06], [fx - 0.07, fy - 0.05]);
      for (let i = 0; i < Math.min(4, count); i++) {
        stroke([fx + 0.12 + i * 0.035, fy - 0.04], [fx + 0.125 + i * 0.035, fy + 0.05], red, 0.016);
      }
      if (count > 4) stroke([fx + 0.1, fy - 0.02], [fx + 0.26, fy + 0.03], red, 0.016);
    }
    for (const [px, py] of [
      [-0.86, 0.47],
      [0.87, 0.55],
      [0.83, -0.62],
      [-0.68, -0.47],
    ] as const) {
      m.box(px, py - 0.02, 0.02, 0.045, 0.045, 0.05, { skin: 'plain', tint: '#d9cfb4' });
    }
  });
}

/** The shelter of the warchief: hides and army canvas over whole trunks, open in its middle. */
const chiefShelter: Maker = (site) => {
  const m = site.mason;
  const { wide, deep, front, back } = HALL;
  for (const x of [-wide, -1.35, 1.35, wide]) {
    pole(site, [x, -0.3, deep], [x * 1.01, front + 0.45, deep], 0.2);
    pole(site, [x, -0.3, -deep], [x, back + 0.2, -deep], 0.17);
    pole(site, [x, front + 0.15, deep + 0.55], [x, back - 0.05, -deep - 0.5], 0.13);
    lashing(m, [x, front, deep], 0.26);
  }
  pole(site, [-wide - 0.5, front, deep + 0.1], [wide + 0.5, front + 0.05, deep + 0.1], 0.18);
  const top = front + 0.2;
  sheet(
    site,
    [
      [-wide - 0.4, back - 0.25, -deep - 0.65],
      [wide + 0.4, back - 0.25, -deep - 0.65],
      [wide + 0.4, top, deep + 0.75],
      [-wide - 0.4, top + 0.04, deep + 0.75],
    ],
    [...HIDES, ...HIDES, CANVAS[0], '#8f2a28'],
    { across: 9, up: 4, sag: 0.16 },
  );
  sheet(
    site,
    [
      [-wide - 0.4, top - 0.42, deep + 0.82],
      [wide + 0.4, top - 0.46, deep + 0.82],
      [wide + 0.4, top, deep + 0.75],
      [-wide - 0.4, top + 0.04, deep + 0.75],
    ],
    HIDES,
    { across: 10, up: 1, sag: 0, ragged: 0.2 },
  );
  // The walls: the back, the sides, and two in front with the way in between them.
  const wall = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    h0: number,
    h1: number,
    across: number,
  ): void =>
    sheet(
      site,
      [
        [x0, -0.05, z0],
        [x1, -0.05, z1],
        [x1, h1, z1],
        [x0, h0, z0],
      ],
      [...HIDES, CANVAS[1]],
      { across, up: 3, sag: 0, ragged: 0.06 },
    );
  wall(wide, -deep, -wide, -deep, back, back, 6);
  wall(-wide, -deep, -wide, deep, back, front, 3);
  wall(wide, deep, wide, -deep, front, back, 3);
  wall(-wide, deep, -1.35, deep, front, front, 3);
  wall(1.35, deep, wide, deep, front, front, 3);
  // Within: a seat of antlers and furs in the half dark, and a lamp.
  m.quad(
    [-1.3, 0, -deep + 0.35],
    [1.3, 0, -deep + 0.35],
    [1.3, 1.9, -deep + 0.35],
    [-1.3, 1.9, -deep + 0.35],
    {
      skin: 'felt',
      tint: '#3a3029',
    },
  );
  m.box(0, 0.05, -0.5, 1.15, 0.5, 0.75, { skin: 'bark', tint: '#8a745c' });
  m.box(0, 0.5, -0.45, 1.3, 0.14, 0.9, { skin: 'felt', tint: '#a48d70' });
  m.box(0, 0.6, -0.85, 1.1, 0.9, 0.12, { skin: 'planks', tint: '#7a6048', upright: true });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      m.beam([s * 0.5, 1.35, -0.85], [s * (0.62 + i * 0.13), 1.85 - i * 0.12, -0.75], 0.045, {
        skin: 'plain',
        tint: '#c9bb98',
      });
    }
  }
  nest(site, 0.95, 0.2, 0.8);
  raidMap(site, 2.68, 1.42, deep + 0.09);
  skull(m, 0, front + 0.18, deep + 0.35, 2.1);
  for (const x of [-3.3, -2.2, -0.9, 0.9, 2.2, 3.3])
    feather(m, [x, front, deep + 0.88], -0.55, 0.06, 0);
};

/** Half the width and depth of the lean-to of stores, and how high it is. */
const LEAN = { wide: 1.45, deep: 1.1, high: 1.95, back: 1.25 } as const;

/** What stays of it, standing or fallen: the stumps of its posts, and stores along the back. */
const storeFrame: Maker = (site) => {
  const m = site.mason;
  const { wide, deep } = LEAN;
  for (const x of [-wide, wide]) {
    pole(site, [x, foot(site, x, deep, 0.3), deep], [x, 0.75, deep], 0.12);
    pole(site, [x, foot(site, x, -deep, 0.3), -deep], [x, 0.85, -deep], 0.12);
  }
  barrel(m, -0.95, foot(site, -0.95, -0.6), -0.65, 0.95);
  sack(m, -0.2, foot(site, -0.2, -0.65), -0.65, 1.1);
  sack(m, 0.45, foot(site, 0.45, -0.7), -0.7);
  barrel(m, 1.02, foot(site, 1.02, -0.6), -0.6, 0.85);
};

/** The lean-to as it stood for months. */
const storeRoof: Maker = (site) => {
  const { wide, deep, high, back } = LEAN;
  for (const x of [-wide, wide]) {
    pole(site, [x, 0.7, deep], [x, high + 0.15, deep], 0.11);
    pole(site, [x, 0.8, -deep], [x, back + 0.15, -deep], 0.11);
    pole(site, [x, high + 0.05, deep + 0.3], [x, back - 0.05, -deep - 0.3], 0.09);
  }
  pole(site, [-wide - 0.2, high, deep], [wide + 0.25, high + 0.03, deep], 0.1);
  sheet(
    site,
    [
      [-wide - 0.2, back - 0.05, -deep - 0.35],
      [wide + 0.2, back - 0.05, -deep - 0.35],
      [wide + 0.2, high + 0.14, deep + 0.3],
      [-wide - 0.2, high + 0.12, deep + 0.3],
    ],
    [HIDES[0], HIDES[2], CANVAS[1]],
    { across: 4, up: 3, sag: 0.22 },
  );
};

/** The lean-to come down on one side: poles across each other, and a hide that could hide anybody. */
const storeFallen: Maker = (site) => {
  const { wide, deep, high } = LEAN;
  const low = (x: number, z: number): number => site.ground(x, z) + 0.06;
  pole(site, [wide, 0.7, deep], [wide - 0.1, high - 0.35, deep + 0.05], 0.11);
  pole(
    site,
    [wide - 0.1, high - 0.45, deep],
    [-wide - 0.35, low(-wide, deep + 0.4), deep + 0.45],
    0.1,
  );
  pole(site, [-wide + 0.3, 0.8, -deep], [0.6, low(0.6, deep + 0.9), deep + 0.9], 0.1);
  pole(site, [-wide - 0.6, low(-1.9, 0.3), 0.3], [0.3, 0.55, -deep], 0.09, POLE);
  sheet(
    site,
    [
      [-wide - 0.5, low(-1.9, 0.9), deep + 0.5],
      [wide + 0.1, low(1.5, 1.3) + 0.3, deep + 0.7],
      [wide + 0.05, high - 0.5, deep - 0.5],
      [-wide - 0.2, 0.95, -deep],
    ],
    [HIDES[0], HIDES[2], CANVAS[1]],
    { across: 5, up: 4, sag: 0.24, ragged: 0.2 },
  );
  site.mason.at(0.2, low(0.2, 1.7), 1.75, 0.6, () =>
    site.mason.box(0, -0.05, 0, 0.7, 0.07, 0.4, { skin: 'cloth', tint: RAGS[2] }),
  );
};

/** The command platform and what stands on it, by kind. */
export const PLATFORM = {
  'timber-deck': timberDeck,
  'chief-shelter': chiefShelter,
  'store-frame': storeFrame,
  'store-roof': storeRoof,
  'store-fallen': storeFallen,
} satisfies Record<string, Maker>;
