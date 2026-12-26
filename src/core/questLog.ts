/**
 * The quest log: which quests are under way, how far each has come, and how
 * those that are over ended. What a quest is made of is in quests.ts; this file
 * keeps the state, so that effects and conditions can use it without knowing more.
 *
 * Depends on: schema.ts (Zod), ids.ts, said.ts, turn.ts; quests.ts, content.ts
 * and state.ts (types).
 */
import type { GameContent } from './content';
import { idSchema } from './ids';
import type { Quest, Stage } from './quests';
import { deedSchema } from './said';
import { z } from './schema';
import type { GameState } from './state';
import { notice, type Turn } from './turn';

/** The ways a quest can end. */
export const ENDINGS = ['done', 'failed'] as const;
/** A way a quest can end. */
export type Ending = (typeof ENDINGS)[number];

const hour = z.int().min(0);

/** Schema for one quest that was begun. */
export const questStateSchema = z.strictObject({
  began: deedSchema.describe('Who took it on, and when.'),
  stage: idSchema.describe('The stage it is at, or was at when it ended.'),
  reached: z.record(idSchema, hour).describe('Every stage it came to, with the hour.'),
  tasks: z.record(idSchema, hour).describe('The optional tasks that were done, with the hour.'),
  ended: z.strictObject({ how: z.enum(ENDINGS), hour }).nullable(),
});
/** One quest that was begun. */
export type QuestState = z.infer<typeof questStateSchema>;

/** Schema for every quest that was begun. */
export const questLogSchema = z.record(idSchema, questStateSchema);

/** What is known of a quest, or undefined if it never began. */
export function questState(state: GameState, questId: string): QuestState | undefined {
  return Object.hasOwn(state.quests, questId) ? state.quests[questId] : undefined;
}

/** A quest of this version of the game. Throws if there is none. */
export function questOf(content: GameContent, questId: string): Quest {
  const quest = Object.hasOwn(content.quests, questId) ? content.quests[questId] : undefined;
  if (!quest) throw new Error(`Unknown quest "${questId}".`);
  return quest;
}

/** Whether a quest was begun and is not over. */
export function isUnderWay(state: GameState, questId: string): boolean {
  return questState(state, questId)?.ended === null;
}

/** Begins a quest, unless it began before. Returns the stages it came to. */
export function startQuest(turn: Turn, questId: string, by: string): Stage[] {
  const { state, content } = turn;
  if (questState(state, questId)) return [];
  const { title, kind, stages } = questOf(content, questId);
  const [first] = stages;
  if (!first) return [];
  state.quests[questId] = {
    began: { by, hour: state.hour },
    stage: first.id,
    reached: { [first.id]: state.hour },
    tasks: {},
    ended: null,
  };
  const followed = state.followed === null ? undefined : content.quests[state.followed];
  if (!followed || (kind === 'main' && followed.kind !== 'main')) state.followed = questId;
  notice(turn, `New quest: ${title}.`);
  return [first];
}

/**
 * Moves a quest on to a stage, and begins it first if need be. A quest never
 * goes back, and one that is over stays so. Returns the stages it came to.
 */
export function advanceQuest(turn: Turn, questId: string, to: string, by: string): Stage[] {
  const { state, content } = turn;
  const { stages } = questOf(content, questId);
  const began = startQuest(turn, questId, by);
  const quest = questState(state, questId);
  const next = stages.findIndex((s) => s.id === to);
  const stage = stages[next];
  if (!quest || quest.ended || !stage) return began;
  if (next <= stages.findIndex((s) => s.id === quest.stage)) return began;
  quest.stage = to;
  quest.reached[to] = state.hour;
  return [...began, stage];
}

/** Marks an optional task as done. Returns whether that is new. */
export function doneTask(turn: Turn, questId: string, taskId: string): boolean {
  const quest = questState(turn.state, questId);
  if (!quest || quest.ended || Object.hasOwn(quest.tasks, taskId)) return false;
  quest.tasks[taskId] = turn.state.hour;
  return true;
}

/** Ends a quest that is under way. Returns whether it did. */
export function endQuest(turn: Turn, questId: string, how: Ending): boolean {
  const { state, content } = turn;
  const quest = questState(state, questId);
  if (!quest || quest.ended) return false;
  quest.ended = { how, hour: state.hour };
  notice(turn, `Quest ${how}: ${questOf(content, questId).title}.`);
  if (state.followed === questId) {
    const others = Object.keys(state.quests).filter((id) => isUnderWay(state, id));
    const main = others.filter((id) => content.quests[id]?.kind === 'main').at(-1);
    state.followed = main ?? others.at(-1) ?? null;
  }
  return true;
}
