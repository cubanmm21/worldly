/**
 * Kaihara: dark posts and pale plaster on a raised floor, paper screens that
 * glow at night, and sweeping roofs of grey tile with lifted corners.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade).
 */
import type { BuildingUse } from '../../../../core/townPlan';
import { pot } from '../clutter';
import { darker, type Coat, type Mason } from '../mason';
import { banner, bush, flag, paperLantern, putWindow, type WindowStyle } from '../parts';
import { layRoof } from '../roofs';
import { FLOOR, SIDES, type Side, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const BASE: Coat = { skin: 'boulders', tint: '#e2dfd4', low: 0.75 };
const DARK: Coat = { skin: 'timber', tint: '#8a6a54' };
const RED: Coat = { skin: 'plain', tint: '#b8432e' };
const TILE: Coat = { skin: 'kawara', tint: '#eef0f4' };
const TILE_PLAIN: Coat = { skin: 'plain', tint: '#5d6772' };
const BANNER = { picture: 'kaihara', tint: '#f2ecdc' } as const;
const CLOTHS = [
  ['#3c4f78', '#e8e2d0'],
  ['#a83e30', '#efe6d2'],
  ['#5a7050', '#e8e2d0'],
] as const;
/** How high floors stand above the ground. */
const RAISED = 0.45;

interface Colours {
  readonly plaster: Coat;
  readonly boards: Coat;
  readonly post: Coat;
}

/** What a roof is covered with. */
interface Cover {
  readonly coat: Coat;
  readonly edge: Coat;
  readonly thick: number;
  readonly rows: number;
  readonly shag: number;
  readonly ribs?: Coat;
}
const TILED: Cover = {
  coat: TILE,
  edge: { skin: 'plain', tint: '#4b535d' },
  thick: 0.15,
  rows: 3,
  shag: 0,
  ribs: { skin: 'plain', tint: '#76808b' },
};
const THATCHED: Cover = {
  coat: { skin: 'thatch', tint: '#dccbb0' },
  edge: { skin: 'strawEnds', tint: '#d0bc98' },
  thick: 0.5,
  rows: 5,
  shag: 0.1,
};

/** A hipped roof with a small gable on top, ridge along x. Returns its height. */
function sweeping(
  site: Site,
  w: number,
  d: number,
  cover: Cover,
  { over = 0.75, pitch = 0.72, ornament = true, gold = false } = {},
): number {
  const { mason: m } = site;
  if (d > w) {
    let height = 0;
    m.at(0, 0, 0, Math.PI / 2, () => {
      height = sweeping(site, d, w, cover, { over, pitch, ornament, gold });
    });
    return height;
  }
  // The gable takes the middle of the roof; the skirt runs all the way round it.
  const topD = d * 0.5;
  const topW = w - d + topD;
  const skirt = ((d - topD) / 2) * pitch * 0.85;
  const ribs = cover.ribs ? { ribs: cover.ribs } : {};
  const ridge = { coat: cover === TILED ? TILE_PLAIN : DARK, size: cover === TILED ? 0.17 : 0.26 };
  layRoof(m, {
    kind: 'hip',
    width: w,
    depth: d,
    top: [topW, topD],
    rise: skirt,
    over,
    curve: 0.35,
    lift: cover === TILED ? 0.4 : 0.1,
    thick: cover.thick,
    rows: cover.rows,
    shag: cover.shag,
    coat: cover.coat,
    edge: cover.edge,
    ridge,
    ...ribs,
  });
  const rise = (topD / 2) * pitch * 1.45;
  let top = 0;
  m.at(0, skirt - 0.05, 0, 0, () => {
    top = layRoof(m, {
      kind: 'gable',
      width: topW - 0.5,
      depth: topD,
      rise,
      over: 0.1,
      ends: 0.42,
      curve: 0.12,
      sag: 0.08,
      thick: cover.thick,
      rows: cover.rows,
      shag: cover.shag,
      coat: cover.coat,
      edge: cover.edge,
      ridge: { coat: ridge.coat, size: 0.24 },
      ...ribs,
      barge: gold ? { skin: 'gold' } : DARK,
      gable: { skin: 'plaster', tint: '#ece4d0' },
    });
    if (ornament) {
      // The ridge is stacked high and ends in upturned tiles.
      m.box(
        0,
        rise + cover.thick + 0.02,
        0,
        topW + 0.1,
        0.24,
        0.2,
        cover === TILED ? TILE_PLAIN : DARK,
      );
      for (const way of [-1, 1]) {
        const x = way * (topW / 2 + 0.05);
        const coat = gold
          ? ({ skin: 'gold' } as const)
          : cover === TILED
            ? { ...TILE_PLAIN, tint: '#4a525c' }
            : DARK;
        m.box(x, rise + cover.thick - 0.1, 0, 0.16, 0.5, 0.42, coat);
        m.beam(
          [x, rise + cover.thick + 0.35, 0],
          [x + way * 0.12, rise + cover.thick + (gold ? 0.95 : 0.66), 0],
          0.14,
          coat,
        );
      }
    }
  });
  return skirt + top;
}

/** A farmhouse roof: thick thatch, hipped all round, with logs laid across the ridge. */
function farmRoof(site: Site, w: number, d: number): void {
  const { mason: m } = site;
  if (d > w) {
    m.at(0, 0, 0, Math.PI / 2, () => farmRoof(site, d, w));
    return;
  }
  const rise = (d / 2) * 1.12;
  const ridge = Math.max(1.8, w - d * 0.62);
  layRoof(m, {
    kind: 'hip',
    width: w,
    depth: d,
    top: [ridge, 0],
    rise,
    over: 0.7,
    curve: 0.12,
    lift: 0.06,
    thick: THATCHED.thick,
    rows: 6,
    shag: THATCHED.shag,
    coat: THATCHED.coat,
    edge: THATCHED.edge,
    ridge: { coat: { skin: 'thatch', tint: '#a8947c' }, size: 0.42 },
  });
  const top = rise + THATCHED.thick + 0.22;
  for (let i = 0; i < 4; i++) {
    const x = (i / 3 - 0.5) * (ridge - 0.2);
    for (const way of [-1, 1])
      m.beam([x, top + 0.28, way * -0.22], [x, top - 0.55, way * 0.62], 0.12, DARK);
  }
  m.beam([-ridge / 2 - 0.3, top + 0.12, 0], [ridge / 2 + 0.3, top + 0.12, 0], 0.17, DARK);
}

/** A roof running round between two floors. */
function skirtRoof(
  m: Mason,
  w: number,
  d: number,
  inner: readonly [number, number],
  cover: Cover = TILED,
): number {
  const rise = ((d - inner[1]) / 2) * 0.62 + 0.25;
  layRoof(m, {
    kind: 'hip',
    width: w,
    depth: d,
    top: inner,
    rise,
    over: 0.75,
    curve: 0.3,
    lift: 0.32,
    thick: 0.13,
    rows: 2,
    coat: cover.coat,
    edge: cover.edge,
    ridge: { coat: TILE_PLAIN, size: 0.15 },
    ...(cover.ribs ? { ribs: cover.ribs } : {}),
  });
  return rise;
}

type Panel = 'screen' | 'lattice' | 'window' | 'plain' | 'door';

/** One wall: posts, boards below, plaster above, and paper screens between. */
function screenWall(
  site: Site,
  long: number,
  height: number,
  colours: Colours,
  panels: readonly Panel[],
  tall = true,
): void {
  const { mason: m } = site;
  const { plaster, boards, post } = colours;
  m.quad([-long / 2, 0, 0], [long / 2, 0, 0], [long / 2, height, 0], [-long / 2, height, 0], {
    ...plaster,
    low: 0.85,
  });
  const wide = long / panels.length;
  const lintel = Math.min(2.15, height - 0.35);
  m.box(0, height - 0.16, 0.04, long + 0.12, 0.18, 0.14, post, 'rail');
  m.box(0, lintel, 0.04, long, 0.12, 0.12, post, 'rail');
  m.box(0, -0.04, 0.04, long + 0.12, 0.16, 0.16, post, 'rail');
  for (let i = 0; i <= panels.length; i++)
    m.box(-long / 2 + i * wide, 0, 0.03, 0.17, height, 0.15, post, 'post');
  panels.forEach((panel, i) => {
    const x = -long / 2 + (i + 0.5) * wide;
    const inner = wide - 0.2;
    if (panel === 'screen' || panel === 'door') {
      const lit = site.chance(0.72) ? site.between(0.3, 0.6) : 0.02;
      const y0 = 0.12;
      const [oldU, oldV] = [m.shiftU, m.shiftV];
      [m.shiftU, m.shiftV] = [0, 0];
      const leaves = Math.max(2, Math.round(inner / 0.85));
      for (let j = 0; j < leaves; j++) {
        const lx = x - inner / 2 + ((j + 0.5) * inner) / leaves;
        const z = j % 2 ? 0.03 : 0.055;
        const h = inner / leaves / 2;
        m.box(lx, y0, z - 0.02, h * 2 - 0.02, 0.5, 0.05, { ...boards, upright: false }, 'rail');
        m.quad(
          [lx - h, y0 + 0.5, z],
          [lx + h, y0 + 0.5, z],
          [lx + h, lintel, z],
          [lx - h, lintel, z],
          { skin: 'paper', lit },
        );
        m.box(lx - h + 0.03, y0, z + 0.01, 0.07, lintel - y0, 0.05, post, 'post');
      }
      [m.shiftU, m.shiftV] = [oldU, oldV];
      if (panel === 'door')
        m.box(x + inner / 4, 0.95, 0.09, 0.05, 0.25, 0.03, { skin: 'gold', tint: '#b89850' });
    } else if (panel === 'window' || panel === 'lattice') {
      if (tall) m.box(x, 0.1, 0, inner, 0.75, 0.06, boards, 'rail');
      putWindow(site, x, 0.98, {
        width: Math.min(1.25, inner - 0.25),
        height: Math.min(0.95, lintel - 1.1),
        glass: 'paper',
        frame: post,
        thick: 0.09,
        out: 0.12,
      });
      if (panel === 'lattice') {
        // Close-set bars before the window.
        const w = Math.min(1.25, inner - 0.25);
        for (let bx = -w / 2 + 0.1; bx < w / 2; bx += 0.17)
          m.box(x + bx, 0.92, 0.12, 0.06, 1.05, 0.06, post, 'post');
      }
    } else if (tall) m.box(x, 0.1, 0, inner, 0.95, 0.06, boards, 'rail');
  });
}

function plan(site: Site, long: number, side: Side, doorX?: number): Panel[] {
  const count = Math.max(2, Math.round(long / 1.9));
  return Array.from({ length: count }, (_, i): Panel => {
    if (doorX !== undefined && Math.floor((doorX / long + 0.5) * count) === i) return 'door';
    if (side === 'front') return site.pick(['screen', 'screen', 'lattice', 'window']);
    if (side === 'back') return site.pick(['screen', 'window', 'plain']);
    return site.pick(['plain', 'window', 'plain']);
  });
}

function coloursOf(site: Site): Colours {
  const tint = site.pick(['#9a7860', '#b08c6c', '#86685a']);
  return {
    plaster: { skin: 'plaster', tint: site.pick(['#f4eee0', '#efe4cc', '#e8d8b8', '#f0ece4']) },
    boards: { skin: 'planks', tint: darker(tint, 1.15), upright: true },
    post: { skin: 'timber', tint },
  };
}

/** A strip of cloth over a doorway, in slit panels. */
function noren(m: Mason, x: number, y: number, width: number, tint: string): void {
  m.beam([x - width / 2 - 0.1, y, 0.2], [x + width / 2 + 0.1, y, 0.2], 0.05, DARK);
  const count = Math.max(3, Math.round(width / 0.45));
  m.thin(() => {
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [
        x - width / 2 + (i * width) / count + 0.02,
        x - width / 2 + ((i + 1) * width) / count - 0.02,
      ];
      m.quad([x0, y - 0.62, 0.2], [x1, y - 0.62, 0.2], [x1, y, 0.2], [x0, y, 0.2], {
        skin: 'cloth',
        tint,
        sway: 0.05,
      });
      if (i % 2 === 0)
        m.quad(
          [x0 + 0.1, y - 0.42, 0.212],
          [x1 - 0.1, y - 0.42, 0.212],
          [x1 - 0.1, y - 0.2, 0.212],
          [x0 + 0.1, y - 0.2, 0.212],
          { skin: 'cloth', tint: '#f0e8d4', sway: 0.05 },
        );
    }
  });
}

