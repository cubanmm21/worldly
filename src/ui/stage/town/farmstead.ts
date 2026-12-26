/**
 * What a farming town stores and grinds its grain in, and looks out from:
 * granaries, silos, a windmill, a watchtower, cart sheds, and root cellars.
 * Plain work in any culture's own wood, stone, and roofing, like the barn and
 * the stable in outbuildings.ts. They are the tallest things for miles, so
 * their outlines matter more than their details.
 *
 * Depends on: the building kit (mason, parts, clutter, roofs, site, style),
 * outbuildings.ts (boards and the plain roof).
 */
import { crate, heap, sack } from './clutter';
import { darker, type Coat, type Mason } from './mason';
import { boards, roofOver } from './outbuildings';
import { IRON, lantern, putDoor } from './parts';
import { layRoof } from './roofs';
import { SIDES, type Site } from './site';
import type { Style } from './style';

const DARK: Coat = { skin: 'plain', tint: '#241c16' };

/** A ladder leaning up the current wall from y0 to y1. */
function ladder(m: Mason, x: number, y0: number, y1: number, wood: Coat, out = 0.12): void {
  for (const way of [-1, 1]) m.box(x + way * 0.24, y0, out, 0.07, y1 - y0, 0.07, wood);
  m.detail(() => {
    for (let y = y0 + 0.3; y < y1; y += 0.34) m.box(x, y, out, 0.46, 0.05, 0.05, wood);
  });
}

/** A beam over a hatch, with a rope and a sack on its way up. */
function hoist(site: Site, y: number, z: number, drop: number, wood: Coat): void {
  const { mason: m } = site;
  m.beam([0, y, z - 0.6], [0, y, z + 1.5], 0.2, wood);
  m.beam([0, y - 0.75, z], [0, y - 0.08, z + 0.8], 0.12, wood);
  m.box(0, y - 0.32, z + 1.25, 0.1, 0.26, 0.26, IRON);
  m.box(0, y - drop, z + 1.25, 0.035, drop - 0.3, 0.035, { skin: 'cloth', tint: '#b89a68' });
  sack(m, 0, y - drop - 0.62, z + 1.25, 1.05);
}

