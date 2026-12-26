/**
 * What happens in a fight, step by step. Every action returns a list of these,
 * in order, and the stage plays them one after another as movement: it never
 * has to compare two states to find out what changed.
 *
 * How to play them:
 * - An event with `together` begins at the same moment as the one before it; any
 *   other begins when the one before it is over.
 * - A `way` is the whole path in metres on the ground, with the start first.
 *   Heights are the battlefield's.
 * - `from` and `at` are where people were at that moment, so that turning to
 *   face someone, or an arrow's flight, needs no state.
 * - `healthLeft` is the health to show after the event.
 * - A blow is one `struck` or `missed`; whatever it leads to (a condition, being
 *   downed, a push) follows as events of its own.
 *
 * Depends on: conditions.ts, field.ts, fight.ts, injuries.ts (types).
 */
import type { Spot } from './field';
import type { ConditionId } from './conditions';
import type { FATES } from './battleData';
import type { Fight, Fighter, Side } from './fight';
import type { Ground } from './ground';
import type { Cause } from './injuries';

/** How someone gets from one place to another. */
export type Manner = 'walk' | 'run' | 'swim' | 'jump' | 'charge' | 'drag';

/** What kept a blow from landing. "dodge" is the target's own doing. */
export type Foil = 'cover' | 'shield' | 'parry' | 'guard' | 'dark' | 'far' | 'blind' | 'dodge';

/** What someone or something was pushed into. */
export type Obstacle =
  | { readonly kind: 'thing'; readonly thing: string; readonly name: string }
  | { readonly kind: 'fighter'; readonly id: string }
  /** Ground too steep to be pushed up. */
  | { readonly kind: 'slope' };

/** One attack, whether it lands or not. */
interface Blow {
  readonly who: string;
  readonly target: string;
  readonly from: Spot;
  readonly at: Spot;
  /** The weapon's id, and the hand it is in. */
  readonly weapon: string;
  readonly hand: 'main' | 'off';
  /** Whether it flies (an arrow) rather than strikes. */
  readonly ranged: boolean;
  /** Struck out of turn, at someone leaving reach or running into a held line. */
  readonly opening: boolean;
  /** The ability it is part of, if any. */
  readonly ability: string | null;
  /** The chance it had, in percent. */
  readonly chance: number;
}

/** Everything that can happen, without `together`. */
type Happening =
  /** The fight begins. `first` is the side that was not noticed. */
  | { type: 'began'; order: { id: string; initiative: number }[]; first: Side | null }
  | { type: 'round'; round: number }
  | { type: 'turn'; who: string }
  /** Someone's turn passes without them: stunned, or lying downed. */
  | { type: 'turn-lost'; who: string; why: 'stunned' | 'downed' }
  /** Someone moves by themselves. */
  | { type: 'moved'; who: string; way: Spot[]; manner: Manner }
  /** Someone was stopped before the end of their way by an enemy who holds the line. */
  | { type: 'stopped'; who: string; by: string; at: Spot }
  | ({ type: 'struck'; critical: boolean; damage: number; healthLeft: number } & Blow)
  | ({ type: 'missed'; by: Foil } & Blow)
  /** Someone shoves. If it works, `pushed` follows with where the target goes. */
  | { type: 'shoved'; who: string; target: string; from: Spot; at: Spot; worked: boolean }
  /** Someone is moved by another, along the ground. */
  | { type: 'pushed'; who: string; by: string; way: Spot[] }
  | { type: 'collided'; who: string; at: Spot; into: Obstacle }
  /** From a ledge to the ground below; `height` in metres. */
  | { type: 'fell'; who: string; from: Spot; at: Spot; height: number }
  /** Into water too deep to stand in. */
  | { type: 'splashed'; who: string; at: Spot }
  /** Health lost to anything but a blow. */
  | { type: 'hurt'; who: string; at: Spot; cause: Cause; damage: number; healthLeft: number }
  | { type: 'condition'; who: string; condition: ConditionId; gained: boolean }
  /** An ability begins; its blows, pushes, and conditions follow. `to` is where it is aimed. */
  | { type: 'ability'; who: string; ability: string; at: Spot; to?: Spot }
  /** An ability that hinders did not work on someone. */
  | { type: 'resisted'; who: string; by: string; ability: string }
  /** Something else is in their hands now. */
  | { type: 'switched'; who: string; grip: number; main: string | null; off: string | null }
  /** A draught, drunk or given, or an ability that mends. */
  | {
      type: 'healed';
      who: string;
      by: string;
      ability: string | null;
      amount: number;
      healthLeft: number;
    }
  | { type: 'downed'; who: string; at: Spot; by: string | null }
  /** A downed one is closer to death. */
  | { type: 'bled'; who: string; turnsLeft: number }
  | { type: 'steadied'; who: string; by: string; bandage: boolean; worked: boolean }
  /** A downed one is back on their feet: healed, or the hero by sheer will. */
  | { type: 'rose'; who: string; at: Spot; alone: boolean; healthLeft: number }
  | { type: 'died'; who: string; at: Spot }
  | { type: 'yielded'; who: string; at: Spot }
  /** Got away, and is out of the fight. */
  | { type: 'escaped'; who: string; at: Spot }
  /** The fires and things on the ground are like this now. */
  | { type: 'ground'; ground: Ground }
  /** Someone drags a thing to safety, or opens it. */
  | { type: 'used'; who: string; prop: string; does: 'save' | 'open'; at: Spot }
  /** Those let out run through the fight, each along its own way. Whom they bowl over follows. */
  | { type: 'stampede'; ways: Spot[][] }
  /** A drummer drums. */
  | { type: 'drummed'; who: string }
  /** Someone comes into the fight. */
  | { type: 'entered'; fighter: Fighter }
  /** The next stage of a battle begins. */
  | { type: 'stage'; stage: string; goal: string }
  /** A line said aloud. */
  | { type: 'said'; who: string; text: string }
  /**
   * Someone falls because the story says so; `died` follows. `others` are those who
   * do it, if any are there, and `shielding` is whoever it was meant for.
   */
  | {
      type: 'fated';
      who: string;
      by: (typeof FATES)[number];
      others: string[];
      from: Spot;
      at: Spot;
      shielding: string | null;
    }
  /** The enemies have broken, and all of them run for a spot. */
  | { type: 'routed'; to: Spot }
  /** The party and their friends have had a moment to breathe. */
  | { type: 'breathed'; rested: { id: string; health: number; stamina: number }[] }
  | { type: 'ended'; ending: NonNullable<Fight['ending']> };

/** One thing that happened. */
export type FightEvent = Readonly<Happening> & {
  /** Whether it begins together with the event before it. */
  readonly together?: true;
};
