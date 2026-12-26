/**
 * The memory of who said what. A choice marked `once` is remembered with who
 * made it and when. It is then offered to nobody again, whoever speaks, and
 * people can be told apart by whether they are the one who said it
 * (docs/design/coop.md).
 *
 * Depends on: schema.ts (Zod), ids.ts; state.ts (type).
 */
import { idSchema } from './ids';
import { z } from './schema';
import type { GameState } from './state';

/** Schema for the name of a choice in a memory or a condition. */
export const saidKeySchema = z
  .string()
  .max(200)
  .regex(
    /^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/,
    'Write "<scene>/<passage>/<choice>", e.g. "resident-jake/blue/ask"',
  );

/** Schema for who did something, and when. */
export const deedSchema = z.strictObject({
  by: idSchema.describe('The member of the party who did it.'),
  hour: z.int().min(0).describe('The hour of the game.'),
});
/** Who did something, and when. */
export type Deed = z.infer<typeof deedSchema>;

/** Schema for every choice that was used up. */
export const saidSchema = z.record(saidKeySchema, deedSchema);

/** The name of a choice in the memory. */
export function saidKey(sceneId: string, passageId: string, choiceId: string): string {
  return `${sceneId}/${passageId}/${choiceId}`;
}

/** Who made a choice that can be made only once, or undefined if nobody has. */
export function whoSaid(state: GameState, key: string): Deed | undefined {
  return Object.hasOwn(state.said, key) ? state.said[key] : undefined;
}