/** A great granary: stone below, boarded storeys above, and a steep roof with rows of vents. */
export function buildGranary(site: Site, style: Style): void {
  const { mason: m, width, depth, floors } = site;
  const walls = boards(style);
  const { wood, stone } = style;
  const low = 3;
  const storey = 2.5;
  const height = low + storey * (floors - 1);
  site.footing(stone, { height: 0.4, out: 0.16 });
  m.box(0, 0, 0, width, low, depth, stone, 'sides');
  // Buttresses take the weight of the grain.
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const count = Math.max(2, Math.round(long / 3.4));
      for (let i = 0; i <= count; i++) {
        const x = -long / 2 + 0.3 + (i * (long - 0.6)) / count;
        if (side === 'front' && Math.abs(x) < 2.2) continue;
        m.box(x, -0.4, 0.2, 0.6, low * 0.8 + 0.4, 0.5, stone);
        m.quad(
          [x - 0.3, low * 0.8, 0.45],
          [x + 0.3, low * 0.8, 0.45],
          [x + 0.3, low, 0],
          [x - 0.3, low, 0],
          stone,
        );
      }
    });
  }
  const [w, d] = [width + 0.5, depth + 0.5];
  m.box(0, low, 0, w, height - low, d, walls, 'sides');
  m.box(0, low - 0.14, 0, w + 0.1, 0.16, d + 0.1, { ...wood, tint: '#4a382a' });
  for (const side of SIDES) {
    site.side(side, w, d, (long) => {
      const count = Math.max(2, Math.round(long / 2.7));
      for (let i = 0; i <= count; i++) {
        const x = -long / 2 + (i * long) / count;
        m.box(x, low, 0.03, i % count === 0 ? 0.3 : 0.2, height - low, 0.16, wood, 'post');
      }
      for (let f = 1; f < floors; f++) {
        const y = low + (f - 1) * storey;
        m.box(0, y, 0.05, long + 0.2, 0.24, 0.2, wood, 'rail');
        for (let i = 0; i < count; i++) {
          const x = -long / 2 + ((i + 0.5) * long) / count;
          if (side === 'front' && Math.abs(x) < 1) continue;
          // Louvres let the grain breathe and keep the rain out.
          m.box(x, y + 0.85, 0.04, 0.95, 0.8, 0.06, DARK, 'post');
          m.detail(() => {
            for (let k = 0; k < 4; k++)
              m.box(x, y + 0.87 + k * 0.2, 0.09, 1, 0.09, 0.1, wood, 'rail');
          });
          m.box(x, y + 0.73, 0.07, 1.15, 0.12, 0.14, wood, 'rail');
        }
        if (site.chance(0.8)) {
          const way = f % 2 ? 1 : -1;
          m.beam(
            [(-way * long) / 2 + way * 0.2, y + 0.2, 0.03],
            [(-way * long) / 2 + (way * long) / count - way * 0.1, y + storey - 0.1, 0.03],
            0.15,
            wood,
            0.08,
            'rail',
          );
        }
      }
      m.box(0, height - 0.24, 0.06, long + 0.2, 0.26, 0.22, wood, 'rail');
    });
  }
  // The ridge runs front to back.
  const rise = (width / 2) * 1.15;
  m.at(0, height, 0, Math.PI / 2, () => {
    roofOver(site, style, d, w, walls, rise);
  });
  // Vents under little roofs of their own, along both slopes.
  const vents = Math.max(2, Math.round(depth / 5.5));
  for (const way of [-1, 1]) {
    for (let i = 0; i < vents; i++) {
      const z = -depth / 2 + ((i + 0.5) * depth) / vents;
      m.at(way * width * 0.29, height + rise * 0.46, z, (way * Math.PI) / 2, () => {
        m.as('roof', () => {
          m.box(0, -0.7, -0.2, 1.3, 1.25, 1.3, walls, 'sides');
          m.box(0, -0.2, 0.46, 0.9, 0.55, 0.04, DARK, 'post');
          const eave = (z0: number, z1: number, y0: number, y1: number): void =>
            m.quad([-0.85, y0, z0], [0.85, y0, z0], [0.85, y1, z1], [-0.85, y1, z1], style.roof);
          eave(0.75, -0.9, 0.42, 0.95);
          m.box(0, 0.36, 0.72, 1.74, 0.1, 0.08, wood);
        });
      });
    }
  }
  m.at(0, 0, depth / 2 + 0.02, 0, () => {
    m.box(0, -0.3, 0.3, 3.9, 0.36, 0.9, stone, 'noBottom');
    putDoor(site, 0, {
      width: 2.8,
      height: 2.7,
      leaf: { skin: 'planks', tint: darker(wood.tint ?? '#ffffff', 0.9) },
      frame: wood,
      thick: 0.26,
      out: 0.2,
      straps: true,
      double: true,
    });
  });
  m.at(0, 0, d / 2, 0, () => {
    for (let f = 1; f < floors; f++) {
      const y = low + (f - 1) * storey + 0.3;
      m.box(0, y, 0.05, 1.35, 1.75, 0.08, { skin: 'planks', tint: '#6d5440', upright: true });
      m.box(0, y + 1.75, 0.07, 1.6, 0.14, 0.16, wood, 'rail');
    }
    m.box(0, height + 0.7, 0.05, 1.3, 1.6, 0.1, { skin: 'planks', tint: '#5a4534', upright: true });
    hoist(site, height + 2.75, 0, height - 1.2, wood);
  });
  site.steps(0, depth / 2 + 0.7, 3.4, stone, 0.04);
}

