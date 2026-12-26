/**
 * Skerrin: low walls of tarred planks on boulders, under steep roofs of
 * living turf or shingle that rise at the ends, crossed by carved beasts.
 *
 * Depends on: the town's building kit (mason, parts, roofs, site, trade).
 */
import type { BuildingUse } from '../../../../core/townPlan';
import { barrel, firewood } from '../clutter';
import { darker, type Coat } from '../mason';
import {
  gildedSun,
  banner,
  bareWindow,
  flag,
  putDoor,
  putWindow,
  tufts,
  wallLantern,
  type WindowStyle,
} from '../parts';
import { layRoof } from '../roofs';
import { FLOOR, SIDES, type Side, type Site } from '../site';
import type { Style } from '../style';
import { fitOut, openBay } from '../trade';

const BOULDERS: Coat = { skin: 'boulders', tint: '#e6e2d6', low: 0.7 };
const FLAGS: Coat = { skin: 'boulders', tint: '#d8d4c8' };
const BANNER = { picture: 'skerrin', tint: '#3f6284' } as const;
const CLOTHS = [
  ['#b8402e', '#ece2cc'],
  ['#3f6284', '#ece2cc'],
  ['#6f7f4a', '#e0d0a8'],
] as const;
const PAINTS = ['#a8432e', '#45688a', '#c08a34', '#5a7a52'];

/** The look of one building. */
interface Colours {
  readonly wall: Coat;
  readonly post: Coat;
  readonly carved: Coat;
  readonly turf: boolean;
  readonly window: WindowStyle;
}

function coloursOf(site: Site): Colours {
  const tone = site.pick(['#ecd0a8', '#d8c0a4', '#dcdad0', '#c8c8c4', '#d07a5c', '#f0dcb8']);
  const post: Coat = { skin: 'timber', tint: tone === '#d07a5c' ? '#e8dcc8' : darker(tone, 0.72) };
  return {
    wall: { skin: 'planks', tint: tone, upright: true, low: 0.75 },
    post,
    carved: { skin: 'carving', tint: '#f0dcc0' },
    turf: site.floors === 1 ? site.chance(0.72) : site.chance(0.35),
    window: {
      width: 0.6,
      height: 0.72,
      glass: 'panes',
      frame: post,
      thick: 0.13,
      shutters: { skin: 'painted', tint: site.pick(PAINTS) },
    },
  };
}

/** Height of a roof for each metre of half its depth. */
const pitchOf = (depth: number): number => Math.min(1.35, 0.7 + 3.9 / depth);

