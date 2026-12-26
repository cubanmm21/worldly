/**
 * What the controls of a fight see, and what they can do. The stage makes a
 * new `FightView` whenever something on it changes; the controls only read it
 * and call `FightControls`. Neither knows how the other is built.
 *
 * Depends on: core/fight (types).
 */
import type {
  Bout,
  Caught,
  FightAction,
  FightEvent,
  HinderOdds,
  Odds,
  ShoveOdds,
} from '../../core/fight';

/** What a click in the world would do. The keys 1 to 9 and the buttons choose it. */
export type Aim =
  /** Walk to a spot, or strike the enemy under the pointer. What one begins with. */
  | { readonly kind: 'go' }
  | { readonly kind: 'off-hand' }
  | { readonly kind: 'shove' }
  | { readonly kind: 'jump' }
  | { readonly kind: 'ability'; readonly abilityId: string }
  | { readonly kind: 'give' }
  | { readonly kind: 'steady' }
  | { readonly kind: 'drag' };

/** What would happen on a click, for the words beside the pointer. */
export interface Preview {
  /** Where the pointer is, in pixels from the corner of the world's picture. */
  readonly at: { readonly x: number; readonly y: number };
  /** What a click would do, if it can be done. */
  readonly action: FightAction | undefined;
  /** Why it cannot be done, as a sentence. */
  readonly problem: string | undefined;
  /** Who is under the pointer. */
  readonly targetId: string | undefined;
  /** The odds of a blow or a shot. */
  readonly odds: Odds | undefined;
  readonly shove: ShoveOdds | undefined;
  /** The odds of an ability that hinders one enemy. */
  readonly hinder?: HinderOdds | undefined;
  /** Whom an ability that falls on a spot would catch, friends too. */
  readonly caught?: readonly Caught[] | undefined;
  /** The health an ability would give back. */
  readonly mends?: number | undefined;
  /** The movement it takes, in metres. */
  readonly cost: number | undefined;
  /**
   * Those who would get to strike on the way: their ids, or their names. Ids are
   * better, as two bandits have the same name.
   */
  readonly openings: readonly string[];
}

/** One line of what has happened, newest last. */
export interface Told {
  readonly id: number;
  readonly event: FightEvent;
}

/** A fight as the player sees it now. */
export interface FightView {
  /**
   * The fight as far as it has been shown. While blows are still being played,
   * health and conditions are those of the moment on screen, not of the end.
   */
  readonly bout: Bout;
  /** Whether the player decides now: it is one of theirs, and nothing is moving. */
  readonly yours: boolean;
  /** Whether it waits for a conversation: then the controls make room for it. */
  readonly talks?: boolean;
  readonly aim: Aim;
  readonly preview: Preview | undefined;
  /** What the party is after now, if the fight has a story. */
  readonly goal?: string | undefined;
  /** What has happened so far, at most the last 60. */
  readonly told: readonly Told[];
}

/** What the controls can do. */
export interface FightControls {
  aim(aim: Aim): void;
  /** Does something that needs no spot in the world, such as guard or end the turn. */
  act(action: FightAction): void;
  /** Turns the view to a fighter. */
  lookAt(fighterId: string): void;
  /** Plays what is happening faster while held. */
  hurry(on: boolean): void;
  /** Leaves the field once the fight has ended. */
  leave(): void;
}