/** A silo: a tall round store with a pointed cap, bound with iron, on a stone foot. */
export function buildSilo(site: Site, style: Style): void {
  const { mason: m, width, floors, rand } = site;
  const { wood, stone } = style;
  const r = width / 2 - 0.15;
  const top = 3.1 * floors + 1.6;
  const low = Math.min(site.ground(r, 0), site.ground(-r, 0), site.ground(0, r), 0) - 0.4;
  const staves: Coat = {
    skin: 'planks',
    tint: darker(wood.tint ?? '#ffffff', 1.05 + rand() * 0.18),
    upright: true,
    low: 0.86,
  };
  m.lathe(
    [
      [r + 0.22, low],
      [r + 0.16, 1.5],
      [r, 1.62],
    ],
    16,
    { ...stone, low: 0.75 },
  );
  m.lathe(
    [
      [r, 1.6],
      [r, top],
    ],
    16,
    staves,
  );
  for (let y = 2.3; y < top - 0.2; y += 1.35) {
    m.lathe(
      [
        [r + 0.045, y],
        [r + 0.045, y + 0.13],
      ],
      16,
      IRON,
    );
  }
  m.as('roof', () => {
    const cap = r * 1.35;
    m.lathe(
      [
        [r + 0.5, top - 0.24],
        [r + 0.5, top - 0.08],
        [r * 0.62, top + cap * 0.5],
        [0.24, top + cap],
      ],
      16,
      (ring) => (ring === 0 ? wood : style.roof),
      { sharp: true },
    );
    m.lathe(
      [
        [r - 0.02, top - 0.02],
        [r + 0.5, top - 0.24],
      ].reverse() as [number, number][],
      16,
      { ...wood, tint: '#5a4534' },
    );
    m.lathe(
      [
        [0.26, top + cap - 0.08],
        [0.3, top + cap + 0.16],
        [0.001, top + cap + 0.75],
      ],
      6,
      wood,
      { sharp: true },
    );
  });
  // A hatch at the foot, another under the eaves, and a ladder between them.
  m.at(0, 0, r, 0, () => {
    m.box(0, -0.1, 0.1, 1.7, 1.75, 0.5, stone);
    m.box(0, 0, 0.34, 1.1, 1.35, 0.08, { skin: 'planks', tint: '#8c6a4a', upright: true });
    m.box(0, 1.35, 0.36, 1.35, 0.14, 0.14, wood);
    m.box(0.95, top - 2, -0.1, 0.95, 1.15, 0.36, {
      skin: 'planks',
      tint: '#7a5c40',
      upright: true,
    });
    ladder(m, 0.95, 0, top - 1.1, wood, 0.3);
    if (site.chance(0.7)) sack(m, -0.95, site.ground(-0.95, r + 0.5), 0.5, 1);
    if (site.chance(0.5)) heap(m, 0.1, site.ground(0, r + 0.7) - 0.04, 0.8, 0.4, 0.16, '#e0c46a');
  });
}

/** How far a windmill's sails reach from their hub, in metres. */
const SAIL = 7.4;

