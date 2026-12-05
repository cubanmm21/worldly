/**
 * Loads every scene file in src/content/scenes/ and checks it, once, at
 * startup. Loading this module throws if any scene has a problem; the same
 * checks run in CI (scenes.test.ts), so a broken scene never reaches players.
 *
 * Depends on: sceneSchema.ts (checks), core/scene.ts (types); Vite
 * (`import.meta.glob` with `?raw`, resolved at build time).
 */
import type { Scene, SceneLibrary } from '../core/scene';
import { checkScene } from './sceneSchema';

/** The scene every new game begins in. */
export const STARTING_SCENE_ID = 'crossroads';

/**
 * Checks scene files and builds the scene library. `files` maps file paths
 * (ending in `<scene id>.json`) to their text. Returns the scenes and every
 * problem found.
 */
export function loadScenes(files: Readonly<Record<string, string>>): {
  scenes: SceneLibrary;
  problems: string[];
} {
  const scenes: Record<string, Scene> = {};
  const problems: string[] = [];
  for (const [path, text] of Object.entries(files)) {
    const fileId = path.slice(path.lastIndexOf('/') + 1).replace(/\.json$/, '');
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      problems.push(`src/content/scenes/${fileId}.json is not valid JSON.`);
      continue;
    }
    const result = checkScene(data, fileId);
    problems.push(...result.problems);
    if (result.scene) {
      scenes[result.scene.id] = result.scene;
    }
  }
  return { scenes, problems };
}

const loaded = loadScenes(
  import.meta.glob<string>('./scenes/*.json', { eager: true, query: '?raw', import: 'default' }),
);
if (loaded.problems.length > 0) {
  throw new Error(`Scene files have problems:\n- ${loaded.problems.join('\n- ')}`);
}

/** Every scene in the game, by scene ID. */
export const scenes: SceneLibrary = loaded.scenes;

/** The scene new games begin in. */
export const startingScene: Scene = (() => {
  const scene = scenes[STARTING_SCENE_ID];
  if (!scene) {
    throw new Error(`The starting scene "${STARTING_SCENE_ID}" is missing.`);
  }
  return scene;
})();
