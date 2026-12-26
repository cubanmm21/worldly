/**
 * The people who walk along with the hero (core/escorts.ts), on the stage.
 * Each has a place in the group, ahead, beside, or behind. They keep to the
 * hero's pace, wait when the hero stops or falls back, hurry when the hero
 * runs, and step out of the way. When the way is at its end they go back to
 * the crowd, which walks them to where they belong. All of it is for the eye.
 *
 * Depends on: three.js, core (appearance, escorts, land, residents; types
 * mostly), walker.ts, figure/figure.ts, crowd.ts and followers.ts (types),
 * look.ts, quality.ts, work.ts.
 */
import { Group } from 'three';
import { emptyOutfit } from '../../core/appearance';
import { placeOnWay, strays, type Escort, type EscortNow } from '../../core/escorts';
import type { Land } from '../../core/land';
import type { Resident } from '../../core/residents';
import type { Person } from './crowd';
import { raiseFigure, type Figure } from './figure/figure';
import type { Handed } from './followers';
import type { Look } from './look';
import type { Quality } from './quality';
import { Walker } from './walker';
import type { Work } from './work';

/** They set out when they are this far from their place, and stop this near, in metres. */
const SETS_OUT = 1.3;
const STOPS = 0.3;
/** How much faster than the hero they go for each metre they are behind their place, per second. */
const EAGER = 0.75;
/** Their least and greatest speed on the way, in metres a second. */
const SPEEDS = { least: 0.7, most: 7.4 } as const;
/** What a walker does at full push, walking and running, in metres a second. */
const WALK = 3.1;
const RUN = 6.6;
/** From this speed they run. */
const RUNNING = 4.2;
/** The hero must fall this far back before those ahead come to look, in metres. */
const COMES_BACK = 16;
/** They look this far ahead along the way, so that they walk along it and not across, in metres. */
const LOOKS_AHEAD = 3.5;
/** They step aside for the hero, and for each other, when nearer than this, in metres. */
const ROOM = { hero: 1.15, other: 0.8 } as const;
/** How fast they step aside, as a share of walking. */
const SIDESTEP = 0.75;
/** Farther than this from their place they are brought there at once, in metres. */
const LOST = 45;
/** Seconds without getting anywhere before they are brought along. */
const STUCK = 4;
/** Seconds after the hero stops until those just ahead turn round, and how far ahead that is, in metres. */
const TURNS_ROUND = { after: 1.4, within: 9 } as const;
/** How long someone waits whom the hero wants to speak to, in seconds. */
const WAITS = 7;
/** Farther than this from the hero they are not drawn, in metres. */
const DRAW_WITHIN = 150;
/** Cloaks move at least this near the camera, on any setting. */
const CLOAKS_WITHIN = 14;

interface Spot {
  readonly x: number;
  readonly z: number;
}

interface Companion extends Person {
  readonly resident: Resident;
  readonly walker: Walker;
  place: Escort['people'][number];
  /** How far along the way they want to be, in metres. It seldom goes back. */
  aim: number;
  isGoing: boolean;
  /** Seconds they have wanted to go and did not. */
  stuck: number;
  /** Seconds they still wait for the hero to come and speak to them. */
  waits: number;
}

/** What those who walk along need to know each frame. */
export interface EscortMoment extends Spot {
  readonly seconds: number;
  /** How fast the hero goes, in metres a second. */
  readonly speed: number;
  /** Whoever is in a dialogue, if there is one. Everybody waits for it. */
  readonly talking: object | undefined;
  /** How far a spot is from the camera, or infinity if it is out of view. */
  readonly seenFrom: (x: number, y: number, z: number) => number;
}

