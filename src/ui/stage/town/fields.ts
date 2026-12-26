/**
 * Fields: tilled ground in ridges that follow the land, planted in rows, with
 * a low fence along some sides, and burnt patches where something has been. Each crop is one entry in the table.
 *
 * Depends on: core/townPlan.ts (types), mason.ts, clutter.ts, style.ts.
 */
import type { Field } from '../../../core/townPlan';
import { sequence } from '../random';
import { darker, type Coat, type Mason } from './mason';
import { bush } from './parts';
import type { Crop, Style } from './style';

/** What planting needs: where the ground is, and dice. */
interface Bed {
  readonly m: Mason;
  readonly field: Field;
  readonly ground: (x: number, z: number) => number;
  readonly rand: () => number;
  /** Whether a spot is burnt, so that nothing stands there. */
  readonly burnt: (x: number, z: number) => boolean;
}

/** Metres between points where the ground's height is really asked for. */
const GRID = 2;

/** How a crop is laid out: metres between rows, and a row's planting. */
interface Planting {
  readonly rows: number;
  /** How high the soil is heaped along each row. */
  readonly ridge: number;
  readonly soil: Coat;
  readonly plantRow: (bed: Bed, z: number) => void;
}

const SOIL: Coat = { skin: 'soil', tint: '#f0e0cc' };

/** Upright blades in clumps along a row: grain and young rice. */
const blades =
  (tall: number, every: number, stem: string, head: string | undefined) =>
  ({ m, field, ground, rand, burnt }: Bed, z: number): void => {
    const half = field.width / 2 - 0.3;
    m.thin(() => {
      for (let x = -half; x < half; x += every) {
        const px = x + (rand() - 0.5) * every;
        const pz = z + (rand() - 0.5) * 0.3;
        if (burnt(px, pz)) continue;
        const y = ground(px, pz);
        const turn = rand() * Math.PI;
        for (let i = 0; i < 3; i++) {
          const a = turn + (i * Math.PI) / 3;
          const h = tall * (0.8 + rand() * 0.35);
          const [dx, dz] = [Math.cos(a) * 0.085, Math.sin(a) * 0.085];
          const [ox, oz] = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24];
          const [bx, bz] = [px + ox * 0.6, pz + oz * 0.6];
          const [tx, tz] = [px + ox * 1.7, pz + oz * 1.7];
          const split = head ? h * 0.6 : h;
          const low: Coat = { skin: 'thatch', tint: stem, low: 0.55 };
          m.quad(
            [bx - dx, y, bz - dz],
            [bx + dx, y, bz + dz],
            [tx, y + split, tz],
            [tx, y + split, tz],
            low,
          );
          if (head) {
            const wide = 1.5;
            m.quad(
              [tx - dx * wide, y + split, tz - dz * wide],
              [tx + dx * wide, y + split, tz + dz * wide],
              [tx + dx * 0.5 + ox * 0.3, y + h, tz + dz * 0.5],
              [tx - dx * 0.5 + ox * 0.3, y + h, tz - dz * 0.5],
              { skin: 'thatch', tint: head, sway: 0.1 },
            );
          }
        }
      }
    });
  };

/** Runs `plant` at even steps along a row. */
const along =
  (every: number, plant: (bed: Bed, x: number, y: number, z: number, i: number) => void) =>
  (bed: Bed, z: number): void => {
    const half = bed.field.width / 2 - 0.5;
    let i = 0;
    for (let x = -half; x < half; x += every, i++) {
      const px = x + (bed.rand() - 0.5) * every * 0.25;
      if (!bed.burnt(px, z)) plant(bed, px, bed.ground(px, z), z, i);
    }
  };

