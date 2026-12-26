/**
 * Qasir: sun-dried brick rounded by hand, flat roofs to sleep on, pointed
 * arches, blue and turquoise tile, carved screens, and bright cloth for shade.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade).
 */
import type { BuildingUse } from '../../../../core/townPlan';
import { jar, pot } from '../clutter';
import { darker, type Coat, type Mason, type P3 } from '../mason';
import {
  awning,
  banner,
  dome,
  flag,
  opening,
  paperLantern,
  putDoor,
  putWindow,
  surround,
  wallLantern,
  type WindowStyle,
} from '../parts';
import { FLOOR, SIDES, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const MUDS = ['#fbecca', '#f2d8b0', '#fffaf0', '#f0cfa4', '#fbe2c4', '#fff6e6'];
const BRICK: Coat = { skin: 'mudbrick', tint: '#f0dcbc', low: 0.75 };
const TILES: Coat = { skin: 'girih' };
const TURQUOISE: Coat = { skin: 'glaze', tint: '#4cb4ac' };
const BLUE: Coat = { skin: 'glaze', tint: '#3a78b4' };
const POLE: Coat = { skin: 'timber', tint: '#c09a70' };
const BANNER = { picture: 'qasiri', tint: '#2f6f7c' } as const;
const DOORS = ['#4f9a98', '#4a78a8', '#c89a60', '#a8604a'];
const CLOTHS = [
  ['#c8503c', '#f4e4c0'],
  ['#2f8a8c', '#f4e4c0'],
  ['#e0a03c', '#a8443c'],
  ['#5a5a9c', '#f0d898'],
] as const;

const SCREEN: WindowStyle = {
  width: 0.7,
  height: 1.05,
  head: 'pointed',
  glass: 'lattice',
  frame: { skin: 'mud', tint: '#fff2d8' },
  thick: 0.12,
  out: 0.09,
};

/** A block of mud walls that lean in a little, with a flat roof inside a parapet. */
function block(
  m: Mason,
  w: number,
  d: number,
  h: number,
  wall: Coat,
  { lean = 0.16, parapet = 0.55, stepped = false } = {},
): void {
  const [hw, hd] = [w / 2, d / 2];
  const top = h + parapet;
  const at = (sx: number, sz: number, y: number): P3 => {
    const inward = lean * (y / top);
    return [sx * (hw - inward), y, sz * (hd - inward)];
  };
  const ring = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ] as const;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % 4] as readonly [number, number];
    m.quad(at(ax, az, 0), at(bx, bz, 0), at(bx, bz, top), at(ax, az, top), wall);
    // Rounded corners: a soft post at each.
    const [x, , z] = at(ax, az, top);
    m.at(x - ax * 0.1, 0, z - az * 0.1, 0, () =>
      m.lathe(
        [
          [0.3, 0],
          [0.2, top],
          [0.001, top + 0.16],
        ],
        7,
        { ...wall, low: wall.low ?? 1 },
      ),
    );
  });
  const t = 0.26;
  const [iw, id] = [w - lean * 2, d - lean * 2];
  const cap: Coat = { ...wall, low: 1, tint: darker(wall.tint ?? '#ffffff', 1.06) };
  m.box(0, h, 0, iw - 0.1, 0.06, id - 0.1, { skin: 'mud', tint: '#e0c8a0' }, 'noBottom');
  for (const way of [-1, 1]) {
    m.box(0, h, way * (id / 2 - t / 2), iw, parapet + 0.05, t, cap, 'noBottom');
    m.box(way * (iw / 2 - t / 2), h, 0, t, parapet + 0.05, id, cap, 'noBottom');
  }
  if (stepped) {
    for (const [long, turn, off] of [
      [iw, 0, id],
      [iw, Math.PI, id],
      [id, Math.PI / 2, iw],
      [id, -Math.PI / 2, iw],
    ] as const) {
      m.at(0, top, 0, turn, () => {
        const n = Math.round(long / 0.95);
        for (let i = 0; i < n; i++) {
          const x = ((i + 0.5) / n - 0.5) * long;
          m.box(x, 0, off / 2 - t / 2, 0.62, 0.26, t - 0.03, cap, 'noBottom');
          m.box(x, 0.26, off / 2 - t / 2, 0.32, 0.26, t - 0.06, cap, 'noBottom');
        }
      });
    }
  }
}

