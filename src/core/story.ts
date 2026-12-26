/**
 * The story moving on by itself: after every action, whatever has become due
 * happens, until nothing more is.
 *
 * Depends on: quests.ts; turn.ts (type).
 */
import { settleQuests } from './quests';
import type { Turn } from './turn';

/** How often one thing may lead to the next after a single action. More would be a loop in the data. */
const MOST_ROUNDS = 20;

/** Lets happen whatever has become due. */
export function settleStory(turn: Turn): void {
  for (let round = 0; round < MOST_ROUNDS; round++) {
    if (!settleQuests(turn)) return;
  }
}
