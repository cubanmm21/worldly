/**
 * The wall and gate of a town that lost its money: walls of field stone that
 * have come down by degrees, stumps of towers that lean, one of them under a
 * cap of shingles, and between them a sagging beam with the town's faded arms
 * and one door leaf still on its hinges. No battlements and no royal banners.
 *
 * A wall or tower is built this way when its plan says how `worn` it is
 * (0 hardly, 1 almost gone). The outer side is +z. The gate itself is a fixture
 * of the same middle as the gap in the wall.
 *
 * Depends on: the building kit (mason, parts, roofs, site).
 */
import type { FixtureKind } from '../../../core/townPlan';
import { darker, type Coat, type P3 } from './mason';
import { bush, IRON, ivy, wallLantern } from './parts';
import { layRoof } from './roofs';
import { SIDES, type Site } from './site';

/** Height of a wall when hardly worn and when almost gone, in metres. */
const WALL_HIGH = [2.75, 0.9] as const;
/** The same for a tower. */
const TOWER_HIGH = [4.5, 2.9] as const;
/** From this wear on, a tower has lost its roof. */
const ROOFLESS = 0.45;
/** How far a tower leans for each metre of its height, when hardly worn and when almost gone. */
const LEAN = [0.045, 0.08] as const;
/** Length of the stretches a wall comes down by, in metres. */
const STRETCH = 0.82;
/** How much longer than their share wall pieces are planned (see townPlan.ts). */
const PLANNED_OVERLAP = 0.3;
/** Half the way between the towers, and the height of the beam, in metres. */
const GATE = { half: 3.45, beam: 3.15 } as const;

const STONE: Coat = { skin: 'rubble', tint: '#c2b8a2', low: 0.62 };
const FOOT: Coat = { skin: 'boulders', tint: '#b8b09c', low: 0.6 };
const CORNER: Coat = { skin: 'ashlar', tint: '#c8bda6', low: 0.8 };
const GREY_WOOD: Coat = { skin: 'timber', tint: '#8d8271' };
const OAK: Coat = { skin: 'timber', tint: '#7a6550' };
const GREY_PLANKS: Coat = { skin: 'planks', tint: '#94876f', upright: true };
const MOSS = '#77803f';
const plain = (tint: string): Coat => ({ skin: 'plain', tint });

const between = ([from, to]: readonly [number, number], share: number): number =>
  from + (to - from) * share;

/** Stones that came down, lying at the foot of the current wall. */
function fallen(site: Site, half: number, z: number, many: number): void {
  const { mason: m } = site;
  for (let i = 0; i < many; i++) {
    const [x, out] = [site.between(-half, half), z + site.between(0.1, 0.9)];
    const size = site.between(0.18, 0.42);
    m.at(x, site.ground(x, out) - 0.06, out, site.between(0, 3), () =>
      m.box(0, 0, 0, size * 1.3, size * 0.75, size, STONE, 'noBottom'),
    );
  }
}

/** Builds one piece of worn wall. `ends` are the heights of the ground at its left and right. */
export function buildOldWall(site: Site, ends: readonly [number, number], worn: number): void {
  const { mason: m } = site;
  const long = site.width - PLANNED_OVERLAP;
  const half = long / 2;
  const deep = site.depth * 0.72;
  const groundAt = (x: number): number => ends[0] + ((ends[1] - ends[0]) * (x + half)) / long;
  const count = Math.round(long / STRETCH);
  const step = long / count;
  const high = between(WALL_HIGH, worn);
  // Where it has come down furthest, a shallow bite out of the top.
  const [bite, bites] = [site.between(-half, half), 0.35 + worn * 0.9];
  for (let i = 0; i < count; i++) {
    const x = -half + (i + 0.5) * step;
    const gone = Math.max(0, 1 - Math.abs(x - bite) / 1.9) * bites;
    const top = Math.max(0.5, high - gone - site.between(0, 0.22));
    const base = groundAt(x);
    const uneven = site.between(-0.05, 0.05);
    m.box(x, base - 1.2, uneven, step + 0.02, 1.2 + top, deep, STONE, 'noBottom');
    m.box(x, base - 1.2, uneven, step + 0.02, 1.62, deep + 0.22, FOOT, 'noBottom');
    // Coping stones, as far as they are still up there, and moss where they are not.
    if (site.chance(0.8 - worn * 0.8))
      m.at(x, base + top, uneven, site.between(-0.05, 0.05), () =>
        m.box(0, 0, 0, step * 0.94, 0.15, deep + 0.16, CORNER, 'noBottom'),
      );
    else {
      m.box(
        x + site.between(-0.15, 0.15),
        base + top,
        uneven + site.between(-0.25, 0.25),
        site.between(0.3, 0.5),
        site.between(0.14, 0.26),
        site.between(0.3, 0.5),
        STONE,
        'noBottom',
      );
      m.detail(() => bush(m, x, base + top, 0.1, site.between(0.14, 0.24), MOSS, i));
    }
  }
  if (site.chance(0.7))
    m.at(site.between(-1.5, 1.5), groundAt(0), deep / 2 + 0.06, 0, () =>
      ivy(site, 0, 2.6, high * 0.8, '#5c6f38'),
    );
  m.detail(() => fallen(site, half, deep / 2, Math.round(2 + worn * 6)));
}

