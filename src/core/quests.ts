/**
 * Quests: what one is made of, what the journal and the screen say of it, and
 * where its marks are. Scenes and points begin, move on, and end quests with
 * effects; a stage can also be over by itself, once something holds. How far
 * each quest has come is kept by questLog.ts. How to write one is in
 * docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, applyEffects.ts, conditions.ts, effects.ts, places.ts,
 * questLog.ts, residents.ts, text.ts; content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { applyEffects } from './applyEffects';
import { effectSchema } from './effects';
import { idSchema } from './ids';
import { findPlace, placeFields, placeProblem } from './places';
import { isUnderWay, questOf, questState, type Ending } from './questLog';
import { residentPlace, sceneWith, type Resident } from './residents';
import type { Scene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { fillText } from './text';
import type { Turn } from './turn';

/** Schema for where a mark goes: a place, a person, or a point. */
export const targetSchema = z
  .strictObject({
    ...placeFields,
    person: idSchema.optional().describe('Or wherever this resident is.'),
    point: idSchema.optional().describe('Or where this point is.'),
  })
  .superRefine(({ person, point, ...place }, context) => {
    const others = Object.values(place).some((v) => v !== undefined);
    const message =
      person !== undefined || point !== undefined
        ? others || (person !== undefined && point !== undefined)
          ? 'Name only one of a "person", a "point", or a place.'
          : undefined
        : placeProblem(place, true);
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  })
  .describe('Where the mark on the map and in the world is.');
/** Where a mark goes. */
export type Target = z.infer<typeof targetSchema>;

const line = (max: number) => z.string().min(1).max(max);
const conditions = z.array(conditionSchema).min(1);

const stageSchema = z.strictObject({
  id: idSchema.describe('Unique within the quest.'),
  task: line(80).describe('What to do now, shown on screen, e.g. "Talk to the sergeant".'),
  journal: line(600).describe('What the journal says from here on. May use {name} and {hero}.'),
  where: targetSchema.optional(),
  doneWhen: conditions
    .optional()
    .describe(
      'Once all of these hold, the quest moves on to the next stage in the list by itself, or is done after the last.',
    ),
  effects: z.array(effectSchema).optional().describe('What happens when the quest gets here.'),
});
/** One step of a quest. */
export type Stage = z.infer<typeof stageSchema>;

const taskSchema = z.strictObject({
  id: idSchema.describe('Unique within the quest.'),
  task: line(80).describe('What could be done besides.'),
  from: idSchema
    .optional()
    .describe('The stage from which it is shown. From the start if left out.'),
  until: idSchema
    .optional()
    .describe('The stage from which it is too late: what was not done by then is no longer shown.'),
  doneWhen: conditions.optional().describe('It is done once all of these hold.'),
  effects: z.array(effectSchema).optional().describe('What it brings.'),
});

/** Schema for one quest. */
export const questSchema = z
  .strictObject({
    id: idSchema.describe('Unique quest ID.'),
    title: line(60).describe('Its name.'),
    kind: z.enum(['main', 'side']).describe('Whether the main story needs it.'),
    giver: idSchema
      .optional()
      .describe('The resident who gives it. They have a mark while they have it to give.'),
    secret: z.literal(true).optional().describe('The giver has no mark.'),
    stages: z
      .array(stageSchema)
      .min(1)
      .max(40)
      .describe('Its steps, in order. It never goes back.'),
    optional: z.array(taskSchema).max(10).optional().describe('What can be done besides.'),
    endings: z
      .strictObject({ done: line(600).optional(), failed: line(600).optional() })
      .optional()
      .describe('What the journal says once it is over.'),
    reward: z.array(effectSchema).optional().describe('What it brings once it is done.'),
  })
  .superRefine(({ stages, optional = [] }, context) => {
    for (const list of [stages, optional]) {
      const ids = list.map((s) => s.id);
      const twice = ids.find((id, i) => ids.indexOf(id) !== i);
      if (twice === undefined) continue;
      context.addIssue({ code: 'custom', message: `The ID "${twice}" is used twice.` });
    }
    for (const { id, from, until } of optional) {
      for (const stage of [from, until]) {
        if (stage === undefined || stages.some((s) => s.id === stage)) continue;
        const message = `The task "${id}" names the stage "${stage}", which does not exist.`;
        context.addIssue({ code: 'custom', message });
      }
    }
  })
  .describe('A quest.');
/** A quest. */
export type Quest = z.infer<typeof questSchema>;

/** A quest as the journal shows it, with all text filled in. */
export interface QuestView {
  readonly id: string;
  readonly title: string;
  readonly kind: Quest['kind'];
  /** The name of whoever gave it. */
  readonly giver?: string;
  /** What the journal tells of it, the newest last. */
  readonly story: readonly string[];
  /** What to do now. Undefined once it is over. */
  readonly task?: string;
  readonly optional: readonly { readonly task: string; readonly done: boolean }[];
  readonly ended?: Ending;
  /** Whether its marks are shown. */
  readonly followed: boolean;
}

/** Every quest that was begun: those under way first, main ones before others, the newest first. */
export function questViews(state: GameState, content: GameContent): QuestView[] {
  const order = (v: QuestView): number => (v.ended ? 2 : 0) + (v.kind === 'main' ? 0 : 1);
  return Object.keys(state.quests)
    .reverse()
    .flatMap((id) => questView(state, content, id) ?? [])
    .sort((a, b) => order(a) - order(b));
}

