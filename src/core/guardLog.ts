/**
 * What became of the guards of places (guards.ts). It is apart from them so
 * that conditions, which guards themselves have, can ask about it.
 *
 * Depends on: schema.ts (Zod), ids.ts; state.ts (type).
 */
import { idSchema } from './ids';
import { z } from './schema';
import type { GameState } from './state';

/** Schema for what became of the guards that were met. */
export const guardsStateSchema = z.record(
  idSchema,
  z.strictObject({
    dead: z.array(idSchema).max(16).describe('Which of them are dead.'),
    beaten: z.int().min(0).nullable().describe('The hour they were beaten, if they were.'),
    spoke: z.boolean().describe('Whether they have said what they had to say.'),
    away: z.boolean().describe('Whether a fight parted them, and they are not back yet.'),
  }),
);
type GuardState = z.infer<typeof guardsStateSchema>[string];

/** What became of some guards, if they were ever met. */
export function knownOf(state: GameState, guardId: string): GuardState | undefined {
  return Object.hasOwn(state.guards, guardId) ? state.guards[guardId] : undefined;
}

/** Whether some guards were beaten. */
export function areBeaten(state: GameState, guardId: string): boolean {
  return typeof knownOf(state, guardId)?.beaten === 'number';
}

/** The state of some guards, made if there was none. */
export function noteOf(state: GameState, guardId: string): GuardState {
  return (state.guards[guardId] ??= { dead: [], beaten: null, spoke: false, away: false });
}