/** Builds the stump of a tower that has sunk to one side. */
export function buildOldTower(site: Site, worn: number): void {
  const { mason: m } = site;
  const size = site.width - 0.35;
  const half = size / 2;
  const top = between(TOWER_HIGH, worn);
  const lean = between(LEAN, worn) * (site.chance(0.5) ? 1 : -1);
  const corners = [site.ground(-2, -2), site.ground(2, -2), site.ground(2, 2), site.ground(-2, 2)];
  const low = Math.min(...corners) - 0.9;
  const long = Math.hypot(1, lean);
  const right: P3 = [1 / long, -lean / long, 0];
  const up: P3 = [lean / long, 1 / long, 0];
  m.placed(0, 0, 0, right, up, () => {
    m.box(0, low, 0, size + 0.34, 0.75 - low, size + 0.34, FOOT, 'noBottom');
    m.box(0, 0.7, 0, size, top - 0.7, size, STONE, 'noBottom');
    // Dressed stones at the corners, some of them robbed for other houses.
    for (const x of [-half, half])
      for (const z of [-half, half])
        for (let y = 0.75, i = 0; y < top - 0.35; y += 0.42, i++) {
          if (site.chance(0.12 + worn * 0.3)) continue;
          const [w, d] = i % 2 ? [0.62, 0.36] : [0.36, 0.62];
          const inwards = (at: number, reach: number): number =>
            at - Math.sign(at) * (reach / 2 - 0.04);
          m.box(inwards(x, w), y, inwards(z, d), w, 0.4, d, CORNER, 'noBottom');
        }
    for (const side of SIDES)
      site.side(side, size, size, () => {
        if (side === 'front' || side === 'back') {
          // A slit, and the irons that once held a banner.
          m.box(0.1, top * 0.5, 0.01, 0.16, 0.8, 0.03, plain('#2a251e'));
          m.box(0.1, top * 0.5 - 0.14, 0.03, 0.44, 0.14, 0.1, CORNER);
          for (const x of [-0.5, 0.7]) m.beam([x, top - 0.55, 0], [x, top - 0.5, 0.26], 0.05, IRON);
        }
        if (side === 'back' && worn < ROOFLESS) wallLantern(site, -1, 2.35, 0.26);
      });
    m.at(0, 0, half, 0, () => ivy(site, -0.9, 1.9, top * 0.75, '#5c6f38'));
    if (worn < ROOFLESS) {
      m.box(0, top, 0, size + 0.14, 0.16, size + 0.14, GREY_WOOD, 'noBottom');
      m.at(0, top + 0.16, 0, 0, () =>
        layRoof(m, {
          kind: 'hip',
          width: size,
          depth: size,
          rise: 1.35,
          over: 0.34,
          sag: 0.12,
          thick: 0.1,
          rows: 6,
          step: 0.05,
          shag: 0.09,
          coat: { skin: 'shingle', tint: '#a1957f' },
          edge: GREY_WOOD,
        }),
      );
      return;
    }
    // Without its roof, the rim has crumbled and grass grows in it.
    const pieces = 5;
    const pitch = size / pieces;
    for (const side of SIDES)
      site.side(side, size, size, () => {
        for (let i = 0; i < pieces; i++) {
          const tall = Math.max(0.08, site.between(-0.12, 0.62));
          m.box(-half + (i + 0.5) * pitch, top, -0.24, pitch + 0.01, tall, 0.46, STONE, 'noBottom');
        }
      });
    m.detail(() => {
      for (let i = 0; i < 7; i++)
        bush(
          m,
          site.between(-1.3, 1.3),
          top,
          site.between(-1.3, 1.3),
          site.between(0.18, 0.36),
          darker(MOSS, site.between(0.85, 1.15)),
          i,
        );
    });
  });
  m.detail(() => fallen(site, half, half, Math.round(1 + worn * 9)));
}

