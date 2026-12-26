/**
 * Tests for grounds that the story closes for a while (edge.ts), with the
 * goblin camp of the real story: nobody walks into it while they are to look at
 * it from its rim, whoever is with the hero says why, and no way there is barred.
 *
 * Depends on: vitest, gameData.ts, edge.ts, escorts.ts, land.ts, places.ts, reducer.ts, staging.testing.ts.
 */
import { expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { edgeInTheWay } from './edge';
import { escortNow, placeOnWay } from './escorts';
import { landOf } from './land';
import { findExactly } from './places';
import { applyAction } from './reducer';
import { atMoment } from './staging.testing';

const rim = atMoment({ chapter: 'recon', stage: 'the-rim' });
const spot = (east: number, north: number) =>
  findExactly(rim, gameData, { site: 'rooks-hollow', at: [east - 20, north - 890] })!;

it('turns the hero back from the camp, with a word of Mara', () => {
  const [from, to] = [spot(38, 865), spot(38, 868)];
  const start = { ...rim, position: { x: from.x, z: from.z } };
  const turned = applyAction(start, { type: 'walk', x: to.x, z: to.z }, gameData);
  expect(turned.position).toEqual(start.position);
  expect(turned.remarks.latest?.by).toBe('mara-venn');
  const line = gameData.remarks[turned.remarks.latest?.id ?? '']?.text ?? '';
  expect(line.split(' ').length).toBeLessThanOrEqual(10);
  expect(line).not.toBe('');
});

it('lets whoever is inside out again, and opens with the next stage', () => {
  expect(edgeInTheWay(rim, gameData, spot(38, 868), spot(38, 865))).toBeUndefined();
  const later = atMoment({ chapter: 'hollow', stage: 'the-lookouts' });
  expect(edgeInTheWay(later, gameData, spot(38, 865), spot(38, 868))).toBeUndefined();
});

it('bars neither the way to the rim nor the rim', () => {
  const way = escortNow(rim, gameData)?.way;
  expect(way).toBeDefined();
  if (!way) return;
  const outside = spot(38, 800);
  for (let along = 0; along <= way.length; along += 1) {
    for (const side of [-2.5, 0, 2.5]) {
      const there = placeOnWay(landOf(rim), way, { ahead: 0, side }, along);
      expect(edgeInTheWay(rim, gameData, outside, there), `${along}`).toBeUndefined();
    }
  }
  for (const [east, north] of [
    [38, 856],
    [40, 857],
    [38, 862],
  ] as const) {
    expect(edgeInTheWay(rim, gameData, outside, spot(east, north))).toBeUndefined();
  }
});
