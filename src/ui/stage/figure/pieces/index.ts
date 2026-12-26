/**
 * The table of every piece a figure can wear or hold, by slot and id. To add
 * a piece, write it in the file for its kind and give it one entry there.
 *
 * Depends on: the files in this folder, core/appearance.ts.
 */
import type { OutfitSlot } from '../../../../core/appearance';
import type { Piece } from '../piece';
import { ARMOUR, PADDING } from './armour';
import { BACKS } from './backs';
import { CLOTHES } from './clothes';
import { HEADWEAR } from './headwear';
import { FOOTWEAR, HANDWEAR, LEGWEAR } from './limbs';
import { BELT_THINGS, NECK_THINGS, RINGS } from './trinkets';
import { OFFICERS_ARMOUR, OFFICERS_CLOTHS } from './officers';
import { OVERS, STRAPS } from './overs';
import { REGALIA_HELD, REGALIA_WORN, SHEATHED } from './regalia';
import { SCOUTS_ARMOUR, SCOUTS_HEAD, SCOUTS_STRAPS } from './scouts';
import {
  SOLDIERS_ARMOUR,
  SOLDIERS_HELD,
  SOLDIERS_LEGS,
  SOLDIERS_NECK,
  SOLDIERS_OVERS,
  SOLDIERS_STRAPS,
  SOLDIERS_WRIST,
} from './soldiers';
import { SHIELDS, WEAPONS } from './weapons';

/** A set of pieces, by id. */
type Shelf = Readonly<Record<string, Piece>>;

const HELD: Shelf = { ...WEAPONS, ...SHIELDS, ...REGALIA_HELD, ...SOLDIERS_HELD };

const ON_HANDS: Shelf = { ...RINGS, ...SOLDIERS_WRIST };
const BELTED: Shelf = { ...BELT_THINGS, ...SHEATHED };

/** Every piece that fits each slot. */
export const PIECES: Readonly<Record<OutfitSlot, Shelf>> = {
  head: { ...HEADWEAR, ...REGALIA_WORN, ...SCOUTS_HEAD },
  body: CLOTHES,
  padding: PADDING,
  armour: { ...ARMOUR, ...OFFICERS_ARMOUR, ...SOLDIERS_ARMOUR, ...SCOUTS_ARMOUR },
  straps: { ...STRAPS, ...SOLDIERS_STRAPS, ...SCOUTS_STRAPS },
  over: { ...OVERS, ...SOLDIERS_OVERS },
  legs: { ...LEGWEAR, ...SOLDIERS_LEGS },
  feet: FOOTWEAR,
  hands: HANDWEAR,
  back: { ...BACKS, ...OFFICERS_CLOTHS },
  mainHand: HELD,
  offHand: HELD,
  belt1: BELTED,
  belt2: BELTED,
  belt3: BELTED,
  neck: { ...NECK_THINGS, ...SOLDIERS_NECK },
  ring1: ON_HANDS,
  ring2: ON_HANDS,
};
