/**
 * The reducer: the single entry point for changing the game state. Given the
 * current state and an action, it returns the next state. It is pure: it never
 * changes its inputs, and the same inputs always give the same result.
 *
 * Depends on: actions.ts (what can happen) and state.ts (what is changed).
 */
import type { Action } from './actions';
import type { GameState } from './state';

/** Applies one action to the game state and returns the new state. */
export function applyAction(state: GameState, action: Action): GameState {
  // Switching on the `type` value itself (not `action.type`) lets TypeScript
  // narrow it to `never` in `default` even while `Action` has a single member.
  const { type } = action;
  switch (type) {
    case 'wait':
      return { ...state, turn: state.turn + 1 };
    default:
      return assertNever(type);
  }
}

/**
 * Makes the `switch` above exhaustive: if an action type is added to `Action`
 * but not handled, `type` is no longer `never` here and TypeScript reports an
 * error. At runtime this only runs if unchecked data reaches the reducer.
 */
function assertNever(type: never): never {
  throw new Error(`Unknown action type: ${JSON.stringify(type)}`);
}
