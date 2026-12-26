/**
 * Medicine: how wounds and injuries heal with time, and how treating them
 * helps. Which injuries there are is data (fight/injuries.ts); a fight only
 * leaves them behind. See docs/design/combat.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts, turn.ts, character.ts,
 * party.ts; state.ts (type).
 */
import {
  lookup,
  maxHealth,
  practise,
  rollTest,
  chanceOfSuccess,
  type Character,
} from './character';
import type { GameContent } from './content';
import { bestAt, partyMembers } from './party';
import type { GameState } from './state';
import { DAY } from './time';
import { notice, type Turn } from './turn';

/** Hours for one point of health to come back by itself. */
const HOURS_PER_HEALTH = 2;
/** How many times faster a treated injury heals. */
const TREATED = 3;
/** What dressing an injury is tested against. */
const DIFFICULTY = { usual: 9, severe: 13 } as const;
/** What the one who does it learns. */
const PRACTICE = 4;

/** Gives someone an injury. Having it already makes it as bad as new. */
export function injure(content: GameContent, character: Character, injuryId: string): void {
  const { days } = lookup(content.injuries, injuryId, 'injury');
  character.injuries = [
    ...character.injuries.filter((i) => i.id !== injuryId),
    { id: injuryId, hoursLeft: days * DAY, treated: false },
  ];
}

/** One hour of healing for everyone in the party. */
export function healForAnHour(turn: Turn): void {
  const { state, content } = turn;
  for (const member of partyMembers(state)) {
    if (state.hour % HOURS_PER_HEALTH === 0 && member.health > 0) {
      member.health = Math.min(maxHealth(member), member.health + 1);
    }
    for (const injury of member.injuries) injury.hoursLeft -= injury.treated ? TREATED : 1;
    const healed = member.injuries.filter((i) => i.hoursLeft <= 0);
    if (healed.length === 0) continue;
    member.injuries = member.injuries.filter((i) => i.hoursLeft > 0);
    for (const { id } of healed) {
      const { name } = lookup(content.injuries, id, 'injury');
      notice(turn, `${member.name} has healed: ${name.toLowerCase()}.`);
    }
  }
}

/** The chance, in percent, that treating an injury works. The party's best at it does it. */
export function treatmentChance(state: GameState, content: GameContent, injuryId: string): number {
  const { severe } = lookup(content.injuries, injuryId, 'injury');
  return chanceOfSuccess(
    bestAt(state, content, 'medicine').bonus,
    DIFFICULTY[severe ? 'severe' : 'usual'],
  );
}

/** Dresses an injury with a bandage, which is used up either way. */
export function treat(turn: Turn, characterId: string, injuryId: string): void {
  const { state, content, dice } = turn;
  const patient = partyMembers(state).find((m) => m.id === characterId);
  const injury = patient?.injuries.find((i) => i.id === injuryId);
  if (!patient || !injury) throw new Error('There is no such injury to treat.');
  if (injury.treated) throw new Error('That has been treated already.');
  if (state.supplies.bandages < 1) throw new Error('There are no bandages left.');
  state.supplies.bandages -= 1;
  const { name, severe } = lookup(content.injuries, injuryId, 'injury');
  const { character: healer, bonus } = bestAt(state, content, 'medicine');
  practise(healer, 'medicine', PRACTICE);
  injury.treated = rollTest(dice, bonus, DIFFICULTY[severe ? 'severe' : 'usual']);
  notice(
    turn,
    injury.treated
      ? `${name}: cleaned and bound. It will heal much sooner.`
      : `${name}: the bandage does not hold. It will have to heal by itself.`,
  );
}