/** A roof with its ridge along x, dragon heads at both ends, and a hatch for smoke. */
function longRoof(
  site: Site,
  width: number,
  depth: number,
  colours: Colours,
  { ends = 0.75, hatch = true, heads = true } = {},
): number {
  const { mason: m } = site;
  const rise = (depth / 2) * pitchOf(depth);
  const { turf } = colours;
  const thick = turf ? 0.36 : 0.16;
  // The ridge climbs toward the ends, like the keel of a ship turned over.
  const sag = Math.min(0.55, width * 0.045);
  m.at(0, 0, 0, 0, () => {
    layRoof(m, {
      kind: 'gable',
      width,
      depth,
      rise,
      over: 0.5,
      ends,
      sag,
      curve: 0.1,
      thick,
      rows: turf ? 4 : Math.max(4, Math.round(depth * 0.8)),
      step: turf ? 0 : 0.06,
      shag: turf ? 0.12 : 0.04,
      coat: turf ? { skin: 'turf', tint: '#e8ecd0' } : { skin: 'shingle', tint: '#d8c4b0' },
      edge: turf ? { skin: 'soil', tint: '#d8c0a0' } : colours.post,
      ridge: turf
        ? { coat: { skin: 'turf', tint: '#c8d0a4' }, size: 0.24 }
        : { coat: colours.post, size: 0.2 },
      barge: colours.carved,
      gable: colours.wall,
      seed: Math.floor(site.rand() * 1000),
    });
    if (turf) {
      tufts(
        site,
        Math.round(width * depth * 0.7),
        (a, b) => {
          const u = a * 2 - 1;
          const s = Math.abs(b * 2 - 1);
          const z = (b < 0.5 ? 1 : -1) * (depth / 2 + 0.4) * (1 - s);
          const y =
            rise * (1 - Math.abs(z) / (depth / 2)) * (1 - 0.06 * (1 - s)) - sag * (1 - u * u) * s;
          return [u * (width / 2 + ends * 0.8), y + thick - 0.06, z];
        },
        0.3,
      );
    }
    if (heads)
      for (const turn of [Math.PI / 2, -Math.PI / 2]) {
        m.at(0, 0, 0, turn, () =>
          crossedBeasts(site, depth, rise, width / 2 + ends + 0.06, thick, colours),
        );
      }
    if (hatch) {
      const x = site.between(-0.2, 0.2) * width;
      const y = rise - sag * 0.9 + thick;
      m.box(x, y - 0.3, 0, 0.9, 0.65, 0.7, colours.wall, 'sides');
      m.at(x, y + 0.35, 0, 0, () =>
        layRoof(m, {
          kind: 'gable',
          width: 0.9,
          depth: 0.7,
          rise: 0.4,
          over: 0.25,
          thick: 0.08,
          rows: 1,
          coat: { skin: 'shingle', tint: '#c0aa94' },
          edge: colours.post,
          gable: colours.wall,
        }),
      );
      site.smoke(x, y + 0.9, 0);
    }
  });
  return rise + thick;
}

/** The gable boards run on past the ridge, cross, and end in beasts' heads. Faces +z. */
function crossedBeasts(
  site: Site,
  depth: number,
  rise: number,
  z: number,
  thick: number,
  { carved, post }: Colours,
): void {
  const { mason: m } = site;
  const slope = rise / (depth / 2);
  const length = Math.hypot(1, slope);
  const size = Math.min(1, depth / 6);
  for (const way of [-1, 1]) {
    const [dx, dy] = [way / length, slope / length];
    const base: readonly [number, number] = [-way * 0.25, rise + thick * 0.5 - 0.25 * slope];
    m.placed(base[0], base[1], z + way * 0.05, [dx, dy, 0], [-dy * way, dx * way, 0], () => {
      const up = way;
      const long = 1.15 * size;
      m.box(long / 2, -0.11, 0, long, 0.24, 0.1, carved);
      // A curling neck, a head with a snout, and an ear.
      const at = (x: number, y: number): readonly [number, number, number] => [x, y * up, 0];
      m.beam(at(long - 0.05, 0), at(long + 0.28 * size, 0.2 * size), 0.2 * size, post, 0.13);
      m.beam(
        at(long + 0.2 * size, 0.2 * size),
        at(long + 0.24 * size, 0.62 * size),
        0.17 * size,
        post,
        0.13,
      );
      m.beam(
        at(long + 0.3 * size, 0.2 * size),
        at(long + 0.56 * size, 0.1 * size),
        0.1 * size,
        post,
        0.1,
      );
    });
  }
}

/** One plank wall: posts, a carved beam along the top, and what `openings` puts in it. */
function plankWall(
  site: Site,
  long: number,
  height: number,
  colours: Colours,
  side: Side,
  doorX?: number,
): void {
  const { mason: m } = site;
  const { wall, post } = colours;
  m.quad([-long / 2, 0, 0], [long / 2, 0, 0], [long / 2, height, 0], [-long / 2, height, 0], wall);
  m.box(
    0,
    height - 0.3,
    0.05,
    long + 0.2,
    0.3,
    0.16,
    side === 'front' ? { ...colours.carved } : post,
    'rail',
  );
  m.box(0, 0, 0.05, long + 0.16, 0.22, 0.16, post, 'rail');
  const count = Math.max(2, Math.round(long / 2.1));
  for (let i = 0; i <= count; i++) {
    const x = -long / 2 + (i / count) * long;
    m.box(x, 0, 0.05, i % count ? 0.22 : 0.32, height, i % count ? 0.18 : 0.24, post, 'post');
  }
  for (let i = 0; i < count; i++) {
    const x = -long / 2 + ((i + 0.5) / count) * long;
    if (doorX !== undefined && Math.abs(x - doorX) < 1.25) continue;
    if (site.chance(side === 'front' ? 0.92 : 0.3)) {
      putWindow(
        site,
        x,
        height * 0.42,
        side === 'front' ? colours.window : bareWindow(colours.window),
      );
    }
  }
}

