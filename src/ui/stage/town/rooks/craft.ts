/**
 * What the Rooks make everything from: crooked poles with the bark on, lashed
 * with cord; hides and stolen canvas, patched; feathers, bones, and ash. Every
 * other file in this folder builds with these.
 *
 * Shapes stand in the current frame, with the ground at y = 0 as `site.ground`
 * tells it.
 *
 * Depends on: the building kit (mason, site).
 */
import { hash } from '../../random';
import { darker, type Coat, type Mason, type P3 } from '../mason';
import type { Site } from '../site';

/** A pole as it was cut, with its bark. */
export const POLE: Coat = { skin: 'bark', tint: '#a08a70' };
/** Cord, bast, and stolen rope. */
export const CORD: Coat = { skin: 'cloth', tint: '#a8926a' };
/** Rough boards, split and not sawn. */
export const BOARD: Coat = { skin: 'planks', tint: '#8f7657' };
export const BONE: Coat = { skin: 'plain', tint: '#d9cfb4', low: 0.8 };
export const FEATHER: Coat = { skin: 'plain', tint: '#23222b' };
/** Hides of goat, deer, and worse. */
export const HIDES = ['#8a6a4a', '#6f5540', '#9c7f5c', '#5c4a3b', '#a48d70'] as const;
/** Canvas off carts and tents, gone grey in the smoke. */
export const CANVAS = ['#b9ab8b', '#a69a7e', '#c2b594'] as const;
/** Clothes and cloth of other people. */
export const RAGS = ['#7c3f35', '#4f6070', '#8c8468', '#5f6b47', '#94713f'] as const;

/** The height of the ground at a spot, a little under the surface, so that nothing floats. */
export const foot = (site: Site, x: number, z: number, deep = 0.06): number =>
  site.ground(x, z) - deep;

/** A pole from one spot to another, slightly bent in its middle. */
export function pole(site: Site, from: P3, to: P3, thick = 0.09, coat: Coat = POLE): void {
  const bend = thick * 0.8;
  const mid: P3 = [
    (from[0] + to[0]) / 2 + site.between(-bend, bend),
    (from[1] + to[1]) / 2 + site.between(-bend, bend),
    (from[2] + to[2]) / 2 + site.between(-bend, bend),
  ];
  site.mason.beam(from, mid, thick, coat);
  site.mason.beam(mid, to, thick * 0.86, coat);
}

/** Turns of cord where two poles cross. */
export function lashing(m: Mason, [x, y, z]: P3, size = 0.15): void {
  m.at(x, y - size / 2, z, 0.5, () => m.box(0, 0, 0, size, size, size, CORD));
}

/**
 * A sheet of hides or canvas over poles, from two lower corners to two upper
 * ones. It hangs between them by `sag` metres, is sewn from pieces of several
 * colours, and is torn along its lower edge.
 */
export function sheet(
  site: Site,
  corners: readonly [P3, P3, P3, P3],
  tints: readonly string[],
  {
    sag = 0.12,
    across = 4,
    up = 3,
    skin = 'felt',
    ragged = 0.16,
  }: { sag?: number; across?: number; up?: number; skin?: Coat['skin']; ragged?: number } = {},
): void {
  const [a, b, c, d] = corners;
  const m = site.mason;
  const salt = Math.floor(site.rand() * 1000);
  const at = (i: number, j: number): P3 => {
    const [u, v] = [i / across, j / up];
    const hang = sag * 16 * u * (1 - u) * v * (1 - v);
    const torn = j === 0 && i % 2 === 1 ? ragged : 0;
    const mixed = (k: 0 | 1 | 2): number =>
      (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
    return [mixed(0), mixed(1) - hang + torn, mixed(2)];
  };
  m.thin(() => {
    for (let j = 0; j < up; j++) {
      for (let i = 0; i < across; i++) {
        // Pieces are sewn together two by two, so that seams do not follow a grid.
        const piece = hash(i >> (j & 1), j, salt);
        const tint = tints[Math.floor(piece * tints.length)] ?? '#8a6a4a';
        const shade = 0.9 + hash(i, j, salt + 1) * 0.16;
        m.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), {
          skin,
          tint: darker(tint, shade),
          low: j === 0 ? 0.72 : 1,
        });
      }
    }
  });
}

/** A crow's feather, hanging or stuck, from its quill to its tip. */
export function feather(m: Mason, [x, y, z]: P3, long: number, lean: number, turn: number): void {
  m.at(x, y, z, turn, () =>
    m.thin(() =>
      m.polygon(
        [
          [0, 0, 0],
          [long * 0.13 + lean * 0.4, long * 0.35, 0.01],
          [long * 0.09 + lean, long, 0],
          [lean - long * 0.08, long * 0.86, 0],
          [lean * 0.4 - long * 0.12, long * 0.3, 0.01],
        ],
        { ...FEATHER, sway: 0.03 },
      ),
    ),
  );
}

/** A long bone lying on the ground. */
export function bone(site: Site, x: number, z: number, long: number, turn: number): void {
  const m = site.mason;
  const [dx, dz] = [(Math.sin(turn) * long) / 2, (Math.cos(turn) * long) / 2];
  const y = (px: number, pz: number): number => site.ground(px, pz) + 0.03;
  m.beam([x - dx, y(x - dx, z - dz), z - dz], [x + dx, y(x + dx, z + dz), z + dz], 0.045, BONE);
  for (const s of [-1, 1]) {
    m.box(x + dx * s, y(x + dx * s, z + dz * s) - 0.04, z + dz * s, 0.085, 0.08, 0.085, BONE);
  }
}

