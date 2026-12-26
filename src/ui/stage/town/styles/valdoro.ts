/**
 * Valdoro: sun-worn stucco in ochre, rose, and cream, low roofs of round
 * terracotta tiles, green shutters, arches, and balconies full of flowers.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade).
 */
import type { BuildingUse } from '../../../../core/townPlan';
import { bench, pot } from '../clutter';
import { darker, type Coat, type Mason } from '../mason';
import {
  banner,
  bareWindow,
  bush,
  flag,
  gildedSun,
  IRON,
  ivy,
  opening,
  putDoor,
  putWindow,
  surround,
  wallLantern,
  type Head,
  type WindowStyle,
} from '../parts';
import { layRoof } from '../roofs';
import { FLOOR, SIDES, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const PALE: Coat = { skin: 'ashlar', tint: '#fbf2de' };
/** Smooth and white, for the fronts of churches. */
const MARBLE: Coat = { skin: 'plaster', tint: '#fffaf0', low: 0.9 };
const FOOT: Coat = { skin: 'ashlar', tint: '#d8c8aa', low: 0.72 };
const TILE: Coat = { skin: 'terracotta', tint: '#f4e6dc' };
const RIB: Coat = { skin: 'plain', tint: '#c47a54' };
const EAVE: Coat = { skin: 'timber', tint: '#b8936c' };
const STUCCOS = ['#eec07c', '#f0d8a4', '#e09a72', '#f4e6c8', '#e8b48c', '#d88a62', '#efcf90'];
const SHUTTERS = ['#5f8262', '#4f7a78', '#8a6a48', '#6f8a54'];
const FLOWERS = ['#d8443c', '#e86a8a', '#f0e6e0', '#e8a83c'];
const BANNER = { picture: 'valdoro', tint: '#4a3a7c' } as const;
const CLOTHS = [
  ['#c8553a', '#f6e8cc'],
  ['#5f8262', '#f6e8cc'],
  ['#d8a040', '#f6e8cc'],
] as const;

interface Colours {
  readonly wall: Coat;
  readonly window: WindowStyle;
}

function coloursOf(site: Site): Colours {
  return {
    wall: { skin: 'stucco', tint: site.pick(STUCCOS), low: 0.8 },
    window: {
      width: 0.85,
      height: 1.3,
      glass: 'panes',
      frame: PALE,
      thick: 0.14,
      out: 0.08,
      shutters: { skin: 'painted', tint: site.pick(SHUTTERS) },
      sill: PALE,
    },
  };
}

/** A low tiled roof on wooden brackets. Ridge along x. */
function tiles(
  site: Site,
  w: number,
  d: number,
  kind: 'hip' | 'gable',
  wall?: Coat,
  pitch = 0.5,
): number {
  const { mason: m } = site;
  const over = 0.5;
  // Rafter ends show under the eaves.
  for (const side of SIDES) {
    if (kind === 'gable' && (side === 'left' || side === 'right')) continue;
    site.side(side, w, d, (long) => {
      const count = Math.round(long / 0.7);
      for (let i = 0; i < count; i++)
        m.box(((i + 0.5) / count - 0.5) * long, -0.2, 0.18, 0.13, 0.16, 0.4, EAVE, 'post');
    });
  }
  return layRoof(m, {
    kind,
    width: w,
    depth: d,
    rise: (Math.min(w, d) / 2) * pitch,
    over,
    ends: 0.3,
    sag: kind === 'gable' ? 0.06 : 0,
    thick: 0.13,
    rows: 3,
    coat: TILE,
    edge: { skin: 'plain', tint: '#a4603f' },
    ribs: RIB,
    ridge: { coat: { skin: 'plain', tint: '#b86c48' }, size: 0.15 },
    ...(wall ? { gable: wall } : {}),
    ...(kind === 'hip' && w > d ? { top: [w - d, 0] as const } : {}),
  });
}

/** A roof the right way round for the building under it. */
function cover(site: Site, w: number, d: number, kind: 'hip' | 'gable', wall: Coat): number {
  if (w >= d) return tiles(site, w, d, kind, wall);
  let top = 0;
  site.mason.at(0, 0, 0, Math.PI / 2, () => {
    top = tiles(site, d, w, kind, wall);
  });
  return top;
}

/** Dressed stones up the corners of a block. */
function quoins(m: Mason, w: number, d: number, y0: number, y1: number): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let y = y0, i = 0; y < y1 - 0.2; y += 0.5, i++) {
        const [a, b] = i % 2 ? [0.55, 0.32] : [0.32, 0.55];
        m.box(
          sx * (w / 2 - a / 2 + 0.04),
          y,
          sz * (d / 2 - b / 2 + 0.04),
          a,
          Math.min(0.46, y1 - y),
          b,
          PALE,
          'sides',
        );
      }
    }
  }
}

