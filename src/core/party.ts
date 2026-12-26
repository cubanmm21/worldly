/**
 * The party: the player and whoever travels with them, and who among them is
 * acting. Nothing here assumes that the player is the one who acts: any
 * member may belong to another player (docs/design/coop.md).
 *
 * Depends on: character.ts; state.ts and content.ts (types).
 */
import { lookup, skillBonus, type Character, type Skill } from './character';
import type { GameContent } from './content';
import type { GameState } from './state';

/** The most in one party, with the player. */
export const MOST_IN_PARTY = 4;

/** What a companion can be to the party. */
export const COMPANION_STATES = ['with', 'away', 'dead'] as const;
/** What a companion can be to the party. */
type CompanionState = (typeof COMPANION_STATES)[number];

/** Whether another can join. */
export function hasRoom({ party }: Pick<GameState, 'party'>): boolean {
  return party.length < MOST_IN_PARTY;
}

/** Whether a companion is with the party, was with it and is away, or died with it. */
export function companionIs(state: GameState, id: string, what: CompanionState): boolean {
  const known = Object.hasOwn(state.companions, id) ? state.companions[id] : undefined;
  if (!known) return false;
  if (known.died !== null) return what === 'dead';
  return what === (state.party.includes(id) ? 'with' : 'away');
}

/** Everyone in the party, the player first. */
export function partyMembers(state: GameState): Character[] {
  return state.party.map((id) => lookup(state.characters, id, 'character'));
}

/** The main player's own character. */
export function playerOf(state: GameState): Character {
  const [first] = partyMembers(state);
  if (!first) throw new Error('The party is empty.');
  return first;
}

/** The member of the party with an ID, or the main player if none is given. Throws for others. */
export function memberOf(state: GameState, id?: string): Character {
  if (id === undefined) return playerOf(state);
  const member = partyMembers(state).find((m) => m.id === id);
  if (!member) throw new Error(`"${id}" is not in the party.`);
  return member;
}

/** Whoever leads the conversation under way, or the main player if there is none. */
export function speakerOf(state: GameState): Character {
  const speaker = state.scene && partyMembers(state).find((m) => m.id === state.scene?.speakerId);
  return speaker ?? playerOf(state);
}

/**
 * Who takes part when someone talks or tries something: they, and those of the
 * party who are with them. For now that is the whole party, which walks together.
 */
export function thoseWith(state: GameState, who: Character): Character[] {
  return [who, ...partyMembers(state).filter((m) => m.id !== who.id)];
}

/** The one with the best total in a skill among those with someone, with their rank and bonus. */
export function bestAt(
  state: GameState,
  content: GameContent,
  skill: Skill,
  who: Character = speakerOf(state),
): { character: Character; rank: number; bonus: number } {
  return thoseWith(state, who)
    .map((character) => ({
      character,
      rank: character.skills[skill].rank,
      bonus: skillBonus(content, character, skill),
    }))
    .reduce((best, next) => (next.bonus > best.bonus ? next : best));
}
