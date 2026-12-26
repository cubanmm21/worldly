/**
 * Fights: everything the rest of the game may use. The files behind it are the
 * system's own business. How to connect it is in docs/design/combat.md.
 *
 * Depends on: the files of this folder.
 */
export { abilitiesOf, aimedAt, type Ability, type AimedAt, type Shown } from './abilities';
export { CONDITION_INFO, type ConditionId } from './conditions';
export {
  abilityOf,
  act,
  jumpLength,
  planCharge,
  problemWith,
  problemWithStance,
  shoveOdds,
  steadyChance,
  whirlTargets,
  type ChargePlan,
  type FightAction,
  type ShoveOdds,
} from './acting';
export type { PropKind } from './props';
export {
  goalOf,
  openBattle,
  placeInGroup,
  retreatFrom,
  withoutScene,
  type BattleGround,
} from './battle';
export { flagsOf, type Battle, type BattleState } from './battleData';
export type { FightEvent, Foil, Manner, Obstacle } from './events';
export { footing, viewBetween, type Battlefield, type Spot, type Standing } from './field';
export {
  brokenFightReference,
  currentFighter,
  fighterOf,
  fightSchema,
  gripOf,
  has,
  isPlayed,
  standing,
  weaponOf,
  type Bout,
  type Fight,
  type FightContent,
  type Fighter,
  type Side,
} from './fight';
export { characterFighter, foeFighter, type Kit } from './fighters';
export { blazes, FIRE, isBurning, over, problemWithUse, type Ground, type Prop } from './ground';
export { FIELD_RADIUS, fieldOnLand } from './landField';
export { decide } from './minds';
export { openingsOn, planMove, reachOf, type MovePlan, type Opening, type Reach } from './moving';
export {
  ARM_REACH,
  hinderOdds,
  mends,
  planBurst,
  problemWithMending,
  type Caught,
  type HinderOdds,
} from './tricks';
export { sees, strikeOdds, type Odds, type Reason } from './odds';
export { predictPush, type PushResult } from './pushing';
export { beginFight, chanceUnnoticed, type FightStart, type Step } from './turns';
export { aftermath, DRAUGHT_HEALS, riseChance, type Aftermath, type Survivor } from './wounds';
