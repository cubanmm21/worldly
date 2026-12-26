/**
 * Shared test data for core tests: a tiny scene, the real game data with that
 * scene added, and a helper that starts a game in it. Used only by *.test.ts
 * files; nothing in the game imports it.
 *
 * Depends on: content/gameData.ts, character.ts, content.ts, scene.ts, state.ts.
 */
import { gameData } from '../content/gameData';
import { randomAppearance } from './appearance';
import { PLAYER_ID, type CharacterChoices } from './character';
import type { GameContent } from './content';
import { Dice } from './dice';
import { seedRng } from './rng';
import type { Scene } from './scene';
import { playTurn } from './turn';
import { moveTo, squareOf } from './walking';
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

/** A valid character for tests: a human merchant from Aldermark. */
export const testCharacter: Omit<CharacterChoices, 'id'> = {
  givenName: 'Ada',
  familyName: 'Marsh',
  raceId: 'human',
  cultureId: 'aldermark',
  classId: 'wanderer',
  backgroundId: 'merchant',
  appearance: randomAppearance(new Dice(seedRng('Ada')), 'aldermark'),
  traits: ['kind', 'curious'],
  points: { might: 1, grace: 1, grit: 2, wits: 1, will: 1, charm: 2 },
};

/** Games already made for each seed, since working out a world takes a moment. */
const games = new Map<string, GameState>();

/** Starts a game with the given seed, in a settlement with no scene open. */
export function newTestGame(seed: string): GameState {
  const made = games.get(seed) ?? makeGame(seed);
  games.set(seed, made);
  // The world is shared, so the land worked out for it is found again.
  const { world, ...rest } = made;
  return { ...structuredClone(rest), world };
}

/** Makes the game for `newTestGame`. */
function makeGame(seed: string): GameState {
  // The story has not begun, so that tests can begin what they need.
  const quiet = { ...testContent, chapters: {}, cues: {} };
  const game = createGame({ seed, character: testCharacter }, quiet);
  const { x, z } = squareOf(game, game.placeId);
  // One step from the square's middle, so the game knows it is in town.
  const arrived = playTurn({ ...game, encounters: [] }, { ...testContent, scenes: {} }, (turn) =>
    moveTo(turn, x, z),
  );
  return { ...arrived, notices: [], rng: game.rng };
}

/** Starts a game that is reading the test scene. */
export function newSceneGame(seed: string): GameState {
  return {
    ...newTestGame(seed),
    scene: {
      sceneId: testScene.id,
      passageId: testScene.start,
      speakerId: PLAYER_ID,
      with: null,
      after: null,
    },
  };
}
