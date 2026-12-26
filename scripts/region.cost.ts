/**
 * Shows the handmade region as numbers, for whoever builds in it: `npm run region`.
 * It lists the settlements and roads around the first village, what stands there
 * already, a map of heights, and how long the land takes to give a height. Places
 * are [east, north] in metres from its square, as in sites.json. To see a part of
 * the map closer, set its middle and the metres between two numbers:
 * `AT=-600,100 STEP=10 npm run region`.
 *
 * Depends on: vitest, core (land, layout, region, world), content/gameData.ts.
 */
import { it } from 'vitest';
import { gameData } from '../src/content/gameData';
import { TEMPLATE_SEED } from '../src/core/handwork';
import { landOf, worldFor } from '../src/core/land';

const [midEast, midNorth] = (process.env['AT'] ?? '-250,0').split(',').map(Number) as [
  number,
  number,
];
const STEP = Number(process.env['STEP'] ?? 50);
/** Numbers across the map, and down. */
const [WIDE, HIGH] = [41, 35];
/** How far off settlements and roads are listed, in metres. */
const NEAR = 1500;

it('shows the region', () => {
  const lines: string[] = [];
  const world = worldFor(TEMPLATE_SEED, gameData);
  const land = landOf({ seed: TEMPLATE_SEED, world });
  const start = land.home;
  const at = (p: { x: number; z: number }): string =>
    land
      .offMap(p)
      .map((n) => n.toFixed(0))
      .join(', ');
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - start.x, p.z - start.z) < NEAR;

  lines.push('Settlements:');
  for (const t of land.towns.filter(near)) {
    lines.push(
      `  ${t.settlement.id} ${t.settlement.name} (${t.settlement.kind}) ${at(t)}, level ${t.level.toFixed(1)}`,
    );
  }
  lines.push('Sites:');
  for (const { site, level } of land.sites.all) {
    lines.push(`  ${site.id} (${site.kind}) ${site.at.join(', ')}, level ${level.toFixed(1)}`);
  }
  lines.push(
    'Ways drawn by hand:',
    ...land.ways.map((w) => `  ${w.id} (${w.kind}), ${w.points.length} points`),
  );
  lines.push('Roads, a point every 50 m or so:');
  for (const r of land.roads) {
    const points = r.points.filter((p, i) => i % 10 === 0 && near(p));
    if (points.length > 0)
      lines.push(`  ${r.from} to ${r.to} (${r.kind}): ${points.map(at).join(' | ')}`);
  }
  lines.push(`Heights every ${STEP} m; # is a road:`);
  const easts = Array.from({ length: WIDE }, (_, i) => midEast + (i - (WIDE - 1) / 2) * STEP);
  lines.push(
    `       ${easts.map((e) => (Math.round(e / STEP) % 2 === 0 ? e.toFixed(0) : '').padStart(5)).join('')}`,
  );
  for (let j = 0; j < HIGH; j++) {
    const north = midNorth + ((HIGH - 1) / 2 - j) * STEP;
    const row = easts.map((east) => {
      const { x, z } = land.onMap([east, north]);
      const road = land.roadAt(x, z);
      return `${land.heightAt(x, z).toFixed(0)}${road && road.distance < Math.max(3, STEP / 3) ? '#' : ''}`.padStart(
        5,
      );
    });
    lines.push(`${north.toFixed(0).padStart(6)} ${row.join('')}`);
  }

  for (const [name, east, north] of [
    ['far away', 2600, 300],
    ['the first village', 0, 0],
    ['the western hills', -700, 100],
  ] as const) {
    const middle = land.onMap([east, north]);
    const runs = Array.from({ length: 9 }, () => {
      const began = performance.now();
      let sum = 0;
      for (let i = 0; i < 100_000; i++) {
        sum += land.heightAt(middle.x + (i % 317) * 0.7, middle.z + ((i * 7) % 331) * 0.7);
      }
      return sum === 0 ? NaN : (performance.now() - began) / 100;
    }).sort((a, b) => a - b);
    lines.push(`A height at ${name}: ${(runs[1] ?? 0).toFixed(2)} microseconds`);
  }
  process.stdout.write(`\n${lines.join('\n')}\n`);
}, 100_000);
