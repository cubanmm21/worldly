/**
 * Oruun: round felt tents roped against the wind, with painted doors and
 * bands of ram's-horn curls; and for those who settle, painted timber halls
 * under tent-like roofs, with horsehair banners at the door.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade).
 */
import type { BuildingUse } from '../../../../core/townPlan';
import { firewood, sack } from '../clutter';
import { darker, type Coat, type Mason, type P3 } from '../mason';
import {
  banner,
  flag,
  IRON,
  paperLantern,
  putDoor,
  putWindow,
  wallLantern,
  type WindowStyle,
} from '../parts';
import { layRoof } from '../roofs';
import { FLOOR, SIDES, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const FELTS = ['#f0e8d8', '#e8dcc4', '#ece0ca', '#dccfba'];
const BANDS = ['#b8382c', '#2f5f9c', '#c07a28', '#3f7a5c'];
const DOORS = ['#d8763c', '#3f78a8', '#c04a34'];
const WOOD: Coat = { skin: 'timber', tint: '#d0aa80' };
const LOGS: Coat = { skin: 'planks', tint: '#d8b48c', low: 0.75 };
const ROPE: Coat = { skin: 'cloth', tint: '#9a7a50' };
const DECK: Coat = { skin: 'planks', tint: '#d0ac80' };
const STONE: Coat = { skin: 'boulders', tint: '#e8dfcc', low: 0.72 };
const GOLD: Coat = { skin: 'gold' };
const BANNER = { picture: 'oruun', tint: '#2f62a0' } as const;
const CLOTHS = [
  ['#2f62a0', '#f0e0b4'],
  ['#b8382c', '#f0e0b4'],
  ['#d09434', '#f4e8c8'],
] as const;

/** How square a tent is: 2 is round. Tents fill their plot a little better squared off. */
const BOXY = 2.7;

/** A felt tent filling `w` by `d`, its door toward +z. */
function ger(
  site: Site,
  w: number,
  d: number,
  {
    band = '#b8382c',
    felt = FELTS[0] ?? '#ffffff',
    door = DOORS[0] ?? '#d8763c',
    doorway = true,
    wallH = 1.95,
    rich = false,
  } = {},
): void {
  const { mason: m } = site;
  const r = w / 2;
  const shape = { squash: d / w, boxy: BOXY };
  const wool: Coat = { skin: 'felt', tint: felt, low: 0.76 };
  const rise = Math.min(w, d) * 0.24 + 0.35;
  const crown = 0.62;
  m.lathe(
    [
      [r * 0.985, -0.3],
      [r, 0.25],
      [r * 0.985, wallH],
    ],
    28,
    wool,
    shape,
  );
  // The band of curls under the eaves, and ropes around the wall.
  m.lathe(
    [
      [r * 1.005, wallH - 0.8],
      [r * 1.005, wallH - 0.02],
    ],
    28,
    { skin: 'feltBand', tint: band },
    shape,
  );
  for (const y of [0.5, 0.95])
    m.lathe(
      [
        [r * 1.0, y],
        [r * 1.012, y + 0.04],
        [r * 1.0, y + 0.08],
      ],
      28,
      ROPE,
      shape,
    );
  // The roof swells before it rises; its lower edge hangs over the wall.
  const at = (t: number): readonly [number, number] => [
    r * 1.05 + (crown - r * 1.05) * t,
    wallH -
      0.12 +
      rise * (t * 0.85 + 0.15 * Math.sin(t * Math.PI * 0.5)) +
      Math.sin(t * Math.PI) * 0.16,
  ];
  m.lathe([[r * 0.99, wallH - 0.1], at(0)], 28, { ...wool, tint: darker(felt, 0.6) }, shape);
  m.lathe(
    [at(0), at(0.12), at(0.4), at(0.7), at(1)],
    28,
    (ring) =>
      ring === 0 ? { skin: 'cloth', tint: band } : { skin: 'felt', tint: darker(felt, 1.02) },
    shape,
  );
  // Points of coloured felt hang down from the crown, held by ropes.
  const flaps = 14;
  const spot = (angle: number, t: number, up: number): P3 => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const out = (Math.abs(c) ** BOXY + Math.abs(s) ** BOXY) ** (-1 / BOXY);
    const [radius, y] = at(t);
    return [s * out * radius, y + up, c * out * radius * (d / w)];
  };
  m.thin(() => {
    for (let i = 0; i < flaps; i++) {
      const [a0, a1] = [(i / flaps) * Math.PI * 2, ((i + 1) / flaps) * Math.PI * 2];
      const tip = spot((a0 + a1) / 2, rich ? 0.42 : 0.58, 0.05);
      m.quad(spot(a0, 0.8, 0.05), tip, spot(a1, 0.8, 0.05), spot((a0 + a1) / 2, 0.82, 0.06), {
        skin: 'cloth',
        tint: band,
      });
      m.quad(spot(a0, 0.99, 0.05), spot(a0, 0.8, 0.05), spot(a1, 0.8, 0.05), spot(a1, 0.99, 0.05), {
        skin: 'cloth',
        tint: band,
      });
    }
  });
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    m.beam(spot(a, 0.01, 0.05), spot(a, 0.4, 0.05), 0.045, ROPE);
    m.beam(spot(a, 0.4, 0.05), spot(a, 0.98, 0.05), 0.045, ROPE);
  }
  // The crown: a wooden wheel open to the sky, with a stovepipe.
  const top = at(1)[1];
  m.at(0, top - 0.05, 0, 0, () => {
    m.lathe(
      [
        [0.66, 0],
        [0.7, 0.1],
        [0.62, 0.22],
        [0.5, 0.2],
        [0.5, 0],
      ],
      14,
      { skin: 'painted', tint: door },
    );
    m.lathe(
      [
        [0.52, 0.06],
        [0.001, 0.1],
      ],
      12,
      { skin: 'plain', tint: '#4a3428' },
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      m.beam(
        [Math.cos(a) * 0.6, 0.18, Math.sin(a) * 0.6],
        [-Math.cos(a) * 0.6, 0.18, -Math.sin(a) * 0.6],
        0.06,
        { skin: 'painted', tint: door },
      );
    }
    m.lathe(
      [
        [0.1, 0],
        [0.1, 1.05],
      ],
      7,
      IRON,
    );
    m.lathe(
      [
        [0.2, 1.1],
        [0.02, 1.28],
      ],
      7,
      IRON,
      { sharp: true },
    );
    site.smoke(0.1, 1.35, 0);
    if (rich)
      m.lathe(
        [
          [0.16, 0.2],
          [0.3, 0.5],
          [0.1, 0.8],
          [0.001, 1.5],
        ],
        8,
        GOLD,
      );
  });
  if (!doorway) return;
  // The door stands in a frame of its own, painted, facing the street.
  m.at(0, 0, d / 2 - 0.16, 0, () => {
    const frame: Coat = { skin: 'timber', tint: darker(door, 1.1) };
    m.box(0, -0.3, -0.12, 1.75, wallH + 0.36, 0.5, { skin: 'painted', tint: door, upright: true });
    m.at(0, 0, 0.13, 0, () =>
      putDoor(site, 0, {
        width: 1.02,
        height: wallH - 0.2,
        leaf: { skin: 'painted', tint: darker(door, 1.15) },
        frame,
        thick: 0.14,
        double: true,
      }),
    );
    for (const way of [-1, 1])
      m.box(way * 0.78, 0, 0.15, 0.18, wallH, 0.06, {
        skin: 'feltBand',
        tint: band,
        upright: true,
      });
    m.box(0, wallH + 0.04, 0.04, 2.05, 0.14, 0.8, frame);
    m.box(0, wallH + 0.18, 0.36, 2.05, 0.18, 0.06, { skin: 'feltBand', tint: band });
  });
}

