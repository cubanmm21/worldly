/**
 * The creatures in the tableaux of the story (core/tableaux.ts): the goblins of
 * the Rooks' Hollow about their camp, seen from its rim before anybody fights.
 * Each does the one thing it is there for, and goes to a new place when a film
 * gives it one. All of it is for the eye: none can be greeted, fought, or clicked.
 *
 * Twenty-five bodies would take three seconds to sculpt, so those of one rank
 * share a few moulds (fight/goblin.ts), and differ in size, movement, and doing.
 * Nothing is moved that is out of view, and sleepers and those far off move less often.
 *
 * Depends on: three.js, core (foes, tableaux: types), fight (goblin, goblinDeeds,
 * goblinGear), bystander.ts (Scene), goblinDoings.ts, goblinProps.ts, look.ts,
 * random.ts, work.ts.
 */
import { Group } from 'three';
import type { Foe } from '../../../core/fight/foes';
import type { CreaturePlace } from '../../../core/tableaux';
import type { Scene } from '../bystander';
import {
  breakMould,
  castGoblin,
  mouldGoblin,
  type Goblin,
  type GoblinMould,
} from '../fight/goblin';
import { goblinDeed, type GoblinDeed } from '../fight/goblinDeeds';
import { rankOf } from '../fight/goblinGear';
import type { Look } from '../look';
import { hash } from '../random';
import type { Work } from '../work';
import { DROP, DROPS, peacefulDoings, TREAD, type CampClock } from './goblinDoings';
import { GoblinProp, Sack } from './goblinProps';

/** From how near they are made, and how far they are taken away again, in metres. */
const MEET_WITHIN = 125;
const LOSE_BEYOND = 170;
/** How many different bodies the goblins of one rank have among them. */
const BODIES = 2;
/** Milliseconds of each frame in which they are made, even if no time is left. */
const LEAST = 1.2;
/** How fast they go unless their data says otherwise, in metres a second. */
const PACE = 1.4;
/** How quickly they turn, per second. */
const TURNING = 5;
/** How often those move who are drawn in less detail, and those who sleep, in frames. */
const COARSE_EVERY = 3;
const ASLEEP_EVERY = 4;
/** Once drawn in less detail, one must come this share nearer to change back. */
const RETURN = 0.85;

/** What the camp needs to know each frame. */
export interface CampMoment extends Pick<Scene, 'seconds' | 'x' | 'z' | 'seenFrom'> {
  /** Every creature in a tableau. Core makes the list anew when anything may have changed. */
  readonly places: readonly CreaturePlace[];
  /** Whether clouds are before the view. What a film has them do waits until it can be seen. */
  readonly isHidden: boolean;
  /** Until when they may be made, as `performance.now()` counts. */
  readonly deadline: number;
}

/** A goblin of the camp. */
interface Dweller {
  readonly id: string;
  readonly goblin: Goblin;
  readonly prop: GoblinProp;
  place: CreaturePlace;
  x: number;
  z: number;
  /** How far above the ground it is. */
  high: number;
  facing: number;
  /** Where it still has to go, and the seconds until it takes notice of that. */
  way: { readonly x: number; readonly z: number }[];
  waits: number;
  /** What it was last told to do. */
  told: GoblinDeed | undefined;
  /** Its sack: over its shoulder, or for how long it has been letting go of it. */
  sack: Sack | undefined;
  dropping: number;
  /** Seconds since it was last moved. */
  stale: number;
}

/** A whole number for a name. */
function numberOf(name: string): number {
  let sum = 7;
  for (const letter of name) sum = (Math.imul(sum, 31) + letter.charCodeAt(0)) | 0;
  return sum;
}

/** The creatures that the story shows, and nobody meets. */
export class Camp {
  readonly group = new Group();
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #foes: Readonly<Record<string, Foe>>;
  #figureRange: number;
  readonly #clock: CampClock = { time: 0 };
  readonly #doings = peacefulDoings(this.#clock);
  readonly #moulds = new Map<string, GoblinMould>();
  #dwellers: Dweller[] = [];
  /** Those who are still to be made. */
  #waiting: string[] = [];
  #making: { readonly key: string; readonly work: Work<GoblinMould> } | undefined;
  #places: readonly CreaturePlace[] = [];
  #sacks: Sack[] = [];
  #frame = 0;

  constructor(
    look: Look,
    heightAt: (x: number, z: number) => number,
    foes: Readonly<Record<string, Foe>>,
    figureRange: number,
  ) {
    this.#look = look;
    this.#heightAt = heightAt;
    this.#foes = foes;
    this.#figureRange = figureRange;
  }

