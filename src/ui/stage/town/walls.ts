/**
 * City walls and towers. Each piece leans with the ground so that its ends
 * meet its neighbours', and a post covers every joint, so a ring of straight
 * pieces reads as one wall. The outer side is +z.
 *
 * Depends on: mason.ts, parts.ts, roofs.ts, site.ts, style.ts.
 */
import { darker, type Coat, type Mason, type P3 } from './mason';
import { banner, putWindow, wallLantern } from './parts';
import { layRoof } from './roofs';
import { FLOOR, SIDES, type Site } from './site';
import type { Style, WallStyle } from './style';

/** How much longer than their share wall pieces are planned (see townPlan.ts). */
const PLANNED_OVERLAP = 0.3;

/** Things along the top of a wall, `long` metres, centred, standing on y = 0. */
function crest(m: Mason, wall: WallStyle, long: number): void {
  const { stone, trim } = wall;
  const count = Math.max(2, Math.round(long / 1.4));
  const pitch = long / count;
  const each = (build: (i: number) => void): void => {
    for (let i = 0; i < count; i++) {
      m.at(-long / 2 + (i + 0.5) * pitch, 0, 0, 0, () => build(i));
    }
  };
  if (wall.crest === 'square') {
    m.box(0, 0, 0, long, 0.55, 0.42, { ...stone, low: 1 }, 'noBottom');
    each(() => {
      m.box(0, 0.55, 0, pitch * 0.56, 0.72, 0.42, { ...stone, low: 1 }, 'sides');
      m.box(0, 1.25, 0, pitch * 0.56 + 0.1, 0.1, 0.52, trim, 'noBottom');
    });
  } else if (wall.crest === 'swallow') {
    m.box(0, 0, 0, long, 0.5, 0.4, { ...stone, low: 1 }, 'noBottom');
    each(() => {
      const [w, h, z] = [pitch * 0.32, 1.25, 0.2];
      const face = (d: number): P3[] => [
        [0, h * 0.62, d],
        [-w, h + 0.1, d],
        [-w, 0.45, d],
        [w, 0.45, d],
        [w, h + 0.1, d],
      ];
      m.polygon(face(z), stone);
      m.at(0, 0, 0, Math.PI, () => m.polygon(face(z), stone));
      for (const way of [-1, 1]) {
        const x = way * w;
        const [near, far] = way > 0 ? [z, -z] : [-z, z];
        m.quad([x, 0.45, near], [x, 0.45, far], [x, h + 0.1, far], [x, h + 0.1, near], stone);
        m.quad(
          [0, h * 0.62, near],
          [x, h + 0.1, near],
          [x, h + 0.1, far],
          [0, h * 0.62, far],
          trim,
        );
      }
    });
  } else if (wall.crest === 'stepped') {
    m.box(0, 0, 0, long, 0.45, 0.46, { ...stone, low: 1 }, 'noBottom');
    each(() => {
      const w = pitch * 0.78;
      m.box(0, 0.45, 0, w, 0.34, 0.42, { ...stone, low: 1 }, 'noBottom');
      m.box(0, 0.79, 0, w * 0.62, 0.3, 0.38, { ...stone, low: 1 }, 'noBottom');
      m.box(0, 1.09, 0, w * 0.28, 0.28, 0.34, { ...stone, low: 1 }, 'noBottom');
    });
  } else if (wall.crest === 'stakes') {
    const logs = Math.round(long / 0.42);
    for (let i = 0; i < logs; i++) {
      const x = -long / 2 + (i + 0.5) * (long / logs);
      const tall = 1.25 + Math.sin(x * 7.3 + i * 2.1) * 0.14;
      m.at(x, 0, 0, i, () =>
        m.lathe(
          [
            [0.215, -0.3],
            [0.2, tall],
            [0.001, tall + 0.42],
          ],
          6,
          (ring) => (ring ? { skin: 'timber', tint: '#e2c49c' } : { ...trim, upright: true }),
        ),
      );
    }
    m.box(0, 0.5, -0.24, long, 0.16, 0.12, trim);
  } else {
    m.box(0, 0, 0, long, 0.85, 0.36, { skin: 'plaster', tint: '#f4efe2', low: 0.85 }, 'sides');
    m.box(0, 0.36, 0, long, 0.1, 0.42, trim);
    m.at(0, 0.85, 0, 0, () =>
      layRoof(m, {
        kind: 'gable',
        width: long,
        depth: 0.4,
        rise: 0.24,
        over: 0.32,
        ends: 0,
        thick: 0.1,
        rows: 1,
        coat: { skin: 'kawara' },
        edge: { skin: 'plain', tint: '#454c56' },
        ribs: { skin: 'plain', tint: '#7b8590' },
        ridge: { coat: { skin: 'plain', tint: '#59626d' }, size: 0.12 },
      }),
    );
  }
}