/** Poles topped with gold and horsehair, set beside a door. */
function spiritBanner(
  m: Mason,
  x: number,
  y: number,
  z: number,
  height: number,
  hair: string,
): void {
  m.at(x, y, z, 0, () => {
    m.box(0, -0.3, 0, 0.1, height + 0.3, 0.1, { skin: 'timber', tint: '#b84a34' }, 'sides');
    m.lathe(
      [
        [0.3, height - 0.12],
        [0.3, height],
        [0.08, height + 0.08],
      ],
      9,
      GOLD,
    );
    m.lathe(
      [
        [0.05, height],
        [0.12, height + 0.22],
        [0.001, height + 0.75],
      ],
      6,
      GOLD,
    );
    m.thin(() => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const [c, s] = [Math.cos(a) * 0.28, Math.sin(a) * 0.28];
        m.quad(
          [c * 0.75 - s * 0.45, height - 1.15, s * 0.75 + c * 0.45],
          [c * 0.75 + s * 0.45, height - 1.2, s * 0.75 - c * 0.45],
          [c + s * 0.4, height - 0.1, s - c * 0.4],
          [c - s * 0.4, height - 0.1, s + c * 0.4],
          { skin: 'thatch', tint: hair, sway: 0.07 },
        );
      }
    });
  });
}

