/**
 * Clutter: small things that make a place look lived in. Barrels, crates,
 * sacks, pots, baskets, firewood, benches, and the smith's tools. They stand
 * at x, y, z in the current frame.
 *
 * Depends on: mason.ts, parts.ts, site.ts.
 */
import { darker, type Coat, type Mason } from './mason';
import { bush, IRON } from './parts';
import type { Site } from './site';

/** Plain worked wood. */
export const WOOD: Coat = { skin: 'timber', tint: '#c8ab88' };
const PLANKS: Coat = { skin: 'planks', tint: '#d6b890' };

/** Colours of things to eat and sell. */
export const GOODS = ['#c8452f', '#e0902f', '#d9c04a', '#7f9c3c', '#8a4a78', '#d8a86a', '#a8c060'];

/** A barrel standing up. `open` shows water inside. */
export function barrel(m: Mason, x: number, y: number, z: number, size = 1, open = false): void {
  m.at(x, y, z, x * 7 + z, () => {
    const [r, h] = [0.33 * size, 0.92 * size];
    m.lathe(
      [
        [r * 0.84, 0],
        [r, h * 0.3],
        [r, h * 0.7],
        [r * 0.84, h],
        [r * 0.72, h],
        [r * 0.7, h * 0.9],
        [0.001, h * 0.9],
      ],
      9,
      (ring) =>
        ring < 3
          ? { skin: 'planks', tint: '#c09468', upright: true, low: ring === 0 ? 0.7 : 1 }
          : open && ring === 5
            ? { skin: 'water' }
            : WOOD,
    );
    for (const at of [0.16, 0.8]) {
      const hoop = r * (at < 0.5 ? 0.95 : 0.93) + 0.012;
      m.lathe(
        [
          [hoop, h * at],
          [hoop + 0.012, h * (at + 0.04)],
          [hoop, h * (at + 0.08)],
        ],
        9,
        IRON,
      );
    }
  });
}

