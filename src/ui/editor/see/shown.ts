/**
 * What the makers of the Assets room give the viewer: something to look at,
 * and how to look at it. Makers work in small steps (work.ts), and hand over
 * whatever has to be freed as soon as it exists, because the next asset may be
 * asked for before this one is done.
 *
 * Depends on: three.js (types), stage/look.ts, stage/work.ts.
 */
import { Box3, Vector3, type Object3D } from 'three';
import type { Look } from '../../stage/look';
import type { Work } from '../../stage/work';

/** Something that must be freed. */
export interface Disposable {
  dispose(): void;
}

/** What a maker has to work with. */
export interface Workplace {
  readonly look: Look;
  /** Has something freed when the asset is no longer shown. Gives it back. */
  own<T extends Disposable>(thing: T): T;
}

/** Something to look at. */
export interface Shown {
  readonly group: Object3D;
  /** What should fill the picture, in metres. Everything in the group if left out. */
  readonly box?: Box3;
  /** From where it is first looked at, in degrees: around it from the front, and down on it. */
  readonly turn?: number;
  readonly pitch?: number;
  /** Where lamps burn at night. */
  readonly lamps?: readonly Vector3[];
  /** A person may stand beside it to show how big it is. */
  readonly scaled?: boolean;
  /** Whether it hides the plain ground, because it is ground itself. */
  readonly isGround?: boolean;
  /** More to know about it, such as how many shapes there are. */
  readonly facts?: readonly string[];
  readonly update?: (seconds: number) => void;
}

/** Makes something to look at. */
export type Make = (place: Workplace) => Work<Shown>;

/** A box around the upright line through the middle, `wide` metres to each side. */
export const boxOf = (low: number, high: number, wide: number, deep = wide): Box3 =>
  new Box3(new Vector3(-wide, low, -deep), new Vector3(wide, high, deep));
