/**
 * A column on the march, on the road into a settlement: ranks in step, with
 * banners and carts, that keep a little ahead of the hero, halt, and at last
 * break up, each to a tent. Who is in it and when is core's business
 * (core/column.ts). All of it is for the eye.
 *
 * Depends on: three.js, core (column, land, looks, wayfinding), bystander.ts,
 * figure/ (figure, poses), town/rollingCart.ts, look.ts, quality.ts, work.ts.
 */
import { Group } from 'three';
import {
  FOLLOWS,
  formationOf,
  type Column,
  type Formation,
  type March,
  type Marcher,
} from '../../core/column';
import type { GameContent } from '../../core/content';
import type { Land } from '../../core/land';
import { outfitOf } from '../../core/looks';
import { seekWay, type Step } from '../../core/wayfinding';
import { Bystander, type Scene } from './bystander';
import type { Person } from './crowd';
import { raiseFigure } from './figure/figure';
import { cadence } from './figure/poses';
import type { Look } from './look';
import type { Quality } from './quality';
import { raiseCart, type RollingCart } from './town/rollingCart';
import type { Work } from './work';

/** How far ahead of the hero the tail of a column likes to be, in metres. */
const AHEAD = 9;
/** Its least and greatest speed while it keeps ahead of the hero, in metres a second. */
const SPEEDS = { least: 0.7, most: 3.1 } as const;
/** How strongly it makes up for each metre too near or too far. */
const EAGER = 0.22;
/** How quickly it changes its speed, per second. */
const EASE = 1.6;
/** Below this speed it stands, in metres a second. */
const STILL = 0.12;
/** Seconds between two ranks when it breaks up, and how fast people then walk. */
const LEAVE = { every: 0.35, pace: 1.45 } as const;
/** How far everybody strays from their exact place, in metres. */
const STRAY = 0.07;
/** How far from the hero carts are drawn, in metres. */
const CARTS_WITHIN = 170;

/** What a column needs to know each frame. */
export interface MarchMoment extends Omit<Scene, 'heightAt' | 'quality' | 'frame'> {
  readonly doing: 'march' | 'halt' | 'disperse';
  readonly deadline: number;
}

interface InRank extends Bystander {
  readonly marcher: Marcher;
  readonly strayX: number;
  readonly strayZ: number;
  /** Seconds until they leave, once the column breaks up. */
  leaves: number;
  asked: boolean;
}

/** One column on its way. */
export class Marching {
  readonly group = new Group();
  readonly column: Column;
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #formation: Formation;
  readonly #way: March;
  readonly #ends: number;
  /** Where people go when it breaks up. */
  readonly #tents: readonly Step[];
  #quality: Quality;
  #people: InRank[] = [];
  readonly #carts: { readonly cart: RollingCart; readonly back: number }[] = [];
  #waiting: Work[] = [];
  #seeking: { readonly person: InRank; readonly work: Work<Step[]> } | undefined;
  /** How far its head is along the way, in metres, how fast it goes, and how far through a step. */
  #at: number;
  #speed = 0;
  #stride = 0;
  #frame = 0;
  #out: readonly Person[] = [];