/** The ends of roof poles, sticking out in a row from the current wall. */
function poles(site: Site, long: number, y: number, z = -0.12): void {
  const { mason: m } = site;
  const count = Math.round(long / 0.75);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * (long - 0.4);
    m.placed(x, y, z, [1, 0, 0], [0, 0, 1], () =>
      m.lathe(
        [
          [0.085, 0],
          [0.08, 0.5 + (i % 3) * 0.05],
          [0.001, 0.52 + (i % 3) * 0.05],
        ],
        6,
        POLE,
        { sharp: true },
      ),
    );
  }
}

/** A door in a pointed arch, within a tall frame of tiles. */
function tiledDoor(
  site: Site,
  x: number,
  width: number,
  height: number,
  tint: string,
  frame: Coat = TILES,
): void {
  const { mason: m } = site;
  const [w, h] = [width + 0.95, height + 0.62];
  m.box(x, -0.1, 0.04, w, h + 0.1, 0.2, { skin: 'mud', tint: '#fff0d4' }, 'noBottom');
  m.at(0, 0, 0.14, 0, () => {
    m.box(x, h - 0.4, 0.015, w - 0.12, 0.32, 0.03, frame, 'rail');
    for (const way of [-1, 1])
      m.box(x + way * (w / 2 - 0.2), 0, 0.015, 0.28, h - 0.4, 0.03, { ...frame }, 'post');
    putDoor(site, x, {
      width,
      height,
      head: 'pointed',
      leaf: { skin: 'painted', tint },
      frame: { skin: 'mud', tint: '#fff6e4' },
      thick: 0.13,
      out: 0.1,
      double: width > 1.3,
      straps: true,
    });
  });
}

/** A wooden window box with carved screens, hung on the current wall. */
function oriel(site: Site, x: number, y: number, width: number): void {
  const { mason: m } = site;
  const [h, out] = [1.7, 0.65];
  const wood: Coat = { skin: 'timber', tint: '#d0a478' };
  m.box(x, y, out / 2, width, 0.12, out, wood);
  m.box(x, y + h, out / 2, width + 0.24, 0.14, out + 0.18, wood);
  m.box(
    x,
    y + 0.12,
    out / 2 - 0.02,
    width - 0.06,
    0.5,
    out - 0.04,
    { skin: 'planks', tint: '#d0a478' },
    'sides',
  );
  const lit = site.light();
  m.box(
    x,
    y + 0.6,
    out / 2 - 0.02,
    width - 0.08,
    h - 0.6,
    out - 0.06,
    { skin: 'lattice', lit: Math.max(lit, 0.02), tint: '#e8c8a0' },
    'sides',
  );
  const n = Math.round(width / 0.55);
  for (let i = 0; i <= n; i++)
    m.box(x + (i / n - 0.5) * (width - 0.06), y, out - 0.03, 0.08, h, 0.09, wood, 'post');
  m.box(x, y + 0.6, out - 0.02, width, 0.09, 0.09, wood);
  for (const way of [-1, 1])
    m.beam(
      [x + way * (width / 2 - 0.12), y - 0.5, 0],
      [x + way * (width / 2 - 0.12), y, out - 0.1],
      0.11,
      wood,
    );
}

/** A tower that catches the wind to cool the rooms below. */
function windTower(site: Site, x: number, z: number, y: number, height: number, wall: Coat): void {
  const { mason: m } = site;
  const w = 1.35;
  m.at(x, y, z, 0, () => {
    m.box(0, 0, 0, w, height, w, wall, 'sides');
    m.box(0, height, 0, w + 0.24, 0.14, w + 0.24, wall);
    m.box(0, height - 1.35, 0, w + 0.14, 0.1, w + 0.14, wall);
    for (const side of SIDES) {
      site.side(side, w, w, () => {
        for (const dx of [-0.36, 0, 0.36])
          m.box(
            dx,
            height - 1.15,
            0.005,
            0.2,
            0.98,
            0.02,
            { skin: 'plain', tint: '#4a3426' },
            'post',
          );
      });
    }
    m.beam([-w * 0.8, height - 0.6, 0], [w * 0.8, height - 0.6, 0], 0.07, POLE);
    m.beam([0, height - 0.75, -w * 0.8], [0, height - 0.75, w * 0.8], 0.07, POLE);
  });
}