/** One leaf of the gate, from its hinge at x = 0 along x, on the ground. */
function leaf(site: Site, boards: number): void {
  const { mason: m } = site;
  for (let i = 0; i < boards; i++) {
    // One board is missing, and those beside it are shorter at the foot.
    if (i === boards - 3) continue;
    const foot = site.between(0.04, 0.2);
    m.box(0.2 + i * 0.34, foot, 0, 0.32, 2.55 - foot, 0.07, {
      ...GREY_PLANKS,
      tint: site.pick(['#94876f', '#877b66', '#9d907a']),
    });
  }
  const long = boards * 0.34;
  for (const y of [0.45, 2.1]) m.box(long / 2 + 0.03, y, 0.07, long, 0.16, 0.07, GREY_WOOD);
  m.beam([0.15, 0.55, 0.075], [long - 0.1, 2.15, 0.075], 0.14, GREY_WOOD, 0.05);
  for (const y of [0.49, 2.14]) m.box(0.5, y, 0.115, 0.95, 0.07, 0.02, IRON);
}

/** What is left of the gate: the beam with the arms of the town, its props, and two door leaves. */
const oldGate = (site: Site): void => {
  const { mason: m } = site;
  const { half, beam } = GATE;
  const sags = 0.16;
  const middle: P3 = [0.35, beam - sags, 0];
  // One beam that has begun to give, and struts that somebody put under it.
  m.beam([-half - 0.3, beam, 0], middle, 0.34, GREY_WOOD, 0.36);
  m.beam(middle, [half + 0.3, beam + 0.1, 0], 0.34, GREY_WOOD, 0.36);
  for (const way of [-1, 1]) {
    const foot = site.ground(way * (half - 0.15), 0) - 0.3;
    m.box(way * (half - 0.15), foot, 0, 0.28, beam - 0.1 - foot, 0.32, GREY_WOOD);
    m.beam([way * (half - 0.2), beam - 1.1, 0], [way * (half - 1.15), beam - 0.2, 0], 0.17, OAK);
  }
  // The arms of Stowbridge on both sides: a bridge over water, flaking, hung a little askew.
  for (const turn of [0, Math.PI])
    m.at(0.35, beam - 0.1, 0, turn, () =>
      m.placed(0, 0, 0.21, [0.998, 0.06, 0], [-0.06, 0.998, 0], () => {
        m.box(0, -0.2, 0, 1.3, 0.92, 0.06, GREY_WOOD);
        const paint = (x: number, y: number, w: number, h: number, tint: string): void =>
          m.box(x, y, 0.032, w, h, 0.012, plain(tint));
        paint(0, -0.13, 1.16, 0.78, '#8b927f');
        paint(-0.02, -0.08, 0.98, 0.09, '#6f8790');
        paint(0.1, 0.05, 0.7, 0.05, '#6f8790');
        m.at(0, 0, 0.04, 0, () => {
          paint(0, 0.33, 1, 0.13, '#cbbf9f');
          for (const x of [-0.43, 0, 0.43]) paint(x, 0.12, 0.14, 0.22, '#cbbf9f');
          for (const x of [-0.3, 0.31]) paint(x, 0.46, 0.07, 0.09, '#cbbf9f');
        });
        // Where the paint has come off.
        m.at(0, 0, 0.055, 0, () => {
          paint(0.41, 0.3, 0.13, 0.1, '#7f7462');
          paint(-0.5, 0.02, 0.1, 0.16, '#7f7462');
          paint(0.1, -0.12, 0.2, 0.05, '#7f7462');
        });
      }),
    );
  // The leaf that still hangs stands open along the tower; its foot has dug itself in.
  const inner = half - 0.38;
  m.placed(-inner, site.ground(-inner, 0.2) - 0.06, 0.2, [0, -0.035, -1], [0, 1, -0.035], () =>
    leaf(site, 7),
  );
  // The other was lifted off years ago and leans on the outside of the wall.
  const [x, z] = [half + 0.75, 2.62];
  m.placed(x, site.ground(x + 1, z) - 0.04, z, [1, 0, 0], [0, 0.976, -0.216], () => leaf(site, 7));
};

/** The gate, by kind. */
export const OLD_GATE = {
  'old-gate': oldGate,
} satisfies Partial<Record<FixtureKind, (site: Site) => void>>;
