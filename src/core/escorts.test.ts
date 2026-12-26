/**
 * Tests for escorts (escorts.ts) with the real story: that the squad is near
 * the hero all along the way to the Hollow, also after loading, and at its own
 * places at either end; and that the company follows on the road.
 *
 * Depends on: vitest, gameData.ts, column.ts, escorts.ts, land.ts,
 * residents.ts, save.ts, staging.testing.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { columnNow, marchOf, stretchOf, tentsFor } from './column';
import { escortNow, placeOnWay, strays } from './escorts';
import { landOf } from './land';
import { residentPlaces } from './residents';
import { parseSave, serializeSave } from './save';
import { atMoment } from './staging.testing';

const apart = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
/** The stages at which people walk along, in order. */
const LEGS = Object.values(gameData.escorts).map((escort) => ({
  escort,
  stage: escort.when.flatMap((c) => ('quest' in c ? (c.stage ?? []) : []))[0] ?? '',
}));

describe('escorts', () => {
  it('keep everybody near the hero along the whole way, on ground where one can walk', () => {
    expect(LEGS.length).toBeGreaterThan(9);
    for (const { escort, stage } of LEGS) {
      const start = atMoment({ chapter: 'march', stage, heard: ['march-calt'] });
      const way = stretchOf(start, gameData, escort.way);
      if (!way) throw new Error(`"${escort.id}" has no way.`);
      expect(way.length, escort.id).toBeGreaterThan(25);
      const land = landOf(start);
      for (let along = 0; along < way.length - 16; along += 6) {
        const at = way.spot(along);
        const game = { ...start, position: { x: at.x, z: at.z } };
        expect(escortNow(game, gameData)?.escort.id).toBe(escort.id);
        const places = residentPlaces(game, gameData);
        for (const { resident } of escort.people) {
          const place = places.find((p) => p.resident.id === resident);
          expect(place && apart(place, at), `${escort.id} ${resident}`).toBeLessThan(18);
          expect(place && land.canStand(place.x, place.z), `${escort.id} ${resident}`).toBe(true);
        }
      }
      const end = way.spot(way.length);
      expect(escortNow({ ...start, position: end }, gameData)).toBeUndefined();
    }
  });

  it('are the same after loading, since nothing about them is saved', () => {
    const game = atMoment({ chapter: 'wood', stage: 'second-sign' });
    const way = stretchOf(game, gameData, gameData.escorts['to-the-ford']!.way)!;
    const { x, z } = way.spot(50);
    const now = { ...game, position: { x, z } };
    const loaded = parseSave(serializeSave(now), gameData);
    if (!loaded.ok) throw new Error('The save was refused.');
    const spots = (state: typeof now) =>
      residentPlaces(state, gameData).map((p) => [p.resident.id, p.x, p.z]);
    expect(spots(loaded.state)).toEqual(spots(now));
  });

  it('begin only once Calt has spoken, and wait for a hero who strays', () => {
    const at = { x: 0, z: 0 };
    const before = atMoment({ chapter: 'march', stage: 'march-out', at });
    expect(escortNow(before, gameData)).toBeUndefined();
    const way = stretchOf(before, gameData, gameData.escorts['up-the-hill']!.way)!;
    const { x, z, dirX, dirZ } = way.spot(20);
    expect(strays(way, { x: x - dirZ * 20, z: z + dirX * 20 })).toBe(false);
    expect(strays(way, { x: x - dirZ * 60, z: z + dirX * 60 })).toBe(true);
    const beside = placeOnWay(landOf(before), way, { ahead: 5, side: 2 }, 20);
    expect(apart(beside, { x, z })).toBeCloseTo(Math.sqrt(29), 0);
  });
});

describe('the company', () => {
  it('follows behind the hero up the road, and camps at the edge of the wood', () => {
    const start = atMoment({ chapter: 'march', stage: 'march-out', heard: ['march-calt'] });
    expect(columnNow(start, gameData)).toMatchObject({
      doing: 'march',
      column: { id: 'the-company' },
    });
    const { column } = columnNow(start, gameData)!;
    const { way } = marchOf(start, column, gameData);
    const there = { ...start, position: way.spot(120) };
    expect(marchOf(there, column, gameData).starts).toBeCloseTo(96, 0);
    const night = atMoment({ chapter: 'march', stage: 'sleep-at-the-edge' });
    expect(columnNow(night, gameData)?.doing).toBe('disperse');
    expect(tentsFor(night, gameData, column.camp)).toHaveLength(6);
    expect(columnNow(atMoment({ chapter: 'wood', stage: 'first-sign' }), gameData)).toBeUndefined();
  });
});
