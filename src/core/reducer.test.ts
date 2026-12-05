/**
 * Tests for creating a game and applying actions (state.ts, reducer.ts):
 * the same seed and the same actions must always give the same state,
 * applying an action must never change the state it was given, and choices
 * must follow the scene.
 *
 * Depends on: vitest, state.ts, reducer.ts, actions.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { applyAction } from './reducer';
import {
  createGame,
  MAX_NAME_LENGTH,
  MAX_SEED_LENGTH,
  SAVE_FORMAT_VERSION,
  type GameState,
} from './state';
import { newTestGame, testScene, testScenes } from './testFixtures';

/** Freezes an object and everything inside it, so any mutation throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) {
      deepFreeze(inner);
    }
    Object.freeze(value);
  }
  return value;
}

/** Applies a list of actions in order, starting from `state`, in the test scene. */
function play(state: GameState, actions: readonly Action[]): GameState {
  return actions.reduce((current, action) => applyAction(current, action, testScenes), state);
}

/** Shorthand for a choose action. */
const choose = (choiceId: string): Action => ({ type: 'choose', choiceId });

describe('createGame', () => {
  it('starts at the scene start with the current save format version', () => {
    const game = newTestGame('ashen-crown');
    expect(game).toMatchObject({
      saveFormatVersion: SAVE_FORMAT_VERSION,
      seed: 'ashen-crown',
      characterName: 'Ada',
      sceneId: testScene.id,
      passageId: testScene.start,
      turn: 0,
    });
  });

  it('gives identical games for the same seed', () => {
    expect(newTestGame('ashen-crown')).toEqual(newTestGame('ashen-crown'));
  });

  it('gives different games for different seeds', () => {
    expect(newTestGame('ashen-crown').rng).not.toEqual(newTestGame('iron-tide').rng);
  });

  it('trims the name and rejects empty or overlong names', () => {
    expect(newTestGame('s', '  Ada the Bold  ').characterName).toBe('Ada the Bold');
    const start = (characterName: string) =>
      createGame({ seed: 's', characterName, startScene: testScene });
    expect(() => start('   ')).toThrow(RangeError);
    expect(() => start('x'.repeat(MAX_NAME_LENGTH + 1))).toThrow(RangeError);
  });

  it('rejects seeds longer than the limit', () => {
    expect(() => newTestGame('x'.repeat(MAX_SEED_LENGTH + 1))).toThrow(RangeError);
    expect(newTestGame('x'.repeat(MAX_SEED_LENGTH)).seed).toHaveLength(MAX_SEED_LENGTH);
  });
});

describe('applyAction', () => {
  it('advances the turn when waiting', () => {
    expect(play(newTestGame('seed'), [{ type: 'wait' }]).turn).toBe(1);
  });

  it('follows a fixed choice and passes one turn by default', () => {
    const state = play(newTestGame('seed'), [choose('go-left')]);
    expect(state.passageId).toBe('left');
    expect(state.turn).toBe(1);
  });

  it('passes the number of turns a choice names', () => {
    const state = play(newTestGame('seed'), [choose('wait-long')]);
    expect(state.passageId).toBe('start');
    expect(state.turn).toBe(5);
  });

  it('only draws from the RNG for random choices', () => {
    const start = newTestGame('seed');
    expect(play(start, [choose('go-left')]).rng).toEqual(start.rng);
    expect(play(start, [choose('gamble')]).rng).not.toEqual(start.rng);
  });

  it('gives identical states for the same seed and actions', () => {
    const actions = [choose('gamble'), choose('back'), choose('gamble'), { type: 'wait' } as const];
    expect(play(newTestGame('replay'), actions)).toEqual(play(newTestGame('replay'), actions));
  });

  it('rejects a choice the current passage does not offer', () => {
    expect(() => play(newTestGame('seed'), [choose('back')])).toThrow(/no choice "back"/);
  });

  it('rejects a state at a passage that does not exist', () => {
    const lost = { ...newTestGame('seed'), passageId: 'nowhere' };
    expect(() => play(lost, [choose('back')])).toThrow(/unknown passage/);
  });

  it('does not change the state it is given', () => {
    const before = deepFreeze(newTestGame('frozen'));
    const snapshot: unknown = JSON.parse(JSON.stringify(before));
    const after = play(before, [choose('gamble')]);
    expect(after).not.toBe(before);
    expect(before).toEqual(snapshot);
  });

  it('survives a JSON round trip, as in a save file', () => {
    const state = play(newTestGame('round-trip'), [choose('gamble'), choose('back')]);
    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    expect(play(restored, [choose('gamble')])).toEqual(play(state, [choose('gamble')]));
  });

  it('rejects an unknown action that bypassed type checking', () => {
    // Deliberately invalid data, as could arrive from an unvalidated source.
    const bogus = { type: 'fly' } as unknown as Action;
    expect(() => play(newTestGame('seed'), [bogus])).toThrow('Unknown action');
  });
});