/** A balcony with an iron rail and pots, on the current wall. */
function balcony(site: Site, x: number, y: number, width: number): void {
  const { mason: m } = site;
  const out = 0.85;
  m.box(x, y - 0.14, out / 2, width, 0.14, out, PALE);
  for (const way of [-1, 1]) {
    m.quad(
      [x + way * width * 0.36 - 0.1, y - 0.55, 0],
      [x + way * width * 0.36 + 0.1, y - 0.55, 0],
      [x + way * width * 0.36 + 0.1, y - 0.14, out * 0.7],
      [x + way * width * 0.36 - 0.1, y - 0.14, out * 0.7],
      PALE,
    );
  }
  for (let bx = -width / 2 + 0.06; bx <= width / 2; bx += 0.2)
    m.box(x + bx, y, out - 0.06, 0.035, 0.8, 0.035, IRON, 'sides');
  for (const way of [-1, 1]) {
    for (let z = 0.15; z < out - 0.1; z += 0.22)
      m.box(x + way * (width / 2 - 0.04), y, z, 0.035, 0.8, 0.035, IRON, 'sides');
    m.box(x + way * (width / 2 - 0.04), y + 0.8, out / 2, 0.06, 0.05, out, IRON);
  }
  m.box(x, y + 0.8, out - 0.06, width, 0.05, 0.06, IRON);
  for (const way of [-1, 1]) {
    pot(m, x + way * (width / 2 - 0.3), y, out - 0.34, 0.62, '#6f8f44');
    const colour = site.pick(FLOWERS);
    for (let i = 0; i < 5; i++) {
      m.at(
        x + way * (width / 2 - 0.3) + site.between(-0.16, 0.16),
        y + site.between(0.45, 0.68),
        out - 0.34 + site.between(-0.02, 0.18),
        i,
        () =>
          m.lathe(
            [
              [0.07, 0],
              [0.001, 0.09],
            ],
            4,
            { skin: 'plain', tint: colour },
            { sharp: true },
          ),
      );
    }
  }
}

/** An open arch, dark within, on the current wall. */
function archway(
  site: Site,
  x: number,
  width: number,
  height: number,
  frame: Coat = PALE,
  head: Head = 'round',
  lit = 0.35,
): void {
  const { mason: m } = site;
  m.at(x, 0, 0, 0, () => {
    m.polygon(opening(width, height, head, 0.015), { skin: 'panes', lit, tint: '#c8b8a0' });
    surround(m, opening(width, height, head), 0.2, 0.2, frame);
    m.box(0, height + 0.02, 0.12, 0.24, 0.32, 0.26, frame);
  });
}

