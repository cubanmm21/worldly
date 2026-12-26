/**
 * Tests for travel: setting out, arriving, turning back, ships, and sleep.
 *
 * Depends on: vitest, travel.ts, reducer.ts, testFixtures.ts, world.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { applyAction } from './reducer';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { seaFare } from './travel';
import { exitsFrom, settlementById } from './world';

/** The test game with no scenes, so nothing interrupts a journey. */
const quiet = { ...testContent, scenes: {} };
const act = (state: GameState, action: Action) => applyAction(state, action, quiet);

/** Keeps walking until the journey ends. */
function walk(state: GameState): GameState {
  let current = state;
  while (current.journey) current = act(current, { type: 'travel-on' });
  return current;
}

describe('journeys', () => {
  it('take exactly as long as the road, and end at the destination', () => {
    const game = newTestGame('journey');
    for (const { to, road } of exitsFrom(game.world, game.placeId)) {
      if (road.kind === 'sea') continue;
      const end = walk(act(game, { type: 'set-out', to: to.id }));
      expect(end.placeId).toBe(to.id);
      expect(end.hour - game.hour).toBe(road.hours);
      expect(end.visited).toContain(to.id);
    }
  });

  it('pause at nightfall, 4 hours after the game starts', () => {
    const game = newTestGame('journey');
    const far = exitsFrom(game.world, game.placeId).find(
      (e) => e.road.hours > 4 && e.road.kind !== 'sea',
    );
    if (!far) throw new Error('This seed has no road longer than 4 hours.');
    const dusk = act(game, { type: 'set-out', to: far.to.id });
    expect(dusk.hour).toBe(4);
    expect(dusk.notices).toContain('Night falls.');
    expect(dusk.position).not.toEqual(game.position);

    // Turning back costs the hours already walked.
    const home = walk(act(dusk, { type: 'turn-back' }));
    expect(home.placeId).toBe(game.placeId);
    expect(home.hour).toBe(8);
  });

  it('refuse places no road leads to', () => {
    const game = newTestGame('journey');
    expect(() => act(game, { type: 'set-out', to: game.placeId })).toThrow(/No road/);
  });

  it('by sea cost a fare and cannot turn back', () => {
    const game = newTestGame('sea');
    const road = game.world.roads.find((r) => r.kind === 'sea');
    if (!road) throw new Error('Every world has a sea route.');
    const docked = { ...game, placeId: road.from };
    expect(() => act({ ...docked, silver: 0 }, { type: 'set-out', to: road.to })).toThrow(/fare/);
    const landed = walk(act({ ...docked, silver: 100 }, { type: 'set-out', to: road.to }));
    expect(landed.silver).toBe(100 - seaFare(road));
    expect(settlementById(landed.world, landed.placeId).port).toBe(true);
  });
});

describe('sleep', () => {
  it('takes 8 hours and heals a quarter of full health, besides what the hours heal', () => {
    const game = structuredClone(newTestGame('sleep'));
    const player = game.characters['player'];
    if (!player) throw new Error('No player.');
    player.health = 1; // of 40: Grit 6
    const rested = act(game, { type: 'sleep' });
    expect(rested.hour).toBe(8);
    expect(rested.characters['player']?.health).toBe(1 + 10 + 4);
  });
});