/** A quest as the journal shows it, or undefined if it never began or no longer exists. */
export function questView(
  state: GameState,
  content: GameContent,
  questId: string,
): QuestView | undefined {
  const quest = Object.hasOwn(content.quests, questId) ? content.quests[questId] : undefined;
  const log = questState(state, questId);
  if (!quest || !log) return undefined;
  const fill = (text: string): string => fillText(text, state, content);
  const { id, title, kind, stages, optional = [], endings } = quest;
  const at = stages.findIndex((s) => s.id === log.stage);
  const now = stages[at];
  /** Whether the quest has come as far as a stage. */
  const isPast = (stage: string): boolean => stages.findIndex((s) => s.id === stage) <= at;
  const giver = quest.giver === undefined ? undefined : content.residents[quest.giver]?.name;
  const last = log.ended ? endings?.[log.ended.how] : undefined;
  return {
    id,
    title,
    kind,
    ...(giver !== undefined && { giver }),
    story: [
      ...stages.filter((s) => Object.hasOwn(log.reached, s.id)).map((s) => fill(s.journal)),
      ...(last === undefined ? [] : [fill(last)]),
    ],
    ...(!log.ended && now && { task: fill(now.task) }),
    optional: optional
      .filter((t) => t.from === undefined || isPast(t.from))
      .map((t) => ({ ...t, done: Object.hasOwn(log.tasks, t.id) }))
      .filter((t) => t.done || t.until === undefined || !isPast(t.until))
      .map(({ task, done }) => ({ task: fill(task), done })),
    ...(log.ended && { ended: log.ended.how }),
    followed: state.followed === id,
  };
}

/** Where the quest that is followed leads now. */
export interface Goal {
  readonly x: number;
  readonly z: number;
  /** What to do there. */
  readonly task: string;
  /** Whoever it leads to, who may be walking about. */
  readonly personId?: string;
}

/** Where the quest that is followed leads, if it says so and this world has the place. */
export function goalOf(state: GameState, content: GameContent): Goal | undefined {
  if (state.followed === null || !isUnderWay(state, state.followed)) return undefined;
  const { stages } = questOf(content, state.followed);
  const stage = stages.find((s) => s.id === questState(state, state.followed ?? '')?.stage);
  if (!stage?.where) return undefined;
  const { person, point, ...place } = stage.where;
  const task = fillText(stage.task, state, content);
  if (person !== undefined) {
    const resident = content.residents[person];
    const at = resident && residentPlace(state, content, resident);
    return at && { x: at.x, z: at.z, task, personId: person };
  }
  const named = point === undefined ? undefined : content.points[point]?.place;
  // Safe to make anew each time: it is looked up only when the game changes.
  const at = findPlace(state, content, point === undefined ? place : (named ?? place));
  return at && { x: at.x, z: at.z, task };
}

/** Whether a resident has a quest to give now, and says so with a mark. */
export function hasQuestToGive(
  state: GameState,
  content: GameContent,
  resident: Resident,
): boolean {
  const given = Object.values(content.quests).filter(
    (q) => q.giver === resident.id && !q.secret && !questState(state, q.id),
  );
  if (given.length === 0) return false;
  const sceneId = sceneWith(state, content, resident);
  const scene = sceneId === undefined ? undefined : content.scenes[sceneId];
  return scene !== undefined && given.some((q) => startsQuest(scene, q.id));
}

/** Whether a quest can begin in a scene. */
function startsQuest(scene: Scene, questId: string): boolean {
  return Object.values(scene.passages).some((p) =>
    [p, ...p.choices].some((part) =>
      part.effects?.some((e) => 'startQuest' in e && e.startQuest === questId),
    ),
  );
}

/** Moves on every quest whose stage is over, and marks what was done besides. Returns whether any was. */
export function settleQuests(turn: Turn): boolean {
  const { state, content } = turn;
  let moved = false;
  for (const questId of Object.keys(state.quests)) {
    if (!isUnderWay(state, questId)) continue;
    const { stages, optional = [] } = questOf(content, questId);
    for (const { id, doneWhen } of optional) {
      if (Object.hasOwn(state.quests[questId]?.tasks ?? {}, id)) continue;
      if (!doneWhen || !allHold(doneWhen, state, content)) continue;
      applyEffects(turn, [{ doneTask: id, of: questId }]);
      moved = true;
    }
    const at = stages.findIndex((s) => s.id === state.quests[questId]?.stage);
    const doneWhen = stages[at]?.doneWhen;
    if (!doneWhen || !allHold(doneWhen, state, content)) continue;
    const next = stages[at + 1];
    applyEffects(turn, [
      next ? { advanceQuest: questId, to: next.id } : { endQuest: questId, as: 'done' },
    ]);
    moved = true;
  }
  return moved;
}

/** Follows a quest that is under way, so that its marks are shown, or none. */
export function followQuest(turn: Turn, questId: string | null): void {
  if (questId !== null && !isUnderWay(turn.state, questId)) {
    throw new Error(`The quest "${questId}" is not under way.`);
  }
  turn.state.followed = questId;
}
