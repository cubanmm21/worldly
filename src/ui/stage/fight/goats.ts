/**
 * The goats of a fight: four that wait in a pen, and those let out of it,
 * running for it two by two. They are the goats of the world
 * (animal/goatHerd.ts); here is only where they stand and which way they run.
 *
 * Depends on: three.js (types), core/fight (types), animal/goatHerd.ts, look.ts, random.ts,
 * staging.ts (ways).
 */
import type { Group } from 'three';
import type { Spot } from '../../../core/fight';
import { herdNow, type GoatPlace, type Herd } from '../animal/goatHerd';
import type { Look } from '../look';
import { hash } from '../random';
import { along } from './staging';

/** Metres between one goat and the next on the same way, and how many follow each other. */
const BEHIND = 1.5;
const IN_FILE = 2;
/** Goats in a pen: how many, and how far from its middle, in metres. */
const PENNED = { many: 4, apart: 0.75 } as const;
/** The seed of the first goat. The rest follow, so those that run are those that were penned. */
const FIRST = 61;

type Heights = (x: number, z: number) => number;

/** Which goat it is. The last of four is a kid. */
const goat = (i: number, x: number, z: number, facing: number): GoatPlace => ({
  x,
  z,
  facing,
  seed: FIRST + i,
  sort: i % 4 === 3 ? 'kid' : 'nanny',
});

/** Goats in a fight, until `update` says that all are gone. */
export class GoatRun {
  readonly #herd: Herd;
  /** Moves them on by some seconds. False once all have run out of sight. */
  readonly update: (seconds: number) => boolean;

  private constructor(herd: Herd, update: (seconds: number) => boolean) {
    this.#herd = herd;
    this.update = update;
    update(0);
  }

  /** Put this in the scene. */
  get group(): Group {
    return this.#herd.group;
  }

  /** Goats that stand in a pen, and wait. */
  static penned(middle: Spot, look: Look, floor: Heights): GoatRun {
    const places = Array.from({ length: PENNED.many }, (_, i) => {
      const [x, z] = [i % 2 ? 1 : -1, i < 2 ? 1 : -1];
      return goat(
        i,
        middle.x + (x + hash(i, 61) - 0.5) * PENNED.apart,
        middle.z + (z + hash(i, 62) - 0.5) * PENNED.apart,
        i * 1.9,
      );
    });
    const herd = herdNow(places, look, floor);
    return new GoatRun(herd, (seconds) => {
      herd.live(seconds);
      return true;
    });
  }

  /** Goats that run along some ways, `pace` metres a second. */
  static freed(
    ways: readonly (readonly Spot[])[],
    pace: number,
    look: Look,
    floor: Heights,
  ): GoatRun {
    const runners = ways.flatMap((way) =>
      Array.from({ length: IN_FILE }, (_, j) => ({ way, behind: j * BEHIND })),
    );
    const places = runners.map(({ way }, i) => goat(i, way[0]?.x ?? 0, way[0]?.z ?? 0, 0));
    const herd = herdNow(places, look, floor);
    let age = 0;
    return new GoatRun(herd, (seconds) => {
      age += seconds;
      let isAny = false;
      herd.run(seconds, (i) => {
        const runner = runners[i];
        if (!runner) return undefined;
        const gone = age * pace - runner.behind;
        const { spot, facing } = along(runner.way, Math.max(0, gone));
        const end = runner.way.at(-1);
        const isOut = !end || (Math.abs(end.x - spot.x) < 0.01 && Math.abs(end.z - spot.z) < 0.01);
        isAny ||= !isOut;
        return gone >= 0 && !isOut ? { ...spot, facing } : undefined;
      });
      return isAny;
    });
  }

  dispose(): void {
    this.#herd.dispose();
  }
}
