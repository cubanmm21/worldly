/**
 * The party: the player and whoever travels with them. For now that is only
 * the player; companions join in milestone M4.
 *
 * Depends on: character.ts; state.ts and content.ts (types).
 */
import { lookup, skillBonus, type Character, type Skill } from './character';
import type { GameContent } from './content';
import type { GameState } from './state';

/** Everyone in the party, the player first. */
export function partyMembers(state: GameState): Character[] {
  return state.party.map((id) => lookup(state.characters, id, 'character'));
}

/** The player's own character. */
export function playerOf(state: GameState): Character {
  const [first] = partyMembers(state);
  if (!first) throw new Error('The party is empty.');
  return first;
}

/** The party member with the best total in a skill, with their rank and bonus. */
export function bestAt(
  state: GameState,
  content: GameContent,
  skill: Skill,
): { character: Character; rank: number; bonus: number } {
  return partyMembers(state)
    .map((character) => ({
      character,
      rank: character.skills[skill].rank,
      bonus: skillBonus(content, character, skill),
    }))
    .reduce((best, next) => (next.bonus > best.bonus ? next : best));
}
