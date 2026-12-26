/**
 * Fights: everything the rest of the game may use. The files behind it are the
 * system's own business. How to connect it is in docs/design/combat.md.
 *
 * Depends on: the files of this folder.
 */
export { abilitiesOf, type Ability } from './abilities';
export {
  abilityOf,
  act,
  ARM_REACH,
  jumpLength,
  planCharge,
  problemWith,
  shoveOdds,
  steadyChance,
  whirlTargets,
  type ChargePlan,
  type FightAction,
  type ShoveOdds,
} from './acting';
export type { FightEvent, Foil, Manner, Obstacle } from './events';
export { footing, viewBetween, type Battlefield, type Spot, type Standing } from './field';
export {
  brokenFightReference,
  CONDITION_INFO,
  currentFighter,
  fighterOf,
  fightSchema,
  gripOf,
  has,
  standing,
  weaponOf,
  type Bout,
  type ConditionId,
  type Fight,
  type FightContent,
  type Fighter,
  type Side,
} from './fight';
export { characterFighter, foeFighter, type Kit } from './fighters';
export { FIELD_RADIUS, fieldOnLand } from './landField';
export { decide } from './minds';
export { openingsOn, planMove, reachOf, type MovePlan, type Opening, type Reach } from './moving';
export { sees, strikeOdds, type Odds, type Reason } from './odds';
export { predictPush, type PushResult } from './pushing';
export { beginFight, chanceUnnoticed, type FightStart, type Step } from './turns';
export { aftermath, DRAUGHT_HEALS, riseChance, type Aftermath, type Survivor } from './wounds';
