/**
 * What a wearable piece is. Every piece is a small function that sculpts
 * itself onto a body, plus a few facts the rest of the figure needs, such as
 * how a weapon is held or how much hair a helmet leaves showing.
 *
 * Depends on: core/appearance.ts, sculpt.ts, body.ts, hair.ts, skeleton.ts, work.ts.
 */
import { Matrix4 } from 'three';
import type { Appearance, Outfit } from '../../../core/appearance';
import type { Measures } from './body';
import type { HairShown } from './hair';
import type { Sculpt } from './sculpt';
import type { Work } from '../work';
import { gripSpace, type Side } from './skeleton';

/** How something is held, which decides how arms carry it. `tuck` is under the arm, against the side. */
export type Hold = 'empty' | 'blade' | 'long' | 'pole' | 'bow' | 'shield' | 'torch' | 'tuck';

/** How a weapon is fought with. Several weapons may share one; blows.ts has the blows of each. */
export type Style =
  | 'sword'
  | 'curved'
  | 'fence'
  | 'chop'
  | 'knife'
  | 'great'
  | 'katana'
  | 'spear'
  | 'pike'
  | 'staff'
  | 'fists';

/** What a piece is given to sculpt with. */
export interface Workshop {
  readonly sculpt: Sculpt;
  /** The wearer. For a layer of clothing, already wearing the layers beneath it. */
  readonly body: Measures;
  readonly person: Appearance;
  readonly outfit: Outfit;
  /** How far the clothes stand off the chest, so cloaks and straps lie on top. */
  readonly bulk: number;
  /** Whether another layer closes over this one, hiding its belt and pressing it flat. */
  readonly covered: boolean;
  /** The hand or finger side, for things held and rings. */
  readonly side: Side;
  /** Which belt hook this is (1 to 3), for things on the belt. */
  readonly hook: number;
}

/** Something that can be worn or held. */
export interface Piece {
  /**
   * Sculpts the piece. `colours` always has an entry; see `pick`. Large ones
   * are generators that `yield` now and then, so that no frame waits for them.
   */
  readonly make: (shop: Workshop, colours: readonly string[]) => void | Work<void>;
  /** Colours used where the outfit gives none. */
  readonly colours: readonly string[];
  readonly hold?: Hold;
  /** For weapons: how it is fought with, in one hand, and in both if that differs. */
  readonly style?: Style;
  readonly bothHands?: Style;
  /** For things held: half the thickness of the handle, in metres. */
  readonly handle?: number;
  /** For gloves: how thick they are, in metres. */
  readonly glove?: number;
  readonly hair?: HairShown;
  /** For layers: how far it stands off what is beneath, in metres. */
  readonly bulk?: number;
  /** For layers: how far skirts spread for each metre below the hips. */
  readonly flare?: number;
  /** For layers: how much further it stands off at the hips, in metres, as hoops of steel do. */
  readonly hips?: number;
  /** For base layers: the lowest height at which bare skin shows at the neck, if it is open. */
  readonly neckline?: number;
  /** For cloth that swings from the shoulders behind: how thick it lies on the back, in metres. */
  readonly cloak?: number;
  /** For layers: worn open or narrow, so that what is beneath stays in view. */
  readonly open?: boolean;
  /** Covers these parts completely, so they are not made at all. */
  readonly hides?: readonly ('arms' | 'hands' | 'ears' | 'face')[];
}

/** The colour at a place in the list; the first one if there are too few. */
export const pick = (colours: readonly string[], i: number): string =>
  colours[i] ?? colours[0] ?? '#888888';

/** Sculpts something held in a hand: +Y along the handle, +Z the way the knuckles point. */
export function inHand(shop: Workshop, work: () => void): void {
  shop.sculpt.within(gripSpace(shop.side, shop.body.shoulder), work);
}

/** Shorthand for moving a shape. */
export const moved = (x: number, y: number, z: number): Matrix4 =>
  new Matrix4().makeTranslation(x, y, z);
/** Shorthand for turning a shape around X, then Y, then Z, in radians. */
export const turned = (x: number, y: number, z: number): Matrix4 =>
  new Matrix4()
    .makeRotationZ(z)
    .multiply(new Matrix4().makeRotationY(y))
    .multiply(new Matrix4().makeRotationX(x));
