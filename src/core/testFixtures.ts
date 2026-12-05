/**
 * Shared test data for core tests: a tiny scene and a helper that starts a
 * game in it. Used only by *.test.ts files; nothing in the game imports it.
 *
 * Depends on: scene.ts and state.ts (types and createGame).
 */
import type { Scene, SceneLibrary } from './scene';
import { createGame, type GameState } from './state';

/**
 * A small scene covering every kind of choice: a fixed "go to", a random
 * outcome with weights, and a choice that passes several turns.
 */
export const testScene: Scene = {
  id: 'test-scene',
  title: 'Test scene',
  start: 'start',
  passages: {
    start: {
      text: 'You stand at the start.',
      choices: [
        { id: 'go-left', text: 'Go left', goto: 'left' },
        {
          id: 'gamble',
          text: 'Toss a coin',
          random: [
            { passage: 'heads', weight: 1 },
            { passage: 'tails', weight: 3 },
          ],
        },
        { id: 'wait-long', text: 'Wait a long time', goto: 'start', turns: 5 },
      ],
    },
    left: { text: 'You went left.', choices: [{ id: 'back', text: 'Go back', goto: 'start' }] },
    heads: { text: 'Heads.', choices: [{ id: 'back', text: 'Go back', goto: 'start' }] },
    tails: { text: 'Tails.', choices: [{ id: 'back', text: 'Go back', goto: 'start' }] },
  },
};

/** A scene library holding only the test scene. */
export const testScenes: SceneLibrary = { [testScene.id]: testScene };

/** Starts a game in the test scene with the given seed. */
export function newTestGame(seed: string, characterName = 'Ada'): GameState {
  return createGame({ seed, characterName, startScene: testScene });
}
