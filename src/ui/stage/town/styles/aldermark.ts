/**
 * Aldermark: timber frames and stone, steep thatch and tile, leaded windows,
 * and flower boxes. Upper floors lean out over the street.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade,
 * chalk, indoors), core/interior.ts (how thick walls are).
 */
import { WALL } from '../../../../core/interior';
import type { BuildingUse } from '../../../../core/townPlan';
import { chalkNumber } from '../chalk';
import { firewood, pot } from '../clutter';
import { buildRooms } from '../indoors';
import { darker, type Coat } from '../mason';
import {
  banner,
  bareWindow,
  chimney,
  flag,
  gildedSun,
  IRON,
  ivy,
  opening,
  putDoor,
  putWindow,
  surround,
  wallLantern,
  type WindowStyle,
} from '../parts';
import { layRoof } from '../roofs';
import { FLOOR, SIDES, type Side, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const STONE: Coat = { skin: 'rubble', tint: '#e8dcc6', low: 0.72 };
const DRESSED: Coat = { skin: 'ashlar', tint: '#f0e4cc' };
const PLASTERS = ['#f2e3c0', '#ecd8ae', '#f3e8d2', '#e6c79a', '#e2b894', '#dcd6b8'];
const TIMBERS = ['#a07c5c', '#8a6a50', '#b08c68'];
const SHUTTERS = ['#6f8a5a', '#8a4f3c', '#54728a', '#a88444'];
const FLOWERS = ['#d8504a', '#e8b84a', '#e8e0ec', '#c86a9c'];
const BANNER = { picture: 'aldermark', tint: '#a8362c' } as const;

/** The colours one building is made of. */
interface Colours {
  readonly plaster: Coat;
  readonly wood: Coat;
  readonly window: WindowStyle;
  readonly roof: Cover;
}

/** The kinds of roof covering. */
interface Cover {
  readonly coat: Coat;
  readonly edge: Coat;
  readonly thick: number;
  readonly step: number;
  readonly shag: number;
  readonly ridge: { coat: Coat; size: number };
}

const THATCH: Cover = {
  coat: { skin: 'thatch', tint: '#ece0c8' },
  edge: { skin: 'strawEnds', tint: '#e0c890' },
  thick: 0.42,
  step: 0,
  shag: 0.14,
  ridge: { coat: { skin: 'thatch', tint: '#bfa684' }, size: 0.42 },
};
const tiled = (skin: 'claytile' | 'slate' | 'shingle', tint: string): Cover => ({
  coat: { skin, tint },
  edge: { skin: 'timber', tint: '#7c6048' },
  thick: 0.16,
  step: 0.06,
  shag: 0.03,
  ridge: {
    coat: { skin: 'plain', tint: darker(tint, skin === 'claytile' ? 0.62 : 0.5) },
    size: 0.17,
  },
});
const COVERS = {
  thatch: THATCH,
  red: tiled('claytile', '#e8dcd2'),
  brown: tiled('shingle', '#ecd4b8'),
  slate: tiled('slate', '#e4e8ee'),
};

/** Height of a roof for each metre of half its depth. Deep buildings get flatter roofs. */
const pitchOf = (depth: number): number => Math.min(1.14, 0.55 + 3.9 / depth);

/** Lays a gabled roof with its ridge along x. Returns the height of its top above y = 0. */
function gable(
  site: Site,
  width: number,
  depth: number,
  cover: Cover,
  wall: Coat,
  ends = 0.4,
): number {
  const rise = (depth / 2) * pitchOf(depth);
  return layRoof(site.mason, {
    kind: 'gable',
    width,
    depth,
    rise,
    over: 0.5,
    ends,
    sag: Math.min(0.22, width * 0.02),
    curve: 0.06,
    thick: cover.thick,
    rows: Math.max(3, Math.round((depth / 2) * 1.75)),
    step: cover.step,
    shag: cover.shag,
    coat: cover.coat,
    edge: cover.edge,
    ridge: cover.ridge,
    gable: wall,
    ...(cover === THATCH ? {} : { barge: { skin: 'timber', tint: '#80624a' } }),
    seed: Math.floor(site.rand() * 1000),
  });
}

/** Beams on a gable: a collar, a king post, and braces. In a frame where the gable faces +z. */
function gableBeams(site: Site, depth: number, wood: Coat, z: number): void {
  const { mason: m } = site;
  const rise = (depth / 2) * pitchOf(depth);
  m.box(0, -0.1, z, depth, 0.2, 0.12, wood);
  m.box(0, rise * 0.45, z, depth * 0.52, 0.16, 0.1, wood);
  m.box(0, 0, z, 0.17, rise * 0.92, 0.1, wood);
  for (const way of [-1, 1]) {
    m.beam([way * depth * 0.32, 0.05, z], [way * depth * 0.13, rise * 0.45, z], 0.13, wood, 0.09);
  }
}

/** What fills the space between two posts of a timber wall. */
type Bay = 'plain' | 'window' | 'brace' | 'cross' | 'door';

/** One wall of a timber-framed floor, in the frame of `Site.side`. */
function timberWall(
  site: Site,
  long: number,
  height: number,
  colours: Colours,
  bays: readonly Bay[],
  plain = false,
): void {
  const { mason: m } = site;
  const { wood } = colours;
  const window = plain ? bareWindow(colours.window) : colours.window;
  m.quad([-long / 2, 0, 0], [long / 2, 0, 0], [long / 2, height, 0], [-long / 2, height, 0], {
    ...colours.plaster,
    low: 0.8,
  });
  m.box(0, 0, 0.03, long + 0.14, 0.2, 0.14, wood, 'rail');
  m.box(0, height - 0.18, 0.03, long + 0.14, 0.2, 0.14, wood, 'rail');
  const wide = long / bays.length;
  for (let i = 0; i <= bays.length; i++) {
    const end = i === 0 || i === bays.length;
    m.box(
      -long / 2 + i * wide,
      0,
      0.02,
      end ? 0.24 : 0.15,
      height,
      end ? 0.14 : 0.11,
      wood,
      'post',
    );
  }
  bays.forEach((bay, i) => {
    const x = -long / 2 + (i + 0.5) * wide;
    const half = wide / 2;
    if (bay === 'window') {
      const w = Math.min(window.width, wide - 0.5);
      const y = height * 0.36;
      const shutters = wide > w * 2 + 0.4;
      putWindow(site, x, y, {
        ...window,
        width: w,
        shutters: shutters ? window.shutters : undefined,
      });
      m.box(x, y - 0.3, 0.02, wide, 0.12, 0.09, wood, 'rail');
    } else if (bay === 'brace') {
      const way = i < bays.length / 2 ? 1 : -1;
      m.beam(
        [x - way * half, 0.1, 0.02],
        [x + way * half, height - 0.1, 0.02],
        0.15,
        wood,
        0.08,
        'rail',
      );
    } else if (bay === 'cross') {
      m.beam(
        [x - half, height * 0.42, 0.02],
        [x + half, height - 0.1, 0.02],
        0.13,
        wood,
        0.08,
        'rail',
      );
      m.beam(
        [x + half, height * 0.42, 0.022],
        [x - half, height - 0.1, 0.022],
        0.13,
        wood,
        0.08,
        'rail',
      );
      m.box(x, height * 0.4, 0.02, wide, 0.13, 0.09, wood, 'rail');
    } else if (bay === 'plain') {
      m.box(x, height * 0.52, 0.02, wide, 0.13, 0.09, wood, 'rail');
    }
  });
}

/** Chooses what goes between the posts of a wall. */
function planBays(site: Site, long: number, side: Side, door?: number): Bay[] {
  // Sides look onto a neighbour's wall, so few windows are wanted there.
  const open = side === 'front' ? 0.75 : 0.32;
  const count = Math.max(2, Math.round(long / 1.55));
  return Array.from({ length: count }, (_, i): Bay => {
    if (door !== undefined && Math.abs((i + 0.5) / count - 0.5 - door / long) < 0.5 / count) {
      return 'door';
    }
    if (i === 0 || i === count - 1)
      return count > 3 ? site.pick(['brace', 'cross']) : side === 'front' ? 'window' : 'brace';
    return site.chance(open) ? 'window' : site.pick(['cross', 'plain']);
  });
}

/** A stone floor with dressed corners and a few windows. */
function stoneFloor(
  site: Site,
  width: number,
  depth: number,
  height: number,
  colours: Colours,
  doorX?: number,
): void {
  site.mason.box(0, 0, 0, width, height, depth, STONE, 'sides');
  dressStone(site, width, depth, height, colours, doorX);
}

/** The dressed corners and the windows of a stone floor. */
function dressStone(
  site: Site,
  width: number,
  depth: number,
  height: number,
  colours: Colours,
  doorX?: number,
): void {
  const { mason: m } = site;
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    for (let y = 0, i = 0; y < height - 0.1; y += 0.42, i++) {
      const [a, b] = i % 2 ? [0.62, 0.36] : [0.36, 0.62];
      const tall = Math.min(0.4, height - y);
      m.box(
        sx * (width / 2 - a / 2 + 0.05),
        y,
        sz * (depth / 2 - b / 2 + 0.05),
        a,
        tall,
        b,
        DRESSED,
      );
    }
  }
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const count = Math.max(1, Math.round(long / 2.6));
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * long;
        if (side === 'front' && doorX !== undefined && Math.abs(x - doorX) < 1.5) continue;
        if (side !== 'front' && site.chance(0.6)) continue;
        putWindow(site, x, height * 0.38, {
          ...(side === 'front' ? colours.window : bareWindow(colours.window)),
          head: 'low',
          frame: DRESSED,
          thick: 0.18,
        });
      }
    });
  }
}