/** A door set between carved boards, under a carved lintel with horns. */
function carvedDoor(
  site: Site,
  x: number,
  { carved, post }: Colours,
  tint: string,
  size = 1,
): void {
  const { mason: m } = site;
  putDoor(site, x, {
    width: 1.1 * size,
    height: 2.05 * size,
    head: 'round',
    leaf: { skin: 'painted', tint },
    frame: post,
    straps: true,
    double: size > 1.2,
  });
  for (const way of [-1, 1])
    m.box(x + way * 0.86 * size, 0, 0.1, 0.32 * size, 2.35 * size, 0.18, {
      ...carved,
      upright: true,
    });
  m.box(x, 2.3 * size, 0.12, 2.3 * size, 0.32, 0.24, carved);
  for (const way of [-1, 1])
    m.beam(
      [x + way * 1.1 * size, 2.5 * size, 0.12],
      [x + way * 1.4 * size, 2.86 * size, 0.12],
      0.13,
      post,
    );
}

/** Painted round shields hung in a row on the current wall. */
function shields(site: Site, x0: number, x1: number, y: number): void {
  const { mason: m } = site;
  const count = Math.round((x1 - x0) / 0.95);
  for (let i = 0; i < count; i++) {
    const x = x0 + ((i + 0.5) / count) * (x1 - x0);
    const tint = PAINTS[i % PAINTS.length] ?? '#a8432e';
    m.placed(x, y, 0.16, [1, 0, 0], [0, 0, 1], () => {
      m.lathe(
        [
          [0.42, -0.04],
          [0.42, 0.05],
          [0.36, 0.07],
        ],
        12,
        { skin: 'timber', tint: '#a08060' },
      );
      m.lathe(
        [
          [0.36, 0.06],
          [0.12, 0.1],
        ],
        12,
        (_: number) => ({ skin: 'planks', tint }),
      );
      m.lathe(
        [
          [0.12, 0.09],
          [0.09, 0.19],
          [0.001, 0.22],
        ],
        8,
        { skin: 'iron', tint: '#c8ccd2' },
      );
    });
  }
}

