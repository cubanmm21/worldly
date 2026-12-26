/**
 * A loaded cart that can be moved, its wheels turning: the same as the carts
 * that stand about in settlements (fixtures.ts), but in two parts.
 *
 * Depends on: three.js, look.ts, work.ts, and the building kit in this folder.
 */
import { Group } from 'three';
import type { Look } from '../look';
import type { Work } from '../work';
import { AXLE, cartBody, wheel } from './fixtures';
import { Mason } from './mason';
import { Site } from './site';
import { styleOf } from './styles';
import { raiseShapes } from './town';

/** A cart to put in the scene. Its middle is on the ground under the load, and it goes toward +Z. */
export interface RollingCart {
  readonly group: Group;
  /** Turns the wheels as if it had gone so many metres on. */
  roll(metres: number): void;
  dispose(): void;
}

/** Builds a cart. `variety` (0 to 999) chooses its load. */
export function* raiseCart(look: Look, cultureId: string, variety: number): Work<RollingCart> {
  const style = styleOf(cultureId);
  const { high, back, wide, wheel: size } = AXLE;
  const part = function* (build: (site: Site) => void) {
    const mason = new Mason();
    const plan = { use: 'house', width: 1, depth: 1, floors: 1, variety } as const;
    build(new Site(mason, { lamps: [], smoke: [], sails: [], goats: [] }, plan, 1, () => 0));
    return yield* raiseShapes(mason, look);
  };
  const body = yield* part((site) => {
    cartBody(site, style);
  });
  // Around its own middle, so that it can turn there.
  const axle = yield* part(({ mason: m }) => {
    m.beam([-wide, 0, 0], [wide, 0, 0], 0.1, style.wood);
    for (const way of [-1, 1]) wheel(m, way * wide, 0, 0, size);
  });
  axle.group.position.set(0, high, back);
  const group = new Group();
  group.add(body.group, axle.group);
  return {
    group,
    roll: (metres) => {
      axle.group.rotation.x = (axle.group.rotation.x + metres / size) % (Math.PI * 2);
    },
    dispose: () => {
      body.dispose();
      axle.dispose();
      group.removeFromParent();
    },
  };
}
