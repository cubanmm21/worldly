import type { Foe } from '../../../core/fight/foes';
import type { Look } from '../look';
import type { Work } from '../work';
import type { FoeActor } from './beast';
import { raiseBeast } from './beast';
import { wolfLooks } from '../animal/wolf';
export function* raiseScrattling(foe: Foe, seed: number, look: Look): Work<FoeActor> {
  return yield* raiseBeast(wolfLooks(foe.height*0.6, false, seed), look, 0.5);
}