/** A roof like a tent of wood: hollow slopes, lifted corners, painted edges. */
function tentRoof(
  m: Mason,
  w: number,
  d: number,
  rise: number,
  coat: Coat,
  trim: string,
  top?: readonly [number, number],
  over = 0.7,
): void {
  layRoof(m, {
    kind: 'hip',
    width: w,
    depth: d,
    rise,
    over,
    curve: 0.38,
    lift: 0.34,
    thick: 0.17,
    rows: top ? 3 : 6,
    step: 0.06,
    coat,
    edge: { skin: 'timber', tint: trim },
    ridge: { coat: { skin: 'timber', tint: trim }, size: 0.16 },
    ...(top ? { top } : {}),
  });
}

const HALL_WINDOW: WindowStyle = {
  width: 1,
  height: 1,
  glass: 'lattice',
  frame: { skin: 'timber', tint: '#c8543c' },
  thick: 0.12,
};

/** A wall of logs between painted posts, with a band of curls along the top. */
function logWall(
  site: Site,
  long: number,
  height: number,
  band: string,
  post: string,
  windows: number,
  doorX?: number,
  wall: Coat = LOGS,
): void {
  const { mason: m } = site;
  const half = long / 2;
  m.quad([-half, 0, 0], [half, 0, 0], [half, height, 0], [-half, height, 0], wall);
  m.box(0, height - 0.55, 0.04, long + 0.1, 0.4, 0.12, { skin: 'feltBand', tint: band }, 'rail');
  m.box(0, height - 0.16, 0.06, long + 0.24, 0.18, 0.2, { skin: 'timber', tint: post }, 'rail');
  const count = Math.max(2, Math.round(long / 2));
  for (let i = 0; i <= count; i++)
    m.box(
      -half + (i / count) * long,
      0,
      0.04,
      0.24,
      height,
      0.2,
      { skin: 'timber', tint: post },
      'post',
    );
  for (let i = 0; i < count; i++) {
    const x = -half + ((i + 0.5) / count) * long;
    if (doorX !== undefined && Math.abs(x - doorX) < 1.3) continue;
    if (site.chance(windows))
      putWindow(site, x, height * 0.36, { ...HALL_WINDOW, height: Math.min(1, height * 0.4) });
  }
}