function dwelling(site: Site): void {
  const { mason: m, width, depth, floors } = site;
  const colours = coloursOf(site);
  const low = floors > 1 ? FLOOR - 0.1 : 2.45;
  const doorX = site.use === 'house' ? site.pick([-0.18, 0, 0.18]) * width : -width * 0.2;
  site.footing(BOULDERS, { height: 0.42, out: 0.14 });
  for (const side of SIDES) {
    site.side(side, width, depth, (long) =>
      plankWall(site, long, low, colours, side, side === 'front' ? doorX : undefined),
    );
  }
  site.side('front', width, depth, () => carvedDoor(site, doorX, colours, site.pick(PAINTS)));
  site.steps(doorX, depth / 2 + 0.06, 1.7, FLAGS);

  let wallTop = low;
  if (floors > 1) {
    // The upper floor stands out all round on heavy joists, with a gallery over the door.
    wallTop = low + FLOOR - 0.45;
    const [w, d] = [width + 0.24, depth + 0.4];
    m.at(0, low, 0, 0, () => {
      m.box(0, 0, 0, w, 0.1, d, { ...colours.post, tint: '#6a5240' });
      for (let x = -w / 2 + 0.35; x < w / 2; x += 0.85)
        m.box(x, -0.2, 0, 0.2, 0.22, d + 0.3, colours.post);
      const upper: Colours = {
        ...colours,
        wall: { ...colours.wall, tint: darker(colours.wall.tint ?? '#ffffff', 1.12) },
      };
      for (const side of SIDES)
        site.side(side, w, d, (long) => plankWall(site, long, wallTop - low, upper, side));
    });
  }
  const turned = site.use === 'house' && depth > width * 0.82 && site.chance(0.75);
  const [w, d] = floors > 1 ? [width + 0.24, depth + 0.4] : [width, depth];
  m.at(0, wallTop, 0, turned ? Math.PI / 2 : 0, () => {
    if (turned) longRoof(site, d, w, colours);
    else longRoof(site, w, d, colours);
  });
  if (turned) {
    m.at(0, wallTop, d / 2, 0, () =>
      putWindow(site, 0, w * 0.13, { ...bareWindow(colours.window), width: 0.5, height: 0.6 }),
    );
  }
  if (!turned && site.use !== 'house') {
    // A carved porch gable marks the door of a trade house.
    m.at(doorX, 0, depth / 2 + 0.1, 0, () => {
      const y = floors > 1 ? low - 0.25 : low - 0.2;
      m.at(0, y, 0.35, Math.PI / 2, () =>
        longRoof(
          site,
          1.1,
          2.1,
          { ...colours, turf: false },
          { ends: 0.15, hatch: false, heads: false },
        ),
      );
      for (const way of [-1, 1]) m.box(way * 0.98, -0.4, 0.85, 0.17, y + 0.4, 0.17, colours.post);
    });
  }
  if (site.use === 'house') {
    if (site.chance(0.6)) {
      const x = (doorX > 0 ? -1 : 1) * width * 0.28;
      m.at(0, site.ground(x, depth / 2 + 0.4), depth / 2 + 0.12, 0, () =>
        firewood(site, x, 0, 0.72, width * 0.32, 4),
      );
    }
    if (site.chance(0.4))
      barrel(
        m,
        (doorX > 0 ? 1 : -1) * (width / 2 - 0.4),
        site.ground(0, depth / 2 + 0.5) - 0.04,
        depth / 2 + 0.5,
        0.9,
        true,
      );
    if (site.chance(0.3))
      site.side('front', width, depth, () =>
        shields(
          site,
          doorX > 0 ? -width / 2 + 0.4 : doorX + 1.2,
          doorX > 0 ? doorX - 1.2 : width / 2 - 0.4,
          low * 0.72,
        ),
      );
  }
  fitOut(site, {
    z: depth / 2 + 0.06,
    doorX,
    half: width / 2,
    signY: low - 0.35,
    wood: colours.post,
    cloth: site.pick(CLOTHS),
    lanterns: site.use !== 'inn',
  });
  if (site.use === 'inn') {
    site.side('front', width, depth, () => {
      for (const way of [-1, 1]) wallLantern(site, doorX + way * 1.3, 2, 0.28);
    });
  }
}

function smithy(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours: Colours = { ...coloursOf(site), turf: true };
  const split = -width * 0.1;
  const height = 2.75;
  site.footing(BOULDERS, { out: 0.1 });
  const closed = split + width / 2;
  m.at(-width / 2 + closed / 2, 0, 0, 0, () => {
    for (const side of SIDES)
      site.side(side, closed, depth, (long) =>
        plankWall(site, long, height, colours, side, side === 'front' ? 0 : undefined),
      );
    site.side('front', closed, depth, () => carvedDoor(site, 0, colours, '#8a6a50', 0.95));
  });
  openBay(site, split, width / 2, height, {
    wall: BOULDERS,
    stone: BOULDERS,
    wood: colours.post,
    chimneyTop: height + 4.6,
  });
  m.at(0, height, 0, 0, () => longRoof(site, width, depth, colours, { hatch: false }));
}

