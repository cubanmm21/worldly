/**
 * Conditions: everything that can hold for a fighter for a while, with its name
 * and what it does in words. What each one changes is in the rule it changes:
 * odds.ts for blows, moving.ts for walking, turns.ts for what a turn begins with.
 *
 * In a file of its own because both abilities.ts and fight.ts need the list.
 *
 * Depends on: nothing.
 */

/** Everything that can hold for a fighter for a while. */
export const CONDITIONS = [
  'bleeding',
  'stunned',
  'prone',
  'guarding',
  'holding',
  'fleeing',
  'marked',
  'blinded',
  'pinned',
  'nimble',
  'drumming',
] as const;
/** The ID of a condition. */
export type ConditionId = (typeof CONDITIONS)[number];

/** Those that count down when a turn of the one who has them ends. */
export const UNTIL_TURNS_END = ['marked', 'blinded', 'pinned', 'nimble'] as const;

/** What each condition is called and does, for the screens. */
export const CONDITION_INFO: Readonly<Record<ConditionId, { name: string; about: string }>> = {
  bleeding: { name: 'Bleeding', about: 'Loses health at the start of each turn.' },
  stunned: { name: 'Stunned', about: 'Loses the next turn, and is easier to hit.' },
  prone: {
    name: 'Knocked down',
    about:
      'Easier to hit up close, harder from afar. Cannot strike at whoever walks away, and getting up takes half the movement.',
  },
  guarding: { name: 'On guard', about: 'Harder to hit until their next turn.' },
  holding: { name: 'Holding the line', about: 'Strikes and stops whoever tries to pass.' },
  fleeing: { name: 'Fleeing', about: 'Out of the fight once they are far enough from it.' },
  marked: {
    name: 'Weak spot known',
    about:
      'Easier to hit, armour does not help, one hit in four is critical, and their own blows are easier to avoid.',
  },
  blinded: {
    name: 'Blinded',
    about: 'Strikes and shoots badly, is easier to hit, and cannot strike at whoever walks away.',
  },
  pinned: { name: 'Pinned', about: 'Cannot walk, run, or jump on their next turn.' },
  nimble: { name: 'Light on their feet', about: 'Nobody gets to strike as they walk away.' },
  drumming: {
    name: 'Drumming',
    about: 'None of their side runs while the drum beats. Stunning or felling them stops it.',
  },
};