/** A windmill: a tapering tower of stone with a boarded cap. Its sails turn, so they are apart. */
export function buildWindmill(site: Site, style: Style): void {
  const { mason: m, width } = site;
  const { wood, stone } = style;
  const r = width / 2;
  const top = 9.4;
  const rAt = (y: number): number => r - (y / top) * r * 0.36;
  const low = Math.min(site.ground(r, 0), site.ground(-r, 0), site.ground(0, r), 0) - 0.4;
  m.lathe(
    [
      [r + 0.25, low],
      [r + 0.2, 0.7],
      [rAt(0.7), 0.7],
      [rAt(4.6), 4.6],
      [rAt(top), top],
    ],
    12,
    (ring) => (ring < 2 ? { skin: 'ashlar', tint: '#e8dcc4' } : { ...stone, low: 0.9 }),
    { sharp: true },
  );
  for (const y of [4.55, top - 0.1]) {
    m.lathe(
      [
        [rAt(y) + 0.12, y],
        [rAt(y) + 0.12, y + 0.22],
        [rAt(y), y + 0.24],
      ],
      12,
      wood,
      { sharp: true },
    );
  }
  m.at(0, 0, rAt(1) + 0.02, 0, () =>
    putDoor(site, 0, {
      width: 1.2,
      height: 2.2,
      head: 'round',
      leaf: { skin: 'painted', tint: '#8a4c3c' },
      frame: { skin: 'ashlar', tint: '#f0e4cc' },
      thick: 0.2,
      out: 0.22,
      straps: true,
    }),
  );
  site.steps(0, r + 0.05, 1.7, { skin: 'ashlar', tint: '#f0e4cc' });
  for (const [turn, y] of [
    [0, 5.6],
    [1.9, 3],
    [-1.9, 3],
    [Math.PI, 5.8],
    [1.6, 7.2],
    [-1.6, 7.2],
  ] as const) {
    m.at(Math.sin(turn) * (rAt(y) - 0.05), y, Math.cos(turn) * (rAt(y) - 0.05), turn, () => {
      m.box(0, -0.12, 0.08, 1, 1.24, 0.2, wood);
      m.box(0, 0, 0.1, 0.74, 1, 0.2, { skin: 'leaded', lit: site.light() }, 'post');
    });
  }
  // The cap turns with the wind, so it stands on a curb of its own.
  const cr = rAt(top) + 0.25;
  m.at(0, top + 0.1, 0, 0, () => {
    m.box(0, 0, 0, cr * 1.8, 1.25, cr * 2.1, boards(style), 'sides');
    m.at(0, 1.25, 0, Math.PI / 2, () =>
      layRoof(m, {
        kind: 'gable',
        width: cr * 2.1,
        depth: cr * 1.8,
        rise: cr * 1.05,
        over: 0.35,
        ends: 0.4,
        curve: -0.25,
        thick: 0.14,
        rows: 6,
        step: 0.04,
        coat: style.roof,
        edge: wood,
        ridge: { coat: wood, size: 0.14 },
        barge: wood,
        gable: boards(style),
      }),
    );
    m.beam([0, 1.05, cr * 0.4], [0, 1.15, cr * 1.05 + 1.2], 0.36, wood);
  });
  // The pole that turns the cap reaches down behind.
  m.beam([0, top + 0.6, -cr * 0.9], [0, 0.5, -r - 3.1], 0.2, wood);
  const at = m.spot(0, top + 1.25, cr * 1.05 + 1.05);
  const ahead = m.spot(0, top + 1.25, cr * 1.05 + 2.05);
  site.marks.sails.push({ at, turn: Math.atan2(ahead.x - at.x, ahead.z - at.z), size: SAIL });
  crate(m, r + 0.3, site.ground(r + 0.3, 1.2), 1.4, 0.7);
  sack(m, r + 0.1, site.ground(r, 2.2), 2.3);
  sack(m, r + 0.7, site.ground(r + 0.6, 2.4), 2.2, 0.9);
}

