/**
 * Tests for the soldiers at their posts, and for columns on the march: with
 * the real data, so that a spot moved into a wall or a rank off the road shows.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { columnNow, formationOf, March, marchOf, tentsFor } from './column';
import { landOf } from './land';
import { postPlaces, postSchema, voiceOf } from './posts';
import { applyAction } from './reducer';
import type { GameState } from './state';
import { newTestGame } from './testFixtures';

const game = newTestGame('posts');
/** The game at an hour of the day. The clock starts at 17:00. */
const at = (hour: number): GameState => ({ ...game, scene: null, hour: (hour - 17 + 24) % 24 });
/** How far apart two things are, given how far along each axis. */
const gap = (a: number, b: number): number => Math.sqrt(a * a + b * b);
const column = Object.values(gameData.columns)[0];

describe('posts', () => {
  it.each([12, 20, 2])('stand on ground that can be walked, apart, at %i:00', (hour) => {
    const land = landOf(game);
    const out = postPlaces(at(hour), gameData).filter((p) => !p.indoors);
    expect(out.length).toBeGreaterThan(25);
    for (const p of out) expect(land.canStand(p.x, p.z), p.id).toBe(true);
    const still = out.filter((p) => !p.round);
    for (const [i, a] of still.entries()) {
      for (const b of still.slice(i + 1)) {
        expect(gap(a.x - b.x, a.z - b.z), `${a.id} and ${b.id}`).toBeGreaterThan(0.6);
      }
    }
  });

  it('differ by day and by night, and keep the sentries where they are', () => {
    const [day, night] = [postPlaces(at(12), gameData), postPlaces(at(2), gameData)];
    const doing = (list: typeof day, id: string) => list.find((p) => p.id === id);
    expect(doing(day, 'north-drill-1')?.doing).toBe('drill');
    expect(doing(night, 'north-drill-1')?.indoors).toBe(true);
    expect(doing(night, 'north-sentry-1-1')).toEqual(doing(day, 'north-sentry-1-1'));
  });

  it('use few looks, so that figures are shared', () => {
    const looks = new Set(Object.values(gameData.posts).flatMap((p) => p.looks));
    expect(looks.size).toBeLessThanOrEqual(10);
  });

  it('refuse a duty that is both a spot and a round', () => {
    const spot = { settlement: 'ashfield', spot: 'north-cook' };
    const post = {
      id: 'x',
      looks: ['soldier-spear'],
      stays: [{ day: { ...spot, patrol: [spot, spot] } }],
    };
    expect(postSchema.safeParse(post).success).toBe(false);
  });

  it('answer a greeting in their own voice', () => {
    expect(voiceOf(gameData, 'pavilion-staff-1')).toBe('scout');
    expect(voiceOf(gameData, 'folk-3')).toBeUndefined();
    for (const [personId, voice] of [
      ['north-sentry-1-1', 'soldier'],
      ['pavilion-staff-1', 'scout'],
      ['folk-3', 'folk'],
    ] as const) {
      const { latest } = applyAction(at(12), { type: 'greet', personId }, gameData).remarks;
      expect(gameData.remarks[latest?.id ?? '']?.by).toEqual([voice]);
    }
  });
});

describe('columns', () => {
  it('are there only once the story says so, then halt and break up', () => {
    const told = (...flags: string[]): GameState => ({
      ...game,
      flags: Object.fromEntries(flags.map((f) => [f, 0])),
    });
    expect(columnNow(game, gameData)).toBeUndefined();
    expect(columnNow(told('column-on-road'), gameData)?.doing).toBe('march');
    expect(columnNow(told('column-on-road', 'column-halted'), gameData)?.doing).toBe('halt');
    const over = told('column-on-road', 'column-halted', 'column-dispersed');
    expect(columnNow(over, gameData)?.doing).toBe('disperse');
  });

  it('have a place for everyone, no two in the same', () => {
    if (!column) throw new Error('There is no column.');
    const { people, carts, length } = formationOf(column);
    expect(people.length).toBeGreaterThanOrEqual(24);
    expect(people.length).toBeLessThanOrEqual(40);
    expect(carts).toHaveLength(2);
    expect(length).toBeLessThan(60);
    for (const [i, a] of people.entries()) {
      for (const b of people.slice(i + 1)) {
        expect(gap(a.back - b.back, a.side - b.side)).toBeGreaterThan(0.8);
      }
    }
  });

  it('march along the road into the village, and find tents there', () => {
    if (!column) throw new Error('There is no column.');
    const { way, starts, ends } = marchOf(game, column);
    const land = landOf(game);
    expect(ends).toBeGreaterThan(starts);
    for (let along = starts - 50; along <= ends; along += 5) {
      const { x, z } = way.spot(along);
      expect(land.canStand(x, z)).toBe(true);
      expect(land.roadAt(x, z)?.distance ?? 9).toBeLessThan(2.5);
    }
    expect(tentsFor(game).length).toBeGreaterThan(20);
  });

  it('know where on a way a spot is', () => {
    const way = new March([
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
    ]);
    expect(way.length).toBe(20);
    expect(way.nearest(6, 12)).toBeCloseTo(16);
    expect(way.spot(5)).toEqual({ x: 0, z: 5, dirX: 0, dirZ: 1 });
  });
});