/** A tent on a low deck, or for two floors a timber house with a felt-walled upper room. */
function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const [band, felt, door] = [site.pick(BANDS), site.pick(FELTS), site.pick(DOORS)];
  let doorX = 0;
  let front = depth / 2;
  if (floors > 1 && site.use === 'house' && site.chance(0.55)) {
    const post = site.pick(['#c8543c', '#b87a48', '#4a7a9c']);
    doorX = site.pick([-0.2, 0, 0.2]) * width;
    site.footing(STONE, { height: 0.35, out: 0.1 });
    const low = FLOOR - 0.1;
    for (const side of SIDES)
      site.side(side, width, depth, (long) =>
        logWall(
          site,
          long,
          low,
          band,
          post,
          side === 'front' ? 0.9 : 0.35,
          side === 'front' ? doorX : undefined,
        ),
      );
    site.side('front', width, depth, () =>
      putDoor(site, doorX, {
        width: 1.15,
        height: 2.1,
        leaf: { skin: 'painted', tint: door },
        frame: { skin: 'timber', tint: post },
        straps: true,
      }),
    );
    site.steps(doorX, depth / 2, 1.6, STONE);
    const [w2, d2] = [width - 1.7, depth - 1.7];
    const coat: Coat = { skin: 'glazed', tint: site.pick(['#a88a68', '#7a9088', '#a86a50']) };
    m.at(0, low, 0, 0, () => {
      tentRoof(m, width, depth, 0.8, coat, post, [w2, d2]);
      // The family's old tent lives on as the upper floor.
      m.at(0, 0.95, 0, 0, () => {
        m.box(0, -0.4, 0, w2, 0.42, d2, { skin: 'feltBand', tint: band });
        ger(site, w2 - 0.1, d2 - 0.1, { band, felt, door, wallH: 1.55, doorway: false });
        for (const side of SIDES) {
          site.side(side, w2 - 0.1, d2 - 0.1, () =>
            putWindow(site, 0, 0.2, { ...HALL_WINDOW, width: 0.62, height: 0.55 }),
          );
        }
      });
    });
  } else {
    const raised = floors > 1 ? 0.75 : 0.18;
    // A deck fills the corners the round tent leaves.
    const low =
      Math.min(
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => site.ground((x * width) / 2, (z * depth) / 2)),
        ),
      ) - 0.4;
    m.box(
      0,
      low,
      0,
      width,
      raised - 0.08 - low,
      depth,
      floors > 1 ? STONE : { ...LOGS, low: 0.6 },
      'sides',
    );
    m.box(0, raised - 0.1, 0, width + 0.12, 0.1, depth + 0.12, DECK);
    site.steps(0, depth / 2, 1.7, floors > 1 ? STONE : DECK, raised);
    const annex = site.use === 'inn';
    const wide = annex ? width * 0.68 : width - 0.1;
    doorX = annex ? -width / 2 + wide / 2 : 0;
    m.at(doorX, raised, 0, 0, () =>
      ger(site, wide, depth - 0.15, {
        band,
        felt,
        door,
        wallH: floors > 1 ? 2.3 : 1.95,
        rich: site.use !== 'house',
      }),
    );
    if (annex) {
      const small = width - wide + 0.3;
      m.at(width / 2 - small / 2, raised, -depth * 0.16, 0, () =>
        ger(site, small, small * 1.15, { band, felt: '#f0e4cc', door, wallH: 1.75 }),
      );
      m.at(width / 2 - 1.6, raised, depth / 2 - 1.2, 0, () => {
        m.box(0, 0, 0, 1.5, 0.42, 0.9, { skin: 'feltBand', tint: '#b8382c' });
        m.box(0, 0.42, 0, 0.7, 0.05, 0.5, WOOD);
        paperLantern(site, 0, 2.25, 0, 0.42, '#f0a050');
        for (const way of [-1, 1]) m.box(way * 0.85, 0, 0, 0.09, 2.3, 0.09, WOOD);
        m.box(0, 2.3, 0, 2, 0.09, 0.09, WOOD);
      });
    }
    const corner = (width / 2 - 0.55) * (site.chance(0.5) ? 1 : -1);
    if (site.use === 'house') {
      if (site.chance(0.6))
        m.at(corner, raised, depth / 2 - 0.1, 0, () => firewood(site, 0, 0, 0, 1, 3));
      else sack(m, corner, raised, depth / 2 - 0.45);
      if (site.chance(0.55))
        spiritBanner(
          m,
          -corner,
          raised,
          depth / 2 - 0.4,
          3.4,
          site.pick(['#5a4636', '#f4ecd8', '#3a302a']),
        );
      // A cooking pot over embers.
      if (site.chance(0.35))
        m.at(-corner, site.ground(-corner, depth / 2 + 0.65), depth / 2 + 0.7, 0, () => {
          m.lathe(
            [
              [0.36, 0],
              [0.3, 0.14],
            ],
            8,
            STONE,
            { sharp: true },
          );
          m.lathe(
            [
              [0.27, 0.1],
              [0.001, 0.16],
            ],
            8,
            { skin: 'fire', lit: 1 },
          );
          m.lathe(
            [
              [0.1, 0.24],
              [0.27, 0.36],
              [0.24, 0.58],
              [0.2, 0.56],
            ],
            9,
            IRON,
          );
          site.lamp(0, 0.5, 0);
        });
    }
    front = depth / 2 + 0.12;
  }
  fitOut(site, {
    z: front,
    doorX,
    half: width / 2,
    signY: 2.4,
    wood: WOOD,
    cloth: site.pick(CLOTHS),
    poles: true,
  });
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const split = -width * 0.1;
  const height = 2.85;
  const closed = split + width / 2;
  site.footing(STONE);
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    for (const side of SIDES)
      site.side(side, closed, depth, (long) =>
        logWall(site, long, height, '#b8382c', '#c8543c', 0.6, side === 'front' ? 0 : undefined),
      );
    site.side('front', closed, depth, () =>
      putDoor(site, 0, {
        width: 1.1,
        height: 2.1,
        leaf: { skin: 'painted', tint: '#d8763c' },
        frame: { skin: 'timber', tint: '#c8543c' },
        straps: true,
      }),
    );
  });
  openBay(site, split, width / 2, height, {
    wall: LOGS,
    stone: STONE,
    wood: { skin: 'timber', tint: '#c8543c' },
    chimneyTop: height + 3.5,
  });
  m.at(0, height, 0, 0, () =>
    tentRoof(m, width, depth, 2.7, { skin: 'glazed', tint: '#a88a68' }, '#c8543c'),
  );
}

