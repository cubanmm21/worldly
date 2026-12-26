/**
 * The reducer: the single entry point for changing the game state. Given the
 * current state, an action, and the game data, it returns the next state. It
 * is pure: it never changes its inputs, and the same inputs always give the
 * same result.
 *
 * What the player can do depends on the mode: in a fight, in a scene, on a journey by map,
 * in a settlement, or out in the wild. An action from another mode is refused.
 *
 * Depends on: actions.ts, turn.ts, and the rules each action calls.
 */
import type { Action } from './actions';
import type { GameContent } from './content';
import { barDevices, stepAside } from './devices';
import { meet } from './encounters';
import {
  endFightScene,
  fightOn,
  isOver,
  isTalkingInFight,
  leaveFight,
  startBattle,
  startFight,
} from './fights';
import { takeOff, wear } from './gear';
import { treat } from './medicine';
import { passMinutes } from './passTime';
import { pet } from './animals';
import { usePoint } from './points';
import { followQuest } from './quests';
import { greet, remark } from './remarks';
import { talk } from './residents';
import { choose } from './scene';
import type { GameState } from './state';
import { setOut, sleep, travelOn, turnBack } from './travel';
import { settleStory } from './story';
import { playTurn, type Turn } from './turn';
import { walk } from './walking';

/**
 * What the player is doing. "film" is words between the black bars, "reading"
 * a paper, "called" the moment before a fight that a scene led to, and "ending"
 * the end of the Prologue.
 */
export type Mode =
  | 'over'
  | 'fight'
  | 'film'
  | 'reading'
  | 'called'
  | 'ending'
  | 'scene'
  | 'journey'
  | 'town'
  | 'wild';

/** What the player is doing now. Death, a fight, and a scene come before everything else. */
export function modeOf(state: GameState): Mode {
  if (isOver(state)) return 'over';
  // Someone may speak in the middle of a battle, which waits for the answer.
  if (state.fight) return isTalkingInFight(state) ? 'scene' : 'fight';
  // Whoever opens a paper reads it before the film that it leads to.
  if (state.reading !== null) return 'reading';
  if (state.film.length > 0) return 'film';
  if (state.call !== null || state.battle !== null) return 'called';
  if (state.scene) return 'scene';
  if (state.ending) return 'ending';
  if (state.journey) return 'journey';
  return state.inTown ? 'town' : 'wild';
}

/** The modes in which each action is possible. */
const ALLOWED: Readonly<Record<Action['type'], readonly Mode[]>> = {
  choose: ['scene'],
  'pass-time': ['town', 'wild', 'journey'],
  walk: ['town', 'wild', 'journey'],
  meet: ['town', 'wild', 'journey'],
  talk: ['town', 'wild', 'journey'],
  use: ['town', 'wild', 'journey'],
  'follow-quest': ['town', 'wild', 'journey', 'scene', 'fight'],
  pet: ['town'],
  greet: ['town', 'wild', 'journey'],
  remark: ['town', 'wild'],
  fight: ['town', 'wild', 'journey', 'called'],
  battle: ['town', 'wild', 'called'],
  watched: ['film'],
  read: ['reading', 'town', 'wild', 'journey'],
  'walk-on': ['ending'],
  wear: ['town', 'wild', 'journey'],
  'take-off': ['town', 'wild', 'journey'],
  'fight-on': ['fight'],
  'leave-fight': ['fight'],
  treat: ['town', 'wild', 'journey'],
  'set-out': ['town'],
  'travel-on': ['journey'],
  'turn-back': ['journey'],
  sleep: ['journey', 'town', 'wild'],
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
  return playTurn(state, content, (turn) => {
    // Games in the same world share its land, so it is told first which doors are shut in this one.
    barDevices(turn.state, content);
    perform(turn, action);
    if (!isOver(turn.state)) settleStory(turn);
    // In a fight everyone stays where the fight has them.
    if (turn.state.fight) barDevices(turn.state, content);
    else stepAside(turn);
  });
}

/** Opens a paper that was read before, or closes the one that is open. */
function readAgain({ state }: Turn, paperId: string | null): void {
  if (paperId !== null && !Object.hasOwn(state.papers, paperId)) {
    throw new Error(`Nobody has the paper "${paperId}".`);
  }
  state.reading = paperId;
}

/** Runs the rules for an action. */
function perform(turn: Turn, action: Action): void {
  switch (action.type) {
    case 'choose':
      choose(turn, action.choiceId);
      return endFightScene(turn);
    case 'set-out':
      return setOut(turn, action.to);
    case 'walk':
      return walk(turn, action.x, action.z);
    case 'pass-time':
      return passMinutes(turn, action.minutes);
    case 'meet':
      return meet(turn, action.encounterId, action.by);
    case 'talk':
      return talk(turn, action.residentId, action.by);
    case 'use':
      return usePoint(turn, action.pointId, action.by);
    case 'follow-quest':
      return followQuest(turn, action.questId);
    case 'watched':
      turn.state.film.shift();
      return;
    case 'read':
      return readAgain(turn, action.paperId);
    case 'wear':
      return wear(turn, action.gearId, action.by);
    case 'take-off':
      return takeOff(turn, action.slot, action.by);
    case 'walk-on':
      turn.state.ending = false;
      return;
    case 'pet':
      return pet(turn, action.animalId, action.by);
    case 'greet':
      return greet(turn, action.personId);
    case 'remark':
      return remark(turn, action.around, action.pace);
    case 'fight':
      return startFight(turn, action.bandId, action.by, action.things, action.places);
    case 'battle':
      return startBattle(turn, action);
    case 'fight-on':
      return fightOn(turn, action.action);
    case 'leave-fight':
      return leaveFight(turn);
    case 'treat':
      return treat(turn, action.characterId, action.injuryId);
    case 'travel-on':
      return travelOn(turn);
    case 'turn-back':
      return turnBack(turn);
    case 'sleep':
      return sleep(turn);
  }
}
