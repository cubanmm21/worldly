/**
 * The companions of the party on the stage. They walk behind the hero, along
 * the way the hero took, so that doors, bridges, and corners are no trouble,
 * and keep out of each other's way. In a fight the fight moves them. All of it
 * is for the eye: core has the whole party where the hero is.
 *
 * Depends on: three.js, core (character, gear, land, residents; types mostly),
 * walker.ts, figure/figure.ts, look.ts, work.ts, crowd.ts (Person).
 */
import { Group } from 'three';
import type { Character } from '../../core/character';
import type { GameContent } from '../../core/content';
import { outfitOf } from '../../core/gear';
import type { Land } from '../../core/land';
import type { Person } from './crowd';
import { raiseFigure, type Figure } from './figure/figure';
import type { Look } from './look';
import { Walker } from './walker';
import { finishNow, type Work } from './work';

/** How far behind the hero the first walks, and each one after, in metres along the way. */
const BEHIND = 1.7;
const EACH = 1.15;
/** How far to the side of the way they walk, in turns, in metres. */
const ASIDE = 0.65;
/** A step of the way is remembered every so many metres, and so many of them. */
const CRUMB = 0.5;
const CRUMBS = 60;
/** They set out when they are this far from where they should be, and stop this near, in metres. */
const SETS_OUT = 1.1;
const STOPS = 0.35;
/** They step aside for anyone nearer than this, in metres. */
const ROOM = 0.85;
/** From this far off they run, and beyond this they are brought along at once, in metres. */
const RUNS_FROM = 3.2;
const LOST = 32;
/** Seconds without getting anywhere before they are brought along. */
const STUCK = 2.5;
/** How much faster than the hero they are when they have fallen behind. */
const HASTE = 1.22;
/** Seconds after the hero stops until they look around instead of ahead. */
const RESTS = 1.5;
/** From this speed they run, in metres a second. */
const RUNNING = 4.4;
/** Seen from this far off they are drawn with fewer points, in metres. */
const COARSE_FROM = 26;

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Someone on the stage who is handed over from the crowd, or back to it. */
export interface Handed extends Spot {
  readonly figure: Figure;
  readonly facing: number;
}

interface Follower extends Person {
  readonly walker: Walker;
  isGoing: boolean;
  /** Seconds they have wanted to go and did not. */
  stuck: number;
}

/** What the followers need to know each frame. */
export interface FollowMoment extends Spot {
  readonly seconds: number;
  /** The way the hero faces, and how fast they go. */
  readonly facing: number;
  readonly speed: number;
  /** Whoever is in a dialogue, who faces the hero until it is over. */
  readonly talking: object | undefined;
  /** How far a spot is from the camera, or infinity if it is out of view. */
  readonly seenFrom: (x: number, y: number, z: number) => number;
}

/** The companions behind the hero. */
export class Followers {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #content: GameContent;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #blocked: (x: number, z: number) => boolean;
  #people: Follower[] = [];
  /** Figures being made, by the ID of the character. */
  readonly #coming = new Map<string, Work<Figure>>();
  /** The way the hero came, the latest step first. */
  #trail: Spot[] = [];
  #rested = 0;

  constructor(
    land: Land,
    look: Look,
    content: GameContent,
    heightAt: (x: number, z: number) => number,
    blocked: (x: number, z: number) => boolean,
  ) {
    this.#land = land;
    this.#look = look;
    this.#content = content;
    this.#heightAt = heightAt;
    this.#blocked = blocked;
  }

  /** Everyone who is there. */
  get people(): readonly Person[] {
    return this.#people;
  }

