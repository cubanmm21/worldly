/**
 * The reducer: the single entry point for changing the game state. Given the
 * current state, an action, and the game data, it returns the next state. It
 * is pure: it never changes its inputs, and the same inputs always give the
 * same result.
 *
 * What the player can do depends on the mode: reading a scene, on a journey,
 * or in a settlement. An action from another mode is refused.
 *
 * Depends on: actions.ts, turn.ts, and the rules each action calls.
 */
import type { Action } from './actions';
import type { GameContent } from './content';
import { choose } from './scene';
import type { GameState } from './state';
import { explore, setOut, sleep, travelOn, turnBack } from './travel';
import { playTurn, type Turn } from './turn';

/** What the player is doing. */
export type Mode = 'scene' | 'journey' | 'place';

/** What the player is doing now. A scene comes before everything else. */
export function modeOf(state: GameState): Mode {
  if (state.scene) return 'scene';
  return state.journey ? 'journey' : 'place';
}

/** The modes in which each action is possible. */
const ALLOWED: Readonly<Record<Action['type'], readonly Mode[]>> = {
  choose: ['scene'],
  'set-out': ['place'],
  explore: ['place'],
  'travel-on': ['journey'],
  'turn-back': ['journey'],
  sleep: ['journey', 'place'],
};

/**
 * Applies one action and returns the new state. Throws if the action is not
 * possible now; the UI only offers possible ones, so that means a bug or
 * tampered input.
 */
export function applyAction(state: GameState, action: Action, content: GameContent): GameState {
  // An unknown type can only come from unchecked data; it is allowed nowhere.
  const allowed = Object.hasOwn(ALLOWED, action.type) ? ALLOWED[action.type] : [];
  if (!allowed.includes(modeOf(state))) {
    throw new Error(`The action "${action.type}" is not possible now.`);
  }
  return playTurn(state, content, (turn) => perform(turn, action));
}

/** Runs the rules for an action. */
function perform(turn: Turn, action: Action): void {
  switch (action.type) {
    case 'choose':
      return choose(turn, action.choiceId);
    case 'set-out':
      return setOut(turn, action.to);
    case 'explore':
      return explore(turn);
    case 'travel-on':
      return travelOn(turn);
    case 'turn-back':
      return turnBack(turn);
    case 'sleep':
      return sleep(turn);
  }
}