/** Builds one piece of city wall. `ends` are the heights of the ground at its left and right. */
export function buildWall(
  site: Site,
  style: Style,
  ends: readonly [number, number],
  index: number,
): void {
  const { mason: m, depth } = site;
  const { wall } = style;
  const { stone, trim, batter } = wall;
  const long = site.width - PLANNED_OVERLAP;
  const height = site.floors * FLOOR;
  const slope = (ends[1] - ends[0]) / long;
  // This frame leans with the ground: x climbs, y stays upright.
  m.placed(0, (ends[0] + ends[1]) / 2, 0, [1, slope, 0], [0, 1, 0], () => {
    const [h, d] = [long / 2, depth / 2];
    const foot = -1.4;
    for (const turn of [0, Math.PI]) {
      const s = turn === 0 ? 1 : -1;
      const flip = (p: P3): P3 => [p[0] * s, p[1], p[2] * s];
      const quad = (y0: number, y1: number, z0: number, z1: number, coat: Coat): void =>
        m.quad(flip([-h, y0, z0]), flip([h, y0, z0]), flip([h, y1, z1]), flip([-h, y1, z1]), coat);
      const lean = turn === 0 ? batter : 0;
      quad(foot, 0.9, d + 0.14 + lean, d + 0.1 + lean, { ...trim, low: 0.7 });
      quad(0.9, 0.95, d + 0.1 + lean, d + lean, trim);
      quad(0.95, height, d + lean, d, stone);
    }
    m.quad([-h, height, d], [h, height, d], [h, height, -d], [-h, height, -d], trim);
    m.box(0, height - 0.35, d + 0.06, long, 0.2, 0.2, trim);
    if (wall.band) m.box(0, height - 0.95, d + 0.02, long, 0.55, 0.1, wall.band);
    m.at(0, height, d - 0.12, 0, () => crest(m, wall, long));
    // The post that hides the joint with the next piece.
    m.box(
      -h,
      foot,
      0,
      0.72,
      height + 0.1 - foot,
      depth + 0.44 + batter * 2,
      { ...stone, low: 0.75 },
      'sides',
    );
    m.box(-h, height + 0.1, 0, 0.84, 0.14, depth + 0.56 + batter * 2, trim);
    m.at(0, 0, d + 0.02, 0, () => {
      if (index % 3 === 1) {
        for (const x of [-1.6, 1.6]) {
          putWindow(
            site,
            x,
            height * 0.55,
            { width: 0.16, height: 1, glass: 'plain', frame: trim, thick: 0.13 },
            0.02,
          );
        }
      }
      if (index % 4 === 2) {
        banner(m, 0, height - 0.6, 1.2, 2.6, style.banner.picture, style.banner.tint, 0.2);
      }
    });
    // A walkway inside, on beams.
    m.at(0, height - 1, -d, Math.PI, () => {
      m.box(0, 0, 0.45, long, 0.12, 0.9, {
        skin: 'planks',
        tint: darker(style.wood.tint ?? '#ffffff', 1.1),
      });
      for (let x = -h + 0.9; x < h; x += 1.6) {
        m.beam([x, -0.8, 0], [x, 0, 0.8], 0.13, style.wood);
        m.box(x, 0.1, 0.84, 0.08, 0.85, 0.08, style.wood);
      }
      m.box(0, 0.9, 0.84, long, 0.08, 0.08, style.wood);
    });
  });
}

/** Builds a wall tower, its foot at the lowest ground around it. */
export function buildTower(site: Site, style: Style): void {
  const { mason: m, width: size } = site;
  const { wall } = style;
  const { stone, trim, batter } = wall;
  const top = site.floors * FLOOR + 0.6;
  const low =
    Math.min(site.ground(-3, -3), site.ground(3, -3), site.ground(3, 3), site.ground(-3, 3)) - 0.8;
  const half = size / 2;
  m.box(
    0,
    low,
    0,
    size + 0.35 + batter,
    1 - low,
    size + 0.35 + batter,
    { ...trim, low: 0.7 },
    'noBottom',
  );
  for (const side of SIDES) {
    site.side(side, size, size, () => {
      m.quad(
        [-half - batter, 1, batter],
        [half + batter, 1, batter],
        [half, top, 0],
        [-half, top, 0],
        stone,
      );
      // The top stands out on a row of brackets.
      for (let i = 0; i < 5; i++) {
        const x = -half + 0.35 + (i * (size - 0.7)) / 4;
        m.box(x, top - 0.5, 0.12, 0.26, 0.5, 0.3, trim, 'post');
      }
      for (const y of side === 'front' || side === 'back' ? [3.2, 6] : [4.6]) {
        putWindow(site, 0, y, {
          width: 0.36,
          height: 1.1,
          head: 'round',
          glass: 'panes',
          frame: trim,
          thick: 0.16,
        });
      }
      if (side === 'front' || side === 'back') {
        banner(m, 0, top - 0.75, 1.25, 3.1, style.banner.picture, style.banner.tint, 0.34);
        wallLantern(site, -1.35, 3, 0.3);
      }
      if (wall.band) m.box(0, top - 1.15, 0, size + 0.06, 0.55, 0.1, wall.band);
    });
  }
  const wide = size + 0.62;
  m.box(0, top, 0, wide, 0.3, wide, trim);
  for (const side of SIDES) {
    site.side(side, wide, wide, () =>
      m.at(0, top + 0.3, -0.21, 0, () => crest(m, wall, wide - 0.05)),
    );
  }
  wall.towerTop(site, top + 0.3, size);
}
