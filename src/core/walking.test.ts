/** Tests for walking.ts, fog.ts, and encounters.ts: moving through the world. */
import { describe, expect, it } from 'vitest';
import { FOG_CELL, isSeen } from './fog';
import { landOf } from './land';
import { applyAction } from './reducer';
import type { GameState } from './state';
import { newTestGame, testContent, testScene } from './testFixtures';
import { onSolidGround } from './walking';

/** Follows the first road out of the starting village. Collects what waits on the way. */
function followRoad(game: GameState, content = testContent): GameState {
  const road = landOf(game).roads.find((r) => r.from === game.placeId || r.to === game.placeId);
  if (!road) throw new Error('No road.');
  const points = road.from === game.placeId ? road.points : [...road.points].reverse();
  return points.reduce(
    (state, p) => applyAction(state, { type: 'walk', x: p.x, z: p.z }, content),
    game,
  );
}

describe('walking', () => {
  it('leads along a road to the next settlement', () => {
    const game = newTestGame('walk');
    const end = followRoad(game);
    expect(end.inTown).toBe(true);
    expect(end.placeId).not.toBe(game.placeId);
    expect(end.visited).toContain(end.placeId);
    expect(end.lastSeen[end.placeId]).toBe(end.hour);
    // Walking itself takes no game time: the clock runs on its own.
    expect(end.hour).toBe(game.hour);
  });

  it('refuses long jumps, walls, and nonsense', () => {
    const game = newTestGame('walk');
    const { x, z } = game.position;
    const go = (toX: number, toZ: number) => () =>
      applyAction(game, { type: 'walk', x: toX, z: toZ }, testContent);
    expect(go(x + 40, z)).toThrow(/too far/);
    expect(go(NaN, z)).toThrow(/too far/);
    const inn = landOf(game)
      .planOf(game.placeId)
      .buildings.find((b) => b.use === 'inn');
    if (!inn) throw new Error('No inn.');
    const door = { ...game, position: { x: inn.x + inn.faceX * 7, z: inn.z + inn.faceZ * 7 } };
    expect(() => applyAction(door, { type: 'walk', x: inn.x, z: inn.z }, testContent)).toThrow(
      /in the way/,
    );
  });

  it('clears the fog around the player and nowhere else', () => {
    const game = newTestGame('walk');
    const cell = (v: number): number => Math.floor(v / FOG_CELL);
    const { x, z } = game.position;
    expect(isSeen(game.explored, cell(x), cell(z))).toBe(true);
    expect(isSeen(game.explored, cell(x + 1500), cell(z))).toBe(false);
  });

  it('brings a party back from ground that is gone', () => {
    const lost = { ...newTestGame('walk'), position: { x: 1, z: 1 }, inTown: false };
    expect(onSolidGround(lost).position).toEqual(newTestGame('walk').position);
  });
});

describe('the clock', () => {
  it('runs in minutes, and refuses nonsense', () => {
    let game = newTestGame('walk');
    const pass = (minutes: number) =>
      applyAction(game, { type: 'pass-time', minutes }, testContent);
    game = pass(45);
    expect([game.hour, game.minute]).toEqual([0, 45]);
    game = pass(30);
    expect([game.hour, game.minute]).toEqual([1, 15]);
    expect(() => pass(-1)).toThrow();
    expect(() => pass(NaN)).toThrow();
    expect(() => pass(1e9)).toThrow();
  });
});

describe('encounters', () => {
  it('wait to be met, and only up close', () => {
    // Several people who may be found by the road and in settlements.
    const waiting = (['road', 'arrive', 'explore'] as const).flatMap((on) =>
      ['one', 'two'].map((n) => {
        const id = `${on}-${n}`;
        return [id, { ...testScene, id, event: { on, weight: 1 } }] as const;
      }),
    );
    const content = {
      ...testContent,
      cues: {},
      scenes: { ...testContent.scenes, ...Object.fromEntries(waiting) },
    };
    let met = 0;
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const end = followRoad(newTestGame(seed), content);
      for (const e of end.encounters) {
        const meet = { type: 'meet', encounterId: e.id } as const;
        const far = { ...end, position: { x: e.x + 30, z: e.z } };
        expect(() => applyAction(far, meet, content)).toThrow(/too far/);
        const near = applyAction({ ...end, position: { x: e.x + 1, z: e.z } }, meet, content);
        expect(near.scene?.sceneId).toBe(e.sceneId);
        expect(near.encounters).not.toContainEqual(e);
        met += 1;
      }
    }
    expect(met).toBeGreaterThan(3);
  }, 60_000);
});