/** Lines of small bright flags between two points, hanging in a curve. */
function flagLine(m: Mason, from: P3, to: P3, sagging: number): void {
  const colours = ['#3f78c0', '#f4f0e4', '#c0402e', '#4a8a58', '#e0b03c'];
  const n = 12;
  const at = (i: number): P3 => {
    const t = i / n;
    return [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sagging,
      from[2] + (to[2] - from[2]) * t,
    ];
  };
  for (let i = 0; i < n; i++) m.beam(at(i), at(i + 1), 0.025, ROPE);
  m.thin(() => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i + 0.12), at(i + 0.88)];
      m.quad([a[0], a[1] - 0.3, a[2]], [b[0], b[1] - 0.3, b[2]], b, a, {
        skin: 'cloth',
        tint: colours[i % 5] ?? '#ffffff',
        sway: 0.06,
      });
    }
  });
}

/** The sky shrine: a painted temple under two tent roofs, behind cairns strung with flags. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const [red, gold] = ['#b8402c', '#e0b04c'];
  const roof: Coat = { skin: 'glazed', tint: '#5fa098' };
  const terrace = 0.55;
  site.footing(STONE, { height: terrace, out: 0.04 });
  m.box(0, terrace - 0.08, 0, width + 0.16, 0.1, depth + 0.16, { skin: 'ashlar', tint: '#f0e6d0' });
  site.steps(0, depth / 2 + 0.05, 2.4, STONE, terrace);
  const [w, d] = [width - 1, 6.2];
  const white: Coat = { skin: 'plaster', tint: '#fbf6ea', low: 0.85 };
  m.at(0, terrace, -depth / 2 + d / 2 + 0.5, 0, () => {
    for (const side of SIDES)
      site.side(side, w, d, (long) =>
        logWall(site, long, 3, '#2f5f9c', red, 1, side === 'front' ? 0 : undefined, white),
      );
    site.side('front', w, d, () => {
      putDoor(site, 0, {
        width: 1.5,
        height: 2.25,
        leaf: { skin: 'painted', tint: '#d85a3c' },
        frame: { skin: 'gold', tint: gold },
        thick: 0.18,
        double: true,
        straps: true,
      });
      for (const way of [-1, 1]) wallLantern(site, way * 1.25, 2.2, 0.3);
    });
    m.at(0, 3, 0, 0, () => {
      const [w2, d2] = [w - 2.2, d - 2.2];
      tentRoof(m, w, d, 1.05, roof, red, [w2, d2], 0.85);
      m.at(0, 0.95, 0, 0, () => {
        for (const side of SIDES)
          site.side(side, w2, d2, (long) =>
            logWall(site, long, 1.7, '#b8382c', red, 1, undefined, white),
          );
        m.at(0, 1.7, 0, 0, () => {
          tentRoof(m, w2, d2, 2, roof, red, [0.3, 0.3], 0.75);
          m.at(0, 2, 0, 0, () =>
            m.lathe(
              [
                [0.4, 0],
                [0.42, 0.2],
                [0.2, 0.35],
                [0.42, 0.75],
                [0.12, 1.15],
                [0.18, 1.35],
                [0.001, 2.1],
              ],
              10,
              GOLD,
            ),
          );
        });
      });
    });
  });
  for (const way of [-1, 1]) {
    const x = way * (width / 2 - 1.05);
    m.at(x, terrace, depth / 2 - 1.3, 0, () => {
      // A cairn, to which every traveller adds a stone.
      m.lathe(
        [
          [1, -0.05],
          [0.78, 0.5],
          [0.42, 1.05],
          [0.001, 1.3],
        ],
        9,
        { skin: 'boulders', tint: '#f0e8d8', low: 0.85 },
        { sharp: true, turn: way },
      );
      m.box(0, 1, 0, 0.12, 3.1, 0.12, WOOD);
      m.thin(() => {
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05;
          m.quad(
            [Math.cos(a) * 0.5, 0.95 + (i % 3) * 0.2, Math.sin(a) * 0.5],
            [Math.cos(a + 0.4) * 0.45, 0.9 + (i % 2) * 0.2, Math.sin(a + 0.4) * 0.45],
            [0.05, 2.5, 0],
            [-0.05, 2.5, 0],
            { skin: 'cloth', tint: '#3f82cc', sway: 0.08 },
          );
        }
      });
      flagLine(m, [0, 4, 0], [-way * (width / 2 - 1.05), 5.2, -3.4], 0.5);
      flagLine(m, [0, 4, 0], [way * 0.3, 3.5, -3.6], 0.35);
    });
  }
}

/** The khan's hall: a painted timber palace on a terrace, crowned by a great tent. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const red = '#b8402c';
  const roof: Coat = { skin: 'glazed', tint: '#5684b0' };
  const terrace = 0.8;
  site.footing(STONE, { height: terrace, out: 0.1 });
  m.box(0, terrace - 0.1, 0, width + 0.3, 0.12, depth + 0.3, { skin: 'ashlar', tint: '#f0e6d0' });
  site.steps(0, depth / 2 + 0.1, 3.8, { skin: 'ashlar', tint: '#ecdfc4' }, terrace);
  const [w, d] = [width - 1, depth - 1.4];
  m.at(0, terrace, -0.35, 0, () => {
    for (const side of SIDES)
      site.side(side, w, d, (long) =>
        logWall(site, long, 3.5, '#2f5f9c', red, 1, side === 'front' ? 0 : undefined),
      );
    site.side('front', w, d, (long) => {
      putDoor(site, 0, {
        width: 1.9,
        height: 2.5,
        leaf: { skin: 'painted', tint: '#d8763c' },
        frame: GOLD,
        thick: 0.2,
        double: true,
        straps: true,
      });
      for (let i = 0; i < 6; i++) {
        const x = (i / 5 - 0.5) * (long - 0.1);
        m.at(x, 0, 0.85, 0, () => {
          m.lathe(
            [
              [0.26, 0],
              [0.2, 0.2],
              [0.17, 3.3],
              [0.27, 3.5],
            ],
            9,
            (ring) => (ring === 0 || ring === 2 ? GOLD : { skin: 'plain', tint: red }),
          );
        });
      }
      m.box(0, 3.4, 0.85, long + 0.5, 0.26, 0.24, { skin: 'feltBand', tint: '#b8382c' });
      for (const way of [-1, 1]) {
        wallLantern(site, way * 1.45, 2.6, 0.32);
        banner(m, way * 3.9, 3.1, 0.85, 2.1, BANNER.picture, BANNER.tint, 0.98);
      }
    });
    m.at(0, 3.55, 0.2, 0, () => {
      const [w2, d2] = [w - 4.2, d - 2.6];
      tentRoof(m, w, d + 1, 1.5, roof, red, [w2, d2], 0.85);
      m.at(0, 1.4, 0, 0, () => {
        // Above the first roof rises the khan's own tent, white and gold.
        m.box(0, -0.2, 0, w2, 0.55, d2, { skin: 'feltBand', tint: '#b8382c' });
        m.at(0, 0.35, 0, 0, () => {
          const r = w2 / 2 - 0.1;
          const shape = { squash: (d2 - 0.2) / (w2 - 0.2), boxy: BOXY };
          m.lathe(
            [
              [r, 0],
              [r, 1.7],
            ],
            28,
            { skin: 'felt', tint: '#f2eadc' },
            shape,
          );
          m.lathe(
            [
              [r * 1.01, 0.95],
              [r * 1.01, 1.7],
            ],
            28,
            { skin: 'feltBand', tint: '#2f5f9c' },
            shape,
          );
          m.lathe(
            [
              [r * 1.08, 1.55],
              [r * 1.02, 1.8],
              [r * 0.62, 2.75],
              [0.7, 3.7],
            ],
            28,
            (ring) =>
              ring === 0 ? { skin: 'cloth', tint: '#d8a440' } : { skin: 'felt', tint: '#f2eadc' },
            shape,
          );
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            const out =
              (Math.abs(Math.cos(a)) ** BOXY + Math.abs(Math.sin(a)) ** BOXY) ** (-1 / BOXY);
            const on = (radius: number, y: number): P3 => [
              Math.sin(a) * out * radius,
              y + 0.04,
              Math.cos(a) * out * radius * shape.squash,
            ];
            m.beam(on(r * 1.02, 1.8), on(r * 0.62, 2.75), 0.09, GOLD);
            m.beam(on(r * 0.62, 2.75), on(0.7, 3.7), 0.09, GOLD);
          }
          m.lathe(
            [
              [0.78, 3.6],
              [0.8, 3.85],
              [0.3, 4],
              [0.55, 4.5],
              [0.16, 5],
              [0.22, 5.2],
              [0.001, 6.1],
            ],
            12,
            GOLD,
          );
          for (let i = -1; i <= 1; i++)
            m.at(i * 1.7, 0.1, (d2 - 0.2) / 2 - 0.02, 0, () =>
              putWindow(site, 0, 0, { ...HALL_WINDOW, width: 0.75, height: 0.75 }, 0.8),
            );
          site.smoke(0, 5, 0);
        });
      });
    });
  });
  for (const way of [-1, 1]) {
    for (const [i, hair] of ['#3a302a', '#f4ecd8'].entries()) {
      const [x, z] = [way * (2.6 + i * 1.1), depth / 2 + 0.8];
      spiritBanner(m, x, site.ground(x, z), z, 5 - i * 0.7, hair);
    }
    flag(
      m,
      way * (width / 2 + 0.2),
      site.ground(way * width * 0.5, depth / 2 + 0.7),
      depth / 2 + 0.7,
      6,
      BANNER.picture,
      BANNER.tint,
    );
  }
}

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};

/** How the Oruuni build. */
export const oruun: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'mudbrick', tint: '#e4ccaa', low: 0.75 },
    trim: { skin: 'timber', tint: '#c8a278' },
    crest: 'stakes',
    batter: 0.5,
    band: { skin: 'feltBand', tint: '#b8382c' },
    towerTop: (site, y, size) => {
      const { mason: m } = site;
      const w = size - 0.7;
      m.at(0, y, 0, 0, () => {
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            m.box((x * w) / 2, 0, (z * w) / 2, 0.24, 2.5, 0.24, {
              skin: 'timber',
              tint: '#c8543c',
            });
        m.at(0, 2.5, 0, 0, () => {
          tentRoof(m, w, w, 1.9, { skin: 'glazed', tint: '#5684b0' }, '#b8402c', [0.2, 0.2]);
          flag(m, 0, 2, 0, 2.2, BANNER.picture, BANNER.tint);
        });
      });
    },
  },
  banner: BANNER,
  cloths: CLOTHS,
  crops: ['barley', 'wheat', 'cabbage'],
  wood: WOOD,
  stone: STONE,
  roof: { skin: 'shingle', tint: '#e0ccb0' },
  lamp: 'hanging',
};