/** A small clipped pine with cloud-like pads. */
function pine(m: Mason, x: number, y: number, z: number, size: number): void {
  m.at(x, y, z, x * 3, () => {
    const bark: Coat = { skin: 'bark', tint: '#d8c0a8' };
    m.beam([0, -0.2, 0], [0.16 * size, 0.7 * size, 0], 0.13 * size, bark);
    m.beam([0.16 * size, 0.65 * size, 0], [-0.1 * size, 1.45 * size, 0.05], 0.1 * size, bark);
    const pads = [
      [0.45, 0.75, 0.1, 0.4],
      [-0.3, 1, -0.1, 0.36],
      [0.2, 1.25, 0.18, 0.34],
      [-0.1, 1.55, 0, 0.36],
    ] as const;
    pads.forEach(([px, py, pz, r], i) => {
      m.at(px * size, py * size, pz * size, i, () =>
        m.lathe(
          [
            [r * 0.6 * size, -0.05],
            [r * size, 0.06 * size],
            [r * 0.6 * size, 0.22 * size],
            [0.001, 0.27 * size],
          ],
          7,
          { skin: 'leaves', tint: '#527046', low: 0.75 },
          { sharp: true },
        ),
      );
    });
  });
}

function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const colours = coloursOf(site);
  const { post } = colours;
  const thatched = floors === 1 && site.use === 'house' && site.chance(0.5);
  const doorX = site.use === 'house' ? site.pick([-0.22, 0.22, 0]) * width : -width * 0.22;
  const height = 2.6;
  site.footing(BASE, { height: RAISED - 0.12, out: 0.1 });
  m.box(0, RAISED - 0.14, 0, width + 0.3, 0.14, depth + 0.3, post);

  m.at(0, RAISED, 0, 0, () => {
    for (const side of SIDES)
      site.side(side, width, depth, (long) =>
        screenWall(
          site,
          long,
          height,
          colours,
          plan(site, long, side, side === 'front' ? doorX : undefined),
        ),
      );
    // The veranda.
    m.at(0, 0, depth / 2, 0, () => {
      m.box(0, -0.12, 0.38, width + 0.3, 0.1, 0.72, { skin: 'planks', tint: '#c8a884' });
      for (let i = 0; i <= 3; i++) {
        const x = (i / 3 - 0.5) * (width + 0.1);
        m.box(
          x,
          site.ground(x, depth / 2 + 0.65) - RAISED - 0.2,
          0.66,
          0.14,
          RAISED + height + 0.24 - site.ground(x, depth / 2 + 0.65),
          0.14,
          post,
        );
      }
      m.box(0, height - 0.12, 0.66, width + 0.3, 0.16, 0.14, post);
      if (site.use !== 'house')
        noren(m, doorX, 2.2, 1.9, site.pick(['#3c4f78', '#a83e30', '#4f6a50']));
    });
  });
  site.steps(doorX, depth / 2 + 0.7, 1.4, { skin: 'ashlar', tint: '#e4e0d4' }, RAISED - 0.1);

  const wallTop = RAISED + height;
  if (floors > 1) {
    const inset = 0.55;
    const [w2, d2] = [width - inset * 2, depth - inset * 2];
    let rise = 0;
    m.at(0, wallTop, 0, 0, () => {
      rise = skirtRoof(m, width, depth, [w2, d2]);
    });
    const tall = FLOOR - 0.85;
    m.at(0, wallTop + rise - 0.1, 0, 0, () => {
      for (const side of SIDES) {
        site.side(side, w2, d2, (long) => {
          const count = Math.max(2, Math.round(long / 1.7));
          const panels = Array.from({ length: count }, (): Panel =>
            side === 'front'
              ? site.pick(['screen', 'screen', 'plain'])
              : site.pick(['plain', 'plain', 'screen']),
          );
          screenWall(site, long, tall, colours, panels, false);
        });
      }
      m.at(0, tall, 0, 0, () => sweeping(site, w2, d2, TILED));
    });
  } else {
    m.at(0, wallTop, 0, 0, () =>
      thatched ? farmRoof(site, width, depth) : sweeping(site, width, depth, TILED),
    );
  }
  site.smoke(width * 0.2, wallTop + 2.6, 0);

  const edge = depth / 2 + 0.85;
  if (site.use === 'house') {
    const x = (doorX > 0 ? -1 : 1) * (width / 2 - 0.4);
    if (site.chance(0.6))
      pine(m, x, site.ground(x, edge + 0.1), edge + 0.1, site.between(0.8, 1.1));
    else pot(m, x, site.ground(x, edge + 0.1), edge + 0.1, 0.9, '#7c9a50', '#4f6478');
    if (site.chance(0.35))
      m.at(0, RAISED, depth / 2, 0, () =>
        paperLantern(site, doorX + 0.95, 2.35, 0.66, 0.36, '#ffe0a8'),
      );
  }
  if (site.use === 'inn') {
    m.at(0, RAISED, depth / 2, 0, () => {
      for (let i = 0; i < 6; i++)
        paperLantern(site, (i / 5 - 0.5) * (width - 0.8), 2.4, 0.86, 0.42, '#f08048');
    });
  }
  fitOut(site, {
    z: edge,
    doorX,
    half: width / 2,
    signY: 2.35,
    wood: post,
    cloth: site.pick(CLOTHS),
    poles: true,
    lanterns: site.use !== 'inn',
  });
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours = coloursOf(site);
  const split = -width * 0.1;
  const height = 2.9;
  const closed = split + width / 2;
  site.footing(BASE);
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    for (const side of SIDES)
      site.side(side, closed, depth, (long) =>
        screenWall(
          site,
          long,
          height,
          colours,
          plan(site, long, side, side === 'front' ? 0 : undefined),
        ),
      );
  });
  openBay(site, split, width / 2, height, {
    wall: { ...colours.boards },
    stone: BASE,
    wood: colours.post,
    chimneyTop: height + 3.6,
  });
  m.at(0, height, 0, 0, () => sweeping(site, width, depth, TILED));
}

