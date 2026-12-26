/**
 * A wolf in a fight: a wild `Dog` that does what a fight asks of it. Its feet
 * are put on the ground of the world where it stands, so give it `heightAt`
 * on uneven land.
 *
 * Depends on: actor.ts, animal (dog, dogRig, wolfDeeds), look.ts, work.ts.
 */
import type { Group } from 'three';
import { raiseDog, type Dog } from '../animal/dog';
import type { BeastLooks } from '../animal/dogRig';
import { wolfDeed, type WolfDeed } from '../animal/wolfDeeds';
import type { Look } from '../look';
import type { Work } from '../work';
import type { Actor, Deed, DeedOptions, Timing } from './actor';

/** What every enemy can do besides what an actor must: be drawn more cheaply, and feel the ground. */
export interface FoeActor extends Actor {
  /** Whether it is drawn with fewer points, for when it is far away. */
  coarse: boolean;
  readonly triangles: number;
  /** The height of the ground, for feet on uneven land. Null for level ground. */
  heightAt: ((x: number, z: number) => number) | null;
}

/** Makes a wolf bit by bit. `self` is a number from 0 to 1 of its own. */
export function* raiseBeast(looks: BeastLooks, look: Look, self: number): Work<Beast> {
  return new Beast(yield* raiseDog(looks, look, self), self);
}

/** A wolf that fights. */
export class Beast implements FoeActor {
  readonly group: Group;
  speed = 0;
  heightAt: ((x: number, z: number) => number) | null = null;
  readonly #dog: Dog;
  #doing: WolfDeed = wolfDeed('ready');
  readonly #self: number;
  #options: Required<Omit<DeedOptions, 'already'>> = { variant: 0, from: 0, force: 0.5 };
  #age = 0;

  constructor(dog: Dog, self: number) {
    this.#self = self;
    this.#dog = dog;
    this.group = dog.group;
    dog.joy = 0;
    dog.gaze = null;
    dog.act = (stance, moment) => {
      const planted = this.#doing.write(stance, {
        ...moment,
        ...this.#options,
        age: this.#age,
        tall: dog.size.shoulder,
      });
      return { planted, ease: this.#doing.ease ?? 26 };
    };
  }

  get coarse(): boolean {
    return this.#dog.coarse;
  }

  set coarse(coarse: boolean) {
    this.#dog.coarse = coarse;
  }

  get triangles(): number {
    return this.#dog.triangles;
  }

  do(deed: Deed, options: DeedOptions = {}): Timing {
    this.#options = {
      variant: options.variant ?? 0,
      from: options.from ?? 0,
      force: options.force ?? 0.5,
    };
    if (deed === 'dead') {
      const { from, force } = this.#options;
      this.#dog.goLimp({ from, force, self: this.#self }, options.already);
    } else this.#dog.rise();
    this.#begin(wolfDeed(deed, options));
    return this.#doing.timing;
  }

  update(seconds: number): void {
    this.#age += seconds;
    const { then, timing } = this.#doing;
    if (then && this.#age >= timing.lasts) this.#begin(wolfDeed(then));
    const { position, rotation } = this.group;
    this.#dog.speed = this.speed;
    this.#dog.update(seconds, {
      x: position.x,
      z: position.z,
      facing: rotation.y,
      heightAt: this.heightAt ?? (() => position.y),
    });
  }

  dispose(): void {
    this.#dog.dispose();
  }

  #begin(doing: WolfDeed): void {
    this.#doing = doing;
    this.#age = 0;
    this.#dog.play(doing.pose);
  }
}