/** How each crop is planted. */
export const CROPS: Readonly<Record<Crop, Planting>> = {
  wheat: { rows: 0.9, ridge: 0.1, soil: SOIL, plantRow: blades(1, 0.48, '#d8c078', '#ffe28c') },
  barley: { rows: 0.9, ridge: 0.1, soil: SOIL, plantRow: blades(0.85, 0.48, '#9aa650', '#dcd07c') },
  rice: {
    rows: 0.7,
    ridge: 0,
    soil: { skin: 'water', tint: '#dfe8e0' },
    plantRow: blades(0.55, 0.5, '#9cc04e', undefined),
  },
  cabbage: {
    rows: 1,
    ridge: 0.16,
    soil: SOIL,
    plantRow: along(0.95, ({ m, rand }, x, y, z, i) => {
      if (rand() < 0.06) return;
      const size = 0.24 + rand() * 0.1;
      m.at(x, y, z, i, () => {
        m.lathe(
          [
            [size * 0.45, 0.02],
            [size * 1.4, size * 0.65],
          ],
          6,
          { skin: 'leaves', tint: '#6d8f50', low: 0.7 },
          { sharp: true },
        );
        m.lathe(
          [
            [size * 1.4, size * 0.65],
            [0.001, size * 0.45],
          ],
          6,
          { skin: 'leaves', tint: '#7fa35c' },
          { sharp: true },
        );
        m.lathe(
          [
            [size * 0.72, size * 0.4],
            [0.001, size * 1.25],
          ],
          6,
          { skin: 'leaves', tint: '#b4cc84' },
        );
      });
    }),
  },
  melon: {
    rows: 1.5,
    ridge: 0.14,
    soil: { skin: 'soil', tint: '#ffeed0' },
    plantRow: along(0.7, ({ m, rand }, x, y, z, i) => {
      bush(m, x, y - 0.05, z + (rand() - 0.5) * 0.4, 0.26, '#6f9040', i);
      if (rand() < 0.5) {
        m.at(x + 0.3, y, z + 0.35, i, () =>
          m.lathe(
            [
              [0.08, 0],
              [0.24, 0.16],
              [0.08, 0.34],
              [0.001, 0.36],
            ],
            7,
            { skin: 'leaves', tint: '#d8a848' },
          ),
        );
      }
    }),
  },
  beans: {
    rows: 1.5,
    ridge: 0.14,
    soil: SOIL,
    plantRow: along(1.4, ({ m }, x, y, z, i) => {
      const pole: Coat = { skin: 'timber', tint: '#c0a27c' };
      m.beam([x, y - 0.1, z - 0.32], [x, y + 1.6, z + 0.06], 0.05, pole);
      m.beam([x, y - 0.1, z + 0.32], [x, y + 1.6, z - 0.06], 0.05, pole);
      for (let k = 0; k < 3; k++) {
        const side = k % 2 ? 0.16 : -0.16;
        bush(
          m,
          x + side * 0.4,
          y + k * 0.44,
          z + side * (1 - k * 0.2),
          0.3 - k * 0.04,
          k % 2 ? '#6f8f42' : '#5f8038',
          i * 5 + k,
        );
      }
    }),
  },
  tea: {
    rows: 1.7,
    ridge: 0.05,
    soil: SOIL,
    // Clipped hedges in long, rounded rows.
    plantRow: ({ m, field, ground, rand, burnt }, z) => {
      const half = field.width / 2 - 0.4;
      const pieces = Math.round(half * 1.3);
      const profile = [
        [0.52, -0.05],
        [0.56, 0.42],
        [0.3, 0.68],
        [-0.3, 0.68],
        [-0.56, 0.42],
        [-0.52, -0.05],
      ] as const;
      const ring = Array.from({ length: pieces + 1 }, (_, i) => {
        const x = -half + (i / pieces) * half * 2;
        const [y, puff] = [ground(x, z), 0.88 + rand() * 0.2];
        return profile.map(([dz, dy]) => [x, y + dy * puff, z + dz * puff] as const);
      });
      for (let i = 0; i < pieces; i++) {
        const [a, b] = [ring[i], ring[i + 1]];
        if (!a || !b || burnt(-half + ((i + 0.5) / pieces) * half * 2, z)) continue;
        const tint = darker('#6f9440', 0.88 + rand() * 0.22);
        for (let k = 0; k < 5; k++) {
          // Safe: every ring has the six points of the profile.
          m.quad(a[k]!, b[k]!, b[k + 1]!, a[k + 1]!, {
            skin: 'leaves',
            tint: k === 2 ? darker(tint, 1.2) : tint,
            low: k === 0 ? 0.6 : 1,
          });
        }
      }
      const [first, last] = [ring[0], ring[pieces]];
      if (first && last) {
        m.polygon([...first].reverse(), { skin: 'leaves', tint: '#5c7c36' });
        m.polygon(last, { skin: 'leaves', tint: '#5c7c36' });
      }
    },
  },
  vines: {
    rows: 2,
    ridge: 0.12,
    soil: { skin: 'soil', tint: '#fff0dc' },
    plantRow: along(0.62, ({ m, rand }, x, y, z, i) => {
      const wood: Coat = { skin: 'timber', tint: '#a48460' };
      if (i % 4 === 0) m.box(x, y - 0.2, z, 0.09, 1.65, 0.09, wood);
      m.box(x, y + 1.2, z, 0.66, 0.035, 0.035, wood);
      if (i % 2 === 0) m.beam([x, y - 0.1, z], [x + 0.12, y + 0.7, z], 0.08, { skin: 'bark' });
      bush(m, x, y + 0.6, z + (rand() - 0.5) * 0.16, 0.3, rand() < 0.5 ? '#6f8c3c' : '#7f9a44', i);
      if (rand() < 0.6) {
        const side = rand() < 0.5 ? 1 : -1;
        m.box(x + 0.1, y + 0.55, z + side * 0.27, 0.12, 0.22, 0.12, {
          skin: 'goods',
          tint: '#7a4a86',
        });
      }
    }),
  },
};