/** A red gate of two pillars and two beams, standing in the current frame. */
function torii(m: Mason, width: number, height: number): void {
  for (const way of [-1, 1]) {
    m.at((way * width) / 2, 0, 0, 0, () => {
      m.lathe(
        [
          [0.25, -0.1],
          [0.25, 0.3],
        ],
        10,
        { skin: 'plain', tint: '#3a3634' },
      );
      m.lathe(
        [
          [0.19, 0.3],
          [0.16, height],
        ],
        10,
        RED,
      );
    });
  }
  m.box(0, height * 0.76, 0, width + 0.7, 0.24, 0.17, RED);
  m.box(0, height * 0.76, 0, 0.3, height * 0.26, 0.14, RED);
  const half = width / 2 + 0.85;
  // The top beam curves up at its ends.
  for (let i = 0; i < 6; i++) {
    const at = (n: number): readonly [number, number, number] => {
      const v = (n / 6) * 2 - 1;
      return [v * half, height + 0.12 + Math.abs(v) ** 3 * 0.26, 0];
    };
    const lift = (p: readonly [number, number, number]): readonly [number, number, number] => [
      p[0] * 1.03,
      p[1] + 0.2,
      0,
    ];
    m.beam(at(i), at(i + 1), 0.24, RED, 0.22);
    m.beam(lift(at(i)), lift(at(i + 1)), 0.13, { skin: 'plain', tint: '#3c4048' }, 0.36);
  }
}

