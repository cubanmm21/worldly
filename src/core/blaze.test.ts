/**
 * Tests the fire of Ashfield: how far it has come at each moment of the story,
 * that lines of fire stop a step and never trap anybody, and that every spot
 * somebody is needed at can be walked to while it burns and afterwards.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import {
  blazeOf,
  burntShare,
  catchesAt,
  fireInTheWay,
  fireLines,
  metresToFire,
  FIRE_REACH,
} from './blaze';
import { landOf } from './land';
import { findPlace, groundsOf, type Place } from './places';
import { onMap } from './layout';
import { newTestGame } from './testFixtures';
import type { GameState } from './state';
import { TEMPLATE_SEED } from './handwork';

const HOUR = 130;
const GAME = newTestGame(TEMPLATE_SEED);
/** A game in which some things have happened, `ago` hours before now. */
function after(flags: readonly string[], more: Partial<GameState> = {}): GameState {
  const game = GAME;
  return {
    ...game,
    hour: HOUR,
    minute: 0,
    flags: Object.fromEntries(flags.map((f) => [f, HOUR])),
    ...more,
  };
}
const WALK = ['a4-slept', 'a4-morning', 'a4-midday'];
const onHill = (): GameState =>
  after(WALK, { cues: { 'the-hill': HOUR }, places: { ashfield: 'burning' }, chapter: 'hill' });
const inVillage = (): GameState => ({
  ...onHill(),
  chapter: 'ash',
  flags: { ...onHill().flags, 'a5-hill-choice-village': HOUR },
});
const burnt = (): GameState => ({
  ...inVillage(),
  chapter: 'after',
  places: { ashfield: 'burnt' },
});

/** Where people and things of the ash are (residents.json, points.json). */
const NEEDED: readonly Place[] = [
  { settlement: 'ashfield', thing: 'board' },
  { settlement: 'ashfield', thing: 'well' },
  { settlement: 'ashfield', building: 'inn', aside: 3 },
  { settlement: 'ashfield', building: 'smithy', aside: 3 },
  { settlement: 'ashfield', building: 'alchemist', aside: 3 },
  { settlement: 'ashfield', building: 'shrine', aside: 3 },
  { settlement: 'ashfield', building: 'house-9' },
  { settlement: 'ashfield', building: 'house-1' },
  { settlement: 'ashfield', building: 'hall', aside: -4 },
];

