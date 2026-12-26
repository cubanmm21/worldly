/**
 * A turn: one action being worked out. It holds a private copy of the game
 * state that the rules may change freely, the dice, and the game data.
 *
 * `playTurn` makes the copy, runs the rules on it, and returns the finished
 * state, so from the outside every action is still pure: the old state is
 * never touched. This keeps the rules short, since a journey may change
 * hunger, money, wounds, and the weather of a friendship all at once.
 *
 * Depends on: dice.ts; state.ts and content.ts (types).
 */
import type { GameContent } from './content';
import { Dice } from './dice';
import type { GameState } from './state';

/** One action being worked out. */
export interface Turn {
  /** A private copy of the game state. Rules change it in place. */
  readonly state: GameState;
  readonly content: GameContent;
  readonly dice: Dice;
}

/** The most notices kept from one action. */
export const MAX_NOTICES = 40;

/** Runs `rules` on a copy of the state and returns the result. */
export function playTurn(
  state: GameState,
  content: GameContent,
  rules: (turn: Turn) => void,
): GameState {
  // The world's geography never changes, so it is shared instead of copied.
  const { world, ...rest } = state;
  const draft: GameState = { ...structuredClone(rest), world, notices: [] };
  const turn: Turn = { state: draft, content, dice: new Dice(state.rng) };
  rules(turn);
  draft.rng = turn.dice.state;
  return draft;
}

/** Tells the player about something that happened, below the main text. */
export function notice(turn: Turn, text: string): void {
  if (turn.state.notices.length < MAX_NOTICES) turn.state.notices.push(text);
}
