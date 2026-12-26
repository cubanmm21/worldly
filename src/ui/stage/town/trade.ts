/**
 * Trade: what tells an inn from a healer's or a store, whatever the style of
 * the building: signs, lanterns, awnings over goods, herbs, and the smith's
 * open workshop.
 *
 * Depends on: mason.ts, parts.ts, clutter.ts, site.ts.
 */
import {
  anvil,
  barrel,
  bench,
  crate,
  forge,
  GOODS,
  herbBunch,
  pot,
  sack,
  toolRack,
  WOOD,
} from './clutter';
import type { SignPicture } from './emblems';
import type { Coat } from './mason';
import {
  awning,
  banner,
  flowerRow,
  hangingSign as putSign,
  wallLantern as putLantern,
} from './parts';
import type { Site } from './site';

/** What trade fittings need to know about the building they go on. */
export interface Shopfront {
  /** Where the front wall is, and where its door is along it. */
  readonly z: number;
  readonly doorX: number;
  /** Half the width of the front wall. */
  readonly half: number;
  /** How high signs and awnings hang. */
  readonly signY: number;
  readonly wood: Coat;
  readonly cloth: readonly [string, string];
  /** False where the building has its own lights by the door. */
  readonly lanterns?: boolean;
  /** Hangs signs and lanterns from poles of their own, where the wall is not flat. */
  readonly poles?: boolean;
}

/** Fits a building out for its use. Houses, halls, and shrines get nothing here. */
export function fitOut(site: Site, shop: Shopfront): void {
  const { mason: m } = site;
  const { doorX, half, signY, wood } = shop;
  // Signs go on the side of the door with more wall.
  const way = doorX > 0 ? -1 : 1;
  m.at(0, 0, shop.z, 0, () => {
    const lanternY = Math.min(2.5, signY);
    const ground = (x: number, z: number): number => site.ground(x, shop.z + z);
    const pole = (x: number, y: number): void => {
      if (shop.poles) m.box(x, ground(x, 0) - 0.3, 0, 0.13, y - ground(x, 0) + 0.5, 0.13, wood);
    };
    const hangingSign = (
      at: Site,
      x: number,
      y: number,
      picture: SignPicture,
      coat: Coat,
    ): void => {
      pole(x, y);
      putSign(at, x, y, picture, coat);
    };
    const wallLantern = (at: Site, x: number, y: number, size?: number): void => {
      pole(x, y);
      putLantern(at, x, y, size);
    };
    if (site.use === 'inn') {
      hangingSign(site, doorX + way * 1.5, signY + 0.35, 'mug', wood);
      if (shop.lanterns !== false) {
        wallLantern(site, doorX - 0.95, lanternY, 0.28);
        wallLantern(site, doorX + 0.95, lanternY, 0.28);
      }
      const x = way * (half - 1.5);
      bench(m, x, ground(x, 0.35), 0.35, 1.7, wood);
      barrel(m, -way * (half - 0.45), ground(-way * (half - 0.45), 0.45) - 0.03, 0.45);
      barrel(m, -way * (half - 1.15), ground(-way * (half - 1.15), 0.42) - 0.03, 0.42, 0.85);
    } else if (site.use === 'healer') {
      hangingSign(site, doorX + way * 1.2, signY + 0.35, 'herb', wood);
      if (shop.lanterns !== false) wallLantern(site, doorX - way * 0.9, lanternY);
      const [x0, x1] = way > 0 ? [doorX + 1, half - 0.3] : [-half + 0.3, doorX - 1];
      m.beam([x0, 2.35, 0.25], [x1, 2.35, 0.25], 0.06, wood);
      for (const x of [x0, x1]) m.beam([x, 2.35, 0], [x, 2.35, 0.3], 0.06, wood);
      for (let x = x0 + 0.25; x < x1; x += 0.36) {
        herbBunch(m, x, 2.33, 0.25, site.pick(['#8aa04a', '#a88ab8', '#c8b060', '#6f8f4c']));
      }
      // A raised bed of herbs under the window.
      const middle = (x0 + x1) / 2;
      const y = ground(middle, 0.4);
      m.box(middle, y - 0.3, 0.38, x1 - x0, 0.72, 0.62, { skin: 'planks', tint: '#c0a078' });
      m.box(middle, y + 0.4, 0.38, x1 - x0 - 0.1, 0.04, 0.52, { skin: 'soil' });
      flowerRow(site, x0 + 0.1, x1 - 0.1, y + 0.46, 0.25, ['#a78ac8', '#e8e0d0']);
      flowerRow(site, x0 + 0.1, x1 - 0.1, y + 0.44, 0.48, ['#e0b84a', '#c86a6a', '#8fa0d8']);
      pot(m, -way * (half - 0.35), ground(-way * (half - 0.35), 0.4), 0.4, 1, '#7c9c48');
    } else if (site.use === 'chapter') {
      // The Company's colours on both sides of the door, and a bench for whoever waits.
      for (const x of [doorX - 1.35, doorX + 1.35]) {
        pole(x, signY + 0.4);
        banner(m, x, signY + 0.35, 0.72, 1.45, 'company', '#3d5a4a', 0.2);
      }
      if (shop.lanterns !== false) wallLantern(site, doorX + way * 2.05, lanternY, 0.28);
      const x = way * (half - 1.2);
      bench(m, x, ground(x, 0.35), 0.35, 1.7, wood);
      crate(m, -way * (half - 0.4), ground(-way * (half - 0.4), 0.45) - 0.03, 0.45, 0.6);
    } else if (site.use === 'store') {
      hangingSign(site, doorX - way * 1.05, signY + 0.35, 'goods', wood);
      if (shop.lanterns !== false) wallLantern(site, doorX + way * 0.85, lanternY);
      const [x0, x1] = way > 0 ? [doorX + 1.05, half - 0.1] : [-half + 0.1, doorX - 1.05];
      const middle = (x0 + x1) / 2;
      awning(site, middle, Math.min(signY, 2.75), x1 - x0, 1.35, shop.cloth, { wood, drop: 0.55 });
      for (let x = x0 + 0.45; x < x1 - 0.3; x += 0.78) {
        const y = ground(x, 0.45);
        crate(m, x, y - 0.05, 0.42, 0.62);
        m.placed(x, y + 0.45, 0.45, [1, 0, 0], [0, 0.94, 0.34], () =>
          crate(m, 0, 0, 0, 0.6, site.pick(GOODS)),
        );
      }
      sack(m, -way * (half - 0.4), ground(-way * (half - 0.4), 0.4), 0.4);
      sack(m, -way * (half - 0.95), ground(-way * (half - 0.95), 0.36), 0.36, 0.85);
    }
  });
}

