/**
 * Outbuildings: a tithe barn and a stable, plain work of planks and posts in
 * any culture's own wood, stone, and roofing, so that each style need not
 * bring its own.
 *
 * Depends on: the building kit (mason, parts, clutter, roofs, site, style).
 */
import { heap } from './clutter';
import { darker, type Coat } from './mason';
import { putDoor } from './parts';
import { layRoof } from './roofs';
import type { Site } from './site';
import type { Style } from './style';

/** Lays the plain gabled roof they share, its ridge along x. */
export function roofOver(
  site: Site,
  style: Style,
  width: number,
  depth: number,
  walls: Coat,
  rise = (depth / 2) * 0.95,
): number {
  return layRoof(site.mason, {
    kind: 'gable',
    width,
    depth,
    rise,
    over: 0.55,
    ends: 0.45,
    sag: 0.18,
    thick: 0.16,
    rows: Math.round(depth * 0.9),
    step: 0.05,
    shag: 0.04,
    coat: style.roof,
    edge: style.wood,
    ridge: {
      coat: { ...style.wood, tint: darker(style.wood.tint ?? '#ffffff', 0.75) },
      size: 0.17,
    },
    barge: style.wood,
    gable: walls,
  });
}

/** Boards in a culture's own wood, a little greyed. */
export const boards = (style: Style): Coat => ({
  skin: 'planks',
  tint: darker(style.wood.tint ?? '#ffffff', 1.12),
  upright: true,
  low: 0.75,
});

/** A long barn with great double doors in its short side. */
export function buildBarn(site: Site, style: Style): void {
  const { mason: m, width, depth } = site;
  const walls = boards(style);
  const height = 3.9;
  site.footing(style.stone, { height: 0.75, out: 0.12 });
  m.box(0, 0.7, 0, width, height - 0.7, depth, walls, 'sides');
  for (const side of ['front', 'right', 'back', 'left'] as const) {
    site.side(side, width, depth, (long) => {
      const count = Math.round(long / 2.7);
      for (let i = 0; i <= count; i++) {
        const x = -long / 2 + (i * long) / count;
        if (side === 'front' && Math.abs(x) < 1.9) continue;
        m.box(x, 0.5, 0.04, 0.26, height - 0.5, 0.2, style.wood, 'post');
      }
      m.box(0, height - 0.26, 0.05, long + 0.2, 0.26, 0.22, style.wood, 'rail');
      if (side === 'front' || side === 'back') return;
      // Slits let the grain breathe.
      for (let i = 0; i < count; i++) {
        const x = -long / 2 + ((i + 0.5) * long) / count;
        m.box(x, 2.2, 0.02, 0.16, 0.85, 0.05, { skin: 'plain', tint: '#241c16' });
      }
    });
  }
  // The ridge runs front to back, so the doors are under a gable.
  m.at(0, height, 0, Math.PI / 2, () => roofOver(site, style, depth, width, walls));
  // The doors hang before the stone foot of the wall.
  m.at(0, 0, depth / 2 + 0.13, 0, () => {
    m.box(0, -0.3, 0.14, 3.7, 0.36, 0.5, style.stone, 'noBottom');
    putDoor(site, 0, {
      width: 3.2,
      height: 3.2,
      leaf: { skin: 'planks', tint: darker(style.wood.tint ?? '#ffffff', 0.9) },
      frame: style.wood,
      thick: 0.24,
      out: 0.2,
      straps: true,
      double: true,
    });
    m.box(0, height + 0.9, -0.08, 1.1, 1.2, 0.12, { skin: 'planks', tint: '#5a4534' });
    m.beam([0, height + 2.4, -0.3], [0, height + 2.4, 1.1], 0.17, style.wood);
  });
  site.steps(0, depth / 2 + 0.3, 3.4, style.stone, 0.04);
}

/** A row of stalls, open to the front above half doors, with hay under the roof. */
export function buildStable(site: Site, style: Style): void {
  const { mason: m, width, depth } = site;
  const walls = boards(style);
  const height = 2.9;
  const front = depth / 2;
  site.footing(style.stone, { height: 0.12 });
  m.box(0, 0, -front + 0.1, width, height, 0.2, walls);
  for (const way of [-1, 1]) m.box((way * (width - 0.2)) / 2, 0, 0, 0.2, height, depth, walls);
  // The stalls are deep in shade.
  m.box(0, 0.08, 0.2, width - 0.4, 0.05, depth - 0.8, { skin: 'thatch', tint: '#b89f68' });
  m.box(0, height - 0.1, 0, width, 0.1, depth, { skin: 'planks', tint: '#4a3a2c' });
  const stalls = 5;
  for (let i = 0; i <= stalls; i++) {
    const x = -width / 2 + 0.12 + (i * (width - 0.24)) / stalls;
    m.box(x, 0, front - 0.12, 0.24, height, 0.24, style.wood);
    if (i > 0 && i < stalls) m.box(x, 0, -0.3, 0.1, 1.5, depth - 0.9, walls, 'noBottom');
    if (i === stalls) break;
    const middle = x + (width - 0.24) / stalls / 2;
    const wide = (width - 0.24) / stalls - 0.26;
    // One stands open.
    if (i !== 3) {
      m.box(middle, 0.12, front - 0.12, wide, 1.12, 0.1, { ...walls, upright: true });
      m.box(middle, 1.18, front - 0.12, wide, 0.1, 0.16, style.wood);
    }
    m.box(middle, 0.1, -front + 0.55, wide * 0.8, 0.75, 0.5, { skin: 'planks', tint: '#8c7050' });
    heap(m, middle, 0.8, -front + 0.55, wide * 0.32, 0.25, '#d8c070');
  }
  m.box(0, height - 0.28, front - 0.12, width, 0.28, 0.28, style.wood);
  m.at(0, height, 0, 0, () => roofOver(site, style, width, depth, walls));
}
