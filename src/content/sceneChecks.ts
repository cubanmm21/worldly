/**
 * Checks for scene files. `checkScene` validates a file against the schema
 * (core/scene.ts) and then checks the story itself: every choice leads
 * somewhere, every passage can be reached, the player can never be stuck, and
 * every {placeholder} exists. It is pure, so broken scenes can be tested with
 * made-up data. IDs of traits, classes, and other data are checked in
 * gameData.ts, which has them all.
 *
 * Depends on: core/schema.ts (Zod), core/scene.ts, core/text.ts.
 */
import { sceneSchema, type Choice, type Scene } from '../core/scene';
import { z } from '../core/schema';
import { unknownPlaceholders } from '../core/text';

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
  const scene = parsed.data;
  const { id, title, start, passages } = scene;
  const problems: string[] = [];

  if (id !== fileId) {
    problems.push(`${where} has the ID "${id}"; it must match the file name.`);
  }
  for (const first of [start, ...(scene.starts ?? []).map((s) => s.passage)]) {
    if (!(first in passages)) {
      problems.push(`${where} starts at "${first}", which is not a passage.`);
    }
  }
  const texts = [title];

  for (const [passageId, passage] of Object.entries(passages)) {
    const inPassage = `${where}: passage "${passageId}"`;
    texts.push(
      passage.text,
      ...(passage.versions ?? []).map((v) => v.text),
      ...passage.choices.map((c) => c.text),
    );
    if (passage.choices.every((c) => c.when !== undefined || c.once)) {
      problems.push(
        `${inPassage} needs a choice with no conditions and without "once", or the player can be stuck.`,
      );
    }
    const seenChoices = new Set<string>();
    for (const choice of passage.choices) {
      if (seenChoices.has(choice.id)) {
        problems.push(`${inPassage} has two choices with the ID "${choice.id}".`);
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
  for (const name of texts.flatMap(unknownPlaceholders)) {
    problems.push(`${where} uses the unknown placeholder {${name}}.`);
  }
  if (!Object.values(passages).some((p) => p.choices.some((c) => 'end' in c))) {
    problems.push(`${where} never ends: it needs a choice with "end": true.`);
  }
  return { scene, problems };
}

/** The passages a choice can lead to. */
export function targetsOf(choice: Choice): string[] {
  if ('goto' in choice) return [choice.goto];
  if ('random' in choice) return choice.random.map((option) => option.passage);
  if ('test' in choice) return [choice.test.success, choice.test.failure];
  if ('fight' in choice) return [choice.won, choice.otherwise ?? []].flat();
  return [];
}

/** Passages that no chain of choices from the start can reach. */
function unreachable(scene: Scene): string[] {
  const reached = new Set<string>();
  const toVisit = [scene.start, ...(scene.starts ?? []).map((s) => s.passage)];
  for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
    const passage = scene.passages[next];
    if (reached.has(next) || !passage) continue;
    reached.add(next);
    toVisit.push(...passage.choices.flatMap(targetsOf));
  }
  return Object.keys(scene.passages).filter((id) => !reached.has(id));
}