function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const colours = coloursOf(site);
  const { wall, window } = colours;
  const low = floors > 1 ? FLOOR : 3;
  const top = floors > 1 ? low + FLOOR - 0.1 : low;
  const doorX = site.use === 'house' ? site.pick([-0.24, 0.24, 0]) * width : -width * 0.22;
  site.footing(FOOT, { height: 0.5, out: 0.07 });
  m.box(0, 0, 0, width, top, depth, wall, 'sides');
  if (site.chance(0.55)) quoins(m, width, depth, 0.5, top);
  if (floors > 1) m.box(0, low - 0.1, 0, width + 0.16, 0.16, depth + 0.16, PALE);
  m.box(0, top - 0.2, 0, width + 0.2, 0.2, depth + 0.2, PALE);

  const shop = site.use === 'store' || site.use === 'inn';
  const hasBalcony = floors > 1 && site.chance(site.use === 'house' ? 0.55 : 1);
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const front = side === 'front';
      const count = Math.max(2, Math.round(long / 2.2));
      for (let floor = 0; floor < floors; floor++) {
        const y = floor * low + (floor ? 0.95 : 1.05);
        for (let i = 0; i < count; i++) {
          const x = ((i + 0.5) / count - 0.5) * long;
          if (!front && site.chance(0.55)) continue;
          if (front && floor === 0 && (Math.abs(x - doorX) < 1.5 || shop)) continue;
          if (front && floor === 1 && hasBalcony && Math.abs(x - doorX) < 1.3) continue;
          const flowers =
            front && site.chance(0.4)
              ? { box: { skin: 'plain', tint: '#b5673f' } as Coat, colours: FLOWERS }
              : undefined;
          putWindow(
            site,
            x,
            y,
            front
              ? {
                  ...window,
                  head: floor ? 'flat' : 'low',
                  flowers,
                  sill: flowers ? undefined : PALE,
                }
              : bareWindow(window),
          );
        }
      }
      if (!front) return;
      putDoor(site, doorX, {
        width: 1.2,
        height: 2.35,
        head: 'round',
        leaf: { skin: 'painted', tint: site.pick(['#a87a50', '#6a8a6a', '#96543f']) },
        frame: PALE,
        thick: 0.24,
        out: 0.16,
        straps: site.chance(0.5),
      });
      if (shop) {
        const from = doorX + 1.2;
        const n = Math.max(2, Math.round((long / 2 - from) / 2));
        for (let i = 0; i < n; i++)
          archway(site, from + ((i + 0.5) * (long / 2 - from - 0.1)) / n, 1.35, 2.35);
      }
      if (hasBalcony) {
        balcony(site, doorX, low + 0.06, 2.1);
        putWindow(
          site,
          doorX,
          low + 0.2,
          { ...window, width: 1, height: 1.95, head: 'round', sill: undefined },
          site.light(),
        );
      }
      if (site.use === 'house' && site.chance(0.4))
        ivy(site, (doorX > 0 ? -1 : 1) * width * 0.42, 1.7, top - 0.5, '#6a8a3c');
    });
  }
  site.steps(doorX, depth / 2, 1.7, PALE);

  let roof = 0;
  m.at(0, top, 0, 0, () => {
    roof = cover(site, width, depth, site.chance(0.5) ? 'hip' : 'gable', wall);
  });
  // A roof-top lookout, or a plain chimney.
  if (floors > 1 && site.chance(0.4)) {
    m.at(site.pick([-1, 1]) * width * 0.16, top + roof * 0.35, -depth * 0.06, 0, () => {
      const [w, h] = [2.1, roof * 0.65 + 1.2];
      m.box(0, 0, 0, w, h, w, wall, 'sides');
      m.box(0, h - 0.12, 0, w + 0.12, 0.14, w + 0.12, PALE);
      for (const side of SIDES)
        site.side(side, w, w, () =>
          m.at(0, h - 1.05, 0, 0, () => archway(site, 0, 0.75, 0.85, PALE, 'round', site.light())),
        );
      m.at(0, h, 0, 0, () => tiles(site, w, w, 'hip'));
    });
  }
  const cx = site.pick([-1, 1]) * width * 0.32;
  const cy = top + roof + 0.35;
  m.box(cx, top, -depth * 0.2, 0.62, cy - top, 0.62, wall, 'sides');
  m.box(cx, cy, -depth * 0.2, 0.8, 0.12, 0.8, PALE);
  m.at(cx, cy + 0.12, -depth * 0.2, 0, () => {
    for (const way of [-1, 1]) m.box(way * 0.26, 0, 0, 0.12, 0.25, 0.5, wall);
    m.at(0, 0.25, 0, 0, () =>
      layRoof(m, {
        kind: 'gable',
        width: 0.7,
        depth: 0.55,
        rise: 0.22,
        over: 0.12,
        thick: 0.07,
        rows: 1,
        coat: TILE,
        edge: RIB,
        gable: wall,
      }),
    );
  });
  site.smoke(cx, cy + 0.5, -depth * 0.2);

  const edge = depth / 2 + 0.4;
  if (site.use === 'house') {
    for (const way of [-1, 1]) {
      if (!site.chance(0.55)) continue;
      const x = doorX + way * 1.15;
      if (Math.abs(x) < width / 2 + 0.2) lemon(site, x, edge);
    }
  }
  if (site.use === 'inn') vineArbour(site, width * 0.16, depth / 2, width * 0.62);
  fitOut(site, {
    z: depth / 2,
    doorX,
    half: width / 2,
    signY: low - 0.4,
    wood: { skin: 'timber', tint: '#a88460' },
    cloth: site.pick(CLOTHS),
  });
}

