/**
 * The reducer: the single entry point for changing the game state. Given the
 * current state, an action, and the game's scenes, it returns the next state.
 * It is pure: it never changes its inputs, and the same inputs always give the
 * same result.
 *
 * Scenes are passed in rather than imported because they are content, and
 * core may not depend on the content layer.
 *
 * Depends on: actions.ts (what can happen), state.ts (what is changed), and
 * scene.ts (where choices lead).
 */
import type { Action, ChooseAction } from './actions';
import { currentPassage, DEFAULT_CHOICE_TURNS, resolveChoice, type SceneLibrary } from './scene';
import type { GameState } from './state';

/**
 * Applies one action to the game state and returns the new state. Throws if
 * the action is not possible, such as a choice the current passage does not
 * offer; the UI only sends choices it was shown, so this means a bug or
 * tampered input.
 */
export function applyAction(state: GameState, action: Action, scenes: SceneLibrary): GameState {
  switch (action.type) {
    case 'wait':
      return { ...state, turn: state.turn + 1 };
    case 'choose':
      return choose(state, action, scenes);
    default:
      return assertNever(action);
  }
}

/** Follows a choice in the current passage: moves to the next passage and passes time. */
function choose(state: GameState, action: ChooseAction, scenes: SceneLibrary): GameState {
  const passage = currentPassage(state, scenes);
  if (!passage) {
    throw new Error(`The game is at an unknown passage: ${state.sceneId}/${state.passageId}.`);
  }
  const choice = passage.choices.find((c) => c.id === action.choiceId);
  if (!choice) {
    throw new Error(`The current passage offers no choice "${action.choiceId}".`);
  }
  const [passageId, rng] = resolveChoice(choice, state.rng);
  return {
    ...state,
    passageId,
    rng,
    turn: state.turn + (choice.turns ?? DEFAULT_CHOICE_TURNS),
  };
}

/**
 * Makes the `switch` above exhaustive: if an action type is added to `Action`
 * but not handled, `action` is no longer `never` here and TypeScript reports
 * an error. At runtime this only runs if unchecked data reaches the reducer.
 */
function assertNever(action: never): never {
  throw new Error(`Unknown action: ${JSON.stringify(action)}`);
}
