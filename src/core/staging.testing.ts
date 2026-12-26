/**
 * Games at a given moment of the story, for tests of who is in the picture:
 * tableaux, escorts, the company on the road.
 *
 * Depends on: gameData.ts, handwork.ts, state.ts, testFixtures.ts.
 */
import { gameData } from '../content/gameData';
import { TEMPLATE_SEED } from './handwork';
import { createGame, type GameState } from './state';
import { testCharacter } from './testFixtures';

/** The template world, the only one with the sites. */
const begun = createGame(
  { seed: TEMPLATE_SEED, luck: 'staging', character: testCharacter },
  gameData,
);

/** What has happened by then. */
interface Moment {
  readonly chapter?: string;
  readonly stage?: string;
  readonly flags?: readonly string[];
  readonly heard?: readonly string[];
  readonly at?: { readonly x: number; readonly z: number };
}

/** The game at a moment of the main quest. */
export function atMoment({ chapter, stage, flags = [], heard = [], at }: Moment): GameState {
  // The world stays the same object, so that its land is worked out only once.
  const now = { ...structuredClone(begun), world: begun.world };
  if (chapter !== undefined) now.chapter = chapter;
  if (stage !== undefined) {
    now.quests['the-silent-village'] = {
      began: { by: 'player', hour: now.hour },
      stage,
      reached: { [stage]: now.hour },
      tasks: {},
      ended: null,
    };
  }
  for (const flag of flags) now.flags[flag] = now.hour;
  for (const scene of heard) now.sceneHistory[scene] = now.hour;
  if (at) now.position = { x: at.x, z: at.z };
  return now;
}
