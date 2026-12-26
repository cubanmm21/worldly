/**
 * The story moving on by itself: chapters that begin, and cues, which happen
 * once as soon as something holds. After every action, whatever has become due
 * happens, until nothing more is. How to write them is in
 * docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, effects.ts,
 * applyEffects.ts, devices.ts, guards.ts, quests.ts, scene.ts; turn.ts and state.ts (types).
 */
import { applyEffects } from './applyEffects';
import { allHold, conditionSchema } from './conditions';
import { settleDevices } from './devices';
import { effectSchema } from './effects';
import { hailByGuards, postGuards } from './guards';
import { idSchema } from './ids';
import { settleQuests } from './quests';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import type { Turn } from './turn';

/** How often one thing may lead to the next after a single action. More would be a loop in the data. */
const MOST_ROUNDS = 30;

const conditions = z.array(conditionSchema).min(1);
const effects = z.array(effectSchema).min(1).optional();

/** Schema for one chapter. */
export const chapterSchema = z
  .strictObject({
    id: idSchema.describe('Unique chapter ID.'),
    title: z.string().min(1).max(60).describe('Its name, for those who write the story.'),
    when: conditions
      .optional()
      .describe('It begins once all of these hold. The first chapter needs none.'),
    effects: effects.describe('What happens as it begins.'),
  })
  .describe('A chapter. They come in the order of the file, and the story never goes back.');
/** A chapter of the story. */
export type Chapter = z.infer<typeof chapterSchema>;

/** Schema for one cue. */
export const cueSchema = z
  .strictObject({
    id: idSchema.describe('Unique cue ID, e.g. "smoke-over-ashfield".'),
    when: conditions.describe('It happens as soon as all of these hold, and never again.'),
    effects: effects.describe('What changes.'),
    waits: z
      .literal(true)
      .optional()
      .describe('It waits until nobody talks or fights. One with a scene always does.'),
    sceneId: idSchema
      .optional()
      .describe('The scene that begins. The cue then waits until nobody talks or fights.'),
  })
  .refine((c) => c.effects ?? c.sceneId, 'It needs "effects" or a "sceneId".')
  .describe('Something that happens by itself, once.');
/** Something that happens by itself, once. */
export type Cue = z.infer<typeof cueSchema>;

/** Whether a new scene can begin now. */
function isFree(state: GameState): boolean {
  return (
    !state.scene && !state.fight && state.call === null && state.battle === null && !state.ending
  );
}

/** Lets happen whatever has become due. */
export function settleStory(turn: Turn): void {
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const moved = [settleDevices(turn), settleQuests(turn)].includes(true);
    if (!settleChapter(turn) && !settleCue(turn) && !moved) break;
  }
  if (turn.state.fight) return;
  postGuards(turn);
  if (isFree(turn.state)) hailByGuards(turn);
}

/** Begins the next chapter if it is time. */
function settleChapter(turn: Turn): boolean {
  const { state, content } = turn;
  const chapters = Object.values(content.chapters);
  const next = chapters[chapters.findIndex((c) => c.id === state.chapter) + 1];
  if (!next || !allHold(next.when, state, content)) return false;
  state.chapter = next.id;
  applyEffects(turn, next.effects);
  return true;
}

/** Has the next cue happen that is due. */
function settleCue(turn: Turn): boolean {
  const { state, content } = turn;
  const cue = Object.values(content.cues).find(
    (c) =>
      !Object.hasOwn(state.cues, c.id) &&
      ((c.sceneId === undefined && !c.waits) || isFree(state)) &&
      allHold(c.when, state, content),
  );
  if (!cue) return false;
  state.cues[cue.id] = state.hour;
  applyEffects(turn, cue.effects);
  // Its own effects may have begun a fight. The scene is there when that is over.
  if (cue.sceneId !== undefined) startScene(turn, cue.sceneId);
  return true;
}