/** The lowest floor of a building one can walk into: walls with a way in, and the rooms behind it. */
function openFloor(site: Site, height: number, walls: Coat, wood: Coat): void {
  const { mason: m, width, depth, rooms } = site;
  if (!rooms) return;
  const wall = (x0: number, x1: number, y0 = 0): void => {
    m.quad([x0, y0, 0], [x1, y0, 0], [x1, height, 0], [x0, height, 0], walls);
  };
  site.side('front', width, depth, () => {
    for (const side of [-1, 1]) {
      const wide = (width - rooms.door) / 2;
      const x = side * (rooms.door / 2 + wide / 2);
      wall(x - wide / 2, x + wide / 2);
      m.box(x + side * 0.06, 0, -0.06, wide + 0.12, 0.45, 0.36, DRESSED, 'noBottom');
    }
  });
  for (const side of ['left', 'right', 'back'] as const) {
    site.side(side, width, depth, (long) => {
      wall(-long / 2, long / 2);
      m.box(0, 0, -0.06, long + 0.24, 0.45, 0.36, DRESSED, 'noBottom');
    });
  }
  buildRooms(site, rooms, wood);
}

/** The way into a house with rooms: a lintel on two jambs, its leaves folded back against the wall inside. */
function openDoor(site: Site, height: number, way: number): void {
  const { mason: m } = site;
  const high = 2.4;
  m.box(0, high, -0.2, way + 0.1, height - high, 0.4, STONE);
  m.box(0, high, 0.03, way + 0.7, 0.3, 0.14, DRESSED);
  for (const side of [-1, 1]) {
    m.box(side * (way / 2 + 0.14), 0, 0, 0.3, high, 0.2, DRESSED);
    m.as('room', () => {
      const leaf: Coat = { skin: 'planks', tint: '#6f8458', upright: true };
      m.box(side * way * 0.75, 0.02, -WALL - 0.06, way / 2, high - 0.1, 0.08, leaf);
    });
  }
}

