/**
 * Actions: plain objects that describe what the player did. The UI creates an
 * action and passes it to `applyAction` (reducer.ts), which returns the next
 * game state. Actions are data only, so they can be logged, replayed, and
 * tested.
 *
 * To add an action: add it to the `Action` union below, then handle it in
 * reducer.ts (TypeScript reports an error until it is handled).
 *
 * Depends on: nothing.
 */

/** Every action the game understands, told apart by the `type` field. */
export type Action =
  /** In a scene: make one of the choices offered. */
  | { readonly type: 'choose'; readonly choiceId: string }
  /** In a settlement: set out for a neighbouring one. */
  | { readonly type: 'set-out'; readonly to: string }
  /** In a settlement: look around, which may lead to a scene. */
  | { readonly type: 'explore' }
  /** On a journey: keep going. */
  | { readonly type: 'travel-on' }
  /** On a journey by land: go back the way you came. */
  | { readonly type: 'turn-back' }
  /** On a journey by land, or in a settlement: sleep. */
  | { readonly type: 'sleep' };