/**
 * The open side of a smithy, from x0 to x1: a back wall with tools, posts at
 * the front, and the forge glowing within. The style draws the roof over it.
 */
export function openBay(
  site: Site,
  x0: number,
  x1: number,
  height: number,
  { wall, stone, wood, chimneyTop }: { wall: Coat; stone: Coat; wood: Coat; chimneyTop: number },
): void {
  const { mason: m, depth } = site;
  const [middle, wide] = [(x0 + x1) / 2, x1 - x0];
  const back = -depth / 2;
  m.box(middle, 0, back + 0.1, wide, height, 0.2, wall);
  // A low wall closes the outer side; above it the smoke gets out.
  m.box(x1 - 0.1, 0, -0.3, 0.2, 1.1, depth - 0.6, wall);
  m.box(middle, -0.02, 0, wide, 0.06, depth, { skin: 'soil', tint: '#c0b0a0' }, 'noBottom');
  const posts = [x0 + 0.12, x1 - 0.12];
  for (const x of posts) {
    m.box(x, -0.2, depth / 2 - 0.14, 0.24, height + 0.2, 0.24, wood);
    const way = x === x0 + 0.12 ? 1 : -1;
    m.beam(
      [x, height - 0.8, depth / 2 - 0.14],
      [x + way * 0.7, height - 0.1, depth / 2 - 0.14],
      0.13,
      wood,
    );
  }
  m.box(x1 - 0.12, 1, 0, 0.2, height - 1, 0.2, wood);
  m.box(middle, height - 0.24, depth / 2 - 0.14, wide, 0.24, 0.26, wood);
  m.box(x1 - 0.12, height - 0.24, 0, 0.24, 0.24, depth, wood);
  // The hearth stands well forward, so its glow shows under the eaves.
  forge(site, middle + wide * 0.16, 0, depth * 0.08, stone, chimneyTop);
  anvil(m, middle - wide * 0.2, 0, depth * 0.34);
  barrel(m, x1 - 0.65, 0, depth * 0.36, 0.8, true);
  m.at(0, 0, back + 0.2, 0, () => {
    toolRack(site, x0 + 0.25, middle - 0.7, 2);
  });
  crate(m, x0 + 0.5, 0, 0.4, 0.6, '#3c3836');
  m.at(0, 0, depth / 2, 0, () => putSign(site, x0 + 0.12, height - 0.05, 'anvil', wood));
  bench(m, x0 + 1.2, 0, back + 0.6, 1.4, WOOD);
}