/** A stave church: roof upon roof of tarred shingles, with beasts at every gable. */
function shrine(site: Site): void {
  const { mason: m, width, depth } = site;
  const tar = '#b08a68';
  const colours: Colours = {
    wall: { skin: 'planks', tint: tar, upright: true, low: 0.75 },
    post: { skin: 'timber', tint: '#9c7a5c' },
    carved: { skin: 'carving', tint: '#e8c89a' },
    turf: false,
    window: {
      width: 0.5,
      height: 0.9,
      head: 'round',
      glass: 'stained',
      frame: { skin: 'timber', tint: '#b08a5c' },
      thick: 0.12,
    },
  };
  const shingles: Coat = { skin: 'shingle', tint: '#a89484' };
  site.footing(BOULDERS, { height: 0.5, out: 0.14 });
  const body = depth - 1.6;
  const back = -depth / 2 + body / 2;
  m.at(0, 0, back, 0, () => {
    for (const side of SIDES)
      site.side(side, width, body, (long) =>
        plankWall(site, long, 2.5, colours, side, side === 'front' ? 0 : undefined),
      );
    m.at(0, 2.5, 0, 0, () =>
      layRoof(m, {
        kind: 'hip',
        width,
        depth: body,
        top: [width - 2.6, body - 2.6],
        rise: 1.55,
        over: 0.5,
        curve: 0.15,
        thick: 0.14,
        rows: 4,
        step: 0.06,
        coat: shingles,
        edge: colours.post,
        ridge: { coat: colours.post, size: 0.13 },
      }),
    );
    const [w2, d2] = [width - 2.6, body - 2.6];
    m.at(0, 4, 0, 0, () => {
      for (const side of SIDES) {
        site.side(side, w2, d2, (long) => {
          m.quad(
            [-long / 2, 0, 0],
            [long / 2, 0, 0],
            [long / 2, 2, 0],
            [-long / 2, 2, 0],
            colours.wall,
          );
          m.box(0, 1.72, 0.04, long + 0.1, 0.28, 0.14, colours.carved, 'rail');
          const n = Math.round(long / 1.4);
          for (let i = 0; i < n; i++)
            putWindow(site, ((i + 0.5) / n - 0.5) * long, 0.6, colours.window, 0.8);
        });
      }
      m.at(0, 2, 0, Math.PI / 2, () => {
        layRoof(m, {
          kind: 'gable',
          width: d2,
          depth: w2,
          rise: w2 * 0.82,
          over: 0.5,
          ends: 0.7,
          sag: 0.3,
          curve: 0.12,
          thick: 0.14,
          rows: 6,
          step: 0.06,
          coat: shingles,
          edge: colours.post,
          barge: colours.carved,
          gable: colours.wall,
          ridge: { coat: { skin: 'carving', tint: '#d8b890' }, size: 0.16 },
        });
        for (const turn of [Math.PI / 2, -Math.PI / 2])
          m.at(0, 0, 0, turn, () =>
            crossedBeasts(site, w2, w2 * 0.82, d2 / 2 + 0.76, 0.14, colours),
          );
      });
      // The turret over the ridge.
      const y = 2 + w2 * 0.82 - 0.7;
      m.box(0, y, 0, 1.5, 2, 1.5, colours.wall, 'sides');
      for (const side of SIDES)
        site.side(side, 1.5, 1.5, () =>
          m.at(0, y, 0, 0, () =>
            putWindow(
              site,
              0,
              0.95,
              { ...colours.window, glass: 'lattice', width: 0.6, height: 0.8 },
              0.02,
            ),
          ),
        );
      m.at(0, y + 1.95, 0, 0, () => {
        layRoof(m, {
          kind: 'hip',
          width: 1.5,
          depth: 1.5,
          top: [0, 0],
          rise: 2.7,
          over: 0.32,
          curve: 0.4,
          thick: 0.1,
          rows: 6,
          step: 0.05,
          coat: shingles,
          edge: colours.post,
        });
        gildedSun(m, 0, 2.6, 0, 0.8);
      });
    });
  });
  // The porch.
  const deep = 1.7;
  m.at(0, 0, depth / 2 - deep / 2, 0, () => {
    m.box(0, 0, 0, 3.1, 2.7, deep, colours.wall, 'sides');
    m.at(0, 2.7, 0, Math.PI / 2, () => {
      layRoof(m, {
        kind: 'gable',
        width: deep,
        depth: 3.1,
        rise: 2.3,
        over: 0.4,
        ends: 0.55,
        curve: 0.12,
        thick: 0.13,
        rows: 4,
        step: 0.06,
        coat: shingles,
        edge: colours.post,
        barge: colours.carved,
        gable: colours.wall,
        ridge: { coat: colours.carved, size: 0.13 },
      });
      m.at(0, 0, 0, Math.PI / 2 - Math.PI, () =>
        crossedBeasts(site, 3.1, 2.3, deep / 2 + 0.61, 0.13, colours),
      );
    });
    site.side('front', 3.1, deep, () => {
      carvedDoor(site, 0, colours, '#a8684a', 1.12);
      wallLantern(site, -1.38, 2.35, 0.26);
      wallLantern(site, 1.38, 2.35, 0.26);
    });
  });
  for (const way of [-1, 1]) {
    // Rune stones stand in the corners before the church.
    const x = way * (width / 2 - 0.85);
    m.box(x, -0.4, depth / 2 - 0.8, 1.7, 0.5, 1.6, BOULDERS, 'noBottom');
    m.at(x, 0, depth / 2 - 0.75, way * 0.2, () => {
      m.box(0, 0, 0, 0.85, 1.35, 0.24, { skin: 'boulders', tint: '#f0ece0' });
      m.box(0, 1.35, 0, 0.6, 0.25, 0.22, { skin: 'boulders', tint: '#f0ece0' });
      m.box(0, 0.25, 0.125, 0.5, 0.8, 0.02, { skin: 'carving', tint: '#d06a50', upright: true });
    });
  }
  site.steps(0, depth / 2, 2, FLAGS);
}

