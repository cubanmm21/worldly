/**
 * Applies effects: works out what each of effects.ts does to the game. It is
 * apart from them because the parts it reaches, such as walking and guards,
 * have data with effects of their own.
 *
 * Depends on: effects.ts (types), character.ts, companions.ts, deviceLog.ts, gear.ts, guards.ts, keepsakes.ts, party.ts,
 * passTime.ts, places.ts, questLog.ts, text.ts, time.ts, turn.ts, walking.ts.
 */
import {
  gainXp,
  lookup,
  maxHealth,
  PLAYER_ID,
  practise,
  SKILL_INFO,
  takeFirstCalling,
  type Character,
} from './character';
import { join, leave } from './companions';
import { setDevice } from './deviceLog';
import type { Effect } from './effects';
import { gain, loseGear } from './gear';
import { callGuards } from './guards';
import { countOf } from './keepsakes';
import { partyMembers, speakerOf } from './party';
import { passTime } from './passTime';
import { findPlace } from './places';
import { advanceQuest, doneTask, endQuest, questOf, startQuest } from './questLog';
import { hearOf } from './sites';
import { fillText } from './text';
import { clockAt, hoursUntil } from './time';
import { notice, type Turn } from './turn';
import { moveTo } from './walking';

/** The most pictures of a film that wait to be shown. */
const MOST_FILM = 16;
/** The most bandages or draughts the party can carry. */
const MOST_SUPPLIES = 99;

/** Applies a list of effects in order, for whoever is acting. A missing list does nothing. */
export function applyEffects(
  turn: Turn,
  effects: readonly Effect[] | undefined,
  who: Character = speakerOf(turn.state),
): void {
  for (const effect of effects ?? []) applyEffect(turn, effect, who);
}

/** How a notice names someone: the hero is "you". */
const tell = ({ id, givenName }: Character, you: string, they: string): string =>
  id === PLAYER_ID ? `You ${you}` : `${givenName} ${they}`;

