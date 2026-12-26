/**
 * Tells what happened in a fight in short, plain sentences, for the log and for
 * screen readers. Pure: one event in, one sentence out, or nothing for what is
 * told better by another event or by the screen itself.
 *
 * To tell of a new kind of event, add a case; the compiler asks for it.
 *
 * Depends on: names.ts; core/fight (types).
 */
import type { ConditionId, FightContent, FightEvent, Foil } from '../../core/fight';
import { inlineName, sentence, type Names } from './names';

/** Why a blow did not land, after "Ada misses the wolf". */
const FOILED: Readonly<Record<Foil, string>> = {
  cover: 'the cover takes it',
  shield: 'the shield turns it',
  parry: 'the blow is parried',
  guard: 'they were on guard',
  dark: 'lost in the dark',
  far: 'too long a shot',
  blind: 'half blind, they strike wide',
  dodge: 'they step aside',
};

/** What someone's gaining a condition is called. */
const GAINED: Readonly<Record<ConditionId, string>> = {
  bleeding: 'is bleeding',
  stunned: 'is stunned',
  prone: 'is knocked down',
  guarding: 'is on guard',
  holding: 'holds the line',
  fleeing: 'turns to flee',
  marked: 'has shown a weak spot',
  blinded: 'is blinded',
  pinned: 'is pinned to the spot',
  nimble: 'is light on their feet',
  drumming: 'beats the drum',
};

/** And losing it. The others end by themselves, and are not worth a line. */
const LOST: Readonly<Partial<Record<ConditionId, string>>> = {
  bleeding: 'has stopped bleeding',
  prone: 'gets up',
  blinded: 'can see again',
};

/** What hurts someone when nobody strikes them. */
const HURT: Readonly<Partial<Record<string, string>>> = {
  bleeding: 'from bleeding',
  fall: 'in the fall',
  collision: 'from the impact',
  water: 'in the water',
  burn: 'in the fire',
};

/** How the ending is told. */
const ENDED = {
  won: 'The fight is won.',
  lost: 'The fight is lost.',
  fled: 'The party got away.',
  yielded: 'The party laid down its arms.',
  parted: 'Both sides draw back.',
} as const;

/** A number of things, e.g. "1 turn" or "2 turns". */
export function count(number: number, thing: string): string {
  return `${String(number)} ${thing}${number === 1 ? '' : 's'}`;
}

/** What an event is called in a sentence, or undefined if it needs no words. */
export function tell(
  event: FightEvent,
  names: Names,
  content: Pick<FightContent, 'weapons' | 'abilities'>,
): string | undefined {
  const told = plainly(event, (id) => inlineName(names, id), content);
  return told === undefined ? undefined : sentence(told);
}