/** A little tree in a clay pot. */
function lemon(site: Site, x: number, z: number): void {
  const { mason: m } = site;
  const y = site.ground(x, z);
  pot(m, x, y, z, 1.15);
  m.box(x, y + 0.4, z, 0.07, 0.7, 0.07, { skin: 'bark' }, 'sides');
  bush(m, x, y + 0.95, z, 0.36, '#5f8440', x * 7);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    m.at(x + Math.cos(a) * 0.34, y + 1.1 + (i % 3) * 0.12, z + Math.sin(a) * 0.3, 0, () =>
      m.lathe(
        [
          [0.001, -0.06],
          [0.06, 0],
          [0.001, 0.07],
        ],
        5,
        { skin: 'plain', tint: '#f0c440' },
      ),
    );
  }
}

/** Posts and beams overgrown with vines, before an inn. */
function vineArbour(site: Site, x: number, z: number, width: number): void {
  const { mason: m } = site;
  const [y, out] = [2.62, 1.35];
  const wood: Coat = { skin: 'timber', tint: '#b8946c' };
  for (const way of [-1, 0, 1]) {
    const px = x + way * (width / 2 - 0.1);
    m.box(
      px,
      site.ground(px, z + out) - 0.3,
      z + out,
      0.13,
      y + 0.3 - site.ground(px, z + out),
      0.13,
      wood,
    );
  }
  m.box(x, y, z + out, width + 0.3, 0.12, 0.12, wood);
  for (let i = 0; i <= 8; i++)
    m.box(x + (i / 8 - 0.5) * width, y + 0.12, z + out / 2, 0.08, 0.09, out + 0.4, wood);
  for (let i = 0; i < 22; i++) {
    const [px, pz] = [x + site.between(-0.5, 0.5) * width, z + site.between(0.1, out + 0.15)];
    bush(
      m,
      px,
      y + 0.14,
      pz,
      site.between(0.2, 0.33),
      site.pick(['#6f8f3c', '#82a048', '#5f7f36']),
      i,
    );
    if (i % 3 === 0) m.box(px, y - 0.2, pz, 0.12, 0.26, 0.12, { skin: 'goods', tint: '#8a5494' });
  }
  bench(m, x + 0.4, site.ground(x, z + 0.8) - 0.02, z + 0.85, 1.6, wood);
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours = coloursOf(site);
  const split = -width * 0.1;
  const height = 3.1;
  const closed = split + width / 2;
  site.footing(FOOT);
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    m.box(0, 0, 0, closed, height, depth, colours.wall, 'sides');
    quoins(m, closed, depth, 0, height);
    site.side('front', closed, depth, () =>
      putDoor(site, 0, {
        width: 1.2,
        height: 2.3,
        head: 'round',
        leaf: { skin: 'planks', tint: '#b88a60' },
        frame: PALE,
        thick: 0.22,
        straps: true,
      }),
    );
    site.side('left', closed, depth, () => putWindow(site, 0, 1.1, bareWindow(colours.window)));
  });
  openBay(site, split, width / 2, height, {
    wall: { skin: 'brick', tint: '#f4e0cc' },
    stone: { skin: 'brick', tint: '#f0dcc8' },
    wood: EAVE,
    chimneyTop: height + 2.9,
  });
  m.at(0, height, 0, 0, () => cover(site, width, depth, 'gable', colours.wall));
}

