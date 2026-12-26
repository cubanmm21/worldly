/**
 * Points: things in the world to look at, open, take, or pull. A point names
 * something that already stands there (a chest of a site, the well of a town),
 * a word for what one does with it, and what comes of it: a scene, effects, or
 * a line of words. How to write one is in docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, applyEffects.ts, conditions.ts, devices.ts, effects.ts, party.ts,
 * places.ts, said.ts, scene.ts, text.ts, turn.ts; content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { applyEffects } from './applyEffects';
import { deviceOffers, noteUse, workDevice, type Offer } from './devices';
import { effectSchema } from './effects';
import { idSchema, nameSchema } from './ids';
import { memberOf } from './party';
import { findPlace, placeSchema, type Spot } from './places';
import { deedSchema } from './said';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { fillText } from './text';
import { notice, type Turn } from './turn';

/** How near the party must be to a point to use it, in metres. */
export const POINT_REACH = 4.5;

/** Schema for one point. */
export const pointSchema = z
  .strictObject({
    id: idSchema.describe('Unique point ID, e.g. "quarry-lever".'),
    name: nameSchema.describe('What it is, e.g. "The lever". Shown when a scene is with it.'),
    does: z.string().min(1).max(40).describe('What E does there, e.g. "Pull the lever".'),
    place: placeSchema.describe('Where one stands to use it.'),
    when: z
      .array(conditionSchema)
      .min(1)
      .optional()
      .describe('It can only be used while all of these hold.'),
    once: z.literal(true).optional().describe('It can be used only once, by anyone.'),
    says: z
      .string()
      .min(1)
      .max(200)
      .optional()
      .describe('A line told at the side of the screen. May use {placeholders}.'),
    effects: z.array(effectSchema).min(1).optional().describe('What it changes.'),
    sceneId: idSchema.optional().describe('The scene that begins, after the effects.'),
  })
  .refine((p) => p.says ?? p.effects ?? p.sceneId, 'It needs "says", "effects", or a "sceneId".')
  .describe('Something in the world to look at, open, take, or pull.');
/** Something in the world to look at, open, take, or pull. */
export type Point = z.infer<typeof pointSchema>;

/** Schema for the points that were used, with who used each first. */
export const usedSchema = z.record(idSchema, deedSchema);

/**
 * A point that can be used now, and where it is. Something to do with a device
 * (devices.ts) has the same shape and is used in the same way.
 */
export type PointPlace = (Spot & { readonly point: Point; readonly device?: never }) | Offer;

/** Every point that can be used now, and everything that can be done with devices. */
export function pointPlaces(state: GameState, content: GameContent): PointPlace[] {
  const points = Object.values(content.points).flatMap((point) => {
    if (point.once && Object.hasOwn(state.used, point.id)) return [];
    if (!allHold(point.when, state, content)) return [];
    const spot = findPlace(state, content, point.place);
    return spot ? [{ point, ...spot }] : [];
  });
  return [...points, ...deviceOffers(state, content)];
}

/** Uses a point that someone of the party stands beside. */
export function usePoint(turn: Turn, pointId: string, by?: string): void {
  const { state, content } = turn;
  const who = memberOf(state, by);
  const place = pointPlaces(state, content).find((p) => p.point.id === pointId);
  if (!place) throw new Error(`There is no "${pointId}" to use now.`);
  const { x, z } = state.position;
  if ((place.x - x) ** 2 + (place.z - z) ** 2 > POINT_REACH ** 2) {
    throw new Error('That is too far away.');
  }
  const { says, effects, sceneId } = place.point;
  if (!place.device) state.used[pointId] ??= { by: who.id, hour: state.hour };
  else if (!workDevice(turn, place, who)) return;
  if (says !== undefined) notice(turn, fillText(says, state, content));
  applyEffects(turn, effects, who);
  if (sceneId !== undefined) {
    const partner = place.device
      ? { kind: 'device' as const, id: place.device.id }
      : { kind: 'point' as const, id: pointId };
    startScene(turn, sceneId, { by: who.id, with: partner });
  }
  if (place.device) noteUse(turn, place, who);
}
