/**
 * Actions: plain objects that describe what the player did. The UI creates an
 * action and passes it to `applyAction` (reducer.ts), which returns the next
 * game state. Actions are data only, so they can be logged, replayed, and
 * tested.
 *
 * To add an action: add it to the `Action` union below, then handle it in
 * reducer.ts (TypeScript reports an error until it is handled).
 *
 * Depends on: remarks.ts (types).
 */
import type { Around, Pace } from './remarks';

/** Every action the game understands, told apart by the `type` field. */
export type Action =
  /** In a scene: make one of the choices offered. */
  | { readonly type: 'choose'; readonly choiceId: string }
  /** In a settlement: set out for a neighbouring one. */
  | { readonly type: 'set-out'; readonly to: string }
  /** Walk in a straight line to a spot a few metres away. */
  | { readonly type: 'walk'; readonly x: number; readonly z: number }
  /** Real time has gone by. `minutes` are of the game's clock. */
  | { readonly type: 'pass-time'; readonly minutes: number }
  /** Begin an encounter the player is standing beside. */
  | { readonly type: 'meet'; readonly encounterId: string }
  /** In a settlement: talk to someone who lives there. */
  | { readonly type: 'talk'; readonly residentId: string }
  /** In a settlement: pet an animal that lives there. */
  | { readonly type: 'pet'; readonly animalId: string }
  /** Greet one of the townsfolk, who exist only on the stage. */
  | { readonly type: 'greet'; readonly personId: string }
  /** Let someone near the hero say what they would say now, if anything (remarks.ts). */
  | { readonly type: 'remark'; readonly around: Around; readonly pace: Pace }
  /** On a journey: keep going. */
  | { readonly type: 'travel-on' }
  /** On a journey by land: go back the way you came. */
  | { readonly type: 'turn-back' }
  /** Sleep, wherever the party is, except at sea. */
  | { readonly type: 'sleep' };