function plainly(
  event: FightEvent,
  name: (id: string | null) => string,
  content: Pick<FightContent, 'weapons' | 'abilities'>,
): string | undefined {
  switch (event.type) {
    case 'began':
      if (event.first === null) return 'The fight begins.';
      return event.first === 'party'
        ? 'The fight begins. They did not see you coming.'
        : 'An ambush! They act first.';
    case 'round':
      return `Round ${String(event.round)}.`;
    case 'turn':
      return undefined;
    case 'turn-lost':
      return event.why === 'stunned' ? `${name(event.who)} is too dazed to act.` : undefined;
    case 'moved':
      switch (event.manner) {
        case 'charge':
          return event.together ? undefined : `${name(event.who)} charges.`;
        case 'jump':
          return `${name(event.who)} jumps.`;
        case 'swim':
          return `${name(event.who)} swims.`;
        // Seen, not told: a line for every step would bury the rest.
        case 'walk':
        case 'run':
          return undefined;
      }
      break;
    case 'stopped':
      return `${name(event.by)} stops ${name(event.who)}.`;
    case 'struck': {
      const weapon = content.weapons[event.weapon];
      const doing = event.ranged ? 'hits' : weapon?.harm === 'bite' ? 'bites' : 'strikes';
      const how = weapon && !weapon.natural ? ` with the ${weapon.name.toLowerCase()}` : '';
      const start = event.opening ? `${name(event.target)} gives an opening: ` : '';
      const end = event.critical ? ' A critical hit!' : '';
      return `${start}${name(event.who)} ${doing} ${event.opening ? 'them' : name(event.target)}${how} for ${String(event.damage)}.${end}`;
    }
    case 'missed': {
      const start = event.opening ? `${name(event.target)} gives an opening, but ` : '';
      return `${start}${name(event.who)} misses ${event.opening ? 'them' : name(event.target)}: ${FOILED[event.by]}.`;
    }
    case 'shoved':
      return event.worked
        ? `${name(event.who)} shoves ${name(event.target)}.`
        : `${name(event.who)} shoves ${name(event.target)}, who stands firm.`;
    case 'pushed':
      // Who is dragged moves along with the one who drags them.
      return event.together && event.by !== null
        ? `${name(event.by)} drags ${name(event.who)} along.`
        : undefined;
    case 'collided': {
      const { into } = event;
      const what =
        into.kind === 'fighter' ? name(into.id) : into.kind === 'thing' ? into.name : 'the slope';
      return `${name(event.who)} crashes into ${what}.`;
    }
    case 'fell':
      return `${name(event.who)} falls ${count(Math.max(1, Math.round(event.height)), 'metre')}.`;
    case 'splashed':
      return `${name(event.who)} goes into deep water.`;
    case 'hurt':
      return `${name(event.who)} loses ${String(event.damage)} health${HURT[event.cause] ? ` ${HURT[event.cause] ?? ''}` : ''}.`;
    case 'condition': {
      const what = event.gained ? GAINED[event.condition] : LOST[event.condition];
      return what === undefined ? undefined : `${name(event.who)} ${what}.`;
    }
    case 'ability':
      return `${name(event.who)} uses ${content.abilities[event.ability]?.name ?? 'something'}.`;
    case 'resisted':
      return `It does not work on ${name(event.who)}.`;
    case 'switched': {
      const weapon = content.weapons[event.main ?? '']?.name.toLowerCase();
      return weapon === undefined
        ? `${name(event.who)} goes on with bare fists.`
        : `${name(event.who)} takes the ${weapon} in hand.`;
    }
    case 'healed':
      if (event.ability !== null) {
        return `${name(event.who)} gains ${String(event.amount)} health.`;
      }
      return event.by === event.who
        ? `${name(event.who)} drinks a draught and gains ${String(event.amount)} health.`
        : `${name(event.by)} gives ${name(event.who)} a draught, worth ${String(event.amount)} health.`;
    case 'downed':
      return event.by === null
        ? `${name(event.who)} goes down.`
        : `${name(event.by)} brings ${name(event.who)} down.`;
    case 'bled':
      return event.turnsLeft > 0
        ? `${name(event.who)} is bleeding out: ${count(event.turnsLeft, 'turn')} left.`
        : undefined;
    case 'steadied':
      return event.worked
        ? `${name(event.by)} stops ${name(event.who)} from bleeding.`
        : `${name(event.by)} cannot stop the bleeding of ${name(event.who)}.`;
    case 'rose':
      return event.alone
        ? `${name(event.who)} gets up again, by sheer will.`
        : `${name(event.who)} is back on their feet.`;
    case 'died':
      return `${name(event.who)} is dead.`;
    case 'yielded':
      return `${name(event.who)} yields.`;
    case 'escaped':
      return `${name(event.who)} gets away.`;
    // Seen, not told.
    case 'ground':
    case 'drummed':
    case 'entered':
      return undefined;
    case 'used':
      return event.does === 'save'
        ? `${name(event.who)} drags something out of the fire’s way.`
        : `${name(event.who)} throws the pen open.`;
    case 'stampede':
      return 'The goats run for it.';
    case 'stage':
      return `${event.goal}${/[.!?]$/.test(event.goal) ? '' : '.'}`;
    case 'said':
      return `${name(event.who)}: “${event.text}”`;
    case 'fated':
      return event.shielding === null
        ? undefined
        : `${name(event.who)} steps in front of ${name(event.shielding)}.`;
    case 'routed':
      return 'They break, and run.';
    case 'breathed':
      return 'There is a moment to breathe.';
    case 'ended':
      return event.ending.robbed
        ? 'The fight is lost. They only want what you carry.'
        : ENDED[event.ending.kind];
  }
}