/** The jarl's hall: one huge roof like an upturned ship, shields along the walls. */
function hall(site: Site): void {
  const { mason: m, width, depth } = site;
  const colours: Colours = {
    ...coloursOf(site),
    turf: false,
    wall: { skin: 'planks', tint: '#e0bc92', upright: true, low: 0.75 },
  };
  const height = 3.5;
  site.footing(BOULDERS, { height: 0.7, out: 0.16 });
  for (const side of SIDES)
    site.side(side, width, depth, (long) =>
      plankWall(site, long, height, colours, side, side === 'front' ? 0 : undefined),
    );
  // Leaning posts prop the walls, as in the oldest halls.
  for (const side of ['front', 'back'] as const) {
    site.side(side, width, depth, (long) => {
      for (let i = 0; i <= 6; i++) {
        const x = -long / 2 + 0.3 + (i / 6) * (long - 0.6);
        if (side === 'front' && Math.abs(x) < 2.6) continue;
        m.beam([x, -0.3, 0.75], [x, height - 0.25, 0.12], 0.2, colours.post);
      }
    });
  }
  m.at(0, height, 0, 0, () => {
    longRoof(site, width, depth, colours, { ends: 1.1 });
    for (const x of [-width * 0.3, width * 0.3]) {
      const y = (depth / 2) * pitchOf(depth) - 0.2;
      m.box(x, y - 0.3, 0, 1, 0.7, 0.8, colours.wall, 'sides');
      m.at(x, y + 0.4, 0, 0, () =>
        layRoof(m, {
          kind: 'gable',
          width: 1,
          depth: 0.8,
          rise: 0.5,
          over: 0.28,
          thick: 0.08,
          rows: 1,
          coat: { skin: 'shingle', tint: '#c0aa94' },
          edge: colours.post,
          gable: colours.wall,
        }),
      );
      site.smoke(x, y + 1, 0);
    }
  });
  m.at(0, 0, depth / 2, 0, () => {
    const [pw, pd] = [4.8, 1.3];
    m.box(0, -0.4, pd / 2, pw, 0.45, pd, FLAGS);
    for (const way of [-1, 1]) {
      m.box(way * (pw / 2 - 0.2), 0, pd - 0.2, 0.36, 3.5, 0.36, {
        ...colours.carved,
        upright: true,
      });
      m.at(
        way * (pw / 2 + 0.75),
        site.ground(way * (pw / 2 + 0.75), depth / 2 + 0.8),
        0.8,
        0,
        () => {
          // Fire bowls.
          m.lathe(
            [
              [0.1, 0],
              [0.07, 0.75],
              [0.36, 1.05],
              [0.3, 1.05],
              [0.001, 0.95],
            ],
            8,
            { skin: 'iron' },
          );
          m.lathe(
            [
              [0.27, 1],
              [0.2, 1.2],
              [0.001, 1.5],
            ],
            6,
            { skin: 'fire', lit: 1, tint: '#ffd9a0' },
            { sharp: true },
          );
          site.lamp(0, 1.4, 0);
        },
      );
    }
    m.box(0, 3.35, pd - 0.2, pw + 0.3, 0.34, 0.3, colours.carved);
    m.at(0, 3.6, -0.6, Math.PI / 2, () => {
      longRoof(site, pd + 1.8, pw, colours, { ends: 0.4, hatch: false });
    });
    carvedDoor(site, 0, colours, '#a8432e', 1.35);
    shields(site, -width / 2 + 0.3, -2.7, height * 0.76);
    shields(site, 2.7, width / 2 - 0.3, height * 0.76);
    for (const way of [-1, 1])
      banner(m, way * 1.95, 3.2, 0.7, 1.7, BANNER.picture, BANNER.tint, 0.25);
  });
  site.steps(0, depth / 2 + 1.3, 3.2, FLAGS);
}

