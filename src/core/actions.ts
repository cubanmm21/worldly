/**
 * Actions: plain objects that describe what the player did. The UI creates an
 * action and passes it to `applyAction` (reducer.ts), which returns the next
 * game state. Actions are data only, so they can be logged, replayed, and
 * tested.
 *
 * To add an action: add its type to the `Action` union below, then handle it
 * in reducer.ts (TypeScript reports an error until it is handled).
 *
 * Depends on: nothing.
 */

/** Let one turn pass without doing anything else. */
export interface WaitAction {
  readonly type: 'wait';
}

/** Make one of the choices offered in the current passage. */
export interface ChooseAction {
  readonly type: 'choose';
  /** The `id` of the chosen choice (see scene.ts). */
  readonly choiceId: string;
}

/** Every action the game understands, told apart by the `type` field. */
export type Action = WaitAction | ChooseAction;