/** A bright rug hung over a wall's edge. Its top is at y on the current wall. */
function rug(m: Mason, x: number, y: number, tint: string): void {
  m.thin(() => {
    m.quad(
      [x - 0.5, y - 1.25, 0.05],
      [x + 0.5, y - 1.25, 0.05],
      [x + 0.5, y, 0.05],
      [x - 0.5, y, 0.05],
      { skin: 'feltBand', tint, sway: 0.02 },
    );
    m.quad(
      [x - 0.5, y, 0.05],
      [x + 0.5, y, 0.05],
      [x + 0.5, y + 0.02, -0.4],
      [x - 0.5, y + 0.02, -0.4],
      { skin: 'feltBand', tint },
    );
  });
}

function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const wall: Coat = { skin: 'mud', tint: site.pick(MUDS), low: 0.78 };
  const low = floors > 1 ? FLOOR + 0.1 : 3.05;
  const doorX = site.use === 'house' ? site.pick([-0.2, 0, 0.2]) * width : -width * 0.22;
  site.footing(BRICK, { height: 0.3, out: 0.1 });
  block(m, width, depth, low, wall, { stepped: floors === 1 && site.chance(0.4) });
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const front = side === 'front';
      if (front || site.chance(0.5)) poles(site, long, low - 0.12);
      const count = Math.max(2, Math.round(long / 2.3));
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * long;
        if (front && Math.abs(x - doorX) < 1.4) continue;
        if (!front && site.chance(0.55)) continue;
        m.at(0, 0, -0.07, 0, () => putWindow(site, x, 1.25, SCREEN));
      }
    });
  }
  site.side('front', width, depth, () =>
    m.at(0, 0, -0.04, 0, () =>
      tiledDoor(
        site,
        doorX,
        1.1,
        2.15,
        site.pick(DOORS),
        site.chance(0.6) ? TILES : site.pick([TURQUOISE, BLUE]),
      ),
    ),
  );
  site.steps(doorX, depth / 2 + 0.12, 1.6, BRICK);

  const roofY = low + 0.06;
  if (floors > 1) {
    // The upper rooms stand at the back, leaving a terrace over the street.
    const terrace = depth * 0.3;
    const deep = depth - terrace - 0.3;
    const wide = site.use === 'house' ? width * site.between(0.66, 1) - 0.36 : width - 0.4;
    const ux = (width - 0.36 - wide) * 0.5 * site.pick([-1, 1]);
    m.at(ux, roofY, -depth / 2 + deep / 2 + 0.2, 0, () => {
      block(
        m,
        wide,
        deep,
        FLOOR - 0.35,
        { ...wall, low: 0.92 },
        { lean: 0.1, stepped: site.chance(0.5) },
      );
      for (const side of SIDES) {
        site.side(side, wide, deep, (long) => {
          if (side === 'front') poles(site, long, FLOOR - 0.5);
          const count = Math.max(2, Math.round(long / 1.9));
          for (let i = 0; i < count; i++) {
            if (side !== 'front' && site.chance(0.5)) continue;
            m.at(0, 0, -0.04, 0, () =>
              putWindow(site, ((i + 0.5) / count - 0.5) * long, 0.75, { ...SCREEN, height: 1.25 }),
            );
          }
        });
      }
      const tall = FLOOR - 0.35;
      if (site.chance(0.55))
        dome(
          m,
          wide * site.between(-0.2, 0.2),
          tall,
          0,
          Math.min(wide, deep) * 0.3,
          site.chance(0.6) ? { skin: 'mud', tint: '#fff0d8' } : TURQUOISE,
          { sides: 14, tall: 1.05 },
        );
      else windTower(site, (wide / 2 - 0.95) * site.pick([-1, 1]), 0, tall, 2.6, wall);
    });
    const [tx, tz] = [ux > 0 ? -width / 2 + 1.6 : width / 2 - 1.6, depth / 2 - terrace * 0.55];
    m.at(0, roofY, depth / 2 - terrace - 0.05, 0, () => {
      if (site.chance(0.7))
        awning(site, tx * 0.6, 2.3, Math.min(3.2, width * 0.42), terrace - 0.5, site.pick(CLOTHS), {
          drop: 0.35,
          wood: POLE,
        });
    });
    jar(m, tx, roofY, tz + 0.4, 0.9, '#c08050');
    jar(m, tx + 0.5, roofY, tz + 0.3, 0.7, '#d8a878');
    site.side('front', width, depth, () => {
      m.at(0, 0, -0.14, 0, () =>
        rug(m, -doorX * 0.8 + 0.9, low + 0.6, site.pick(['#b8403a', '#33689a', '#c88a34'])),
      );
      if (site.chance(0.6)) oriel(site, doorX > 0 ? -width * 0.27 : width * 0.27, low - 0.9, 1.6);
    });
  } else {
    if (site.chance(0.45))
      dome(
        m,
        width * site.between(-0.2, 0.2),
        roofY - 0.1,
        -depth * 0.1,
        Math.min(width, depth) * 0.27,
        { skin: 'mud', tint: '#fff0d8' },
        { sides: 14 },
      );
    else if (site.chance(0.6))
      windTower(site, (width / 2 - 1.3) * site.pick([-1, 1]), -depth * 0.2, roofY, 2.4, wall);
    else {
      awning(site, width * 0.1, 2.1 + roofY, width * 0.45, 1.7, site.pick(CLOTHS), {
        drop: 0.25,
        wood: POLE,
      });
      m.at(0, roofY, 0, 0, () => {
        for (const way of [-1, 1])
          m.box(width * 0.1 + way * width * 0.21, 0, 0, 0.09, 2.1, 0.09, POLE);
      });
    }
    jar(m, width * 0.32, roofY, depth * 0.3, 0.9, '#c08050');
  }
  site.smoke(-width * 0.3, roofY + 1, -depth * 0.3);

  const edge = depth / 2 + 0.42;
  if (site.use === 'house') {
    const x = (doorX > 0 ? -1 : 1) * (width / 2 - 0.5);
    const y = site.ground(x, edge);
    if (site.chance(0.6)) {
      jar(m, x, y, edge, 1.15, site.pick(['#c87a4c', '#d8a070', '#5a98a0']));
      jar(m, x - Math.sign(x) * 0.6, y, edge - 0.05, 0.85, '#d0a070');
    } else pot(m, x, y, edge, 1.1, '#7a9a48', '#4a8a98');
    if (site.chance(0.3)) {
      site.side('front', width, depth, () =>
        awning(site, doorX, 2.95, 2.4, 1, site.pick(CLOTHS), { poles: false, drop: 0.45 }),
      );
    }
  }
  if (site.use === 'inn') {
    site.side('front', width, depth, () => {
      const from = doorX + 1.5;
      const span = width / 2 - from;
      awning(site, from + span / 2, 2.85, span, 1.5, ['#c8503c', '#f4e4c0'], { wood: POLE });
      for (let i = 0; i < 4; i++)
        paperLantern(
          site,
          from + ((i + 0.5) * span) / 4,
          2.15,
          1.42,
          0.3,
          i % 2 ? '#6ac0c0' : '#f0b050',
        );
    });
  }
  fitOut(site, {
    z: depth / 2 + 0.1,
    doorX,
    half: width / 2,
    signY: low - 0.55,
    wood: POLE,
    cloth: site.pick(CLOTHS),
  });
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const wall: Coat = { skin: 'mud', tint: '#efd6ac', low: 0.78 };
  const split = -width * 0.1;
  const height = 3.05;
  const closed = split + width / 2;
  site.footing(BRICK);
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    block(m, closed, depth, height + 0.5, wall, { stepped: true });
    site.side('front', closed, depth, (long) => {
      poles(site, long, height + 0.3);
      m.at(0, 0, -0.04, 0, () => tiledDoor(site, 0, 1.1, 2.15, '#a8604a', BLUE));
    });
  });
  openBay(site, split, width / 2, height, {
    wall: BRICK,
    stone: BRICK,
    wood: POLE,
    chimneyTop: height + 1.7,
  });
  const [middle, wide] = [(split + width / 2) / 2, width / 2 - split];
  m.at(middle, height, 0, 0, () => {
    m.box(0, 0, 0, wide, 0.3, depth, wall);
    for (const way of [-1, 1]) m.box(0, 0.3, way * (depth / 2 - 0.13), wide, 0.4, 0.26, wall);
    m.box(wide / 2 - 0.13, 0.3, 0, 0.26, 0.4, depth, wall);
    site.side('front', wide, depth, (long) => poles(site, long, 0.12));
  });
}

