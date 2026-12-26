/**
 * `GameContent`: every piece of game data the rules need, in one object. The
 * content layer loads and checks it (src/content/gameData.ts) and passes it
 * in, because core never imports content.
 *
 * Depends on: the types of each kind of data.
 */
import type { Animal } from './animals';
import type { BandKind } from './bands';
import type { CharacterData } from './character';
import type { Layout } from './layout';
import type { Point } from './points';
import type { Quest } from './quests';
import type { Remark } from './remarks';
import type { FightContent } from './fight/fight';
import type { Resident } from './residents';
import type { SceneLibrary } from './scene';
import type { PlaceText } from './world';

/** All game data, each kind by ID. */
export interface GameContent extends CharacterData, FightContent {
  /** By size and land, e.g. "village-marsh". */
  readonly places: Readonly<Record<string, PlaceText>>;
  /** Kinds of groups of enemies. */
  readonly bands: Readonly<Record<string, BandKind>>;
  readonly scenes: SceneLibrary;
  /** Things in the world to use. */
  readonly points: Readonly<Record<string, Point>>;
  readonly quests: Readonly<Record<string, Quest>>;
  /** Short lines said in a bubble, greetings among them. */
  readonly remarks: Readonly<Record<string, Remark>>;
  /** Settlements that are laid out the same in every world. */
  readonly layouts: Readonly<Record<string, Layout>>;
  /** Animals that are in every world. */
  readonly animals: Readonly<Record<string, Animal>>;
  /** People who are in every world. */
  readonly residents: Readonly<Record<string, Resident>>;
}