/** A church with a striped marble front, a rose window, and a tiled dome. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const cream: Coat = { skin: 'stucco', tint: '#f6e8c8', low: 0.8 };
  const green: Coat = { skin: 'plain', tint: '#7f9a88' };
  const height = 5.2;
  site.footing(FOOT, { height: 0.5, out: 0.1 });
  m.box(0, 0, 0, width, height, depth - 0.8, cream, 'sides');
  for (const side of ['left', 'right'] as const) {
    site.side(side, width, depth - 0.8, (long) => {
      for (let i = 0; i < 4; i++) {
        const x = ((i + 0.5) / 4 - 0.5) * long;
        putWindow(
          site,
          x,
          2.2,
          { width: 0.7, height: 1.8, head: 'round', glass: 'stained', frame: PALE, thick: 0.14 },
          0.8,
        );
        m.box(x + long / 8, 0, 0.12, 0.4, height, 0.26, PALE, 'post');
      }
    });
  }
  m.at(0, height, 0, Math.PI / 2, () => tiles(site, depth - 0.8, width, 'gable', cream, 0.55));
  // The front stands higher than the nave, in bands of white and green.
  m.at(0, 0, depth / 2 - 0.45, 0, () => {
    const [h, half] = [height + 0.7, width / 2];
    m.box(0, 0, 0, width, h, 0.9, MARBLE, 'sides');
    m.polygon(
      [
        [-half, h, 0.45],
        [half, h, 0.45],
        [0, h + 2.2, 0.45],
      ],
      MARBLE,
    );
    m.polygon(
      [
        [half, h, -0.45],
        [-half, h, -0.45],
        [0, h + 2.2, -0.45],
      ],
      MARBLE,
    );
    for (const way of [-1, 1]) {
      const [a, b] = [way * (half + 0.12), 0] as const;
      m.beam([a, h - 0.02, 0], [b, h + 2.3, 0], 0.22, PALE, 1.1);
      m.at(way * (half - 0.2), h, 0, 0, () => {
        m.lathe(
          [
            [0.22, 0],
            [0.22, 0.7],
            [0.3, 0.75],
            [0.001, 1.6],
          ],
          8,
          PALE,
          { sharp: true },
        );
      });
    }
    gildedSun(m, 0, h + 2.3, 0, 0.75);
    m.at(0, 0, 0.45, 0, () => {
      for (let y = 0.7; y < h - 0.2; y += 0.72) {
        for (const way of [-1, 1]) {
          const inner = y < 3.3 ? 1.35 : 1.62;
          m.box((way * (half + inner)) / 2, y, 0.015, half - inner, 0.2, 0.05, green, 'rail');
        }
      }
      for (const way of [-1, 1]) m.box(way * (half - 0.22), 0, 0.08, 0.45, h, 0.2, PALE, 'post');
      m.box(0, 3.55, 0.08, width, 0.2, 0.24, PALE, 'rail');
      m.box(0, h - 0.15, 0.08, width + 0.2, 0.24, 0.3, PALE);
      putDoor(site, 0, {
        width: 1.6,
        height: 2.8,
        head: 'round',
        leaf: { skin: 'planks', tint: '#a87850' },
        frame: PALE,
        thick: 0.34,
        out: 0.3,
        double: true,
        straps: true,
      });
      surround(m, opening(2.35, 3.2, 'round'), 0.12, 0.16, green);
      // The rose window: a wheel of coloured glass.
      m.placed(0, 4.72, 0.02, [1, 0, 0], [0, 0, 1], () => {
        m.lathe(
          [
            [1.02, 0],
            [0.001, 0.02],
          ],
          16,
          { skin: 'stained', lit: 0.85 },
          { sharp: true },
        );
        m.lathe(
          [
            [1.32, 0],
            [1.28, 0.16],
            [1.02, 0.18],
            [0.98, 0.02],
          ],
          20,
          PALE,
        );
        m.lathe(
          [
            [0.3, 0.02],
            [0.26, 0.12],
            [0.001, 0.14],
          ],
          10,
          PALE,
        );
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        m.beam(
          [Math.cos(a) * 0.2, 4.72 + Math.sin(a) * 0.2, 0.07],
          [Math.cos(a) * 1.08, 4.72 + Math.sin(a) * 1.08, 0.07],
          0.08,
          PALE,
        );
      }
      wallLantern(site, -1.75, 2.5, 0.28);
      wallLantern(site, 1.75, 2.5, 0.28);
    });
  });
  site.steps(0, depth / 2, 3.4, PALE);
  // The dome over the crossing.
  m.at(0, height, -depth * 0.2, 0, () => {
    const r = 2.45;
    m.lathe(
      [
        [r, 0],
        [r, 2.7],
      ],
      8,
      { ...cream, low: 0.9 },
      { sharp: true, turn: Math.PI / 8 },
    );
    m.lathe(
      [
        [r + 0.16, 2.6],
        [r + 0.2, 2.82],
        [r - 0.2, 2.84],
      ],
      8,
      PALE,
      { sharp: true, turn: Math.PI / 8 },
    );
    for (let i = 0; i < 8; i++) {
      m.at(0, 0, 0, (i / 8) * Math.PI * 2, () =>
        m.at(0, 1.35, r * 0.925, 0, () =>
          putWindow(
            site,
            0,
            0,
            { width: 0.55, height: 1, head: 'round', glass: 'stained', frame: PALE, thick: 0.1 },
            0.8,
          ),
        ),
      );
    }
    m.lathe(
      [
        [r, 2.8],
        [r * 0.95, 3.7],
        [r * 0.76, 4.6],
        [r * 0.44, 5.3],
        [0.4, 5.6],
      ],
      8,
      TILE,
      { sharp: true, turn: Math.PI / 8 },
    );
    // Pale ribs run up between the tiles.
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
      const line = [
        [r, 2.8],
        [r * 0.95, 3.7],
        [r * 0.76, 4.6],
        [r * 0.44, 5.3],
        [0.4, 5.6],
      ] as const;
      for (let k = 0; k < 4; k++) {
        const [p, q] = [line[k], line[k + 1]];
        if (p && q)
          m.beam(
            [Math.sin(a) * p[0], p[1], Math.cos(a) * p[0]],
            [Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]],
            0.17,
            PALE,
          );
      }
    }
    m.lathe(
      [
        [0.42, 5.5],
        [0.36, 6.4],
        [0.5, 6.45],
        [0.001, 7.1],
      ],
      8,
      PALE,
      { sharp: true },
    );
    m.lathe(
      [
        [0.001, 7],
        [0.16, 7.18],
        [0.001, 7.36],
      ],
      8,
      { skin: 'gold' },
    );
    gildedSun(m, 0, 7.2, 0, 0.6);
  });
}

/** The palace: an arcade below, tall arched windows above, battlements, and a tower. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const wall: Coat = { skin: 'stucco', tint: '#eebf86', low: 0.82 };
  const base: Coat = { skin: 'ashlar', tint: '#eadbbc', low: 0.75 };
  const [low, top] = [3.6, 7.6];
  site.footing(FOOT, { height: 0.4, out: 0.14 });
  m.box(0, 0, 0, width, low, depth, base, 'sides');
  m.box(0, low, 0, width, top - low, depth, wall, 'sides');
  quoins(m, width, depth, low, top);
  m.box(0, low - 0.12, 0, width + 0.3, 0.26, depth + 0.3, PALE);
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const count = Math.round(long / 2.35);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * long;
        const middle = side === 'front' && Math.abs(x) < 1.3;
        if (!middle) archway(site, x, 1.55, 2.75, PALE, 'round', side === 'front' ? 0.5 : 0.02);
        putWindow(site, x, low + 0.75, {
          width: 1.15,
          height: 2.1,
          head: 'round',
          glass: 'leaded',
          frame: PALE,
          thick: 0.18,
          out: 0.14,
        });
        if (i > 0) m.box((i / count - 0.5) * long, 0, 0.1, 0.36, low, 0.22, PALE, 'post');
      }
      // Battlements stand out on little brackets.
      const brackets = Math.round(long / 0.8);
      for (let i = 0; i < brackets; i++)
        m.box(((i + 0.5) / brackets - 0.5) * long, top - 0.3, 0.14, 0.22, 0.34, 0.34, PALE, 'post');
      m.box(0, top, 0.18, long + 0.7, 0.75, 0.3, wall);
      const teeth = Math.round(long / 1.15);
      for (let i = 0; i < teeth; i++) {
        const x = ((i + 0.5) / teeth - 0.5) * (long + 0.4);
        for (const turn of [0, Math.PI]) {
          m.at(x, top + 0.75, 0.18, turn, () =>
            m.polygon(
              [
                [0, 0.4, 0.13],
                [-0.32, 0.85, 0.13],
                [-0.32, 0, 0.13],
                [0.32, 0, 0.13],
                [0.32, 0.85, 0.13],
              ],
              wall,
            ),
          );
        }
        for (const way of [-1, 1])
          m.box(x + way * 0.3, top + 0.75, 0.18, 0.05, 0.84, 0.25, wall, 'sides');
      }
    });
  }
  m.at(0, top + 0.1, 0, 0, () => tiles(site, width - 1.4, depth - 1.4, 'hip', undefined, 0.42));
  site.side('front', width, depth, () => {
    putDoor(site, 0, {
      width: 2,
      height: 2.95,
      head: 'round',
      leaf: { skin: 'planks', tint: '#a87850' },
      frame: PALE,
      thick: 0.36,
      out: 0.3,
      double: true,
      straps: true,
    });
    balcony(site, 0, low + 0.14, 3.6);
    for (const way of [-1, 1]) {
      wallLantern(site, way * 1.55, 2.5, 0.3);
      banner(m, way * 3.52, top - 0.6, 0.8, 2.5, BANNER.picture, BANNER.tint, 0.3);
    }
  });
  site.steps(0, depth / 2 + 0.1, 3, PALE);
  // The tower.
  const t = 3.1;
  m.at(width / 2 - t / 2 - 0.6, 0, -depth * 0.12, 0, () => {
    const h = 13.2;
    m.box(0, top - 0.5, 0, t, h - top + 0.5, t, wall, 'sides');
    quoins(m, t, t, top + 0.5, h);
    m.box(0, h - 2.7, 0, t + 0.2, 0.2, t + 0.2, PALE);
    for (const side of SIDES)
      site.side(side, t, t, () => {
        m.at(0, h - 2.3, 0, 0, () => {
          for (const x of [-0.62, 0.62]) archway(site, x, 0.8, 1.6, PALE, 'round', 0.3);
        });
      });
    m.box(0, h - 0.1, 0, t + 0.6, 0.32, t + 0.6, PALE);
    m.at(0, h + 0.22, 0, 0, () => tiles(site, t + 0.1, t + 0.1, 'hip', undefined, 0.85));
    flag(m, 0, h + 1.5, 0, 2, BANNER.picture, BANNER.tint);
  });
}

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};

/** How the Valdorans build. */
export const valdoro: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'brick', tint: '#f4d8bc', low: 0.72 },
    trim: { skin: 'ashlar', tint: '#f0e2c6' },
    crest: 'swallow',
    batter: 0.2,
    towerTop: (site, y, size) => {
      const { mason: m } = site;
      const w = size - 1.2;
      const wall: Coat = { skin: 'brick', tint: '#f4d8bc' };
      m.at(0, y, 0, 0, () => {
        m.box(0, 0, 0, w, 2, w, wall, 'sides');
        for (const side of SIDES)
          site.side(side, w, w, () => archway(site, 0, 0.9, 1.55, PALE, 'round', 0.4));
        m.at(0, 2, 0, 0, () => tiles(site, w, w, 'hip', undefined, 0.8));
        flag(m, 0, 3.2, 0, 2, BANNER.picture, BANNER.tint);
      });
    },
  },
  banner: { picture: BANNER.picture, tint: darker(BANNER.tint, 1.15) },
  cloths: CLOTHS,
  crops: ['vines', 'wheat', 'vines', 'melon'],
  wood: { skin: 'timber', tint: '#b8966e' },
  stone: { skin: 'ashlar', tint: '#e4d4b4', low: 0.75 },
  roof: { skin: 'claytile', tint: '#f0dccc' },
  lamp: 'post',
};