describe('the fire of Ashfield', () => {
  it('grows with the story, and goes out', () => {
    expect(blazeOf(after([]), gameData, 'ashfield')).toBeUndefined();
    const smokes = (state: GameState): number =>
      blazeOf(state, gameData, 'ashfield')?.smokes.length ?? 0;
    expect(smokes(after(['a4-slept']))).toBe(1);
    expect(smokes(after(['a4-slept', 'a4-morning']))).toBe(4);
    expect(smokes(after(WALK))).toBe(1);
    expect(blazeOf(after(WALK), gameData, 'ashfield')?.smokes[0]?.size).toBeGreaterThan(3);

    const clocks = [
      after(['a4-slept']),
      after(['a4-slept', 'a4-morning']),
      after(WALK),
      onHill(),
      inVillage(),
      burnt(),
    ].map((state) => blazeOf(state, gameData, 'ashfield')?.clock ?? 0);
    expect(clocks).toEqual([...clocks].sort((a, b) => a - b));
    expect(blazeOf(burnt(), gameData, 'ashfield')?.isOut).toBe(true);
  });

  it('moves on with the hours of the game', () => {
    const early = blazeOf(onHill(), gameData, 'ashfield')?.clock ?? 0;
    const late = blazeOf({ ...onHill(), hour: HOUR + 2 }, gameData, 'ashfield')?.clock ?? 0;
    expect(late).toBeGreaterThan(early);
  });

  it('follows the numbers in chalk, and spares the shrine and the smithy', () => {
    const state = onHill();
    const blaze = blazeOf(state, gameData, 'ashfield')!;
    const { buildings } = groundsOf(state, gameData, { settlement: 'ashfield' })!;
    const catches = catchesAt(blaze.fire, buildings);
    const share = (id: string): number =>
      burntShare(blaze, catches(buildings.find((b) => b.id === id)!));
    expect(share('tithe-barn')).toBe(1);
    expect(share('house-57')).toBeGreaterThan(0.2);
    expect(share('house-57')).toBeLessThan(share('house-13'));
    expect(share('shrine')).toBe(0);
    expect(share('smithy')).toBe(0);
    // Deep in the fire: nearly every house burns or has burnt.
    const alight = buildings.filter((b) => burntShare(blaze, catches(b)) > 0.1);
    expect(alight.length).toBeGreaterThan(buildings.length * 0.85);
  });

  it('stops whoever walks into a line of fire, and lets them away from it', () => {
    const state = inVillage();
    const [line] = fireLines(state, gameData);
    if (!line) throw new Error('There is no fire in the way.');
    const middle = { x: (line.from.x + line.to.x) / 2, z: (line.from.z + line.to.z) / 2 };
    const long = Math.sqrt((line.to.x - line.from.x) ** 2 + (line.to.z - line.from.z) ** 2);
    const across = {
      x: (line.from.z - line.to.z) / long,
      z: (line.to.x - line.from.x) / long,
    };
    const off = (metres: number): { x: number; z: number } => ({
      x: middle.x + across.x * metres,
      z: middle.z + across.z * metres,
    });
    expect(fireInTheWay(state, gameData, off(5), off(1))).toBe(true);
    // Not even with one long step across.
    expect(fireInTheWay(state, gameData, off(5), off(-5))).toBe(true);
    expect(fireInTheWay(state, gameData, off(1), off(3))).toBe(false);
    expect(fireLines(burnt(), gameData)).toEqual([]);
  });

  it.each([
    ['burning', inVillage],
    ['burnt', burnt],
  ])('leaves a way to everybody who is needed while it is %s', (_, make) => {
    const state = make();
    const land = landOf(state);
    const lines = fireLines(state, gameData);
    const frame = groundsOf(state, gameData, { settlement: 'ashfield' })!;
    const start = onMap(frame, [-12.4, 118]);
    const reached = flood(start, frame, 135, (from, to) => {
      const hot = lines.some((l) => metresToFire(l, to) < FIRE_REACH);
      return !hot && land.canWalk(from.x, from.z, to.x, to.z);
    });
    for (const place of NEEDED) {
      const spot = findPlace(state, gameData, place)!;
      const near = reached.some((p) => (p.x - spot.x) ** 2 + (p.z - spot.z) ** 2 < 2.5);
      expect(near, JSON.stringify(place)).toBe(true);
      // And nobody stands in the fire there.
      expect(lines.every((l) => metresToFire(l, spot) > FIRE_REACH + 1)).toBe(true);
    }
  });

  it('takes the camps off the ground once the army has left', () => {
    const before = after([]);
    const { fixtures } = landOf(before).planOf(before.world.startId).camps[0]!;
    const tent = fixtures.find((f) => f.kind === 'tent' || f.kind === 'bell-tent')!;
    expect(landOf(before).canStand(tent.x, tent.z)).toBe(false);
    expect(landOf(burnt()).canStand(tent.x, tent.z)).toBe(true);
    expect(landOf(before).canStand(tent.x, tent.z)).toBe(false);
  });
});

/** Every spot of a net of 1 m that can be walked to from a start. */
function flood(
  start: { x: number; z: number },
  middle: { x: number; z: number },
  reach: number,
  walk: (from: { x: number; z: number }, to: { x: number; z: number }) => boolean,
): { x: number; z: number }[] {
  const seen = new Map([['0:0', start]]);
  const open = [{ i: 0, j: 0, at: start }];
  for (let next = open.pop(); next; next = open.pop()) {
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [i, j] = [next.i + di, next.j + dj];
      const to = { x: start.x + i, z: start.z + j };
      if (seen.has(`${i}:${j}`)) continue;
      if ((to.x - middle.x) ** 2 + (to.z - middle.z) ** 2 > reach ** 2) continue;
      if (!walk(next.at, to)) continue;
      seen.set(`${i}:${j}`, to);
      open.push({ i, j, at: to });
    }
  }
  return [...seen.values()];
}
