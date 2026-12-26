/**
 * `GameContent`: every piece of game data the rules need, in one object. The
 * content layer loads and checks it (src/content/gameData.ts) and passes it
 * in, because core never imports content.
 *
 * Depends on: the types of each kind of data.
 */
import type { Animal } from './animals';
import type { BandKind } from './bands';
import type { Fire } from './blaze';
import type { CharacterData } from './character';
import type { Column } from './column';
import type { Device, Puzzle } from './devices';
import type { Layout } from './layout';
import type { Companion } from './companions';
import type { Escort } from './escorts';
import type { Gear } from './gear';
import type { Guard } from './guards';
import type { Counter, Evidence, Paper } from './keepsakes';
import type { Point } from './points';
import type { Quest } from './quests';
import type { Chapter, Cue } from './story';
import type { Dressing } from './dressing';
import type { Region } from './region';
import type { PersonLook } from './looks';
import type { Post } from './posts';
import type { Remark } from './remarks';
import type { FightContent } from './fight/fight';
import type { Resident } from './residents';
import type { SceneLibrary } from './scene';
import type { Site } from './sites';
import type { Tableau } from './tableaux';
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
  /** Things with states: chests, doors, levers, traps. */
  readonly devices: Readonly<Record<string, Device>>;
  /** What some of them are together. */
  readonly puzzles: Readonly<Record<string, Puzzle>>;
  /** The chapters of the story, in order. */
  readonly chapters: Readonly<Record<string, Chapter>>;
  /** What happens by itself, once. */
  readonly cues: Readonly<Record<string, Cue>>;
  readonly dressings: Readonly<Record<string, Dressing>>;
  readonly companions: Readonly<Record<string, Companion>>;
  /** How settlements burn, by the ID of their layout. */
  readonly fires: Readonly<Record<string, Fire>>;
  readonly gear: Readonly<Record<string, Gear>>;
  readonly guards: Readonly<Record<string, Guard>>;
  readonly counters: Readonly<Record<string, Counter>>;
  readonly evidence: Readonly<Record<string, Evidence>>;
  readonly papers: Readonly<Record<string, Paper>>;
  readonly quests: Readonly<Record<string, Quest>>;
  /** Short lines said in a bubble, greetings among them. */
  readonly remarks: Readonly<Record<string, Remark>>;
  /** Settlements that are laid out by hand. */
  readonly layouts: Readonly<Record<string, Layout>>;
  /** Places made by hand outside the settlements of the template world. */
  readonly sites: Readonly<Record<string, Site>>;
  /** The parts of the template world made by hand: how far the hero can go, and extra ways. */
  readonly region: Readonly<Record<string, Region>>;
  /** How named people and soldiers look. */
  readonly looks: Readonly<Record<string, PersonLook>>;
  /** Soldiers of the camps and the village. */
  readonly posts: Readonly<Record<string, Post>>;
  /** Soldiers on the march. */
  readonly columns: Readonly<Record<string, Column>>;
  /** People who walk along with the hero. */
  readonly escorts: Readonly<Record<string, Escort>>;
  /** People whom the story puts somewhere, each doing one thing. */
  readonly tableaux: Readonly<Record<string, Tableau>>;
  /** Animals that are in every world. */
  readonly animals: Readonly<Record<string, Animal>>;
  /** People who are in every world. */
  readonly residents: Readonly<Record<string, Resident>>;
}