const BUILDERS: Readonly<Partial<Record<BuildingUse, (site: Site) => void>>> = {
  smith: smithy,
  shrine,
  hall,
};

/** How the Skerrins build. */
export const skerrin: Style = {
  build: (site) => (BUILDERS[site.use] ?? dwelling)(site),
  wall: {
    stone: { skin: 'boulders', tint: '#dcd8cc', low: 0.7 },
    trim: { skin: 'timber', tint: '#a8845f' },
    crest: 'stakes',
    batter: 0.2,
    towerTop: (site, y, size) => {
      const { mason: m } = site;
      const post: Coat = { skin: 'timber', tint: '#a07c5c' };
      const w = size - 0.5;
      m.at(0, y, 0, 0, () => {
        for (const x of [-1, 1])
          for (const z of [-1, 1]) m.box((x * w) / 2, 0, (z * w) / 2, 0.24, 2.6, 0.24, post);
        m.at(0, 2.6, 0, 0, () => {
          layRoof(m, {
            kind: 'hip',
            width: w,
            depth: w,
            top: [0, 0],
            rise: 3,
            over: 0.6,
            curve: 0.25,
            thick: 0.16,
            rows: 6,
            step: 0.07,
            coat: { skin: 'shingle', tint: '#c0aa98' },
            edge: post,
          });
          flag(m, 0, 2.9, 0, 1.9, BANNER.picture, BANNER.tint);
        });
      });
    },
  },
  banner: BANNER,
  cloths: CLOTHS,
  crops: ['barley', 'cabbage', 'barley', 'beans'],
  wood: { skin: 'timber', tint: '#a88864' },
  stone: BOULDERS,
  roof: { skin: 'shingle', tint: '#d0bca8' },
  lamp: 'post',
};
