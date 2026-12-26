/**
 * A building site: one building being put up. It carries what every style
 * needs to know (size, use, the ground around it), its own dice for variety,
 * and the lists of lamps and chimneys the stage asks for.
 *
 * On a site the building stands in the middle, y = 0 is its floor, and the
 * door faces +z.
 *
 * Depends on: three.js, core/townPlan.ts, mason.ts, random.ts.
 */
import type { Vector3 } from 'three';
import type { Building, BuildingUse } from '../../../core/townPlan';
import type { GoatPlace } from '../animal/goatHerd';
import { sequence } from '../random';
import type { Coat, Mason, P3 } from './mason';

/** The height of one floor, in metres. */
export const FLOOR = 2.9;

/** The four sides of a building. The door is at the front. */
export type Side = 'front' | 'back' | 'left' | 'right';
/** All four sides, for loops. */
export const SIDES: readonly Side[] = ['front', 'right', 'back', 'left'];

/** Lights and chimneys found while building, in the town's own frame. */
export interface Marks {
  readonly lamps: Vector3[];
  readonly smoke: Vector3[];
  /** The hubs of windmills, and the way their sails face, as an angle around the upright axis. */
  readonly sails: { readonly at: Vector3; readonly turn: number; readonly size: number }[];
  /** Goats, which move and so are not built but live in a herd. */
  readonly goats: GoatPlace[];
}

/** The rooms of a building, in its own frame. */
export interface Rooms {
  /** How wide the way in is, in the middle of the front. */
  readonly door: number;
  /** Walls between rooms, each from one end to the other: x, z, x, z. */
  readonly partitions: readonly (readonly [number, number, number, number])[];
}

/** One building being put up. */
export class Site {
  readonly mason: Mason;
  readonly use: BuildingUse;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly marks: Marks;
  /** The number that will be chalked on its first door. Taken by whatever draws that door. */
  chalk: number | undefined;
  /** Its rooms, if one can walk into it: in its own frame, with x to the viewer's right. */
  readonly rooms: Rooms | undefined;
  /** The next random number from 0 up to 1, the same for the same building. */
  readonly rand: () => number;
  /** The height of the ground near the building, measured from its floor. */
  readonly ground: (x: number, z: number) => number;

  constructor(
    mason: Mason,
    marks: Marks,
    building: Pick<Building, 'use' | 'width' | 'depth' | 'floors' | 'variety' | 'chalk'>,
    seed: number,
    ground: (x: number, z: number) => number,
    rooms?: Rooms,
  ) {
    this.mason = mason;
    this.marks = marks;
    this.use = building.use;
    this.width = building.width;
    this.depth = building.depth;
    this.floors = building.floors;
    this.chalk = building.chalk;
    this.rooms = rooms;
    this.rand = sequence(building.variety * 7919 + seed);
    this.ground = ground;
  }

  /** True with the given chance, 0 to 1. */
  chance(share: number): boolean {
    return this.rand() < share;
  }

  /** A number between two others. */
  between(from: number, to: number): number {
    return from + (to - from) * this.rand();
  }

  /** One of a list. */
  pick<T>(list: readonly T[]): T {
    // Safe: the index is below the length, and no caller passes an empty list.
    return list[Math.floor(this.rand() * list.length)] as T;
  }

  /** How brightly a window is lit at night: some are dark, some dim, some bright. */
  light(): number {
    return this.chance(0.62) ? this.between(0.35, 0.9) : 0.02;
  }

  /** Marks a light at a spot of the current frame. */
  lamp(x: number, y: number, z: number): void {
    this.marks.lamps.push(this.mason.spot(x, y, z));
  }

  /** Marks where a goat lives, facing a way of the current frame. `peg` is where it is tied. */
  goat(
    x: number,
    z: number,
    turn: number,
    more: { peg?: P3; sort?: GoatPlace['sort'] } = {},
  ): void {
    const { mason } = this;
    const at = mason.spot(x, 0, z);
    const ahead = mason.spot(x + Math.sin(turn), 0, z + Math.cos(turn));
    const peg = more.peg && mason.spot(...more.peg);
    this.marks.goats.push({
      x: at.x,
      z: at.z,
      facing: Math.atan2(ahead.x - at.x, ahead.z - at.z),
      seed: Math.floor(this.rand() * 100000),
      ...(peg && { peg: { x: peg.x, z: peg.z } }),
      ...(more.sort && { sort: more.sort }),
    });
  }

  /** Marks the top of a chimney. */
  smoke(x: number, y: number, z: number): void {
    this.marks.smoke.push(this.mason.spot(x, y, z));
  }

  /**
   * Runs `build` on one side of a block of the given size: x along the wall,
   * y up, z = 0 on its surface. `build` is told the length of the side.
   */
  side(side: Side, width: number, depth: number, build: (long: number) => void): void {
    const { mason } = this;
    if (side === 'front') mason.at(0, 0, depth / 2, 0, () => build(width));
    else if (side === 'back') mason.at(0, 0, -depth / 2, Math.PI, () => build(width));
    else if (side === 'right') mason.at(width / 2, 0, 0, Math.PI / 2, () => build(depth));
    else mason.at(-width / 2, 0, 0, -Math.PI / 2, () => build(depth));
  }

  /** A footing that reaches down into sloping ground, standing out a little from the walls. */
  footing(
    coat: Coat,
    { height = 0, out = 0.08, width = this.width, depth = this.depth } = {},
  ): void {
    const { mason } = this;
    const [w, d] = [width + out * 2, depth + out * 2];
    const corners = [
      [w / 2, d / 2],
      [-w / 2, d / 2],
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [0, d / 2],
      [0, -d / 2],
    ] as const;
    const low = Math.min(...corners.map(([x, z]) => this.ground(x, z))) - 0.5;
    mason.box(0, low, 0, w, height - low, d, coat, 'noBottom');
  }

  /** Steps from a door at x, z down to the ground in front of it. */
  steps(x: number, z: number, width: number, coat: Coat, from = 0): void {
    const drop = from - this.ground(x, z + 0.6);
    const count = Math.max(1, Math.min(7, Math.ceil(drop / 0.2)));
    for (let i = 0; i < count; i++) {
      const top = from - 0.04 - i * 0.2;
      const low = this.ground(x, z + 0.3 + i * 0.28) - 0.3;
      if (top - low < 0.05) break;
      this.mason.box(x, low, z + 0.16 + i * 0.28, width + i * 0.12, top - low, 0.34, coat);
    }
  }
}