/** The four sails of a windmill around their hub, facing +z: lattice, with cloth over half of it. */
export function buildSails(m: Mason, size: number): void {
  const wood: Coat = { skin: 'timber', tint: '#9a7a58' };
  m.box(0, -0.28, -0.35, 0.56, 0.56, 0.7, wood);
  m.box(0, -0.12, 0.05, 0.24, 0.24, 0.2, IRON);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    // Up is along the sail, right across it, tilted a little to catch the wind.
    m.placed(0, 0, 0, [Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], () => {
      m.box(0, 0, 0, 0.2, size, 0.16, wood);
      const wide = 1.5;
      const from = 1.3;
      m.placed(0, 0, 0.05, [0.97, 0, -0.24], [0, 1, 0], () => {
        for (let y = from; y <= size + 0.01; y += (size - from) / 8) {
          m.box(wide / 2, y - 0.04, 0, wide, 0.07, 0.05, wood);
        }
        for (const x of [wide * 0.5, wide]) m.box(x, from, 0, 0.06, size - from, 0.05, wood);
        m.thin(() => {
          for (let k = 0; k < 4; k++) {
            const [y0, y1] = [k, k + 1].map((n) => from + ((size - from) * n) / 4) as [
              number,
              number,
            ];
            const cloth: Coat = { skin: 'cloth', tint: k % 2 ? '#e4d8bc' : '#ddd0b2' };
            m.quad([0.1, y0, 0.05], [wide, y0, 0.05], [wide, y1, 0.05], [0.1, y1, 0.05], cloth);
          }
        });
      });
    });
  }
}

/** A lookout on four legs, with a roof, a bell, and a ladder. */
export function buildWatchtower(site: Site, style: Style): void {
  const { mason: m, width } = site;
  const { wood, stone } = style;
  const foot = width / 2 - 0.25;
  const head = foot * 0.66;
  const top = 3.2 * site.floors;
  const at = (y: number): number => foot + ((head - foot) * y) / top;
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const;
  for (const [sx, sz] of corners) {
    const y = site.ground(sx * foot, sz * foot);
    m.box(sx * foot, y - 0.4, sz * foot, 0.75, 0.75, 0.75, stone);
    m.beam([sx * foot, y, sz * foot], [sx * head, top + 2.5, sz * head], 0.28, wood);
  }
  const storeys = site.floors;
  corners.forEach(([sx, sz], i) => {
    const [tx, tz] = corners[(i + 1) % 4] as readonly [number, number];
    for (let k = 0; k < storeys; k++) {
      const [y0, y1] = [(k * top) / storeys + 0.35, ((k + 1) * top) / storeys - 0.1];
      const [a, b] = [at(y0), at(y1)];
      m.beam([sx * a, y0, sz * a], [tx * b, y1, tz * b], 0.14, wood);
      m.beam([tx * a, y0, tz * a], [sx * b, y1, sz * b], 0.14, wood);
      m.beam([sx * b, y1, sz * b], [tx * b, y1, tz * b], 0.18, wood);
    }
  });
  const deck = head * 2 + 1.5;
  m.box(0, top, 0, deck, 0.16, deck, { skin: 'planks', tint: '#a88a66' });
  for (let i = 0; i < 4; i++) {
    m.at(0, top + 0.16, 0, (i * Math.PI) / 2, () => {
      m.box(0, 0.86, deck / 2 - 0.06, deck, 0.1, 0.1, wood);
      m.box(0, 0.1, deck / 2 - 0.06, deck, 0.62, 0.05, boards(style));
      for (const x of [-deck / 2 + 0.06, 0]) m.box(x, 0, deck / 2 - 0.06, 0.1, 0.95, 0.1, wood);
    });
  }
  m.at(0, top + 2.45, 0, 0, () =>
    layRoof(m, {
      kind: 'hip',
      width: head * 2 + 0.4,
      depth: head * 2 + 0.4,
      top: [0, 0],
      rise: 1.9,
      over: 0.6,
      curve: 0.18,
      thick: 0.13,
      rows: 5,
      step: 0.05,
      coat: style.roof,
      edge: wood,
    }),
  );
  // The bell hangs in the middle.
  m.at(0, top + 1.75, 0, 0, () =>
    m.lathe(
      [
        [0.3, 0],
        [0.2, 0.22],
        [0.16, 0.42],
        [0.001, 0.5],
      ],
      10,
      { skin: 'gold', tint: '#b89a58' },
    ),
  );
  m.box(0, top + 2.2, 0, head * 2, 0.12, 0.12, wood);
  lantern(site, head * 0.8, top + 2.35, head + 0.2, 0.3);
  m.at(0, 0, deck / 2 - 0.1, 0, () => {
    ladder(m, 0, site.ground(0, deck / 2), top + 0.9, wood, 0.1);
  });
}

