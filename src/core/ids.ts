/**
 * The shared format of IDs: content (scenes, skills, classes, items) and
 * things in a game (settlements, characters) all use it, so an ID can always
 * be stored, compared, and shown in an error safely.
 *
 * Depends on: schema.ts (Zod).
 */
import { z } from './schema';

/** Lowercase words joined by `-`, at most 64 characters, e.g. "search-the-shrine". */
export const ID_PATTERN = /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Schema for an ID. */
export const idSchema = z
  .string()
  .regex(ID_PATTERN, 'Use lowercase words joined by "-", at most 64 characters');

/** Names shown to the player: people, places, items. */
export const nameSchema = z.string().min(1).max(80);
