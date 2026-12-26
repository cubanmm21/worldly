/**
 * Actions: plain objects that describe what the player did. The UI creates an
 * action and passes it to `applyAction` (reducer.ts), which returns the next
 * game state. Actions are data only, so they can be logged, replayed, and
 * tested.
 *
 * `by` is the member of the party who does it, or the main player if left out,
 * so that any member can belong to any player (docs/design/coop.md).
 *
 * To add an action: add it to the `Action` union below, then handle it in
 * reducer.ts (TypeScript reports an error until it is handled).
 *
 * Depends on: appearance.ts, fight/, fights.ts, and remarks.ts (types).
 */
import type { OutfitSlot } from './appearance';
import type { FightAction } from './fight';
import type { BattleCall, Beginner, Places, Thing } from './fights';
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
  | { readonly type: 'meet'; readonly encounterId: string; readonly by?: string }
  /** Use a point: something in the world to look at, open, take, or pull. */
  | { readonly type: 'use'; readonly pointId: string; readonly by?: string }
  /** Show the marks of a quest that is under way, or of none. */
  | { readonly type: 'follow-quest'; readonly questId: string | null }
  /** The words between the black bars were read: go on to the next, or back to the game. */
  | { readonly type: 'watched' }
  /** Open a paper that was read before, or close the one that is open. */
  | { readonly type: 'read'; readonly paperId: string | null }
  /** Someone of the party puts on something from the pack, or takes something off. */
  | { readonly type: 'wear'; readonly gearId: string; readonly by?: string }
  | { readonly type: 'take-off'; readonly slot: OutfitSlot; readonly by?: string }
  /** Walk on after the end of the Prologue. */
  | { readonly type: 'walk-on' }
  /** Talk to a handcrafted person who is near. */
  | { readonly type: 'talk'; readonly residentId: string; readonly by?: string }
  /** In a settlement: pet an animal that lives there. */
  | { readonly type: 'pet'; readonly animalId: string; readonly by?: string }
  /** Greet one of the townsfolk, who exist only on the stage. */
  | { readonly type: 'greet'; readonly personId: string }
  /** Let someone near the hero say what they would say now, if anything (remarks.ts). */
  | { readonly type: 'remark'; readonly around: Around; readonly pace: Pace }
  /** Begin a fight with a band nearby. The stage tells which trees and rocks are around. */
  | {
      readonly type: 'fight';
      readonly bandId: string;
      readonly by: Beginner;
      readonly things: readonly Thing[];
      /** Where the others of the party stand. Left out, they are beside the hero. */
      readonly places?: Places;
    }
  /** Begin a battle of the story in one of its ways. The stage tells where, and what is around. */
  | ({ readonly type: 'battle' } & BattleCall)
  /** In a fight: the one whose turn it is does something. */
  | { readonly type: 'fight-on'; readonly action: FightAction }
  /** Leave the battlefield once the fight has ended. */
  | { readonly type: 'leave-fight' }
  /** Dress someone's injury with a bandage. */
  | { readonly type: 'treat'; readonly characterId: string; readonly injuryId: string }
  /** On a journey: keep going. */
  | { readonly type: 'travel-on' }
  /** On a journey by land: go back the way you came. */
  | { readonly type: 'turn-back' }
  /** Sleep, wherever the party is, except at sea. */
  | { readonly type: 'sleep' };