/** A window under its own little roof, standing on the front slope of a roof. */
function dormer(site: Site, x: number, y: number, z: number, colours: Colours): void {
  const { mason: m } = site;
  const [wide, tall, deep] = [1.35, 1.15, 2.1];
  m.at(x, y, z, 0, () => {
    m.box(0, -0.4, -deep / 2, wide, tall + 0.4, deep, colours.plaster, 'sides');
    m.box(0, -0.06, 0.02, wide + 0.12, 0.12, 0.1, colours.wood);
    for (const way of [-1, 1]) m.box(way * (wide / 2), -0.05, 0.02, 0.14, tall, 0.1, colours.wood);
    putWindow(site, 0, 0.14, { ...colours.window, shutters: undefined, width: 0.75, height: 0.8 });
    m.at(0, tall, -deep / 2, Math.PI / 2, () =>
      layRoof(m, {
        kind: 'gable',
        width: deep,
        depth: wide,
        rise: wide * 0.55,
        over: 0.22,
        ends: 0.25,
        thick: Math.min(0.2, colours.roof.thick),
        rows: 2,
        step: colours.roof.step,
        shag: colours.roof.shag * 0.5,
        coat: colours.roof.coat,
        edge: colours.roof.edge,
        ridge: { coat: colours.roof.ridge.coat, size: 0.16 },
        gable: colours.plaster,
      }),
    );
  });
}

function coloursOf(site: Site): Colours {
  const grand = site.use !== 'house';
  const wood: Coat = { skin: 'timber', tint: site.pick(TIMBERS) };
  const cover =
    site.floors === 1
      ? site.chance(0.7)
        ? COVERS.thatch
        : site.pick([COVERS.brown, COVERS.red])
      : grand
        ? site.pick([COVERS.red, COVERS.slate])
        : site.pick([COVERS.red, COVERS.brown, COVERS.slate, COVERS.red, COVERS.thatch]);
  return {
    plaster: { skin: 'plaster', tint: site.pick(PLASTERS) },
    wood,
    roof: cover,
    window: {
      width: 0.85,
      height: 1.05,
      glass: 'leaded',
      frame: wood,
      shutters: { skin: 'painted', tint: site.pick(SHUTTERS) },
      ...(site.chance(0.55) ? { flowers: { box: wood, colours: FLOWERS } } : { sill: wood }),
    },
  };
}

