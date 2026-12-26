/**
 * The colour of growing ground anywhere in the world, before any path, rock,
 * or sand. The ground and the grass on it both use it, so they match.
 *
 * Depends on: three.js, core/land.ts, core/noise.ts, nature/habitats.ts.
 */
import { Color } from 'three';
import type { Ground } from '../../core/land';
import { createNoise } from '../../core/noise';
import { eachGrowth, type Growth } from './nature/habitats';

/** Two colours for each kind of land and each growth, mixed in broad patches. */
const COLOURS: Readonly<Record<Growth, readonly [string, string]>> = {
  plains: ['#668a45', '#8c9f55'],
  forest: ['#476b38', '#637c40'],
  hills: ['#647f45', '#8a915c'],
  mountains: ['#66774a', '#87866a'],
  marsh: ['#5e6f3c', '#7c7a49'],
  steppe: ['#a89a58', '#bfae70'],
  pasture: ['#6d8d45', '#919f55'],
  'dry-hill': ['#a5935a', '#c2ab6c'],
  'light-wood': ['#5b8040', '#7f954a'],
  'high-wood': ['#4a6b38', '#667d40'],
  'old-wood': ['#3f5a35', '#546a3c'],
  'dark-wood': ['#36492f', '#475538'],
  creek: ['#45613a', '#5f7040'],
  scorched: ['#4a4438', '#66593f'],
};
const PALETTE = Object.fromEntries(
  Object.entries(COLOURS).map(([growth, [a, b]]) => [growth, [new Color(a), new Color(b)]]),
) as unknown as Readonly<Record<Growth, readonly [Color, Color]>>;

const patches = createNoise('ground patches');

/** Writes the ground's colour at a spot into `into`, and returns it. */
export function groundColour(ground: Ground, x: number, z: number, into: Color): Color {
  const broad = Math.min(
    1,
    Math.max(0, 0.5 + patches(x / 74, z / 74) * 0.7 + patches(x / 19, z / 19) * 0.3),
  );
  into.setRGB(0, 0, 0);
  eachGrowth(ground, (growth, weight) => {
    const [a, b] = PALETTE[growth];
    into.r += weight * (a.r + (b.r - a.r) * broad);
    into.g += weight * (a.g + (b.g - a.g) * broad);
    into.b += weight * (a.b + (b.b - a.b) * broad);
  });
  return into;
}

/** How strewn with leaves the ground of each growth is, from 0 to 1. Those not listed are not. */
const LITTER: Readonly<Partial<Record<Growth, number>>> = {
  forest: 1,
  'light-wood': 0.35,
  'high-wood': 0.72,
  'old-wood': 0.95,
  'dark-wood': 1.2,
};
/** How muddy each growth is. Its shores are mud and gravel instead of sand, and it has no surf. */
const MUD: Readonly<Partial<Record<Growth, number>>> = { creek: 1 };

/** What covers the ground under the grass: up to 1 for fallen leaves, or down to -1 for mud. */
export function litterAt(ground: Ground): number {
  let litter = 0;
  eachGrowth(ground, (growth, weight) => {
    litter += ((LITTER[growth] ?? 0) - 2 * (MUD[growth] ?? 0)) * weight;
  });
  return Math.max(-1, litter);
}
