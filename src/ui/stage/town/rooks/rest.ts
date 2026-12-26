/**
 * How the seven are laid to rest, by what was chosen: graves, a cairn, or
 * their red cloaks with a stone on each corner. The first lies at the left of
 * the row as one stands before it.
 *
 * The row runs along x in the middle of the current frame, with the heads
 * towards -z.
 *
 * Depends on: craft.ts, camp.ts (types), and the building kit (mason, site).
 */
import { darker, type Coat, type P3 } from '../mason';
import type { Site } from '../site';
import type { Maker } from './camp';
import { CORD, foot, POLE } from './craft';

/** How many there are, and how far apart they lie, in metres. */
const SEVEN = 7;
const APART = 1.05;
const CRIMSON = '#8f2a28';
const place = (i: number): number => (i - (SEVEN - 1) / 2) * APART;

/** One stone, not quite square. */
function stone(site: Site, x: number, y: number, z: number, size: number): void {
  const m = site.mason;
  const coat: Coat = {
    skin: 'boulders',
    tint: site.pick(['#a8a398', '#969287', '#b5afa2']),
    low: 0.75,
  };
  m.at(x, y, z, site.between(0, 3), () =>
    m.lathe(
      [
        [size * 0.8, 0],
        [size, size * 0.42],
        [size * 0.62, size * 0.85],
        [0.001, size * 0.95],
      ],
      6,
      coat,
      { squash: 0.76, sharp: true },
    ),
  );
}

/** Seven graves with the earth still dark, each with a marker of two sticks and a cord. */
const graves: Maker = (site) => {
  const m = site.mason;
  for (let i = 0; i < SEVEN; i++) {
    const x = place(i);
    m.at(x, foot(site, x, 0, 0.08), site.between(-0.06, 0.06), site.between(-0.05, 0.05), () => {
      m.placed(0, 0, 0, [1, 0, 0], [0, 1, 0], () =>
        m.lathe(
          [
            [0.4, 0],
            [0.34, 0.2],
            [0.16, 0.31],
            [0.001, 0.33],
          ],
          12,
          { skin: 'soil', tint: darker('#8a6f54', site.between(0.9, 1.06)), low: 0.8 },
          { squash: 2.35, boxy: 2.6 },
        ),
      );
      const z = -1.05;
      m.beam([0, 0, z], [site.between(-0.04, 0.04), 0.85, z], 0.06, POLE);
      m.beam([-0.24, 0.6, z + 0.03], [0.24, 0.63, z + 0.03], 0.05, POLE);
      m.box(0, 0.56, z + 0.02, 0.1, 0.1, 0.1, CORD);
    });
    // The youngest has a spear laid on his, and the tallest his shield.
    if (i === 2) {
      m.beam([x - 0.2, 0.3, 1], [x + 0.12, 0.34, -0.9], 0.04, { skin: 'timber', tint: '#8a6a4c' });
    }
  }
};

/** One cairn for all of them, as high as a man's waist, of stones carried from the wood. */
const cairn: Maker = (site) => {
  const rings = [
    [1.75, 15, 0],
    [1.4, 12, 0.2],
    [1.05, 9, 0.42],
    [0.68, 6, 0.64],
    [0.3, 3, 0.84],
  ] as const;
  for (const [reach, count, y] of rings) {
    for (let i = 0; i < count; i++) {
      const turn = ((i + y * 2.1) / count) * Math.PI * 2;
      const [x, z] = [Math.sin(turn) * reach, Math.cos(turn) * reach * 0.8];
      stone(site, x, y === 0 ? foot(site, x, z, 0.08) : y, z, site.between(0.3, 0.42));
    }
  }
  site.mason.lathe(
    [
      [1.6, 0],
      [1.1, 0.5],
      [0.4, 0.95],
      [0.001, 1],
    ],
    9,
    { skin: 'boulders', tint: '#8a857b' },
    { squash: 0.8 },
  );
  // Seven small flat ones along its front.
  for (let i = 0; i < SEVEN; i++) {
    const x = place(i) * 0.42;
    site.mason.at(
      x,
      foot(site, x, 2, 0.02),
      1.95 - Math.abs(i - 3) * 0.08,
      site.between(-0.3, 0.3),
      () => site.mason.box(0, 0, 0, 0.27, 0.08, 0.22, { skin: 'plain', tint: '#b9b4a8' }),
    );
  }
};

/** Seven red cloaks spread over them, with a stone on every corner. */
const cloaks: Maker = (site) => {
  const m = site.mason;
  for (let i = 0; i < SEVEN; i++) {
    const x0 = place(i);
    const tint = darker(CRIMSON, site.between(0.92, 1.1));
    const across = [-0.46, -0.24, 0, 0.24, 0.46];
    const along = [-1.02, -0.72, -0.4, 0.1, 0.62, 0.95];
    // The cloth rises over who lies there: over the head, the chest, and the feet.
    const rise = [0.02, 0.24, 0.27, 0.2, 0.17, 0.02];
    const at = (a: number, b: number): P3 => {
      const [x, z] = [x0 + (across[a] ?? 0), along[b] ?? 0];
      const side = 1 - Math.abs(across[a] ?? 0) / 0.46;
      return [x, site.ground(x, z) + 0.03 + (rise[b] ?? 0) * Math.min(1, side * 1.7), z];
    };
    m.thin(() => {
      for (let b = 0; b < along.length - 1; b++) {
        for (let a = 0; a < across.length - 1; a++) {
          m.quad(at(a, b + 1), at(a + 1, b + 1), at(a + 1, b), at(a, b), { skin: 'cloth', tint });
        }
      }
    });
    for (const a of [0, 4]) {
      for (const b of [0, 5]) {
        const [x, y, z] = at(a, b);
        stone(site, x, y - 0.03, z, 0.12);
      }
    }
  }
};

/** The three ways the seven are laid to rest, by kind. */
export const REST = {
  'seven-graves': graves,
  'seven-cairn': cairn,
  'seven-cloaks': cloaks,
} satisfies Record<string, Maker>;