/** Houses, inns, stores, and healers: one plan, dressed differently. */
function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const colours = coloursOf(site);
  const { wood, roof } = colours;
  const way = site.rooms?.door;
  const beside = site.use === 'house' ? site.pick([-1, 0, 1]) * width * 0.16 : -width * 0.2;
  // One walks into rooms by the middle.
  const doorX = way ? 0 : beside;
  const stoneBelow = floors > 1 && site.chance(0.6);
  site.footing(STONE, { height: way ? 0 : 0.12 });

  const low = floors > 1 ? FLOOR : 2.65;
  if (way) {
    openFloor(site, low, STONE, wood);
    dressStone(site, width, depth, low, colours, doorX);
  } else if (stoneBelow) stoneFloor(site, width, depth, low, colours, doorX);
  else {
    for (const side of SIDES) {
      site.side(side, width, depth, (long) =>
        timberWall(
          site,
          long,
          low,
          colours,
          planBays(site, long, side, side === 'front' ? doorX : undefined),
          side !== 'front',
        ),
      );
    }
  }
  site.side('front', width, depth, () => {
    if (way) {
      openDoor(site, low, way);
      return;
    }
    if (!stoneBelow) {
      // The door stands on its own clean patch of wall between its posts.
      for (const way of [-1, 1]) m.box(doorX + way * 0.72, 0, 0.03, 0.17, low, 0.13, wood);
    }
    putDoor(site, doorX, {
      width: 1.08,
      height: 2.12,
      head: stoneBelow ? 'round' : 'flat',
      leaf: { skin: 'painted', tint: site.pick(['#9a6c48', '#6f8458', '#8a4c3c', '#5c7488']) },
      frame: stoneBelow ? DRESSED : wood,
      straps: true,
    });
    if (floors === 1 || site.chance(0.4)) {
      // A little roof over the door.
      m.quad(
        [doorX - 0.85, 2.36, 0.75],
        [doorX + 0.85, 2.36, 0.75],
        [doorX + 0.85, 2.62, 0],
        [doorX - 0.85, 2.62, 0],
        roof.coat,
      );
      m.box(doorX, 2.3, 0.72, 1.72, 0.08, 0.08, wood);
      m.thin(() =>
        m.quad(
          [doorX + 0.85, 2.3, 0.75],
          [doorX - 0.85, 2.3, 0.75],
          [doorX - 0.85, 2.56, 0],
          [doorX + 0.85, 2.56, 0],
          roof.edge,
        ),
      );
      for (const way of [-1, 1])
        m.beam([doorX + way * 0.75, 1.85, 0.03], [doorX + way * 0.75, 2.33, 0.7], 0.09, wood);
    }
  });
  site.steps(doorX, depth / 2, 1.5, DRESSED);

  // The upper floor leans out over the street, on the ends of its joists.
  const lean = floors > 1 ? 0.3 : 0;
  const [topW, topD] = [width + (lean ? 0.16 : 0), depth + lean];
  const wallTop = floors > 1 ? low + FLOOR - 0.25 : low;
  if (floors > 1) {
    m.at(0, low, lean / 2, 0, () => {
      m.box(0, -0.02, 0, topW, 0.04, topD, { ...wood, tint: '#4a382a' });
      for (let x = -topW / 2 + 0.3; x < topW / 2; x += 0.62) {
        m.box(x, -0.2, topD / 2 - 0.3, 0.17, 0.2, 0.66, wood);
      }
      for (const side of SIDES) {
        site.side(side, topW, topD, (long) =>
          timberWall(
            site,
            long,
            wallTop - low,
            colours,
            planBays(site, long, side),
            side !== 'front',
          ),
        );
      }
    });
  }

  const turned = floors > 1 && site.use === 'house' && topD > topW * 0.85 && site.chance(0.7);
  let top = 0;
  m.at(0, wallTop, lean / 2, turned ? Math.PI / 2 : 0, () => {
    const [w, d] = turned ? [topD, topW] : [topW, topD];
    top = gable(site, w, d, roof, colours.plaster);
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      m.at(0, 0, 0, turn, () => {
        gableBeams(site, d, wood, w / 2 + 0.02);
        if ((turned && turn < 0) || site.chance(0.5)) {
          m.at(0, 0, w / 2, 0, () =>
            putWindow(site, 0, (d / 2) * pitchOf(d) * 0.14, {
              ...colours.window,
              width: 0.62,
              height: 0.72,
              thick: 0.13,
              out: 0.14,
            }),
          );
        }
      });
    }
  });

  if (site.use === 'inn') {
    // A second gable faces the street.
    const wide = 4.6;
    const x = width / 2 - wide / 2 - 0.25;
    m.at(x, 0, lean, 0, () => {
      m.at(0, low, depth / 2 - 0.9, 0, () => {
        m.box(0, 0, 0, wide, wallTop - low, 2.5, colours.plaster, 'sides');
        m.box(0, -0.16, 0, wide + 0.1, 0.18, 2.6, wood);
        m.at(0, 0, 1.25, 0, () =>
          timberWall(site, wide, wallTop - low, colours, ['cross', 'window', 'cross']),
        );
        for (const way of [-1, 1])
          m.beam(
            [way * (wide / 2 - 0.2), -1, 0.9],
            [way * (wide / 2 - 0.2), -0.1, 1.2],
            0.16,
            wood,
          );
      });
      m.at(0, wallTop, 0.35, Math.PI / 2, () => {
        gable(site, depth, wide, roof, colours.plaster);
        m.at(0, 0, 0, -Math.PI / 2, () => {
          gableBeams(site, wide, wood, depth / 2 + 0.02);
        });
      });
    });
  }

  const slope = pitchOf(topD);
  const canDormer = !turned && (topW > 6.4 || site.use !== 'house');
  if (canDormer && site.chance(site.use === 'house' ? 0.6 : 1)) {
    const spots =
      site.use === 'inn'
        ? [-width * 0.3, -width * 0.04]
        : topW > 7.6
          ? [-topW * 0.24, topW * 0.24]
          : [topW * 0.2];
    const z = topD / 2 - 0.55;
    for (const x of spots)
      dormer(site, x, wallTop + 0.55 * slope + roof.thick - 0.2, z + lean / 2, colours);
  }

  const end = site.chance(0.5) ? 1 : -1;
  const chimneyStone: Coat = site.chance(0.5)
    ? { skin: 'brick', tint: '#f0dcc8' }
    : { ...STONE, low: 1 };
  if (turned)
    chimney(
      site,
      end * topW * 0.22,
      -topD * 0.2,
      wallTop,
      wallTop + top + 0.6,
      0.8,
      chimneyStone,
      DRESSED,
    );
  else {
    // The chimney climbs the outside of the gable wall, wider at the hearth.
    const x = end * (width / 2 + 0.02);
    const foot = Math.min(site.ground(x, 0), 0) - 0.4;
    m.box(x, foot, -0.4, 0.75, low * 0.8 - foot, 1.7, STONE, 'noBottom');
    m.box(x, low * 0.8, -0.4, 0.68, 0.3, 1.3, STONE);
    chimney(site, x, -0.4, low * 0.8, wallTop + top + 0.75, 0.8, chimneyStone, DRESSED);
  }

  if (site.use === 'house') {
    site.side('front', width, depth, () => {
      if (site.chance(0.35))
        ivy(site, (doorX > 0 ? -1 : 1) * width * 0.4, 1.8, low + (floors > 1 ? 1.2 : -0.1));
    });
    const x = (doorX > 0 ? -1 : 1) * (width / 2 - 0.4);
    if (site.chance(0.5))
      pot(m, x, site.ground(x, depth / 2 + 0.35), depth / 2 + 0.35, 1, '#7a9a48');
    if (site.chance(0.4)) {
      m.at(0, site.ground(0, -depth / 2 - 0.4), -depth / 2, Math.PI, () =>
        firewood(site, 0, 0, 0.75, width * 0.45),
      );
    }
  }
  fitOut(site, {
    z: depth / 2,
    doorX,
    half: width / 2,
    signY: floors > 1 ? low - 0.35 : 2.4,
    wood,
    cloth: site.pick(ALDERMARK_CLOTHS),
  });
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours = { ...coloursOf(site), roof: COVERS.slate };
  const split = -width * 0.1;
  const height = 3;
  site.footing(STONE);
  const closed = split + width / 2;
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    stoneFloor(site, closed, depth, height, colours, 0);
    site.side('front', closed, depth, () =>
      putDoor(site, 0, {
        width: 1.1,
        height: 2.15,
        head: 'round',
        leaf: { skin: 'planks', tint: '#a07850' },
        frame: DRESSED,
        straps: true,
      }),
    );
  });
  site.steps(-width / 2 + closed / 2, depth / 2, 1.5, DRESSED);
  openBay(site, split, width / 2, height, {
    wall: STONE,
    stone: STONE,
    wood: colours.wood,
    chimneyTop: height + (depth / 2) * pitchOf(depth) + 0.9,
  });
  m.at(0, height, 0, 0, () => {
    gable(site, width, depth, colours.roof, colours.plaster);
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      m.at(0, 0, 0, turn, () => gableBeams(site, depth, colours.wood, width / 2 + 0.02));
    }
  });
}