  /** Whether some are still to be made. */
  get busy(): boolean {
    return this.#waiting.length > 0;
  }

  /** Everybody who is there, for tests. */
  get all(): readonly Pick<Dweller, 'id' | 'x' | 'z' | 'goblin'>[] {
    return this.#dwellers;
  }

  /** Takes the setting for how near they are drawn in full detail, in metres. */
  configure(figureRange: number): void {
    this.#figureRange = figureRange;
  }

  /** Moves everyone on. */
  update(moment: CampMoment): void {
    const { places, seconds, deadline } = moment;
    if (places !== this.#places) this.#direct(places);
    if (places.length === 0 && this.#dwellers.length === 0) return;
    this.#frame += 1;
    this.#clock.time += seconds;
    if (this.#frame % 20 === 1) this.#meet(moment);
    this.#make(Math.max(deadline, performance.now() + LEAST));
    for (const [i, one] of this.#dwellers.entries()) this.#live(one, moment, i);
    for (const sack of this.#sacks) sack.fall(seconds);
  }

  /** Takes everyone away, and frees what they were made from. */
  dispose(): void {
    for (const one of this.#dwellers) this.#lose(one);
    for (const mould of this.#moulds.values()) breakMould(mould);
    for (const sack of this.#sacks) sack.dispose();
    this.#moulds.clear();
    this.#dwellers = [];
    this.#sacks = [];
    this.#waiting = [];
    this.#making = undefined;
  }

  /** Gives each its place of now. Whoever has none is gone at once, and all it took when none are left. */
  #direct(places: readonly CreaturePlace[]): void {
    const before = this.#places;
    this.#places = places;
    if (places.length === 0) {
      if (before.length > 0) this.dispose();
      return;
    }
    // The list is new after every action, though hardly ever different.
    const now = new Map(places.map((p) => [p.id, p]));
    this.#waiting = this.#waiting.filter((id) => now.has(id));
    this.#dwellers = this.#dwellers.filter((one) => {
      const place = now.get(one.id);
      if (!place) {
        this.#lose(one);
        return false;
      }
      if (place.creature === one.place.creature) return true;
      const { x, z } = one.place;
      one.place = place;
      one.waits = place.creature.after ?? 0;
      if (place.x !== x || place.z !== z) one.way = [...place.by, place];
      if (place.creature.doing === 'haul' && !one.sack) {
        one.sack = new Sack(this.#look);
        this.group.add(one.sack.group);
      }
      return true;
    });
  }

  #lose({ goblin, prop, sack }: Dweller): void {
    goblin.group.removeFromParent();
    prop.dispose();
    sack?.dispose();
    goblin.dispose();
  }

  /** Sees to it that those nearby are there, and those far off are not. */
  #meet({ x, z, places }: CampMoment): void {
    const away = (p: { readonly x: number; readonly z: number }): number =>
      Math.hypot(p.x - x, p.z - z);
    this.#dwellers = this.#dwellers.filter((one) => {
      if (away(one) <= LOSE_BEYOND) return true;
      this.#lose(one);
      return false;
    });
    const known = new Set([...this.#waiting, ...this.#dwellers.map((d) => d.id)]);
    for (const place of places) {
      if (!known.has(place.id) && away(place) <= MEET_WITHIN) this.#waiting.push(place.id);
    }
  }

  /** Makes those who are missing, bit by bit, until the time is up. */
  #make(until: number): void {
    while (this.#waiting[0] !== undefined && performance.now() < until) {
      const place = this.#places.find((p) => p.id === this.#waiting[0]);
      const foe = place && this.#foes[place.creature.foe];
      if (!place || !foe) {
        this.#waiting.shift();
        continue;
      }
      // Which body it has goes by its place among those of its kind, so that neighbours differ.
      const kin = this.#places.filter((p) => p.creature.foe === foe.id);
      const key = `${foe.id}-${kin.indexOf(place) % BODIES}`;
      const mould = this.#moulds.get(key);
      if (mould) {
        this.#waiting.shift();
        this.#raise(place, foe, mould);
        continue;
      }
      if (this.#making?.key !== key) {
        this.#making = { key, work: mouldGoblin(foe, numberOf(key), this.#look) };
      }
      const step = this.#making.work.next();
      if (!step.done) continue;
      this.#moulds.set(key, step.value);
      this.#making = undefined;
    }
  }

  #raise(place: CreaturePlace, foe: Foe, mould: GoblinMould): void {
    const seed = numberOf(place.id);
    const goblin = castGoblin(mould, foe, seed);
    const { x, z, faceX, faceZ, creature } = place;
    this.group.add(goblin.group);
    this.#dwellers.push({
      ...{ id: place.id, goblin, place, x, z, high: creature.high ?? 0 },
      prop: new GoblinProp(goblin, this.#clock, this.#look),
      facing: Math.atan2(faceX, faceZ),
      ...{ way: [], waits: 0, told: undefined, sack: undefined, dropping: 0 },
      // So that not all of them are looked after in the same frame.
      stale: hash(seed, 3) * 0.1,
    });
  }

  /** Has one do for a frame what it is there for. */
  #live(one: Dweller, { seconds, seenFrom, isHidden }: CampMoment, turn: number): void {
    const { goblin, place } = one;
    const { creature } = place;
    const waits = one.waits > 0;
    if (!isHidden) one.waits = Math.max(0, one.waits - seconds);
    let speed = 0;
    if (!waits) {
      speed = this.#walkOn(one, creature.pace ?? PACE, seconds);
      if (speed === 0) {
        turnTo(one, Math.atan2(place.faceX, place.faceZ), seconds);
        one.high += ((creature.high ?? 0) - one.high) * (1 - Math.exp(-seconds * 8));
      }
      this.#tell(one, this.#doingOf(one, speed > 0, seconds));
    } else if (!one.told) this.#tell(one, this.#doings[creature.doing]);

    const y = this.#heightAt(one.x, one.z) + one.high;
    const { group } = goblin;
    group.position.set(one.x, y, one.z);
    group.rotation.y = one.facing;
    goblin.speed = speed;
    one.stale += seconds;
    const seen = seenFrom(one.x, y, one.z);
    group.visible = seen < Infinity;
    if (!group.visible) return;
    goblin.coarse = seen > this.#figureRange * (goblin.coarse ? RETURN : 1);
    const every = creature.doing === 'sleep' ? ASLEEP_EVERY : goblin.coarse ? COARSE_EVERY : 1;
    if (speed === 0 && one.dropping === 0 && (this.#frame + turn) % every !== 0) return;
    goblin.update(one.stale);
    one.stale = 0;
    one.prop.update();
    if (one.sack) {
      group.updateMatrix();
      one.sack.carry(goblin, 1 - Math.min(1, one.dropping / DROPS.at));
    }
  }

  /** Goes on along its way for a frame. Returns how fast. */
  #walkOn(one: Dweller, pace: number, seconds: number): number {
    const next = one.way[0];
    if (!next) return 0;
    const [dx, dz] = [next.x - one.x, next.z - one.z];
    const left = Math.hypot(dx, dz);
    const step = Math.min(left, pace * seconds);
    if (left > 0.001) {
      one.x += (dx / left) * step;
      one.z += (dz / left) * step;
      turnTo(one, Math.atan2(dx, dz), seconds);
    }
    one.high *= Math.exp(-seconds * 8);
    if (left - step < 0.03) one.way.shift();
    return pace;
  }

  /** What it does now, and lets go of its sack when it is time. */
  #doingOf(one: Dweller, walks: boolean, seconds: number): GoblinDeed {
    const { doing, foe } = one.place.creature;
    const rank = rankOf(this.#foes[foe]?.natural ?? null);
    if (walks) {
      if (rank === 'chief') return one.sack ? TREAD.laden : TREAD.free;
      return goblinDeed('walk', rank);
    }
    if (doing !== 'haul' || (!one.sack && one.dropping === 0)) return this.#doings[doing];
    one.dropping += seconds;
    if (one.sack && one.dropping >= DROPS.at) {
      one.sack.letGo(this.#heightAt);
      this.#sacks.push(one.sack);
      one.sack = undefined;
    }
    if (one.dropping < DROPS.lasts) return DROP;
    one.dropping = 0;
    return this.#doings[doing];
  }

  #tell(one: Dweller, doing: GoblinDeed): void {
    if (one.told === doing) return;
    one.told = doing;
    one.goblin.keep(doing);
    const isThere = one.way.length === 0;
    one.prop.hold(isThere ? one.place.creature.doing : undefined);
  }
}

/** Turns one toward an angle, a little more each frame. */
function turnTo(one: Dweller, angle: number, seconds: number): void {
  const turn = Math.atan2(Math.sin(angle - one.facing), Math.cos(angle - one.facing));
  one.facing += turn * (1 - Math.exp(-seconds * TURNING));
}