  /**
   * Sees to it that these characters are there, dressed as they are now, and no
   * others. `take` gives the figure of someone who stood in the crowd until now,
   * and `giveBack` is called for whoever leaves.
   */
  attend(
    members: readonly Character[],
    hero: Spot,
    take: (id: string) => Handed | undefined,
    giveBack: (id: string, handed: Handed) => boolean,
  ): void {
    for (const person of this.#people) {
      if (members.some((m) => m.id === person.id)) continue;
      const handed = this.release(person.id);
      if (handed && !giveBack(person.id, handed)) {
        handed.figure.group.removeFromParent();
        handed.figure.dispose();
      }
    }
    for (const id of this.#coming.keys()) {
      if (!members.some((m) => m.id === id)) this.#coming.delete(id);
    }
    for (const member of members) {
      const outfit = outfitOf(this.#content, member);
      const person = this.#people.find((p) => p.id === member.id);
      if (person) person.figure.setOutfit(outfit);
      if (person || this.#coming.has(member.id)) continue;
      const handed = take(member.id);
      if (handed) {
        this.#add(member.id, handed.figure, handed, handed.facing);
        handed.figure.setOutfit(outfit);
      } else {
        this.#coming.set(member.id, this.#raise(member, hero));
      }
    }
  }

  *#raise(member: Character, hero: Spot): Work<Figure> {
    const outfit = outfitOf(this.#content, member);
    const figure = yield* raiseFigure(member.appearance, outfit, this.#look);
    this.#add(member.id, figure, this.#besideHero(hero, this.#people.length), 0);
    return figure;
  }

  #add(id: string, figure: Figure, { x, z }: Spot, facing: number): void {
    const walker = new Walker(this.#land, { x, z }, this.#blocked, () => undefined);
    walker.facing = facing;
    walker.haste = HASTE;
    const resident = this.#content.residents[id];
    figure.heightAt = this.#heightAt;
    figure.manner = resident?.manner ?? 'ease';
    this.group.add(figure.group);
    this.#people.push({
      id,
      figure,
      ...(resident && { resident }),
      x,
      z,
      walker,
      isGoing: false,
      stuck: 0,
    });
    this.#show(this.#people.at(-1)!, 0, Infinity);
  }

  /** Has someone there at once, and gives their figure and where they are. */
  need(id: string): Person | undefined {
    const coming = this.#coming.get(id);
    if (coming) finishNow(coming);
    this.#coming.delete(id);
    return this.#people.find((p) => p.id === id);
  }

  /** Lets go of someone without freeing their figure. */
  release(id: string): Handed | undefined {
    const person = this.#people.find((p) => p.id === id);
    if (!person) return undefined;
    this.#people = this.#people.filter((p) => p !== person);
    const { figure, x, z, walker } = person;
    return { figure, x, z, facing: walker.facing };
  }

  /** Puts someone where a fight has left them. */
  settle(id: string, { x, z }: Spot, facing: number): void {
    const person = this.#people.find((p) => p.id === id);
    if (!person) return;
    person.walker.placeAt(this.#land.canStand(x, z) ? { x, z } : this.#besideHero({ x, z }, 0));
    person.walker.facing = facing;
    person.figure.play('stand');
  }

  /** Brings everyone to the hero, who was put somewhere else. */
  gather(hero: Spot): void {
    this.#trail = [];
    this.#people.forEach((person, i) => {
      person.walker.placeAt(this.#besideHero(hero, i));
    });
  }

  /** Has someone turn to a spot. */
  turnTo(id: string, { x, z }: Spot): void {
    const person = this.#people.find((p) => p.id === id);
    if (person) person.walker.facing = Math.atan2(x - person.x, z - person.z);
  }

  /** Makes figures until a moment, as `performance.now()` counts, and at least one step of one. */
  work(deadline: number): void {
    for (const [id, work] of this.#coming) {
      do {
        if (!work.next().done) continue;
        this.#coming.delete(id);
        break;
      } while (performance.now() < deadline);
      if (performance.now() >= deadline) return;
    }
  }

  /** Moves everyone on. */
  update(moment: FollowMoment): void {
    const { x, z, speed, seconds } = moment;
    const [last] = this.#trail;
    if (!last || Math.hypot(last.x - x, last.z - z) > CRUMB) {
      this.#trail = [{ x, z }, ...this.#trail.slice(0, CRUMBS - 1)];
    }
    this.#rested = speed > 0.2 ? 0 : this.#rested + seconds;
    this.#people.forEach((person, i) => {
      this.#lead(person, i, moment);
    });
  }

  dispose(): void {
    for (const { figure } of this.#people) {
      figure.group.removeFromParent();
      figure.dispose();
    }
    this.#people = [];
    this.#coming.clear();
  }

  /** Moves one of them toward their place behind the hero. */
  #lead(person: Follower, i: number, moment: FollowMoment): void {
    const { seconds, talking } = moment;
    const { walker } = person;
    const away = Math.hypot(moment.x - person.x, moment.z - person.z);
    if (away > LOST || person.stuck > STUCK) {
      walker.placeAt(this.#besideHero(moment, i));
      person.stuck = 0;
    }
    if (talking) {
      walker.update(seconds, STILL, 0);
      if (person === talking) this.#turn(walker, moment, seconds);
      this.#show(person, seconds, moment.seenFrom(person.x, 0, person.z));
      return;
    }
    const place = this.#placeOf(i);
    const left = Math.hypot(place.x - walker.x, place.z - walker.z);
    if (left > SETS_OUT) person.isGoing = true;
    else if (left < STOPS) person.isGoing = false;
    const crowding = this.#crowding(person, moment);
    let wanted = { x: 0, z: 0 };
    if (crowding) wanted = crowding;
    else if (person.isGoing) {
      const next = this.#nextTo(walker, place);
      wanted = { x: next.x - walker.x, z: next.z - walker.z };
    }
    const far = Math.hypot(wanted.x, wanted.z);
    const running = !crowding && (left > RUNS_FROM || moment.speed > RUNNING);
    // Slower for the last stretch, so that they come to rest instead of stopping dead.
    const push = far < 0.05 ? 0 : Math.min(1, 0.35 + left * 0.45) / far;
    const before = { x: walker.x, z: walker.z };
    walker.update(seconds, { right: wanted.x * push, up: -wanted.z * push, running }, 0);
    const moved = Math.hypot(walker.x - before.x, walker.z - before.z);
    const isStuck = person.isGoing && !crowding && moved < seconds * 0.4;
    person.stuck = isStuck ? person.stuck + seconds : 0;
    if (push === 0 && this.#rested > RESTS) this.#turn(walker, moment, seconds);
    this.#show(person, seconds, moment.seenFrom(person.x, 0, person.z));
  }

  /** Where one of them should be: some way back along the trail, a little to the side. */
  #placeOf(i: number): Spot {
    let left = BEHIND + EACH * i;
    for (let step = 1; step < this.#trail.length; step++) {
      const [from, to] = [this.#trail[step - 1]!, this.#trail[step]!];
      const long = Math.hypot(to.x - from.x, to.z - from.z);
      left -= long;
      if (left > 0 || long === 0) continue;
      const side = (i % 2 === 0 ? ASIDE : -ASIDE) / long;
      const spot = { x: to.x + (to.z - from.z) * side, z: to.z - (to.x - from.x) * side };
      const isFree = this.#land.canWalk(to.x, to.z, spot.x, spot.z);
      return isFree && !this.#blocked(spot.x, spot.z) ? spot : to;
    }
    // The hero has not gone far enough for anyone to be behind them.
    return this.#besideHero(this.#trail[0] ?? { x: 0, z: 0 }, i);
  }

  /** What to walk toward: the place itself, or the farthest step of the trail that can be reached. */
  #nextTo(from: Spot, place: Spot): Spot {
    const isOpen = (to: Spot): boolean => this.#land.canWalk(from.x, from.z, to.x, to.z);
    return isOpen(place) ? place : (this.#trail.find(isOpen) ?? place);
  }

  /** The way out of someone else's way, if they stand too close. */
  #crowding(person: Follower, hero: Spot): Spot | undefined {
    const others = [hero, ...this.#people.filter((p) => p !== person)];
    for (const other of others) {
      const dx = person.walker.x - other.x;
      const dz = person.walker.z - other.z;
      const apart = Math.hypot(dx, dz);
      if (apart >= ROOM) continue;
      // Exactly on top of each other: each goes a way of their own.
      if (apart < 0.05) return { x: 1, z: this.#people.indexOf(person) - 1 };
      // Somewhat to the side, or two who face each other would never get past.
      return { x: dx + dz * 0.5, z: dz - dx * 0.5 };
    }
    return undefined;
  }

  /** A spot near the hero where someone can stand, another for each. */
  #besideHero(hero: Spot, i: number): Spot {
    for (let turn = 0; turn < 10; turn++) {
      for (const far of [1.6, 1, 2.4]) {
        const angle = ((i * 2.1 + turn * 0.63) % 6.28) + Math.PI * 0.75;
        const spot = { x: hero.x + Math.sin(angle) * far, z: hero.z + Math.cos(angle) * far };
        const isFree =
          this.#land.canWalk(hero.x, hero.z, spot.x, spot.z) && !this.#blocked(spot.x, spot.z);
        if (isFree) return spot;
      }
    }
    return { x: hero.x, z: hero.z };
  }

  /** Turns someone who stands toward a spot, bit by bit. */
  #turn(walker: Walker, to: Spot, seconds: number): void {
    const wanted = Math.atan2(to.x - walker.x, to.z - walker.z) - walker.facing;
    const turn = Math.atan2(Math.sin(wanted), Math.cos(wanted));
    if (Math.abs(turn) > 0.35) walker.facing += turn * (1 - Math.exp(-seconds * 4));
  }

  #show(person: Follower, seconds: number, seen: number): void {
    const { figure, walker } = person;
    person.x = walker.x;
    person.z = walker.z;
    figure.group.position.set(walker.x, this.#heightAt(walker.x, walker.z), walker.z);
    figure.group.rotation.y = walker.facing;
    figure.speed = walker.speed;
    if (walker.speed > RUNNING) figure.play('run');
    else if (walker.speed > 0.15) figure.play('walk');
    else if (figure.pose === 'walk' || figure.pose === 'run') figure.play('stand');
    if (seen === Infinity) return;
    figure.coarse = seen > COARSE_FROM;
    figure.update(seconds);
  }
}

const STILL = { right: 0, up: 0, running: false } as const;