/** Those who walk along with the hero. */
export class Escorting {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #blocked: (x: number, z: number) => boolean;
  #quality: Quality;
  #now: EscortNow | undefined;
  #people: Companion[] = [];
  /** Figures being made, by the ID of the resident. */
  readonly #coming = new Map<string, Work>();
  #rested = 0;

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    blocked: (x: number, z: number) => boolean,
    quality: Quality,
  ) {
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
    this.#blocked = blocked;
    this.#quality = quality;
  }

  /** Everyone who walks along. */
  get people(): readonly Person[] {
    return this.#people;
  }

  /** Whether some of them are still to be made. */
  get busy(): boolean {
    return this.#coming.size > 0;
  }

  /** Takes the settings that concern people. */
  configure(quality: Quality): void {
    this.#quality = quality;
  }

  /** Whether a resident walks along, or is about to. */
  has(id: string): boolean {
    return this.#coming.has(id) || this.#people.some((p) => p.id === id);
  }

  /**
   * Sees to it that those of an escort who are in the world walk along, and
   * nobody else. `take` gives the figure of someone who stood in the crowd until
   * now, and `giveBack` is called for whoever stays behind.
   */
  attend(
    now: EscortNow | undefined,
    residents: Readonly<Record<string, Resident>>,
    isHere: (id: string) => boolean,
    take: (id: string) => Handed | undefined,
    giveBack: (id: string, handed: Handed) => boolean,
  ): void {
    const isOther = now?.escort !== this.#now?.escort;
    this.#now = now;
    const places = now?.escort.people.filter((p) => isHere(p.resident)) ?? [];
    for (const person of this.#people) {
      if (places.some((p) => p.resident === person.id)) continue;
      const handed = this.release(person.id);
      if (handed && !giveBack(person.id, handed)) {
        handed.figure.group.removeFromParent();
        handed.figure.dispose();
      }
    }
    for (const id of this.#coming.keys()) {
      if (!places.some((p) => p.resident === id)) this.#coming.delete(id);
    }
    if (!now) return;
    for (const place of places) {
      const id = place.resident;
      const person = this.#people.find((p) => p.id === id);
      if (person) {
        person.place = place;
        if (isOther) person.aim = now.way.nearest(person.x, person.z);
        continue;
      }
      const resident = residents[id];
      if (!resident || this.#coming.has(id)) continue;
      const handed = take(id);
      if (handed) this.#add(resident, place, handed, now);
      else this.#coming.set(id, this.#raise(resident, place));
    }
  }

  /** Lets go of someone without freeing their figure. */
  release(id: string): Handed | undefined {
    const person = this.#people.find((p) => p.id === id);
    if (!person) return undefined;
    this.#people = this.#people.filter((p) => p !== person);
    const { figure, x, z, walker } = person;
    return { figure, x, z, facing: walker.facing };
  }

  /** Has someone wait for the hero, who wants to speak to them. Returns whether they are here. */
  greet(person: Person): boolean {
    const mine = this.#people.find((p) => p === person);
    if (mine) mine.waits = WAITS;
    return mine !== undefined;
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
  update(moment: EscortMoment): void {
    const now = this.#now;
    this.#rested = moment.speed > 0.2 ? 0 : this.#rested + moment.seconds;
    if (!now || this.#people.length === 0) return;
    const hero = now.way.nearest(moment.x, moment.z);
    // Nobody goes on without the hero, who may have a look at something aside.
    const isAstray = strays(now.way, moment);
    for (const person of this.#people) {
      this.#aim(person, hero, isAstray);
      this.#lead(person, now, hero, moment);
      this.#show(person, moment);
    }
  }

  /** Takes everyone away. */
  dispose(): void {
    for (const { figure } of this.#people) {
      figure.group.removeFromParent();
      figure.dispose();
    }
    this.#people = [];
    this.#coming.clear();
    this.#now = undefined;
  }

  *#raise(resident: Resident, place: Companion['place']): Work {
    const outfit = { ...emptyOutfit(), ...resident.outfit };
    const figure: Figure = yield* raiseFigure(resident.appearance, outfit, this.#look);
    figure.manner = resident.manner ?? 'ease';
    const now = this.#now;
    if (!now) {
      figure.dispose();
      return;
    }
    const { x, z, faceX, faceZ } = placeOnWay(this.#land, now.way, place, now.hero);
    this.#add(resident, place, { figure, x, z, facing: Math.atan2(faceX, faceZ) }, now);
  }

  #add(
    resident: Resident,
    place: Companion['place'],
    { figure, x, z, facing }: Handed,
    { way }: EscortNow,
  ): void {
    const walker = new Walker(this.#land, { x, z }, this.#blocked, () => undefined);
    walker.facing = facing;
    this.group.add(figure.group);
    const aim = way.nearest(x, z);
    const person: Companion = {
      ...{ id: resident.id, resident, figure, x, z, walker, place, aim },
      ...{ isGoing: false, stuck: 0, waits: 0 },
    };
    this.#people.push(person);
    figure.group.position.set(x, this.#heightAt(x, z), z);
    figure.group.rotation.y = facing;
  }

  /** Decides how far along the way somebody wants to be. */
  #aim(person: Companion, hero: number, isAstray: boolean): void {
    if (isAstray) return;
    const wanted = Math.max(0, hero + person.place.ahead);
    if (wanted > person.aim || person.aim - wanted > COMES_BACK) person.aim = wanted;
  }

  /** Moves one of them toward their place. */
  #lead(person: Companion, { way }: EscortNow, hero: number, moment: EscortMoment): void {
    const { seconds, talking } = moment;
    const { walker, place, aim } = person;
    person.waits -= seconds;
    if (talking !== undefined || person.waits > 0) {
      walker.update(seconds, STILL, 0);
      if (person === talking || person.waits > 0) turn(walker, moment, seconds);
      return;
    }
    const spot = placeOnWay(this.#land, way, { ahead: aim - hero, side: place.side }, hero);
    const left = Math.hypot(spot.x - walker.x, spot.z - walker.z);
    if (left > LOST || person.stuck > STUCK) {
      const to = left > LOST ? spot : way.spot(aim);
      walker.placeAt(to);
      person.stuck = 0;
      return;
    }
    if (left > SETS_OUT) person.isGoing = true;
    else if (left < STOPS) person.isGoing = false;
    const crowding = this.#crowding(person, moment);
    let [toX, toZ, speed] = [0, 0, 0];
    if (crowding) [toX, toZ, speed] = [crowding.x, crowding.z, WALK * SIDESTEP];
    else if (person.isGoing) {
      const own = way.nearest(walker.x, walker.z);
      const isFar = Math.abs(aim - own) > LOOKS_AHEAD;
      const next = isFar ? own + Math.sign(aim - own) * LOOKS_AHEAD : aim;
      const to = placeOnWay(this.#land, way, { ahead: next - hero, side: place.side }, hero);
      [toX, toZ] = [to.x - walker.x, to.z - walker.z];
      speed = Math.min(SPEEDS.most, Math.max(SPEEDS.least, moment.speed + (left - 1) * EAGER));
      // Nobody dashes for the last steps.
      speed = Math.min(speed, 0.5 + left * 2.2);
    }
    const far = Math.hypot(toX, toZ);
    const running = speed > WALK;
    const push = far < 0.05 ? 0 : speed / (running ? RUN : WALK) / far;
    walker.haste = Math.max(1, speed / RUN);
    const before = { x: walker.x, z: walker.z };
    walker.update(seconds, { right: toX * push, up: -toZ * push, running }, 0);
    const moved = Math.hypot(walker.x - before.x, walker.z - before.z);
    const isStuck = person.isGoing && !crowding && moved < seconds * 0.25;
    person.stuck = isStuck ? person.stuck + seconds : 0;
    if (push > 0 || this.#rested < TURNS_ROUND.after) return;
    // Those just ahead turn to whoever keeps them waiting. The others watch the way.
    const away = Math.hypot(moment.x - walker.x, moment.z - walker.z);
    const isAhead = aim > hero + 1 && away < TURNS_ROUND.within;
    const { dirX, dirZ } = way.spot(aim);
    turn(walker, isAhead ? moment : { x: walker.x + dirX, z: walker.z + dirZ }, seconds);
  }

  /** The way out of someone else's way, if they stand too close. */
  #crowding(person: Companion, hero: EscortMoment): Spot | undefined {
    const { x, z } = person.walker;
    const others = [
      { at: hero as Spot, room: ROOM.hero },
      ...this.#people
        .filter((p) => p !== person)
        .map((p) => ({ at: p.walker, room: ROOM.other })),
    ];
    for (const { at, room } of others) {
      const [dx, dz] = [x - at.x, z - at.z];
      const apart = Math.hypot(dx, dz);
      if (apart >= room) continue;
      // Exactly on top of each other: each goes a way of their own.
      if (apart < 0.05) return { x: 1, z: this.#people.indexOf(person) - 3 };
      // Somewhat to the side, or two who face each other would never get past.
      return { x: dx + dz * 0.5, z: dz - dx * 0.5 };
    }
    return undefined;
  }

  #show(person: Companion, { x, z, seconds, seenFrom }: EscortMoment): void {
    const { figure, walker } = person;
    person.x = walker.x;
    person.z = walker.z;
    const y = this.#heightAt(walker.x, walker.z);
    figure.group.visible = Math.hypot(walker.x - x, walker.z - z) < DRAW_WITHIN;
    figure.group.position.set(walker.x, y, walker.z);
    figure.group.rotation.y = walker.facing;
    figure.speed = walker.speed;
    if (walker.speed > RUNNING) figure.play('run');
    else if (walker.speed > 0.15) figure.play('walk');
    else if (figure.pose !== 'stand') figure.play('stand');
    const seen = seenFrom(walker.x, y, walker.z);
    if (seen === Infinity) return;
    const { figureRange, looseRange } = this.#quality;
    figure.coarse = seen > figureRange;
    figure.loose =
      seen < looseRange ? 'all' : seen < looseRange * 1.6 + CLOAKS_WITHIN ? 'cloak' : 'none';
    figure.update(seconds);
  }
}

const STILL = { right: 0, up: 0, running: false } as const;

/** Turns someone who stands toward a spot, bit by bit. */
function turn(walker: Walker, to: Spot, seconds: number): void {
  const wanted = Math.atan2(to.x - walker.x, to.z - walker.z) - walker.facing;
  const angle = Math.atan2(Math.sin(wanted), Math.cos(wanted));
  walker.facing += angle * (1 - Math.exp(-seconds * 4));
}