/** A tall gateway with a deep pointed niche, all in tiles, facing +z. Its foot is at y = 0. */
function gateway(site: Site, width: number, height: number, deep: number): void {
  const { mason: m } = site;
  const wall: Coat = { skin: 'mud', tint: '#fcecca', low: 0.85 };
  m.box(0, 0, -deep / 2, width, height, deep, wall, 'sides');
  m.box(0, height, -deep / 2, width + 0.2, 0.22, deep + 0.2, BLUE);
  const [w, h] = [width * 0.56, height * 0.78];
  // The niche: blue tiles at the back, a border of stars around.
  m.polygon(opening(w, h, 'pointed', 0.015), { skin: 'glaze', tint: '#4a94b8' });
  surround(m, opening(w, h, 'pointed'), 0.2, 0.34, TURQUOISE);
  const border = (width - w) / 2 - 0.32;
  for (const way of [-1, 1])
    m.box(
      way * (width / 2 - border / 2 - 0.08),
      0.5,
      0.03,
      border,
      height - 0.6,
      0.08,
      TILES,
      'post',
    );
  m.box(
    0,
    height - 0.1 - (height - h) * 0.6,
    0.03,
    width - 0.16,
    (height - h) * 0.6,
    0.09,
    TILES,
    'rail',
  );
  m.box(0, 0, 0.06, width + 0.1, 0.5, 0.14, { skin: 'ashlar', tint: '#fff4e0' }, 'post');
  m.at(0, h * 0.62, 0.05, 0, () =>
    putWindow(
      site,
      0,
      0,
      { ...SCREEN, width: w * 0.4, height: h * 0.24, frame: { skin: 'gold' } },
      0.8,
    ),
  );
}

