/**
 * The colour of growing ground anywhere in the world, before any path, rock,
 * or sand. The ground and the grass on it both use it, so they match.
 *
 * Depends on: three.js, core/land.ts, core/culture.ts, core/noise.ts.
 */
import { Color } from 'three';
import { TERRAINS, type Terrain } from '../../core/culture';
import type { Ground } from '../../core/land';
import { createNoise } from '../../core/noise';

/** Two colours for each kind of land, mixed in broad patches. */
const COLOURS: Readonly<Record<Terrain, readonly [string, string]>> = {
  plains: ['#668a45', '#8c9f55'],
  forest: ['#476b38', '#637c40'],
  hills: ['#647f45', '#8a915c'],
  mountains: ['#66774a', '#87866a'],
  marsh: ['#5e6f3c', '#7c7a49'],
  steppe: ['#a89a58', '#bfae70'],
};
const PALETTE = TERRAINS.map((t) => COLOURS[t].map((c) => new Color(c)) as [Color, Color]);

const patches = createNoise('ground patches');

/** Writes the ground's colour at a spot into `into`, and returns it. */
export function groundColour(ground: Ground, x: number, z: number, into: Color): Color {
  const broad = Math.min(
    1,
    Math.max(0, 0.5 + patches(x / 74, z / 74) * 0.7 + patches(x / 19, z / 19) * 0.3),
  );
  into.setRGB(0, 0, 0);
  ground.terrain.forEach((weight, i) => {
    const pair = PALETTE[i];
    if (!pair || weight <= 0) return;
    const [a, b] = pair;
    into.r += weight * (a.r + (b.r - a.r) * broad);
    into.g += weight * (a.g + (b.g - a.g) * broad);
    into.b += weight * (a.b + (b.b - a.b) * broad);
  });
  return into;
}
