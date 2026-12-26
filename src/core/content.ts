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
import type { Region } from './region';
import type { Remark } from './remarks';
import type { FightContent } from './fight/fight';
import type { Resident } from './residents';
import type { SceneLibrary } from './scene';
import type { Site } from './sites';
import type { PlaceText } from './world';

/** All game data, each kind by ID. */
export interface GameContent extends CharacterData, FightContent {
  /** By size and land, e.g. "village-marsh". */
  readonly places: Readonly<Record<string, PlaceText>>;
  /** Kinds of groups of enemies. */
  readonly bands: Readonly<Record<string, BandKind>>;
  readonly scenes: SceneLibrary;
  /** Short lines said in a bubble, greetings among them. */
  readonly remarks: Readonly<Record<string, Remark>>;
  /** Settlements that are laid out by hand. */
  readonly layouts: Readonly<Record<string, Layout>>;
  /** Places made by hand outside the settlements of the template world. */
  readonly sites: Readonly<Record<string, Site>>;
  /** The parts of the template world made by hand: how far the hero can go, and extra ways. */
  readonly region: Readonly<Record<string, Region>>;
  /** Animals that are in every world. */
  readonly animals: Readonly<Record<string, Animal>>;
  /** People who are in every world. */
  readonly residents: Readonly<Record<string, Resident>>;
}