/** The house of prayer: a tiled gateway, a great turquoise dome, and two slender towers. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const wall: Coat = { skin: 'mud', tint: '#fae6c0', low: 0.8 };
  const height = 4.1;
  site.footing({ skin: 'ashlar', tint: '#f4e8cc', low: 0.8 }, { height: 0.35, out: 0.12 });
  m.at(0, 0, -0.5, 0, () => {
    block(m, width, depth - 1, height, wall, { stepped: true, lean: 0.06 });
    for (const side of ['left', 'right', 'back'] as const) {
      site.side(side, width, depth - 1, (long) => {
        m.box(0, height - 0.55, 0, long - 0.3, 0.42, 0.06, TILES, 'rail');
        const n = Math.round(long / 2.1);
        for (let i = 0; i < n; i++)
          putWindow(
            site,
            ((i + 0.5) / n - 0.5) * long,
            1.2,
            { ...SCREEN, width: 0.95, height: 1.75, frame: TURQUOISE },
            0.7,
          );
      });
    }
  });
  m.at(0, 0, depth / 2 - 0.15, 0, () => {
    gateway(site, 4.3, 6.4, 1.5);
    putDoor(site, 0, {
      width: 1.35,
      height: 2.5,
      head: 'pointed',
      leaf: { skin: 'planks', tint: '#e0b478' },
      frame: { skin: 'gold', tint: '#e8d8a8' },
      thick: 0.14,
      out: 0.12,
      double: true,
      straps: true,
    });
    for (const way of [-1, 1]) wallLantern(site, way * 1.75, 2.7, 0.32);
  });
  site.steps(0, depth / 2, 3.2, { skin: 'ashlar', tint: '#f8ecd2' });
  // The dome, on a drum of windows with a band of stars.
  m.at(0, height + 0.05, -depth * 0.16, 0, () => {
    const r = 2.55;
    m.lathe(
      [
        [r + 0.3, 0],
        [r + 0.1, 0.5],
      ],
      8,
      wall,
      { sharp: true },
    );
    m.lathe(
      [
        [r, 0.4],
        [r, 1.9],
      ],
      20,
      { ...wall, low: 1 },
    );
    m.lathe(
      [
        [r + 0.04, 1.3],
        [r + 0.06, 1.85],
        [r - 0.1, 1.95],
      ],
      20,
      TILES,
    );
    for (let i = 0; i < 10; i++)
      m.at(0, 0, 0, (i / 10) * Math.PI * 2, () =>
        m.at(0, 0.5, r - 0.02, 0, () =>
          putWindow(
            site,
            0,
            0,
            { ...SCREEN, width: 0.42, height: 0.72, thick: 0.08, frame: BLUE },
            0.8,
          ),
        ),
      );
    dome(m, 0, 1.85, 0, r, TURQUOISE, { bulge: 1.1, tall: 1.35, sides: 24 });
    // Raised ribs catch the light.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const line = [
        [0.98, 0],
        [1.13, 0.22],
        [1.09, 0.45],
        [0.84, 0.72],
        [0.54, 0.95],
      ] as const;
      for (let k = 0; k < 4; k++) {
        const [p, q] = [line[k], line[k + 1]];
        if (!p || !q) continue;
        const on = ([pr, ph]: readonly [number, number]): P3 => [
          Math.sin(a) * pr * r,
          1.85 + ph * r * 1.35,
          Math.cos(a) * pr * r,
        ];
        m.beam(on(p), on(q), 0.1, { skin: 'glaze', tint: '#7ad0c4' });
      }
    }
  });
  for (const way of [-1, 1]) minaret(site, way * (width / 2 - 0.55), depth / 2 - 0.75, 10.4);
}

/** A slender tower with a balcony and a small dome. */
function minaret(site: Site, x: number, z: number, height: number): void {
  const { mason: m } = site;
  const wall: Coat = { skin: 'mudbrick', tint: '#fbe8c8' };
  m.at(x, 0, z, 0, () => {
    m.box(0, -0.2, 0, 1.2, 1.4, 1.2, { skin: 'ashlar', tint: '#f8ecd2' });
    m.lathe(
      [
        [0.54, 1.2],
        [0.4, height - 2.2],
      ],
      12,
      { ...wall, low: 0.9 },
    );
    for (const y of [2.6, 5, height - 3])
      m.lathe(
        [
          [0.53 - y * 0.014, y],
          [0.53 - y * 0.014, y + 0.36],
        ],
        12,
        TURQUOISE,
      );
    m.lathe(
      [
        [0.4, height - 2.3],
        [0.72, height - 1.9],
        [0.72, height - 1.45],
        [0.62, height - 1.45],
        [0.62, height - 1.85],
      ],
      12,
      (ring) => (ring === 1 ? { skin: 'lattice', tint: '#f4d8b0' } : wall),
    );
    m.lathe(
      [
        [0.3, height - 1.9],
        [0.3, height - 0.75],
      ],
      10,
      { skin: 'glow', lit: 0.6, tint: '#ffe0a8' },
    );
    for (let i = 0; i < 6; i++)
      m.box(
        Math.cos(i * 1.047) * 0.36,
        height - 1.9,
        Math.sin(i * 1.047) * 0.36,
        0.11,
        1.2,
        0.11,
        wall,
      );
    m.lathe(
      [
        [0.56, height - 0.78],
        [0.5, height - 0.6],
      ],
      12,
      BLUE,
    );
    dome(m, 0, height - 0.62, 0, 0.46, TURQUOISE, { tall: 1.5, sides: 12 });
    site.lamp(0, height - 1.3, 0);
  });
}

