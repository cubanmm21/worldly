/**
 * The cast: makes the actor for an enemy, or for the hero's own figure.
 *
 * Until the fighting movements (M3-04) and the enemies (M3-05) are in, everyone
 * is a person with the poses there are. Only this file will change for them.
 *
 * Depends on: three.js, core (appearance, dice, fight, race, rng), figure/,
 * actor.ts, look.ts, work.ts.
 */
import { emptyOutfit, randomAppearance, type Outfit } from '../../../core/appearance';
import type { GameContent } from '../../../core/content';
import { Dice } from '../../../core/dice';
import { randomRace } from '../../../core/race';
import { seedRng } from '../../../core/rng';
import { Figure } from '../figure/figure';
import { ONCE, type Pose } from '../figure/poses';
import type { Look } from '../look';
import type { Work } from '../work';
import type { Actor, Deed, Timing } from './actor';

/** The pose that comes nearest to each deed. */
const POSES: Readonly<Record<Deed, Pose>> = {
  ready: 'ready',
  walk: 'walk',
  run: 'run',
  guard: 'guard',
  prone: 'downed',
  downed: 'downed',
  dead: 'downed',
  strike: 'strike',
  'strike-off': 'strike',
  shoot: 'shoot',
  shove: 'shove',
  whirl: 'whirl',
  charge: 'run',
  jump: 'run',
  drink: 'use',
  help: 'use',
  yield: 'stand',
  rise: 'ready',
  hurt: 'hurt',
  stagger: 'hurt',
  block: 'guard',
  parry: 'guard',
  dodge: 'hurt',
  fall: 'downed',
};
/** When a blow lands, as a share of the pose. */
const LANDS = 0.45;

/** A figure as an actor. Whoever made the figure disposes of it. */
export class PersonStandIn implements Actor {
  readonly #figure: Figure;
  constructor(figure: Figure) {
    this.#figure = figure;
  }
  get group(): Figure['group'] {
    return this.#figure.group;
  }
  get speed(): number {
    return this.#figure.speed;
  }
  set speed(speed: number) {
    this.#figure.speed = speed;
  }
  do(deed: Deed): Timing {
    const pose = POSES[deed];
    const lasts = ONCE[pose];
    this.#figure.play(pose, { restart: lasts !== undefined, then: 'ready' });
    return { lasts: lasts ?? 0.5, lands: (lasts ?? 0.5) * LANDS };
  }
  update(seconds: number): void {
    this.#figure.update(seconds);
  }
  dispose(): void {
    // The figure belongs to whoever made it.
  }
}

/** Someone from a band, looking as the data and their own seed say. */
export function* castFoe(
  content: GameContent,
  foeId: string,
  id: string,
  cultureId: string,
  look: Look,
): Work<Actor> {
  yield;
  const foe = content.foes[foeId];
  if (!foe) throw new Error(`There is no enemy "${foeId}".`);
  const dice = new Dice(seedRng(`foe:${id}`));
  const race = randomRace(dice, content.races, cultureId);
  const figure = new Figure(
    randomAppearance(dice, cultureId, race.looks),
    // Slots that are not named are empty.
    { ...emptyOutfit(), ...foe.outfit },
    look,
  );
  if (foe.kind !== 'person') figure.group.scale.setScalar(foe.height / 1.75);
  const actor = new PersonStandIn(figure);
  actor.dispose = () => {
    figure.dispose();
  };
  return actor;
}
