/**
 * A STAND-IN for `person.ts`, which another task writes (M3-04): a `Figure`
 * that does the deeds of a fight with the poses there are. When `person.ts`
 * has been brought in, call its maker in foe.ts instead (one line, marked
 * there) and delete this file.
 *
 * Depends on: actor.ts, beast.ts (type), figure (figure, poses).
 */
import type { Figure } from '../figure/figure';
import { ONCE, type Pose } from '../figure/poses';
import type { Deed, Timing } from './actor';
import type { FoeActor } from './beast';

/** The pose nearest to each deed. */
const POSE_OF: Readonly<Record<Deed, Pose>> = {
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
  yield: 'use',
  rise: 'ready',
  hurt: 'hurt',
  stagger: 'hurt',
  block: 'guard',
  parry: 'guard',
  dodge: 'hurt',
  fall: 'downed',
};
/** When in a pose the blow lands, as a share of it. */
const LANDS: Partial<Readonly<Record<Pose, number>>> = { strike: 0.45, shoot: 0.66, shove: 0.4 };

/** A person who fights with the poses there are. */
export class StandIn implements FoeActor {
  readonly group: Figure['group'];
  heightAt = null;
  readonly #figure: Figure;

  constructor(figure: Figure) {
    this.#figure = figure;
    this.group = figure.group;
    this.do('ready');
  }

  get speed(): number {
    return this.#figure.speed;
  }

  set speed(speed: number) {
    this.#figure.speed = speed;
  }

  get coarse(): boolean {
    return this.#figure.coarse;
  }

  set coarse(coarse: boolean) {
    this.#figure.coarse = coarse;
  }

  get triangles(): number {
    return this.#figure.triangles;
  }

  do(deed: Deed): Timing {
    const pose = POSE_OF[deed];
    this.#figure.play(pose, { restart: true, then: 'ready' });
    const lasts = ONCE[pose] ?? 0;
    return { lasts, lands: lasts * (LANDS[pose] ?? 0.2) };
  }

  update(seconds: number): void {
    this.#figure.update(seconds);
  }

  dispose(): void {
    this.#figure.dispose();
  }
}
