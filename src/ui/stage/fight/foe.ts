/**
 * Makes the body of any enemy of foes.json, bit by bit, ready to be told what
 * to do in a fight (actor.ts). Wolves are built like the dogs, scrattlings on
 * the skeleton of people with a body of their own, and bandits are people.
 *
 * Each looks a little different for each seed, and always the same for one.
 * Distances and lighting are up to whoever calls: set `coarse` far away.
 *
 * Depends on: core/fight/foes.ts (type), animal/wolf.ts, beast.ts, outlaw.ts,
 * scrattling.ts, standIn.ts, figure/figure.ts, look.ts, random.ts, work.ts.
 */
import type { Foe } from '../../../core/fight/foes';
import { wolfLooks } from '../animal/wolf';
import { raiseFigure } from '../figure/figure';
import type { Look } from '../look';
import { hash } from '../random';
import type { Work } from '../work';
import { raiseBeast, type FoeActor } from './beast';
import { outlaw } from './outlaw';
import { raiseScrattling } from './scrattling';
import { StandIn } from './standIn';

export type { FoeActor } from './beast';

/** A whole number from any seed. */
function numberOf(seed: string | number): number {
  let sum = 7;
  for (const letter of String(seed)) sum = (Math.imul(sum, 31) + letter.charCodeAt(0)) | 0;
  return sum;
}

/**
 * Makes an enemy bit by bit. `id` is its name in the fight, and `self` a seed
 * for its looks: two wolves with different ones have different coats.
 */
export function* raiseFoe(
  foe: Foe,
  id: string,
  self: string | number,
  look: Look,
): Work<FoeActor> {
  const seed = numberOf(self);
  let actor: FoeActor;
  if (foe.kind === 'beast') {
    actor = yield* raiseBeast(wolfLooks(foe.height, foe.leader, seed), look, hash(seed, 3));
  } else if (foe.kind === 'creature') {
    actor = yield* raiseScrattling(foe, seed, look);
  } else {
    const { person, outfit } = outlaw(foe, self);
    const figure = yield* raiseFigure(person, outfit, look);
    // Swap this line for the maker in person.ts once it is there, and delete standIn.ts.
    actor = new StandIn(figure);
  }
  actor.group.name = id;
  actor.do('ready');
  return actor;
}
