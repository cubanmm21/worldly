/**
 * `GameContent`: every piece of game data the rules need, in one object. The
 * content layer loads and checks it (src/content/gameData.ts) and passes it
 * in, because core never imports content.
 *
 * Depends on: the types of each kind of data.
 */
import type { CharacterData } from './character';
import type { Culture } from './culture';

/** All game data, each kind by ID. */
export interface GameContent extends CharacterData {
  readonly cultures: Readonly<Record<string, Culture>>;
}
