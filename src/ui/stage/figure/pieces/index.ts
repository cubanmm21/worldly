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
import { OVERS, STRAPS } from './overs';
import { SHIELDS, WEAPONS } from './weapons';

/** A set of pieces, by id. */
type Shelf = Readonly<Record<string, Piece>>;

const HELD: Shelf = { ...WEAPONS, ...SHIELDS };

/** Every piece that fits each slot. */
export const PIECES: Readonly<Record<OutfitSlot, Shelf>> = {
  head: HEADWEAR,
  body: CLOTHES,
  padding: PADDING,
  armour: ARMOUR,
  straps: STRAPS,
  over: OVERS,
  legs: LEGWEAR,
  feet: FOOTWEAR,
  hands: HANDWEAR,
  back: BACKS,
  mainHand: HELD,
  offHand: HELD,
  belt1: BELT_THINGS,
  belt2: BELT_THINGS,
  belt3: BELT_THINGS,
  neck: NECK_THINGS,
  ring1: RINGS,
  ring2: RINGS,
};