/** A wooden crate, with goods heaped in it if a colour is given. */
export function crate(
  m: Mason,
  x: number,
  y: number,
  z: number,
  size: number,
  goods?: string,
): void {
  m.at(x, y, z, Math.sin(x * 13 + z * 7) * 0.3, () => {
    const h = size * 0.72;
    m.box(0, 0, 0, size, h, size, { ...PLANKS, upright: false }, goods ? 'sides' : 'noBottom');
    for (const [dx, dz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      m.box((dx * size) / 2, 0, (dz * size) / 2, 0.08, h + 0.03, 0.08, WOOD);
    }
    if (goods) heap(m, 0, h * 0.78, 0, size * 0.52, size * 0.3, goods);
  });
}

/** A heap of round goods. */
export function heap(
  m: Mason,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  tint: string,
): void {
  m.at(x, y, z, Math.PI / 4, () =>
    m.lathe(
      [
        [radius * 1.35, 0],
        [radius * 0.95, height * 0.65],
        [radius * 0.35, height],
        [0.001, height * 1.02],
      ],
      8,
      { skin: 'goods', tint },
      { boxy: 5 },
    ),
  );
}

/** A tied sack. */
export function sack(m: Mason, x: number, y: number, z: number, size = 1): void {
  m.at(x, y, z, x * 5, () =>
    m.lathe(
      [
        [0.24 * size, 0],
        [0.32 * size, 0.18 * size],
        [0.26 * size, 0.46 * size],
        [0.09 * size, 0.6 * size],
        [0.15 * size, 0.72 * size],
        [0.001, 0.68 * size],
      ],
      7,
      { skin: 'cloth', tint: '#c9b083', low: 0.8 },
      { squash: 0.8 },
    ),
  );
}

/** A clay pot, with a plant in it if a leaf colour is given. */
export function pot(
  m: Mason,
  x: number,
  y: number,
  z: number,
  size = 1,
  leaf?: string,
  clay = '#b5673f',
): void {
  m.at(x, y, z, x * 3, () => {
    m.lathe(
      [
        [0.17 * size, 0],
        [0.27 * size, 0.24 * size],
        [0.22 * size, 0.42 * size],
        [0.27 * size, 0.48 * size],
        [0.2 * size, 0.48 * size],
        [0.001, 0.4 * size],
      ],
      8,
      { skin: 'plain', tint: clay, low: 0.85 },
    );
    if (leaf) {
      bush(m, 0, 0.42 * size, 0, 0.3 * size, leaf, x * 9);
      bush(m, 0.08 * size, 0.72 * size, 0.03, 0.2 * size, darker(leaf, 1.1), z * 9);
    }
  });
}

/** A tall jar for oil or water. */
export function jar(m: Mason, x: number, y: number, z: number, size: number, tint: string): void {
  m.at(x, y, z, 0, () =>
    m.lathe(
      [
        [0.14 * size, 0],
        [0.3 * size, 0.38 * size],
        [0.24 * size, 0.7 * size],
        [0.11 * size, 0.86 * size],
        [0.16 * size, 0.98 * size],
        [0.05 * size, 0.96 * size],
      ],
      8,
      { skin: 'plain', tint, low: 0.8 },
    ),
  );
}

/** Split logs stacked `long` metres wide against whatever is behind them. */
export function firewood(
  site: Site,
  x: number,
  y: number,
  z: number,
  long: number,
  rows = 4,
): void {
  const { mason: m } = site;
  const r = 0.13;
  for (let row = 0; row < rows; row++) {
    const count = Math.floor(long / (r * 2)) - (row % 2);
    for (let i = 0; i < count; i++) {
      const px = x - (count * r * 2) / 2 + r + i * r * 2;
      const deep = site.between(0.62, 0.78);
      m.placed(px, y + r + row * r * 1.75, z - deep / 2, [1, 0, 0], [0, 0, 1], () => {
        const own = r * site.between(0.88, 1.05);
        m.lathe(
          [
            [own, 0],
            [own, deep],
          ],
          6,
          { skin: 'bark', tint: '#d8c8b0', upright: true },
        );
        m.at(0, deep, 0, 0, () => {
          m.placed(0, 0, 0, [1, 0, 0], [0, 0, -1], () =>
            m.quad([-own, -own, 0], [own, -own, 0], [own, own, 0], [-own, own, 0], {
              skin: 'logEnd',
              part: [2, 2, 60, 60],
              tint: darker('#ffffff', site.between(0.8, 1)),
            }),
          );
        });
      });
    }
  }
}

/** A plain bench. */
export function bench(m: Mason, x: number, y: number, z: number, long: number, coat = WOOD): void {
  m.box(x, y + 0.42, z, long, 0.08, 0.36, coat);
  for (const way of [-1, 1]) m.box(x + way * (long / 2 - 0.2), y - 0.3, z, 0.1, 0.72, 0.3, coat);
}

/** A bunch of drying herbs hanging from y. */
export function herbBunch(m: Mason, x: number, y: number, z: number, tint: string): void {
  m.at(x, y, z, x * 11, () =>
    m.lathe(
      [
        [0.001, -0.42],
        [0.13, -0.34],
        [0.09, -0.14],
        [0.02, 0],
      ],
      5,
      { skin: 'leaves', tint },
      { sharp: true },
    ),
  );
}

/** An anvil on its block. */
export function anvil(m: Mason, x: number, y: number, z: number): void {
  m.at(x, y, z, 0.5, () => {
    m.lathe(
      [
        [0.3, 0],
        [0.27, 0.5],
        [0.001, 0.5],
      ],
      8,
      { skin: 'bark', tint: '#e0d0b8', upright: true },
    );
    const steel: Coat = { skin: 'iron', tint: '#c4c8d0' };
    m.box(0, 0.5, 0, 0.36, 0.08, 0.26, steel);
    m.box(0, 0.58, 0, 0.2, 0.14, 0.17, steel);
    m.box(0, 0.72, 0, 0.62, 0.16, 0.26, steel);
    m.beam([0.3, 0.8, 0], [0.58, 0.82, 0], 0.1, steel);
  });
}

/** A smith's hearth: a stone block of coals under a hood, facing +z. Marks its light. */
export function forge(site: Site, x: number, y: number, z: number, stone: Coat, top: number): void {
  const { mason: m } = site;
  m.box(x, y, z, 1.7, 0.85, 1.1, stone);
  m.box(x, y + 0.85, z + 0.05, 1.3, 0.1, 0.8, { skin: 'fire', lit: 1 }, 'noBottom');
  heap(m, x, y + 0.9, z + 0.05, 0.3, 0.2, '#3a3230');
  m.at(x + 0.05, y + 0.95, z + 0.1, 0.6, () =>
    m.lathe(
      [
        [0.42, 0],
        [0.22, 0.18],
        [0.001, 0.34],
      ],
      5,
      { skin: 'fire', lit: 1, tint: '#ffd9a0' },
      { sharp: true },
    ),
  );
  for (const way of [-1, 1]) m.box(x + way * 0.76, y + 0.85, z - 0.35, 0.18, 0.95, 0.3, stone);
  m.at(x, y + 1.8, z - 0.1, Math.PI / 4, () =>
    m.lathe(
      [
        [1.22, 0],
        [1.22, 0.16],
        [0.5, 0.95],
      ],
      4,
      stone,
      { sharp: true, squash: 1 },
    ),
  );
  m.box(x, y + 2.7, z - 0.1, 0.68, top - y - 2.7, 0.68, { ...stone, upright: false }, 'noBottom');
  m.box(x, top - 0.1, z - 0.1, 0.86, 0.16, 0.86, stone);
  site.lamp(x, y + 1.2, z + 0.7);
  site.smoke(x, top + 0.2, z - 0.1);
}

/** Tools and blades hung on the current wall between x0 and x1. */
export function toolRack(site: Site, x0: number, x1: number, y: number): void {
  const { mason: m } = site;
  m.box((x0 + x1) / 2, y, 0.06, x1 - x0, 0.09, 0.08, WOOD);
  for (let x = x0 + 0.2; x < x1; x += 0.32) {
    const long = site.between(0.4, 0.75);
    m.box(x, y - long, 0.09, 0.05, long, 0.04, { skin: 'iron', tint: '#d0d4da' });
    m.box(x, y - long - 0.05, 0.09, site.between(0.08, 0.24), 0.1, 0.06, IRON);
  }
}
