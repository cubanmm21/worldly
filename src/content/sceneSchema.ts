/**
 * Scene files: their schema and the checks run on them.
 *
 * Each file in src/content/scenes/ holds one scene (see core/scene.ts for what
 * scenes are). `checkScene` validates a file against the schema and then
 * checks the story's links: every choice leads to a passage that exists, and
 * every passage can be reached from the start. It is pure, so broken scenes
 * can be tested with made-up data.
 *
 * src/content/scene.schema.json, which editors use, is generated from
 * `sceneSchema` (see generated.test.ts).
 *
 * Depends on: core/schema.ts (Zod) and core/scene.ts (types, ID format).
 */
import { z } from '../core/schema';
import { STORY_ID_PATTERN, type Scene } from '../core/scene';

/** A scene, passage, or choice ID. */
const storyId = z
  .string()
  .regex(STORY_ID_PATTERN, 'Use lowercase words joined by "-", at most 64 characters');

/** Fields every choice has. */
const choiceFields = {
  id: storyId.describe('Identifies the choice within its passage, e.g. "search-the-shrine".'),
  text: z.string().min(1).max(200).describe('What the player reads, e.g. "Search the shrine".'),
  turns: z
    .int()
    .min(0)
    .max(1000)
    .optional()
    .describe('Turns that pass when this choice is made. Defaults to 1.'),
};

/** A choice that always leads to the same passage. */
const gotoChoice = z
  .strictObject({
    ...choiceFields,
    goto: storyId.describe('The passage this choice leads to.'),
  })
  .describe('A choice that always leads to the same passage.');

/** A choice whose result is picked at random. */
const randomChoice = z
  .strictObject({
    ...choiceFields,
    random: z
      .array(
        z.strictObject({
          passage: storyId.describe('A passage this choice can lead to.'),
          weight: z
            .int()
            .min(1)
            .max(1000)
            .describe('Relative chance: a weight of 2 is twice as likely as a weight of 1.'),
        }),
      )
      .min(2)
      .describe('Passages to pick from at random (using the seeded RNG), by weight.'),
  })
  .describe('A choice whose result is picked at random by weight.');

/** Schema for one passage. */
const passageSchema = z
  .strictObject({
    text: z
      .string()
      .min(1)
      .max(5000)
      .describe('The story text. Separate paragraphs with a blank line.'),
    choices: z
      .array(z.union([gotoChoice, randomChoice]))
      .min(1)
      .max(9)
      .describe('The choices offered after the text: 1 to 9.'),
  })
  .describe('One page of the scene: text and the choices that follow.');

/** Schema for a scene file. */
export const sceneSchema = z
  .strictObject({
    $schema: z.string().optional().describe("Path to this file's JSON Schema, for editors."),
    id: storyId.describe('Unique scene ID. Must match the file name, e.g. "crossroads".'),
    title: z.string().min(1).max(100).describe('Title shown above the text.'),
    start: storyId.describe('The passage the scene begins at.'),
    passages: z.record(storyId, passageSchema).describe('Every passage in the scene, by ID.'),
  })
  .describe('A Worldly scene: passages of story text linked by choices.');

// Compile-time check: anything the schema accepts is a valid core Scene.
const schemaFitsScene: (scene: z.infer<typeof sceneSchema>) => Scene = (scene) => scene;
void schemaFitsScene;

/** The result of checking a scene file. */
export interface SceneCheck {
  /** The scene, if it matched the schema (it may still have other problems). */
  readonly scene: Scene | undefined;
  /** Problems found, as readable sentences. Empty when all is well. */
  readonly problems: readonly string[];
}

/**
 * Checks scene file data. `fileId` is the file name without `.json`, which
 * must equal the scene ID.
 */
export function checkScene(data: unknown, fileId: string): SceneCheck {
  const where = `src/content/scenes/${fileId}.json`;
  const parsed = sceneSchema.safeParse(data);
  if (!parsed.success) {
    return {
      scene: undefined,
      problems: [`${where} does not match the scene schema:\n${z.prettifyError(parsed.error)}`],
    };
  }
  const { id, title, start, passages } = parsed.data;
  const scene: Scene = { id, title, start, passages };
  const problems: string[] = [];

  if (id !== fileId) {
    problems.push(`${where} has the ID "${id}"; it must match the file name.`);
  }
  if (!(start in passages)) {
    problems.push(`${where} starts at "${start}", which is not a passage.`);
  }

  for (const [passageId, passage] of Object.entries(passages)) {
    const seenChoices = new Set<string>();
    for (const choice of passage.choices) {
      if (seenChoices.has(choice.id)) {
        problems.push(
          `${where}: passage "${passageId}" has two choices with the ID "${choice.id}".`,
        );
      }
      seenChoices.add(choice.id);
      for (const target of targetsOf(choice)) {
        if (!(target in passages)) {
          problems.push(
            `${where}: choice "${choice.id}" in passage "${passageId}" leads to "${target}", which is not a passage.`,
          );
        }
      }
    }
  }

  for (const passageId of unreachable(scene)) {
    problems.push(`${where}: passage "${passageId}" cannot be reached from the start.`);
  }

  return { scene, problems };
}

/** The passages a choice can lead to. */
function targetsOf(choice: z.infer<typeof gotoChoice> | z.infer<typeof randomChoice>): string[] {
  return 'goto' in choice ? [choice.goto] : choice.random.map((option) => option.passage);
}

/** Passages that no chain of choices from the start can reach. */
function unreachable(scene: Scene): string[] {
  const reached = new Set<string>();
  const toVisit = [scene.start];
  for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
    const passage = scene.passages[next];
    if (reached.has(next) || !passage) continue;
    reached.add(next);
    for (const choice of passage.choices) {
      toVisit.push(...(choice.goto !== undefined ? [choice.goto] : []));
      toVisit.push(...(choice.random ?? []).map((option) => option.passage));
    }
  }
  return Object.keys(scene.passages).filter((id) => !reached.has(id));
}