/** The palace: a great gateway between domed towers, courts behind stepped walls. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const wall: Coat = { skin: 'mud', tint: '#f8dfb2', low: 0.78 };
  site.footing(BRICK, { height: 0.5, out: 0.14 });
  m.at(0, 0, -0.35, 0, () => {
    block(m, width, depth - 0.7, 4.6, wall, { stepped: true, lean: 0.1 });
    for (const side of SIDES) {
      site.side(side, width, depth - 0.7, (long) => {
        m.box(0, 4, -0.02, long - 0.5, 0.46, 0.1, TILES, 'rail');
        const n = Math.round(long / 2.1);
        for (let i = 0; i < n; i++) {
          const x = ((i + 0.5) / n - 0.5) * long;
          if (side === 'front' && Math.abs(x) < 3) continue;
          if (side === 'front' && Math.abs(x) > long / 2 - 1.4) continue;
          m.at(0, 0, -0.03, 0, () => {
            putWindow(site, x, 0.9, {
              ...SCREEN,
              width: 1.2,
              height: 2.4,
              frame: TURQUOISE,
              thick: 0.16,
            });
          });
        }
      });
    }
    m.at(0, 4.6, -0.8, 0, () => {
      block(
        m,
        width * 0.62,
        depth * 0.55,
        2.5,
        { ...wall, low: 0.95 },
        { stepped: true, lean: 0.08 },
      );
      for (const side of SIDES) {
        site.side(side, width * 0.62, depth * 0.55, (long) => {
          const n = Math.round(long / 1.6);
          for (let i = 0; i < n; i++)
            m.at(0, 0, -0.02, 0, () =>
              putWindow(site, ((i + 0.5) / n - 0.5) * long, 0.7, {
                ...SCREEN,
                width: 0.8,
                height: 1.4,
                frame: BLUE,
              }),
            );
        });
      }
      m.lathe(
        [
          [2.2, 2.4],
          [2.15, 3.1],
        ],
        16,
        TILES,
      );
      dome(m, 0, 3.05, 0, 2.1, TURQUOISE, { bulge: 1.1, tall: 1.3, sides: 20 });
      for (const way of [-1, 1])
        dome(
          m,
          way * 3.2,
          2.5,
          0,
          0.85,
          { skin: 'gold', tint: '#f4e4b8' },
          { bulge: 1.08, sides: 12 },
        );
    });
  });
  for (const way of [-1, 1]) {
    m.at(way * (width / 2 - 1.05), 0, depth / 2 - 1.1, 0, () => {
      m.lathe(
        [
          [1.25, -0.3],
          [1.02, 6.2],
        ],
        14,
        wall,
      );
      m.lathe(
        [
          [1.09, 5],
          [1.07, 5.5],
        ],
        14,
        TILES,
      );
      m.lathe(
        [
          [1.02, 6.1],
          [1.3, 6.45],
          [1.3, 6.75],
          [0.95, 6.75],
        ],
        14,
        { skin: 'mud', tint: '#fff0d4' },
      );
      for (let i = 0; i < 6; i++)
        m.at(0, 0, 0, (i / 6) * Math.PI * 2, () =>
          m.at(0, 3.4, 1.1, 0, () =>
            putWindow(site, 0, 0, { ...SCREEN, width: 0.45, height: 0.95 }),
          ),
        );
      dome(m, 0, 6.7, 0, 1, BLUE, { bulge: 1.1, tall: 1.35, sides: 14 });
    });
  }
  m.at(0, 0, depth / 2 + 0.05, 0, () => {
    gateway(site, 5.2, 7.2, 1.6);
    putDoor(site, 0, {
      width: 1.9,
      height: 2.9,
      head: 'pointed',
      leaf: { skin: 'planks', tint: '#d8a468' },
      frame: { skin: 'gold', tint: '#e8d8a8' },
      thick: 0.16,
      out: 0.14,
      double: true,
      straps: true,
    });
    for (const way of [-1, 1]) {
      wallLantern(site, way * 2.2, 2.9, 0.34);
      banner(m, way * 3.75, 4.2, 0.9, 2.6, BANNER.picture, BANNER.tint, 0.15);
      flag(m, way * 2.3, 7.4, -0.8, 1.8, BANNER.picture, BANNER.tint);
    }
  });
  site.steps(0, depth / 2 + 0.1, 3.8, { skin: 'ashlar', tint: '#f8ecd2' });
}

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};

/** How the Qasiri build. */
export const qasiri: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'mudbrick', tint: '#f0d8b0', low: 0.75 },
    trim: { skin: 'mud', tint: '#f8e4bc' },
    crest: 'stepped',
    batter: 0.4,
    band: TILES,
    towerTop: (site, y, size) => {
      const { mason: m } = site;
      m.at(0, y, 0, 0, () => {
        m.lathe(
          [
            [size * 0.36, 0],
            [size * 0.34, 1.7],
          ],
          12,
          { skin: 'mud', tint: '#fae6c0' },
        );
        m.lathe(
          [
            [size * 0.37, 1.35],
            [size * 0.38, 1.8],
            [size * 0.3, 1.85],
          ],
          12,
          TILES,
        );
        dome(m, 0, 1.75, 0, size * 0.34, TURQUOISE, { bulge: 1.1, tall: 1.3, sides: 14 });
      });
    },
  },
  banner: BANNER,
  cloths: CLOTHS,
  crops: ['melon', 'wheat', 'barley', 'vines'],
  wood: POLE,
  stone: { skin: 'mudbrick', tint: '#f0d8b4', low: 0.75 },
  roof: { skin: 'thatch', tint: '#f0e0c0' },
  lamp: 'hanging',
};