/** Lays out a field: soil, crops, and fences. In a frame at its middle, facing its way. */
export function layField(
  m: Mason,
  field: Field,
  style: Style,
  groundAt: (x: number, z: number) => number,
): void {
  const rand = sequence(field.variety * 31 + 7);
  // Safe: every style lists at least one crop.
  const crop = CROPS[style.crops[field.variety % style.crops.length] as Crop];
  const [w, d] = [field.width / 2, field.depth / 2];

  // The ground is asked for on a coarse grid; between its points, it is blended.
  const columns = Math.ceil(field.width / GRID) + 2;
  const lines = Math.ceil(field.depth / GRID) + 2;
  const heights = Array.from({ length: columns * lines }, (_, i) =>
    groundAt(-w - 1 + (i % columns) * GRID, -d - 1 + Math.floor(i / columns) * GRID),
  );
  const ground = (x: number, z: number): number => {
    const gx = Math.max(0, Math.min(columns - 1.001, (x + w + 1) / GRID));
    const gz = Math.max(0, Math.min(lines - 1.001, (z + d + 1) / GRID));
    const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
    const [fx, fz] = [gx - ix, gz - iz];
    const at = (i: number, j: number): number => heights[(iz + j) * columns + ix + i] as number;
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz
    );
  };

  const rows = Math.floor(field.depth / crop.rows);
  const patches = field.scorched ?? [];
  /** How burnt a spot is: 1 in the middle of a patch, 0 at its ragged edge, and less outside. */
  const burn = (x: number, z: number): number =>
    Math.max(
      -1,
      ...patches.map((p) => {
        const ragged = Math.sin(x * 2.3 + p.x) * 0.12 + Math.sin(z * 2.9 - x * 1.1) * 0.12;
        return 1 - Math.hypot(x - p.x, z - p.z) / p.radius + ragged;
      }),
    );
  const burnt = (x: number, z: number): boolean => patches.length > 0 && burn(x, z) > 0;
  const bed: Bed = { m, field, ground: (x, z) => ground(x, z) + 0.1 + crop.ridge, rand, burnt };
  // Burnt ground needs smaller pieces, or its edges would be straight.
  const across = Math.ceil(field.width / (patches.length > 0 ? 0.8 : GRID));
  // The edges waver, so the field does not look cut out with a knife.
  const edge = Array.from({ length: rows * 2 + 1 }, () => [rand() * 0.5, rand() * 0.5] as const);
  const spot = (i: number, k: number): readonly [number, number, number] => {
    const [left, right] = edge[k] as readonly [number, number];
    const x = -w + left + (i / across) * (field.width - left - right);
    const z = -d + (k / (rows * 2)) * rows * crop.rows;
    const rim = i === 0 || i === across || k === 0 || k === rows * 2;
    return [x, ground(x, z) + (rim ? -0.12 : 0.08 + (k % 2 ? crop.ridge : 0)), z];
  };
  for (let k = 0; k < rows * 2; k++) {
    for (let i = 0; i < across; i++) {
      const [x, , z] = spot(i, k);
      const heat = patches.length > 0 ? Math.max(0, Math.min(1, burn(x + 0.4, z) * 5 + 0.7)) : 0;
      const share = (k % 2 ? 0.86 : 1) * (1 - heat * 0.56);
      const tint = darker(crop.soil.tint ?? '#ffffff', share);
      m.quad(spot(i, k + 1), spot(i + 1, k + 1), spot(i + 1, k), spot(i, k), {
        ...crop.soil,
        tint,
      });
    }
  }
  for (let r = 0; r < rows; r++) crop.plantRow(bed, -d + (r + 0.5) * crop.rows);
  for (const patch of patches) scorch(bed, patch);

  // Fences along the back and perhaps one side; the rest stays open to walk through.
  const fence = (x0: number, z0: number, x1: number, z1: number): void => {
    const count = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.1));
    const post = (i: number): readonly [number, number, number] => {
      const [x, z] = [x0 + ((x1 - x0) * i) / count, z0 + ((z1 - z0) * i) / count];
      return [x, ground(x, z), z];
    };
    for (let i = 0; i <= count; i++) {
      const p = post(i);
      m.box(p[0], p[1] - 0.3, p[2], 0.13, 1.25 + rand() * 0.15, 0.13, style.wood);
      if (i === count) break;
      const q = post(i + 1);
      for (const up of [0.38, 0.75]) {
        const tilt = (rand() - 0.5) * 0.12;
        m.beam(
          [p[0], p[1] + up + tilt, p[2]],
          [q[0], q[1] + up - tilt, q[2]],
          0.09,
          style.wood,
          0.06,
        );
      }
    }
  };
  const [fx, fz] = [w + 0.35, d + 0.35];
  fence(-fx, fz, fx, fz);
  if (rand() < 0.6) fence(-fx, -fz, -fx, fz);
  if (rand() < 0.3) fence(fx, -fz, fx, fz);
  if (rand() < 0.5) scarecrow(m, (rand() - 0.5) * w, ground(0, 0), (rand() - 0.5) * d);
}

