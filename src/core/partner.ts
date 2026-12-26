/**
 * Whom a conversation is with: a resident, an animal, someone who waited by the
 * road, a thing that was used, or a group on guard. The game keeps it with the
 * scene, for names and for the camera, and so that it survives saving.
 *
 * Depends on: schema.ts (Zod), ids.ts; content.ts and state.ts (types).
 */
import type { GameContent } from './content';
import { idSchema } from './ids';
import { z } from './schema';
import type { GameState } from './state';

/** The kinds of partner. "waiting" is an encounter, whose ID is only in the save. */
export const PARTNER_KINDS = ['person', 'animal', 'waiting', 'point', 'device', 'guard'] as const;

/** Schema for whom a conversation is with. */
export const partnerSchema = z.strictObject({ kind: z.enum(PARTNER_KINDS), id: idSchema });
/** Whom a conversation is with. */
export type Partner = z.infer<typeof partnerSchema>;

/** Who has the word in a passage, and their name, if they have one that is known. */
export interface Voice extends Partner {
  readonly name?: string;
}

/** Whom the conversation under way is with. */
export function partnerOf(state: GameState, content: GameContent): Voice | undefined {
  const partner = state.scene?.with;
  return partner ? named(partner, content) : undefined;
}

/** A partner with their name, if this version of the game knows them. */
export function named(partner: Partner, content: GameContent): Voice {
  const name = nameOf(partner, content);
  return name === undefined ? partner : { ...partner, name };
}

function nameOf({ kind, id }: Partner, content: GameContent): string | undefined {
  const table = {
    person: content.residents,
    animal: content.animals,
    waiting: {},
    point: content.points,
    device: content.devices,
    guard: content.guards,
  }[kind];
  // IDs come from saves, so only a table's own entries count.
  return Object.entries<{ readonly name: string }>(table).find(([key]) => key === id)?.[1].name;
}
