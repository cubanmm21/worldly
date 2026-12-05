/**
 * Tests for creating a game and applying actions (state.ts, reducer.ts):
 * the same seed and the same actions must always give the same state, and
 * applying an action must never change the state it was given.
 *
 * Depends on: vitest, state.ts, reducer.ts, actions.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { applyAction } from './reducer';
import { createGame, SAVE_FORMAT_VERSION, type GameState } from './state';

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

/** Applies a list of actions in order, starting from `state`. */
function play(state: GameState, actions: readonly Action[]): GameState {
  return actions.reduce(applyAction, state);
}

describe('createGame', () => {
  it('starts a game with the current save format version and the given seed', () => {
    const game = createGame('ashen-crown');
    expect(game.saveFormatVersion).toBe(SAVE_FORMAT_VERSION);
    expect(game.seed).toBe('ashen-crown');
    expect(game.turn).toBe(0);
  });

  it('gives identical games for the same seed', () => {
    expect(createGame('ashen-crown')).toEqual(createGame('ashen-crown'));
  });

  it('gives different games for different seeds', () => {
    expect(createGame('ashen-crown').rng).not.toEqual(createGame('iron-tide').rng);
  });
});

describe('applyAction', () => {
  it('advances the turn when waiting', () => {
    expect(applyAction(createGame('seed'), { type: 'wait' }).turn).toBe(1);
  });

  it('gives identical states for the same seed and actions', () => {
    const actions: Action[] = [{ type: 'wait' }, { type: 'wait' }, { type: 'wait' }];
    expect(play(createGame('replay'), actions)).toEqual(play(createGame('replay'), actions));
  });

  it('does not change the state it is given', () => {
    const before = deepFreeze(createGame('frozen'));
    const snapshot: unknown = JSON.parse(JSON.stringify(before));
    const after = applyAction(before, { type: 'wait' });
    expect(after).not.toBe(before);
    expect(before).toEqual(snapshot);
  });

  it('survives a JSON round trip, as in a save file', () => {
    const state = play(createGame('round-trip'), [{ type: 'wait' }, { type: 'wait' }]);
    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    expect(applyAction(restored, { type: 'wait' })).toEqual(applyAction(state, { type: 'wait' }));
  });

  it('rejects an unknown action that bypassed type checking', () => {
    // Deliberately invalid data, as could arrive from an unvalidated source.
    const bogus = { type: 'fly' } as unknown as Action;
    expect(() => applyAction(createGame('seed'), bogus)).toThrow('Unknown action');
  });
});