/** A shrine hall on a stone terrace, behind a red gate. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const stone: Coat = { skin: 'ashlar', tint: '#e6e2d6', low: 0.75 };
  const terrace = 0.6;
  site.footing(stone, { height: terrace, out: 0.02 });
  m.box(0, terrace - 0.1, 0, width + 0.2, 0.12, depth + 0.2, { skin: 'ashlar', tint: '#f0ece0' });
  site.steps(0, depth / 2 + 0.1, 2.6, stone, terrace);
  const [w, d] = [width - 0.9, depth * 0.55];
  const white: Colours = { plaster: { skin: 'plaster', tint: '#f8f4ea' }, boards: RED, post: RED };
  m.at(0, terrace, -depth / 2 + d / 2 + 0.5, 0, () => {
    m.box(0, 0, 0.25, w + 0.7, 0.4, d + 1.1, { skin: 'planks', tint: '#c89a70' });
    m.at(0, 0.4, 0, 0, () => {
      for (const side of SIDES) {
        site.side(side, w - 0.5, d - 0.5, (long) => {
          const count = side === 'front' ? 3 : Math.round(long / 1.8);
          const panels = Array.from({ length: count }, (_, i): Panel =>
            side === 'front' ? (i === 1 ? 'door' : 'screen') : i % 2 ? 'screen' : 'plain',
          );
          screenWall(site, long, 3, white, panels);
        });
      }
      for (let i = 0; i < 4; i++) {
        const x = (i / 3 - 0.5) * (w + 0.1);
        m.at(x, 0, d / 2 + 0.45, 0, () =>
          m.lathe(
            [
              [0.17, 0],
              [0.15, 3],
            ],
            9,
            RED,
          ),
        );
        m.box(x, 2.8, d / 2 + 0.45, 0.42, 0.18, 0.42, { skin: 'gold' });
      }
      m.box(0, 2.95, d / 2 + 0.45, w + 0.6, 0.22, 0.22, RED);
      // A great twisted rope with paper streamers.
      for (let i = 0; i < 8; i++) {
        const at = (n: number): readonly [number, number, number] => {
          const v = (n / 8) * 2 - 1;
          return [v * w * 0.34, 2.45 + v * v * 0.36, d / 2 + 0.5];
        };
        m.beam(at(i), at(i + 1), 0.16 + 0.1 * Math.sin((i / 7) * Math.PI), {
          skin: 'thatch',
          tint: '#fff0d0',
        });
      }
      m.thin(() => {
        for (const x of [-1.1, -0.35, 0.35, 1.1])
          m.quad(
            [x - 0.1, 1.85, d / 2 + 0.52],
            [x + 0.1, 1.85, d / 2 + 0.52],
            [x + 0.1, 2.45, d / 2 + 0.52],
            [x - 0.1, 2.45, d / 2 + 0.52],
            { skin: 'cloth', sway: 0.1 },
          );
      });
      for (const way of [-1, 1])
        paperLantern(site, way * (w / 2 - 0.75), 2.75, d / 2 + 0.45, 0.5, '#ffd8a0');
      m.at(0, 3.05, 0.2, 0, () => {
        let rise = 0;
        const [w2, d2] = [w - 1.7, d - 1.3];
        rise = skirtRoof(m, w + 0.2, d + 0.6, [w2, d2]);
        m.box(0, rise - 0.3, 0, w2, 1, d2, white.plaster, 'sides');
        for (const side of SIDES)
          site.side(side, w2, d2, (long) =>
            m.box(0, rise + 0.45, 0.02, long + 0.1, 0.2, 0.12, RED, 'rail'),
          );
        m.at(0, rise + 0.65, 0, 0, () =>
          sweeping(site, w2, d2, TILED, { over: 0.85, pitch: 0.95, gold: true }),
        );
      });
    });
  });
  m.at(0, terrace, depth / 2 - 0.55, 0, () => torii(m, 3.4, 3.3));
  for (const way of [-1, 1]) {
    m.at(way * (width / 2 - 0.65), terrace, depth / 2 - 1.7, 0, () => stoneLantern(site));
    pine(m, way * (width / 2 - 0.6), terrace, depth / 2 - 3, 1);
    bush(m, way * (width / 2 - 0.4), terrace, depth / 2 - 0.35, 0.28, '#668a48', way + 3);
  }
}

function stoneLantern(site: Site): void {
  const { mason: m } = site;
  const stone: Coat = { skin: 'boulders', tint: '#eceade' };
  m.lathe(
    [
      [0.32, 0],
      [0.32, 0.14],
      [0.13, 0.24],
      [0.11, 0.8],
      [0.27, 0.95],
      [0.27, 1.05],
    ],
    6,
    stone,
    { sharp: true },
  );
  m.box(0, 1.05, 0, 0.27, 0.32, 0.27, { skin: 'glow', lit: 0.8, tint: '#ffd890' }, 'sides');
  m.at(0, 1.37, 0, Math.PI / 4, () =>
    m.lathe(
      [
        [0.5, 0],
        [0.47, 0.1],
        [0.14, 0.28],
        [0.09, 0.42],
        [0.001, 0.52],
      ],
      4,
      stone,
      { sharp: true },
    ),
  );
  site.lamp(0, 1.25, 0);
}

/** The lord's keep: a sloping stone base and three white tiers of shrinking roofs. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours: Colours = {
    plaster: { skin: 'plaster', tint: '#f8f4ea' },
    boards: { skin: 'planks', tint: '#6a5446', upright: true },
    post: { skin: 'timber', tint: '#6e5444' },
  };
  const base = 1.3;
  const low =
    Math.min(
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => site.ground((x * width) / 2, (z * depth) / 2))),
    ) - 0.5;
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const h = long / 2;
      m.quad([-h - 0.55, low, 0.55], [h + 0.55, low, 0.55], [h, base, 0], [-h, base, 0], {
        ...BASE,
        low: 0.65,
      });
    });
  }
  m.box(0, base - 0.06, 0, width + 0.1, 0.1, depth + 0.1, { skin: 'ashlar', tint: '#e8e4d8' });
  const tiers = [
    [width - 0.3, depth - 0.3, 2.9],
    [width - 4, depth - 2.8, 2.1],
    [width - 7.6, depth - 5.2, 1.9],
  ] as const;
  let y = base;
  tiers.forEach(([w, d, h], i) => {
    m.at(0, y, 0, 0, () => {
      for (const side of SIDES) {
        site.side(side, w, d, (long) => {
          const count = Math.max(2, Math.round(long / 2));
          const panels = Array.from({ length: count }, (_, j): Panel =>
            i === 0 && side === 'front' && Math.abs(j - (count - 1) / 2) < 0.6
              ? 'door'
              : (j + i) % 2
                ? 'lattice'
                : i === 2
                  ? 'screen'
                  : 'window',
          );
          screenWall(site, long, h, colours, panels, i === 0);
        });
      }
      const next = tiers[i + 1];
      let rise: number;
      if (next) {
        rise = 0;
        m.at(0, h, 0, 0, () => {
          rise = skirtRoof(m, w, d, [next[0], next[1]]);
          // A small gable breaks the line of the eaves on both fronts.
          for (const turn of [0, Math.PI]) {
            m.at(0, 0, 0, turn, () =>
              m.at(0, 0.12, d / 2 - 0.35, Math.PI / 2, () =>
                layRoof(m, {
                  kind: 'gable',
                  width: 1.7,
                  depth: 3.4 - i,
                  rise: 1.25 - i * 0.2,
                  over: 0.4,
                  ends: 0.3,
                  curve: 0.3,
                  thick: 0.13,
                  rows: 3,
                  coat: TILE,
                  edge: TILED.edge,
                  ridge: { coat: TILE_PLAIN, size: 0.16 },
                  barge: DARK,
                  gable: colours.plaster,
                  ...(TILED.ribs ? { ribs: TILED.ribs } : {}),
                }),
              ),
            );
          }
        });
        y += h + rise - 0.1;
      } else m.at(0, h, 0, 0, () => sweeping(site, w, d, TILED, { gold: true, pitch: 0.95 }));
    });
  });
  // Steps climb the base to a roofed door.
  m.at(0, 0, depth / 2, 0, () => {
    for (let i = 0; i < 6; i++) {
      const top = base - 0.02 - i * 0.21;
      m.box(0, low, 0.2 + i * 0.27, 2.8, top - low, 0.34, { skin: 'ashlar', tint: '#e8e4d8' });
    }
    for (const way of [-1, 1]) {
      const x = way * 1.75;
      m.box(x, low, 1.5, 0.3, base + 1.15 - low, 0.3, { skin: 'ashlar', tint: '#e8e4d8' });
      m.at(x, base + 1.15, 1.5, 0, () => m.box(0, 0, 0, 0.5, 0.12, 0.5, TILE_PLAIN));
      paperLantern(site, x, base + 2.55, 0.65, 0.5, '#ffd8a0');
      m.beam([x, base + 2.5, 0], [x, base + 2.5, 0.75], 0.08, DARK);
      banner(m, way * 4.3, base + 2.5, 0.75, 2.1, BANNER.picture, BANNER.tint, 0.2);
    }
  });
}

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};
const TOWER_WINDOW: WindowStyle = {
  width: 1.1,
  height: 0.8,
  glass: 'paper',
  frame: DARK,
  thick: 0.09,
};

/** How the Kaiharans build. */
export const kaihara: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'boulders', tint: '#dedbd0', low: 0.7 },
    trim: { skin: 'ashlar', tint: '#dcd8cc' },
    crest: 'tiled',
    batter: 0.45,
    towerTop: (site, y, size) => {
      const { mason: m } = site;
      const w = size - 0.6;
      m.at(0, y, 0, 0, () => {
        m.box(0, 0, 0, w, 2.4, w, { skin: 'plaster', tint: '#f6f1e4', low: 0.85 }, 'sides');
        for (const side of SIDES) {
          site.side(side, w, w, (long) => {
            for (const at of [0.9, 2.2]) m.box(0, at, 0.02, long + 0.12, 0.14, 0.12, DARK, 'rail');
            putWindow(site, 0, 1.15, TOWER_WINDOW);
          });
        }
        m.at(0, 2.4, 0, 0, () => sweeping(site, w, w - 0.6, TILED, { over: 0.9 }));
        flag(m, 0, 4.4, 0, 1.9, BANNER.picture, BANNER.tint);
      });
    },
  },
  banner: BANNER,
  cloths: CLOTHS,
  crops: ['rice', 'tea', 'rice', 'cabbage'],
  wood: { skin: 'timber', tint: '#8c6c54' },
  stone: BASE,
  roof: { skin: 'shingle', tint: '#c8b8a8' },
  lamp: 'stone',
};
