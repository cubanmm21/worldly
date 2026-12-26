/**
 * Shared test data for core tests: a tiny scene, the real game data with that
 * scene added, and a helper that starts a game in it. Used only by *.test.ts
 * files; nothing in the game imports it.
 *
 * Depends on: content/gameData.ts, character.ts, content.ts, scene.ts, state.ts.
 */
import { gameData } from '../content/gameData';
import type { CharacterChoices } from './character';
import type { GameContent } from './content';
import type { Scene } from './scene';
import { createGame, type GameState } from './state';

/** A small scene covering every kind of outcome. */
export const testScene: Scene = {
  id: 'test-scene',
  title: 'Test scene in {place}',
  start: 'start',
  passages: {
    start: {
      text: 'You stand at the start, {name}.',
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
        {
          id: 'climb',
          text: 'Climb',
          test: { skill: 'athletics', difficulty: 15, success: 'heads', failure: 'tails' },
        },
        { id: 'wait-long', text: 'Wait a long time', goto: 'start', hours: 5 },
        { id: 'secret', text: 'Use the key', when: [{ flag: 'key' }], goto: 'left' },
        { id: 'leave', text: 'Leave', end: true },
      ],
    },
    left: {
      text: 'You went left.',
      effects: [{ setFlag: 'key' }, { silver: 5 }],
      choices: [{ id: 'back', text: 'Go back', goto: 'start' }],
    },
    heads: { text: 'Heads.', choices: [{ id: 'back', text: 'Go back', goto: 'start' }] },
    tails: { text: 'Tails.', choices: [{ id: 'back', text: 'Go back', goto: 'start' }] },
  },
};

/** The real game data, with the test scene added. */
export const testContent: GameContent = {
  ...gameData,
  scenes: { ...gameData.scenes, [testScene.id]: testScene },
};

/** A valid character for tests: an Alderman soldier. */
export const testCharacter: Omit<CharacterChoices, 'id'> = {
  name: 'Ada',
  cultureId: 'aldermark',
  classId: 'soldier',
  backgroundId: 'peddler',
  traits: ['kind', 'curious'],
  points: { might: 1, grace: 1, grit: 1, wits: 1, will: 1, charm: 1 },
};

/** Starts a game with the given seed, in a settlement with no scene open. */
export function newTestGame(seed: string): GameState {
  const game = createGame({ seed, character: testCharacter }, testContent);
  return { ...game, scene: null };
}

/** Starts a game that is reading the test scene. */
export function newSceneGame(seed: string): GameState {
  return { ...newTestGame(seed), scene: { sceneId: testScene.id, passageId: testScene.start } };
}