  constructor(
    column: Column,
    road: { readonly way: March; readonly starts: number; readonly ends: number },
    options: {
      readonly land: Land;
      readonly look: Look;
      readonly heightAt: (x: number, z: number) => number;
      readonly looks: GameContent['looks'];
      readonly tents: readonly Step[];
      readonly cultureId: string;
      readonly quality: Quality;
    },
  ) {
    const { land, look, heightAt, looks, tents, cultureId, quality } = options;
    this.column = column;
    this.#way = road.way;
    this.#at = road.starts;
    this.#ends = road.ends;
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
    this.#tents = tents;
    this.#quality = quality;
    this.#formation = formationOf(column);
    this.#waiting = [
      ...this.#formation.people.map((m, i) => this.#make(m, i, looks)),
      ...this.#formation.carts.map((back, i) =>
        this.#build(back, cultureId, (i * 370 + 520) % 1000),
      ),
    ];
  }

  /** Everyone in it who can be seen now. */
  get people(): readonly Person[] {
    return this.#out;
  }

  /** Whether any of it is still to be made. */
  get busy(): boolean {
    return this.#waiting.length > 0;
  }

  /** How far its head is along its way, in metres. */
  get along(): number {
    return this.#at;
  }

  /** Takes the settings that concern people. */
  configure(quality: Quality): void {
    this.#quality = quality;
  }

  /** Moves it on. */
  update(moment: MarchMoment): void {
    const { seconds, doing, deadline } = moment;
    this.#frame += 1;
    while (this.#waiting[0] && performance.now() < deadline) {
      if (this.#waiting[0].next().done) this.#waiting.shift();
    }
    const wanted = doing === 'march' ? this.#wanted(moment) : 0;
    this.#speed += (wanted - this.#speed) * (1 - Math.exp(-seconds * EASE));
    if (wanted === 0 && this.#speed < STILL) this.#speed = 0;
    this.#at += this.#speed * seconds;
    this.#stride = (this.#stride + cadence(this.#speed) * seconds) % 1;
    const scene: Scene = {
      ...moment,
      heightAt: this.#heightAt,
      quality: this.#quality,
      frame: this.#frame,
    };
    for (const person of this.#people) {
      if (doing === 'disperse') this.#leave(person, scene);
      else this.#march(person, scene);
    }
    for (const { cart, back } of this.#carts) this.#pull(cart, back, scene);
    this.#seek(deadline);
    const out = this.#people.filter((p) => !p.hidden);
    if (out.length !== this.#out.length) this.#out = out;
  }

  /** Whether somebody is in it. A soldier in the ranks answers, but does not stop for a word. */
  greet(person: Person): boolean {
    return this.#people.some((p) => p === person);
  }

  /** Takes it away. */
  dispose(): void {
    for (const person of this.#people) person.dispose();
    for (const { cart } of this.#carts) cart.dispose();
    this.#people = [];
    this.#out = [];
    this.#waiting = [];
    this.#seeking = undefined;
    this.group.removeFromParent();
  }

  /** How fast it wants to go. */
  #wanted({ x, z }: MarchMoment): number {
    const left = this.#ends - this.#at;
    if (left <= 0) return 0;
    const { pace } = this.column;
    // It comes to rest over the last stretch.
    const brake = 0.25 + left * 0.8;
    if (typeof pace === 'number') return Math.min(pace, brake);
    if (pace === 'behind') {
      // It stops short of a hero who stands, and does not turn back for one who does.
      const gap = this.#way.nearest(x, z) - FOLLOWS - this.#at;
      return gap < 0.5 ? 0 : Math.min(SPEEDS.most, gap * EAGER + SPEEDS.least, brake);
    }
    const lead = this.#at - this.#formation.length - this.#way.nearest(x, z);
    const wanted = 1.5 + (AHEAD - lead) * EAGER;
    return Math.min(Math.max(SPEEDS.least, Math.min(SPEEDS.most, wanted)), brake);
  }

  *#make(marcher: Marcher, index: number, looks: GameContent['looks']): Work {
    const look = looks[marcher.lookId];
    if (!look) throw new Error(`There is no look "${marcher.lookId}".`);
    const figure = yield* raiseFigure(look.appearance, outfitOf(look), this.#look);
    figure.manner = marcher.role === 'march' ? (look.manner ?? 'ease') : 'ease';
    figure.cart = marcher.role === 'march' ? null : marcher.role;
    const stray = (n: number): number => (((index + 1) * n) % 1) * 2 * STRAY - STRAY;
    const person: InRank = Object.assign(new Bystander(marcher.id, figure, index + 1), {
      marcher,
      strayX: marcher.role === 'march' ? stray(0.618034) : 0,
      strayZ: marcher.role === 'march' ? stray(0.754878) : 0,
      leaves: 0,
      asked: false,
    });
    person.leaves = (marcher.back / 1.7) * LEAVE.every + stray(0.35) * 8 + 0.6;
    const { x, z, facing } = this.#placeOf(person);
    person.put(x, z, facing);
    this.#people.push(person);
    this.group.add(figure.group);
  }

  *#build(back: number, cultureId: string, variety: number): Work {
    const cart = yield* raiseCart(this.#look, cultureId, variety);
    this.#carts.push({ cart, back });
    this.group.add(cart.group);
  }

  /** Where somebody's place in the ranks is now. */
  #placeOf({ marcher, strayX, strayZ }: InRank): { x: number; z: number; facing: number } {
    const { x, z, dirX, dirZ } = this.#way.spot(this.#at - marcher.back + strayZ);
    const side = marcher.side + strayX;
    return { x: x + dirZ * side, z: z - dirX * side, facing: Math.atan2(dirX, dirZ) };
  }

  /** Keeps somebody in their place, in step with everyone. */
  #march(person: InRank, scene: Scene): void {
    const { x, z, facing } = this.#placeOf(person);
    person.x = x;
    person.z = z;
    person.facing = facing;
    const isGoing = this.#speed > 0;
    if (isGoing) person.figure.stride = this.#stride;
    person.show(scene, isGoing ? 'walk' : 'stand', this.#speed);
  }

  /** Has somebody walk off to a tent, when it is their turn. */
  #leave(person: InRank, scene: Scene): void {
    const { seconds } = scene;
    person.leaves -= seconds;
    if (person.hidden) {
      person.show(scene, 'stand');
      return;
    }
    if (person.walkOn(LEAVE.pace, seconds)) {
      if (person.way.length === 0) person.hidden = true;
      person.show(scene, 'walk', LEAVE.pace);
      return;
    }
    if (person.leaves <= 0 && !person.asked && !this.#seeking) {
      person.asked = true;
      person.figure.cart = null;
      person.figure.manner = 'ease';
      const tent = this.#tents[this.#people.indexOf(person) % Math.max(1, this.#tents.length)];
      if (tent) this.#seeking = { person, work: seekWay(this.#land, person, tent) };
      else person.hidden = true;
    }
    person.show(scene, 'stand');
  }

  /** Moves a cart to its place, tilted as the ground is. */
  #pull(cart: RollingCart, back: number, scene: Scene): void {
    const { x, z, dirX, dirZ } = this.#way.spot(this.#at - back);
    const { group } = cart;
    group.visible = Math.hypot(x - scene.x, z - scene.z) < CARTS_WITHIN;
    if (!group.visible) return;
    const [front, rear] = [
      this.#heightAt(x + dirX * 1.2, z + dirZ * 1.2),
      this.#heightAt(x - dirX * 1.2, z - dirZ * 1.2),
    ];
    group.position.set(x, (front + rear) / 2, z);
    group.rotation.set(-Math.atan2(front - rear, 2.4), Math.atan2(dirX, dirZ), 0, 'YXZ');
    cart.roll(this.#speed * scene.seconds);
  }

  #seek(deadline: number): void {
    if (!this.#seeking) return;
    const { person, work } = this.#seeking;
    let step = work.next();
    while (!step.done && performance.now() < deadline) step = work.next();
    if (!step.done) return;
    this.#seeking = undefined;
    person.way = step.value;
    if (person.way.length === 0) person.hidden = true;
  }
}