/** The skull of a goat or a crow, by its size, looking along +z. */
export function skull(m: Mason, x: number, y: number, z: number, size: number, turn = 0): void {
  m.at(x, y, z, turn, () => {
    m.box(0, 0, 0, 0.2 * size, 0.17 * size, 0.2 * size, BONE);
    m.box(0, -0.01 * size, 0.17 * size, 0.12 * size, 0.1 * size, 0.2 * size, BONE);
    for (const s of [-1, 1]) {
      m.box(s * 0.06 * size, 0.08 * size, 0.1 * size, 0.05 * size, 0.05 * size, 0.012, {
        skin: 'plain',
        tint: '#2a231d',
      });
      const from: P3 = [s * 0.07 * size, 0.15 * size, -0.05 * size];
      const to: P3 = [s * 0.2 * size, 0.3 * size, -0.2 * size];
      m.beam(from, to, 0.04 * size, { skin: 'plain', tint: '#7b6a52' });
    }
  });
}

/** The bare ground of the camp, which every patch ends in. */
const TRODDEN = '#83705a';

/**
 * A patch lying on the ground: ash, soot, trampled filth. It follows the
 * ground, runs out into the colour of the earth around it, and leaves flecks
 * beyond its edge.
 */
export function patch(site: Site, radius: number, tints: readonly [string, string]): void {
  const m = site.mason;
  const salt = Math.floor(site.rand() * 1000);
  const sides = 20;
  const rings = [0.001, 0.34, 0.6, 0.82, 1];
  const last = rings.length - 1;
  const at = (ring: number, i: number): P3 => {
    const n = i % sides;
    const turn = (n / sides) * Math.PI * 2;
    // Two slow waves and a little unrest, so that no two are alike and none is a star.
    const wave = 0.16 * Math.sin(turn * 2 + salt) + 0.09 * Math.sin(turn * 3 + salt * 2);
    const reach = radius * (rings[ring] ?? 1) * (1 + wave + (hash(n, ring, salt) - 0.5) * 0.14);
    const [x, z] = [Math.sin(turn) * reach, Math.cos(turn) * reach];
    return [x, site.ground(x, z) + (ring === last ? -0.02 : 0.03), z];
  };
  for (let ring = 0; ring < last; ring++) {
    for (let i = 0; i < sides; i++) {
      const roll = hash(i, ring, salt + 5);
      const tint =
        [tints[0], tints[0], roll > 0.5 ? tints[0] : tints[1], roll > 0.5 ? tints[1] : TRODDEN][
          ring
        ] ?? TRODDEN;
      const uneven = ring < 2 ? 0.03 : 0.1;
      m.quad(at(ring + 1, i), at(ring + 1, i + 1), at(ring, i + 1), at(ring, i), {
        skin: 'plain',
        tint: darker(tint, 0.97 - uneven / 2 + hash(i, ring, salt + 3) * uneven),
      });
    }
  }
  for (let i = 0; i < 26; i++) {
    const turn = hash(i, salt, 1) * Math.PI * 2;
    const out = radius * (0.72 + hash(i, salt, 2) * 0.55);
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    const size = 0.05 + hash(i, salt, 3) * 0.1;
    m.at(x, site.ground(x, z) - 0.03, z, turn, () =>
      m.box(
        0,
        0,
        0,
        size,
        0.065,
        size,
        { skin: 'plain', tint: tints[i % 2] ?? tints[0] },
        'noBottom',
      ),
    );
  }
}

/** Flames of leaning cones, which burn day and night. */
export function flames(site: Site, y: number, size: number, count = 5): void {
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4;
    const out = i === 0 ? 0 : 0.2 * size;
    const tall = (i === 0 ? 1 : 0.8 - i * 0.07) * size;
    site.mason.at(Math.sin(turn) * out, y, Math.cos(turn) * out, turn, () =>
      site.mason.lathe(
        [
          [0.17 * size, 0],
          [0.14 * size, 0.24 * tall],
          [0.001, 0.8 * tall],
        ],
        5,
        { skin: 'fire', lit: 1, tint: '#ffd9a0' },
        { sharp: true },
      ),
    );
  }
}

/** A heap of furs, blankets, and straw that somebody sleeps in. */
export function nest(site: Site, x: number, z: number, size = 1): void {
  const m = site.mason;
  const y = foot(site, x, z, 0.03);
  m.at(x, y, z, site.between(0, 6), () => {
    m.lathe(
      [
        [0.72 * size, 0],
        [0.66 * size, 0.13],
        [0.36 * size, 0.2],
        [0.001, 0.22],
      ],
      9,
      { skin: 'thatch', tint: '#f0dca4', low: 0.8 },
      { squash: 0.74, sharp: true },
    );
    m.lathe(
      [
        [0.64 * size, 0.08],
        [0.56 * size, 0.2],
        [0.3 * size, 0.31],
        [0.001, 0.3],
      ],
      8,
      { skin: 'felt', tint: site.pick(HIDES), low: 0.8 },
      { squash: 0.64, boxy: 2.8 },
    );
    m.at(0.3 * size, 0.16, 0.1, 0.4, () =>
      m.box(0, 0, 0, 0.34 * size, 0.1, 0.42 * size, { skin: 'cloth', tint: site.pick(RAGS) }),
    );
  });
}