/** A pointed window of coloured glass between buttresses. */
const LANCET: WindowStyle = {
  width: 0.85,
  height: 2.5,
  head: 'pointed',
  glass: 'stained',
  frame: DRESSED,
  thick: 0.2,
  out: 0.14,
};

/** A stone chapel: nave, buttresses, and a tower with a spire. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const stone: Coat = { skin: 'ashlar', tint: '#efe2c6', low: 0.78 };
  site.footing(STONE);
  const tower = 3.7;
  const naveDepth = depth - 3.3;
  const height = 4.3;
  m.at(0, 0, -depth / 2 + naveDepth / 2, 0, () => {
    m.box(0, 0, 0, width, height, naveDepth, stone, 'sides');
    m.box(0, 0, 0, width + 0.24, 0.5, naveDepth + 0.24, DRESSED, 'noBottom');
    m.box(0, height - 0.2, 0, width + 0.2, 0.2, naveDepth + 0.2, DRESSED);
    for (const side of ['left', 'right'] as const) {
      site.side(side, width, naveDepth, (long) => {
        for (let i = 0; i <= 3; i++) {
          const x = -long / 2 + 0.35 + (i / 3) * (long - 0.7);
          m.box(x, 0, 0.25, 0.55, height * 0.6, 0.6, DRESSED);
          m.quad(
            [x - 0.28, height * 0.6, 0.55],
            [x + 0.28, height * 0.6, 0.55],
            [x + 0.28, height * 0.86, 0],
            [x - 0.28, height * 0.86, 0],
            DRESSED,
          );
          m.box(x, height * 0.55, 0.12, 0.45, height * 0.25, 0.24, DRESSED);
          if (i < 3) putWindow(site, x + (long - 0.7) / 6, 1.1, LANCET, 0.8);
        }
      });
    }
    m.at(0, height, 0, Math.PI / 2, () => gable(site, naveDepth, width, COVERS.slate, stone, 0.25));
    site.side('back', width, naveDepth, () =>
      putWindow(site, 0, 1.4, { ...LANCET, width: 1.7, height: 3.6 }, 0.85),
    );
  });
  m.at(0, 0, depth / 2 - tower / 2, 0, () => {
    const top = 9.2;
    m.box(0, -0.2, 0, tower + 0.3, 0.9, tower + 0.3, DRESSED);
    m.box(0, 0, 0, tower, top, tower, stone, 'sides');
    for (const y of [4.4, 6.4]) m.box(0, y, 0, tower + 0.18, 0.18, tower + 0.18, DRESSED);
    m.box(0, top - 0.1, 0, tower + 0.36, 0.3, tower + 0.36, DRESSED);
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      m.box((sx * tower) / 2, 0, (sz * tower) / 2, 0.5, top - 0.6, 0.5, DRESSED);
      m.box((sx * tower) / 2, top + 0.2, (sz * tower) / 2, 0.42, 0.7, 0.42, DRESSED);
      m.at((sx * tower) / 2, top + 0.9, (sz * tower) / 2, Math.PI / 4, () =>
        m.lathe(
          [
            [0.32, 0],
            [0.001, 0.7],
          ],
          4,
          DRESSED,
          { sharp: true },
        ),
      );
    }
    for (const side of SIDES) {
      site.side(side, tower, tower, () => {
        // Openings for the bells, and a slit below.
        for (const x of [-0.6, 0.6]) {
          putWindow(
            site,
            x,
            6.95,
            { ...LANCET, glass: 'lattice', width: 0.7, height: 1.7, thick: 0.14 },
            0.02,
          );
        }
      });
    }
    m.at(0, top + 0.18, 0, 0, () => {
      layRoof(m, {
        kind: 'hip',
        width: tower - 0.5,
        depth: tower - 0.5,
        top: [0, 0],
        rise: 5.4,
        over: 0.3,
        curve: 0.22,
        thick: 0.1,
        rows: 9,
        step: 0.05,
        coat: COVERS.slate.coat,
        edge: DRESSED,
        ridge: { coat: { skin: 'plain', tint: '#5a646e' }, size: 0.1 },
      });
      gildedSun(m, 0, 5.3, 0, 0.9);
    });
    site.side('front', tower, tower, () => {
      putDoor(site, 0, {
        width: 1.7,
        height: 2.9,
        head: 'pointed',
        leaf: { skin: 'planks', tint: '#8a5a3c' },
        frame: DRESSED,
        thick: 0.3,
        out: 0.24,
        straps: true,
        double: true,
      });
      surround(m, opening(2.35, 3.4, 'pointed'), 0.14, 0.16, stone);
      putWindow(site, 0, 4.7, { ...LANCET, height: 1.5, width: 1 }, 0.85);
      wallLantern(site, -1.4, 2.5, 0.28);
      wallLantern(site, 1.4, 2.5, 0.28);
    });
  });
  site.steps(0, depth / 2 + 0.1, 2.4, DRESSED);
  // Old graves and a low wall fill the corners beside the tower.
  for (const way of [-1, 1]) {
    const x = way * (width / 2 - 0.12);
    m.box(x, -0.4, depth / 2 - 1.65, 0.24, 1.15, 3.3, STONE);
    m.box(way * (width / 2 - 0.8), -0.4, depth / 2 - 0.12, 1.6, 1.15, 0.24, STONE);
    m.box(way * (width / 2 - 0.82), -0.02, depth / 2 - 1.6, 1.6, 0.04, 3.2, {
      skin: 'turf',
      tint: '#e8f0d0',
    });
    m.box(way * (width / 2 - 0.85), 0, depth / 2 - 1.1, 0.5, 0.75, 0.14, DRESSED);
    m.box(way * (width / 2 - 0.75), 0, depth / 2 - 2.2, 0.45, 0.6, 0.14, STONE);
  }
}

/** The great hall: stone below, rich timber above, a gabled porch, and a turret. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const base = coloursOf(site);
  const colours: Colours = {
    ...base,
    roof: COVERS.slate,
    window: {
      ...base.window,
      width: 0.95,
      height: 1.35,
      flowers: { box: base.wood, colours: FLOWERS },
    },
  };
  const { wood } = colours;
  const low = 3.3;
  site.footing(STONE);
  const walls: Coat = { skin: 'ashlar', tint: '#eadcc0', low: 0.75 };
  const way = site.rooms?.door;
  if (way) {
    openFloor(site, low, walls, wood);
  } else {
    m.box(0, 0, 0, width, low, depth, walls, 'sides');
    m.box(0, 0, 0, width + 0.24, 0.45, depth + 0.24, DRESSED, 'noBottom');
  }
  for (const side of SIDES) {
    site.side(side, width, depth, (long) => {
      const count = Math.round(long / 2.4);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * long;
        if (side === 'front' && Math.abs(x) < 3.1) continue;
        putWindow(site, x, 1, {
          ...LANCET,
          head: 'round',
          glass: 'leaded',
          width: 1.1,
          height: 1.7,
        });
      }
    });
  }
  const top = low + 2.9;
  m.at(0, low, 0.15, 0, () => {
    const [w, d] = [width + 0.3, depth + 0.4];
    m.box(0, -0.12, 0, w + 0.1, 0.24, d + 0.1, wood);
    for (const side of SIDES) {
      site.side(side, w, d, (long) => {
        const count = Math.round(long / 1.5);
        const bays = Array.from({ length: count }, (_, i): Bay => (i % 2 ? 'window' : 'cross'));
        timberWall(site, long, top - low, colours, bays);
      });
    }
  });
  m.at(0, top, 0.15, 0, () => {
    gable(site, width + 0.3, depth + 0.4, colours.roof, colours.plaster);
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      m.at(0, 0, 0, turn, () => gableBeams(site, depth + 0.4, wood, width / 2 + 0.17));
    }
  });
  // The porch, with the lord's window over the door.
  const [pw, pd] = [4.6, 1];
  m.at(0, 0, depth / 2 + 0.2, 0, () => {
    const porch: Coat = { skin: 'ashlar', tint: '#f2e6cc', low: 0.8 };
    if (way) {
      // Two jambs and a lintel, with the doors standing open between them.
      const jamb = (pw - way) / 2;
      for (const side of [-1, 1]) {
        const x = side * (way / 2 + jamb / 2);
        m.box(x, -0.5, 0.35, jamb, low + 0.6, 1.3, porch, 'noBottom');
        m.box(side * (way / 2 - 0.05), 0, 0.52, 0.09, 2.5, 0.9, {
          skin: 'planks',
          tint: '#8f5c40',
          upright: true,
        });
        for (const y of [0.4, 1.9]) m.box(side * (way / 2 - 0.11), y, 0.52, 0.03, 0.09, 0.86, IRON);
        m.box(side * (way / 2 + 0.12), 0, 1.02, 0.24, 2.6, 0.08, DRESSED);
      }
      m.box(0, 2.6, 0.35, way, low - 2.5, 1.3, porch);
      m.box(0, 2.6, 1.02, way + 0.5, 0.26, 0.08, DRESSED);
      m.box(0, -0.5, 0.35, way, 0.5, 1.35, DRESSED);
    } else m.box(0, -0.5, pd / 2 - 0.5, pw, low + 0.6, pd + 1, porch, 'noBottom');
    m.at(0, low, pd / 2 - 0.5, 0, () => {
      m.box(0, 0, 0, pw + 0.3, 0.22, pd + 1.3, wood);
      m.box(0, 0.2, 0, pw + 0.2, top - low + 0.6, pd + 1.1, colours.plaster, 'sides');
    });
    m.at(0, low + 0.2, pd + 0.05, 0, () => {
      timberWall(site, pw + 0.2, top - low + 0.55, colours, ['cross', 'plain', 'cross']);
      putWindow(
        site,
        0,
        0.75,
        { ...LANCET, head: 'low', glass: 'stained', frame: wood, width: 1.3, height: 1.8 },
        0.85,
      );
    });
    m.at(0, top + 0.75, -depth / 4 + 0.6, Math.PI / 2, () => {
      const long = depth / 2 + pd + 0.2;
      gable(site, long, pw + 0.2, colours.roof, colours.plaster);
      m.at(0, 0, 0, -Math.PI / 2, () => gableBeams(site, pw + 0.2, wood, long / 2 + 0.03));
    });
    m.at(0, 0, pd, 0, () => {
      if (way) {
        // Its number stands on the jamb, as its doors are never shut.
        if (site.chalk !== undefined) chalkNumber(m, site.chalk, way / 2 + 0.55, 1.7, 0.04);
      } else {
        putDoor(site, 0, {
          width: 1.9,
          height: 2.6,
          head: 'round',
          leaf: { skin: 'planks', tint: '#8f5c40' },
          frame: DRESSED,
          thick: 0.3,
          out: 0.2,
          straps: true,
          double: true,
        });
      }
      wallLantern(site, -1.55, 2.4, 0.3);
      wallLantern(site, 1.55, 2.4, 0.3);
    });
  });
  site.steps(0, depth / 2 + 1.2, 2.8, DRESSED);
  site.side('front', width + 0.3, depth + 0.7, () => {
    const out = Math.min(4.1, width / 2 - 1.6);
    for (const x of [-out, out]) banner(m, x, low + 0.1, 0.95, 2, BANNER.picture, BANNER.tint, 0.3);
  });
  const ridge = top + ((depth + 0.4) / 2) * pitchOf(depth + 0.4);
  // A turret on the ridge.
  m.at(-width * 0.27, ridge - 0.5, 0.15, 0, () => {
    m.box(0, -0.6, 0, 1.6, 2.4, 1.6, { ...wood, upright: true }, 'sides');
    for (const side of SIDES)
      site.side(side, 1.6, 1.6, () =>
        putWindow(
          site,
          0,
          0.7,
          { ...LANCET, glass: 'lattice', frame: wood, width: 0.7, height: 0.95, thick: 0.1 },
          0.02,
        ),
      );
    m.at(0, 1.75, 0, 0, () =>
      layRoof(m, {
        kind: 'hip',
        width: 1.6,
        depth: 1.6,
        top: [0, 0],
        rise: 2,
        over: 0.3,
        curve: 0.3,
        thick: 0.1,
        rows: 4,
        step: 0.05,
        coat: colours.roof.coat,
        edge: wood,
      }),
    );
    flag(m, 0, 3.6, 0, 1.9, BANNER.picture, BANNER.tint);
  });
  for (const x of [width * 0.32, width * 0.4 + 0.6]) {
    chimney(site, x, -1.6, top, ridge + 1, 0.8, { skin: 'brick', tint: '#f0dcc8' }, DRESSED);
  }
}

const ALDERMARK_CLOTHS = [
  ['#b8402e', '#f0e4c8'],
  ['#4f7450', '#f0e4c8'],
  ['#3f6690', '#efe6d0'],
  ['#d09a38', '#a8442e'],
] as const;

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};

/** How Aldermark builds. */
export const aldermark: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'ashlar', tint: '#d8cbb0', low: 0.7 },
    trim: DRESSED,
    crest: 'square',
    batter: 0.12,
    towerTop: (site, y, size) => {
      towerCap(site, y, size);
    },
  },
  banner: BANNER,
  cloths: ALDERMARK_CLOTHS,
  crops: ['wheat', 'cabbage', 'barley', 'beans'],
  wood: { skin: 'timber', tint: '#a08060' },
  stone: STONE,
  roof: COVERS.brown.coat,
  lamp: 'post',
};

/** A steep slate cap with a flag, set back inside the battlements of a tower. */
function towerCap(site: Site, y: number, size: number): void {
  const { mason: m } = site;
  const inner = size - 1.3;
  m.at(0, y, 0, 0, () => {
    m.box(0, 0, 0, inner, 1.5, inner, STONE, 'sides');
    m.at(0, 1.5, 0, 0, () => {
      layRoof(m, {
        kind: 'hip',
        width: inner,
        depth: inner,
        top: [0, 0],
        rise: 2.7,
        over: 0.35,
        curve: 0.2,
        thick: 0.12,
        rows: 5,
        step: 0.06,
        coat: COVERS.slate.coat,
        edge: COVERS.slate.edge,
      });
    });
    flag(m, 0, 4.1, 0, 2, BANNER.picture, BANNER.tint);
  });
}