/** What is left on burnt ground: black stubble, and a line of small, splayed prints. */
function scorch(
  { m, ground, rand, burnt, field }: Bed,
  { x, z, radius }: NonNullable<Field['scorched']>[number],
): void {
  const isIn = (px: number, pz: number): boolean =>
    Math.abs(px) < field.width / 2 - 0.6 && Math.abs(pz) < field.depth / 2 - 0.6;
  const char: Coat = { skin: 'thatch', tint: '#2e2824', low: 0.6 };
  m.thin(() => {
    for (let i = 0; i < radius * 14; i++) {
      const [a, far] = [rand() * Math.PI * 2, Math.sqrt(rand()) * radius];
      const [px, pz] = [x + Math.sin(a) * far, z + Math.cos(a) * far];
      if (!burnt(px, pz) || !isIn(px, pz)) continue;
      const y = ground(px, pz) - 0.05;
      const [dx, dz] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
      const tip = [px + dx * 2, y + 0.12 + rand() * 0.2, pz + dz] as const;
      m.quad([px - dx, y, pz - dz], [px + dx, y, pz + dz], tip, tip, char);
    }
    // Three toes and a heel, no longer than a hand, in pairs, crossing the patch and out of it.
    const way = rand() * Math.PI * 2;
    const [fx, fz] = [Math.sin(way), Math.cos(way)];
    const print: Coat = { skin: 'plain', tint: '#060404' };
    for (let step = -radius * 1.25; step < radius * 1.25; step += 0.42) {
      const side = (Math.round(step / 0.42) % 2 === 0 ? 1 : -1) * 0.13;
      const [px, pz] = [x + fx * step - fz * side, z + fz * step + fx * side];
      if (!isIn(px, pz)) continue;
      const y = ground(px, pz) + 0.015;
      for (const toe of [-0.75, 0, 0.75]) {
        const [tx, tz] = [Math.sin(way + toe), Math.cos(way + toe)];
        m.quad(
          [px - tz * 0.045, y, pz + tx * 0.045],
          [px + tz * 0.045, y, pz - tx * 0.045],
          [px + tx * 0.2 + tz * 0.012, y, pz + tz * 0.2 - tx * 0.012],
          [px + tx * 0.2 - tz * 0.012, y, pz + tz * 0.2 + tx * 0.012],
          print,
        );
      }
    }
  });
}

/** Straw arms, an old coat, and a hat. */
function scarecrow(m: Mason, x: number, y: number, z: number): void {
  m.at(x, y, z, 0.5, () => {
    const pole: Coat = { skin: 'timber', tint: '#b09470' };
    m.box(0, -0.3, 0, 0.09, 2.1, 0.09, pole);
    m.beam([-0.75, 1.45, 0], [0.75, 1.5, 0], 0.08, pole);
    m.lathe(
      [
        [0.3, 0.75],
        [0.24, 1.2],
        [0.14, 1.55],
      ],
      6,
      { skin: 'cloth', tint: '#8a6a4c' },
      { sharp: true, squash: 0.7 },
    );
    for (const way of [-1, 1]) {
      m.beam([way * 0.15, 1.45, 0], [way * 0.6, 1.47, 0], 0.17, { skin: 'cloth', tint: '#8a6a4c' });
      m.beam([way * 0.6, 1.47, 0], [way * 0.82, 1.42, 0], 0.12, { skin: 'thatch' });
    }
    m.at(0, 1.58, 0, 0, () => {
      m.lathe(
        [
          [0.08, 0],
          [0.17, 0.12],
          [0.13, 0.28],
        ],
        7,
        { skin: 'cloth', tint: '#e0c890' },
      );
      m.lathe(
        [
          [0.36, 0.22],
          [0.15, 0.3],
          [0.1, 0.52],
          [0.001, 0.54],
        ],
        8,
        { skin: 'thatch', tint: '#d8b878' },
      );
      m.lathe(
        [
          [0.15, 0.26],
          [0.36, 0.22],
        ],
        8,
        { skin: 'thatch', tint: '#a08050' },
      );
    });
  });
}
