/**
 * `GameContent`: every piece of game data the rules need, in one object. The
 * content layer loads and checks it (src/content/gameData.ts) and passes it
 * in, because core never imports content.
 *
 * Depends on: the types of each kind of data.
 */
import type { CharacterData } from './character';
import type { Culture } from './culture';
import type { Greeting } from './greeting';
import type { Resident } from './residents';
import type { SceneLibrary } from './scene';
import type { PlaceText } from './world';

/** All game data, each kind by ID. */
export interface GameContent extends CharacterData {
  readonly cultures: Readonly<Record<string, Culture>>;
  /** By size and land, e.g. "village-marsh". */
  readonly places: Readonly<Record<string, PlaceText>>;
  readonly scenes: SceneLibrary;
  /** Lines townsfolk say in passing. */
  readonly greetings: Readonly<Record<string, Greeting>>;
  /** People who are in every world. */
  readonly residents: Readonly<Record<string, Resident>>;
}