/** An open shed for carts: posts, a back wall, and a roof. What stands in it is not part of it. */
export function buildShed(site: Site, style: Style): void {
  const { mason: m, width, depth } = site;
  const { wood, stone } = style;
  const walls = boards(style);
  const height = 2.7;
  const back = -depth / 2;
  site.footing(stone, { height: 0.06, out: 0.04 });
  m.box(0, 0.05, 0, width, 0.03, depth, { skin: 'soil', tint: '#c8b69c' }, 'noBottom');
  m.box(0, 0, back + 0.08, width, height, 0.16, walls);
  for (const way of [-1, 1]) {
    m.box(way * (width / 2 - 0.08), 0, -depth * 0.2, 0.16, height, depth * 0.6, walls);
    m.box(way * (width / 2 - 0.12), 0, depth / 2 - 0.12, 0.24, height, 0.24, wood);
  }
  const bays = Math.max(1, Math.round(width / 3.4));
  for (let i = 1; i < bays; i++) {
    const x = -width / 2 + (i * width) / bays;
    m.box(x, 0, depth / 2 - 0.12, 0.22, height, 0.22, wood);
    for (const way of [-1, 1]) {
      m.beam(
        [x, height - 0.7, depth / 2 - 0.12],
        [x + way * 0.6, height - 0.08, depth / 2 - 0.12],
        0.12,
        wood,
      );
    }
  }
  m.box(0, height - 0.24, depth / 2 - 0.12, width, 0.24, 0.24, wood);
  m.at(0, height, 0, 0, () => {
    roofOver(site, style, width, depth, walls);
  });
  // What is left of its use: ruts, a wheel, a halter on its peg.
  m.detail(() => {
    m.box(-width / 2 + 0.5, 1.6, back + 0.22, 0.05, 0.5, 0.06, { skin: 'cloth', tint: '#7a5c40' });
    heap(m, width / 2 - 0.9, 0.05, back + 0.8, 0.5, 0.3, '#d8c070');
  });
}

/** A root cellar: a mound of turf over a vault, with a door to go down by. */
export function buildCellar(site: Site, style: Style): void {
  const { mason: m, width, depth } = site;
  const { stone, wood } = style;
  const r = width / 2;
  m.at(0, 0, -0.35, 0, () =>
    m.lathe(
      [
        [r, -0.4],
        [r * 0.93, 0.5],
        [r * 0.68, 1.2],
        [r * 0.32, 1.6],
        [0.001, 1.72],
      ],
      14,
      { skin: 'turf', tint: '#dfe8c0', low: 0.85 },
      { squash: (depth - 0.7) / width },
    ),
  );
  m.at(0, 0, depth / 2 - 0.65, 0, () => {
    m.box(0, -0.4, 0, 2.5, 1.75, 0.6, stone);
    m.box(0, 1.35, 0.02, 2.7, 0.2, 0.75, { skin: 'ashlar', tint: '#e6dac2' });
    for (const way of [-1, 1]) m.box(way * 1.05, -0.4, 0.45, 0.4, 1, 0.7, stone);
    // Two leaves, sloping, over the steps.
    m.placed(0, 0.02, 0.86, [1, 0, 0], [0, 0.82, -0.57], () => {
      for (const way of [-1, 1]) {
        m.box(way * 0.43, 0, 0, 0.82, 1.25, 0.07, {
          skin: 'planks',
          tint: '#8c6a4a',
          upright: true,
        });
        m.box(way * 0.43, 0.25, 0.05, 0.74, 0.08, 0.03, IRON);
        m.box(way * 0.43, 0.9, 0.05, 0.74, 0.08, 0.03, IRON);
      }
      m.box(0, 0.56, 0.07, 0.4, 0.07, 0.05, wood);
    });
  });
}