/** Applies one effect to the turn's draft state. */
function applyEffect(turn: Turn, effect: Effect, who: Character): void {
  const { state } = turn;
  if ('setFlag' in effect) {
    state.flags[effect.setFlag] = state.hour;
  } else if ('clearFlag' in effect) {
    // Flags are a plain record in the save, so forgetting one removes its key.
    state.flags = Object.fromEntries(
      Object.entries(state.flags).filter(([flag]) => flag !== effect.clearFlag),
    );
  } else if ('silver' in effect) {
    const change = Math.max(effect.silver, -state.silver);
    state.silver += change;
    if (change > 0) notice(turn, `You gain ${change} silver.`);
    if (change < 0) notice(turn, `You lose ${-change} silver.`);
  } else if ('xp' in effect) {
    awardXp(turn, effect.xp);
  } else if ('practise' in effect) {
    const { skill, amount } = effect.practise;
    if (practise(who, skill, amount)) {
      const whose = who.id === PLAYER_ID ? 'Your' : `${who.givenName}'s`;
      notice(turn, `${whose} ${SKILL_INFO[skill].name} is now ${who.skills[skill].rank}.`);
    }
  } else if ('health' in effect) {
    const before = who.health;
    who.health = Math.max(Math.min(1, before), Math.min(maxHealth(who), before + effect.health));
    const change = who.health - before;
    if (change > 0) notice(turn, `${tell(who, 'recover', 'recovers')} ${change} health.`);
    if (change < 0) notice(turn, `${tell(who, 'lose', 'loses')} ${-change} health.`);
  } else if ('becomeClass' in effect) {
    takeFirstCalling(turn.content, who, effect.becomeClass);
    const { name } = lookup(turn.content.classes, effect.becomeClass, 'class');
    notice(turn, `${tell(who, 'are', 'is')} now a ${name}.`);
  } else if ('startQuest' in effect || 'advanceQuest' in effect) {
    const reached =
      'startQuest' in effect
        ? startQuest(turn, effect.startQuest, who.id)
        : advanceQuest(turn, effect.advanceQuest, effect.to, who.id);
    for (const stage of reached) applyEffects(turn, stage.effects, who);
  } else if ('doneTask' in effect) {
    if (!doneTask(turn, effect.of, effect.doneTask)) return;
    const task = questOf(turn.content, effect.of).optional?.find((t) => t.id === effect.doneTask);
    applyEffects(turn, task?.effects, who);
  } else if ('endQuest' in effect) {
    if (!endQuest(turn, effect.endQuest, effect.as) || effect.as !== 'done') return;
    applyEffects(turn, questOf(turn.content, effect.endQuest).reward, who);
  } else if ('hours' in effect) {
    passTime(turn, effect.hours);
  } else if ('untilHour' in effect) {
    const { untilHour } = effect;
    if (clockAt(state.hour).hour !== untilHour) passTime(turn, hoursUntil(state.hour, untilHour));
    state.minute = 0;
  } else if ('moveTo' in effect) {
    const spot = findPlace(state, turn.content, effect.moveTo);
    if (!spot) return;
    state.journey = null;
    moveTo(turn, spot.x, spot.z);
  } else if ('hearOf' in effect) {
    hearOf(state, turn.content, effect.hearOf);
  } else if ('device' in effect) {
    setDevice(state, effect.device, effect.becomes, who.id);
  } else if ('becomes' in effect) {
    state.places[effect.place] = effect.becomes;
  } else if ('fight' in effect) {
    callGuards(turn, effect.fight);
  } else if ('battle' in effect) {
    state.battle = { id: effect.battle, way: effect.way, site: effect.site };
  } else if ('count' in effect) {
    const { most } = lookup(turn.content.counters, effect.count, 'counter');
    const now = countOf(state, turn.content, effect.count) + effect.by;
    state.counters[effect.count] = Math.max(0, Math.min(most, now));
  } else if ('join' in effect) {
    join(turn, effect.join);
  } else if ('leave' in effect) {
    leave(turn, effect.leave);
  } else if ('gear' in effect) {
    gain(state, effect.gear);
    notice(turn, `Into the pack: ${lookup(turn.content.gear, effect.gear, 'gear').name}.`);
  } else if ('loseGear' in effect) {
    loseGear(state, effect.loseGear);
  } else if ('bandages' in effect) {
    supply(turn, 'bandages', effect.bandages);
  } else if ('draughts' in effect) {
    supply(turn, 'draughts', effect.draughts);
  } else if ('evidence' in effect) {
    const { name } = lookup(turn.content.evidence, effect.evidence, 'evidence');
    if (Object.hasOwn(state.evidence, effect.evidence)) return;
    state.evidence[effect.evidence] = { by: who.id, hour: state.hour };
    notice(turn, `In the ledger: ${name}.`);
  } else if ('loseEvidence' in effect) {
    state.evidence = Object.fromEntries(
      Object.entries(state.evidence).filter(([id]) => id !== effect.loseEvidence),
    );
  } else if ('read' in effect) {
    state.reading = effect.read;
    state.papers[effect.read] ??= { by: who.id, hour: state.hour };
  } else if ('film' in effect) {
    if (state.film.length >= MOST_FILM) return;
    const { film, title, at, view, stays, shows } = effect;
    const spot = at && findPlace(state, turn.content, at);
    const from = view && findPlace(state, turn.content, view.from);
    state.film.push({
      words: fillText(film, state, turn.content),
      ...(title !== undefined && { title: fillText(title, state, turn.content) }),
      ...(spot && { x: spot.x, z: spot.z }),
      ...(from && {
        view: {
          ...{ x: from.x, z: from.z, high: view.high },
          ...{ aim: view.aim, lens: view.lens, drift: view.drift },
        },
      }),
      ...(stays !== undefined && { stays }),
      ...(shows !== undefined && { shows }),
    });
  } else if ('endPrologue' in effect) {
    state.ending = true;
  } else {
    unknownEffect(effect);
  }
}

/** Gives everyone in the party experience, and announces new levels. */
export function awardXp(turn: Turn, amount: number): void {
  for (const member of partyMembers(turn.state)) {
    if (gainXp(turn.content, member, amount) > 0) {
      notice(turn, `${member.name} reaches level ${member.level}.`);
    }
  }
}

/** Gives or takes supplies. */
function supply(turn: Turn, what: 'bandages' | 'draughts', amount: number): void {
  const { supplies } = turn.state;
  const before = supplies[what];
  supplies[what] = Math.max(0, Math.min(MOST_SUPPLIES, before + amount));
  const change = supplies[what] - before;
  const words = Math.abs(change) === 1 ? what.slice(0, -1) : what;
  if (change > 0) notice(turn, `You get ${change} ${words}.`);
  if (change < 0) notice(turn, `You lose ${-change} ${words}.`);
}

/** Makes `applyEffect` exhaustive: TypeScript reports an error here if one is not handled. */
function unknownEffect(effect: never): never {
  throw new Error(`Unknown effect: ${JSON.stringify(effect)}`);
}
