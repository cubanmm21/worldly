/**
 * Tests for creating a game and applying actions (state.ts, turn.ts,
 * reducer.ts): the same seed and actions always give the same state, applying
 * an action never changes the state it was given, and a robot that plays at
 * random never gets stuck.
 *
 * Depends on: vitest, state.ts, reducer.ts, actions.ts, fog.ts, land.ts,
 * testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { FOG_CELL, FOG_COLUMNS, FOG_ROWS, isSeen, SIGHT } from './fog';
import { landOf } from './land';
import { applyAction, modeOf } from './reducer';
import { playRandomly } from './robot.testing';
import { MAX_NAME_PART } from './character';
import { createGame, MAX_SEED_LENGTH, OPENING_SCENE_ID } from './state';
import { newSceneGame, newTestGame, testCharacter, testContent } from './testFixtures';
import { exitsFrom } from './world';

/** Freezes an object and everything inside it, so any mutation throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

describe('createGame', () => {
  it('begins on the road in, with a reason to be there and the courier ahead', () => {
    const game = createGame({ seed: 'ashen-crown', character: testCharacter }, testContent);
    expect(game.scene).toBeNull();
    expect(game.inTown).toBe(false);
    expect(game.encounters.map((e) => e.sceneId)).toEqual([OPENING_SCENE_ID]);
    expect(game.notices).toHaveLength(1);
    expect(game.notices[0]).not.toContain('{');
    expect(game.placeId).toBe(game.world.startId);
    expect(game.silver).toBe(60); // a merchant's purse
  });

  it('puts the courier on the way into the village, where they call out once', () => {
    for (let i = 0; i < 12; i++) {
      const game = createGame({ seed: `road-in-${i}`, character: testCharacter }, testContent);
      const land = landOf(game);
      const [courier] = game.encounters;
      if (!courier) throw new Error('No courier.');
      expect(land.roadAt(game.position.x, game.position.z), game.seed).toBeDefined();
      expect(land.canStand(courier.x, courier.z), game.seed).toBe(true);

      // Follow the road toward the square until someone calls out.
      const start = (p: { x: number; z: number }) =>
        (p.x - game.position.x) ** 2 + (p.z - game.position.z) ** 2 < 0.01;
      const road = land.roads.find(
        (r) => [r.from, r.to].includes(game.placeId) && r.points.some(start),
      );
      if (!road) throw new Error('No road.');
      const points = road.from === game.placeId ? [...road.points].reverse() : road.points;
      const from = points.findIndex(start);
      let state = game;
      for (const p of points.slice(from + 1)) {
        if (state.scene || state.inTown) break;
        state = applyAction(state, { type: 'walk', x: p.x, z: p.z }, testContent);
      }
      expect(state.scene?.sceneId, game.seed).toBe(OPENING_SCENE_ID);
      expect(state.encounters).toEqual([]);
    }
  }, 60_000);

  it('gives identical games for the same seed, and others for other seeds', () => {
    expect(newTestGame('ashen-crown')).toEqual(newTestGame('ashen-crown'));
    expect(newTestGame('ashen-crown').world).not.toEqual(newTestGame('iron-tide').world);
  });

  it('knows the land around its first town, and little else', () => {
    const game = createGame({ seed: 'ashen-crown', character: testCharacter }, testContent);
    const home = landOf(game).towns.find((t) => t.settlement.id === game.world.startId);
    if (!home) throw new Error('No first town.');
    const start = game.position;
    let seen = 0;
    for (let row = 0; row < FOG_ROWS; row++) {
      for (let column = 0; column < FOG_COLUMNS; column++) {
        const [x, z] = [(column + 0.5) * FOG_CELL, (row + 0.5) * FOG_CELL];
        const away = Math.sqrt((x - home.x) ** 2 + (z - home.z) ** 2);
        const known = isSeen(game.explored, column, row);
        if (known) seen += 1;
        if (away < home.radius) expect(known).toBe(true);
        // What the hero sees from where the story begins is known too.
        if (away > home.radius * 3 && (x - start.x) ** 2 + (z - start.z) ** 2 > SIGHT ** 2) {
          expect(known).toBe(false);
        }
      }
    }
    expect(seen).toBeLessThan((FOG_ROWS * FOG_COLUMNS) / 100);
  });

  it('trims the name and refuses bad names and seeds', () => {
    const start = (givenName: string, seed = 's') =>
      createGame({ seed, character: { ...testCharacter, givenName } }, testContent);
    expect(start('  Ada ').characters['player']?.name).toBe('Ada Marsh');
    expect(() => start('   ')).toThrow(RangeError);
    expect(() => start('x'.repeat(MAX_NAME_PART + 1))).toThrow(RangeError);
    expect(() => start('Ada', 'x'.repeat(MAX_SEED_LENGTH + 1))).toThrow(RangeError);
  });
});

describe('applyAction', () => {
  it('does not change the state it is given', () => {
    const before = deepFreeze(newSceneGame('frozen'));
    const after = applyAction(before, { type: 'choose', choiceId: 'go-left' }, testContent);
    expect(after.silver).toBe(before.silver + 5);
  });

  it('refuses actions that do not fit what the player is doing', () => {
    const place = newTestGame('modes');
    expect(modeOf(place)).toBe('town');
    expect(() => applyAction(place, { type: 'travel-on' }, testContent)).toThrow(/not possible/);
    const scene = newSceneGame('modes');
    expect(() => applyAction(scene, { type: 'sleep' }, testContent)).toThrow(/not possible/);
  });

  it('refuses an unknown action that bypassed type checking', () => {
    // Deliberately invalid data, as could arrive from an unvalidated source.
    const bogus = { type: 'fly' } as unknown as Action;
    expect(() => applyAction(newTestGame('seed'), bogus, testContent)).toThrow(/not possible/);
  });

  it('continues identically after a JSON round trip, as in a save file', () => {
    const state = newTestGame('round-trip');
    const restored = JSON.parse(JSON.stringify(state)) as typeof state;
    const to = exitsFrom(state.world, state.placeId)[0]?.to.id ?? '';
    const action: Action = { type: 'set-out', to };
    expect(applyAction(restored, action, testContent)).toEqual(
      applyAction(state, action, testContent),
    );
  });
});

describe('a robot playing at random', () => {
  it('never gets stuck, and always leaves a state that can be saved', () => {
    for (let i = 0; i < 12; i++) playRandomly(`robot-${i}`, 250);
  }, 60_000);

  it('plays the same game twice from the same seed', () => {
    expect(playRandomly('twice', 120)).toEqual(playRandomly('twice', 120));
  });
});
