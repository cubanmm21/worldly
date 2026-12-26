/**
 * The people of a settlement. Townsfolk come and go between doors, stalls,
 * and the square by day and are at home by night. Residents, the handcrafted
 * people, walk to wherever core says they are at this hour. All of it is for
 * the eye: nothing here changes the game.
 *
 * Depends on: three.js, core (appearance, dice, land, residents, townPlan,
 * wayfinding), figure/figure.ts, look.ts.
 */
import { Group } from 'three';
import { randomAppearance, townsfolkOutfit, emptyOutfit } from '../../core/appearance';
import { Dice } from '../../core/dice';
import type { Land } from '../../core/land';
import type { ResidentPlace } from '../../core/residents';
import { seedRng } from '../../core/rng';
import { doorOf } from '../../core/townPlan';
import { findWay, type Step } from '../../core/wayfinding';
import { countryOf } from '../../core/world';
import { Figure } from './figure/figure';
import { randomRace, type Race } from '../../core/race';
import type { Look } from './look';

/** Townsfolk out and about in each size of settlement. */
const PEOPLE = { village: 9, town: 18, city: 28 } as const;
/** How far from the edge of a settlement its people appear, and how far they vanish, in metres. */
const APPEAR = 70;
const VANISH = 130;
/** People farther than this from the player are not animated, and farther still not drawn. */
const ANIMATE_WITHIN = 75;
const DRAW_WITHIN = 170;
/** Hours between which most people are out. */
const MORNING = 6;
const NIGHT = 21;
/** The part of the people who stay out at night. */
const NIGHT_OWLS = 0.2;
/** Seconds spent at each stop. */
const REST = [3, 16] as const;
/** How quickly they turn, per second. */
const TURNING = 7;
/** Metres kept between people. */
const ELBOW_ROOM = 0.75;

/** Someone in the crowd. */
export interface Person {
  readonly id: string;
  readonly figure: Figure;
  /** Set for handcrafted people. */
  readonly resident?: ResidentPlace['resident'];
  x: number;
  z: number;
}

interface Walking extends Person {
  readonly pace: number;
  readonly home: Step;
  readonly owl: boolean;
  way: Step[];
  /** Seconds left before the next errand. */
  rest: number;
  facing: number;
  /** The way to face once there. */
  face: number | undefined;
  indoors: boolean;
  /** For residents: the spot they were last sent to. */
  sentTo?: Step;
}

/** What the crowd needs to know each frame. */
export interface CrowdMoment {
  readonly seconds: number;
  /** The player. */
  readonly x: number;
  readonly z: number;
  /** The hour of the day, 0 to 24. */
  readonly hour: number;
  readonly residents: readonly ResidentPlace[];
}

/** The people around the player. */
export class Crowd {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  /** Chance here is for the eye only, so it need not repeat. */
  #dice = new Dice(seedRng('crowd'));
  #townId: string | undefined;
  #people: Walking[] = [];
  /** People still to be made, one a frame. */
  #waiting: (() => Walking)[] = [];
  #stops: { at: Step; face: number }[] = [];

  readonly #races: Readonly<Record<string, Race>>;

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    races: Readonly<Record<string, Race>>,
  ) {
    this.#races = races;
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
  }

  /** Everyone who can be seen now. */
  get people(): readonly Person[] {
    return this.#people.filter((p) => !p.indoors);
  }

  /** Moves everyone on. */
  update(moment: CrowdMoment): void {
    const { x, z } = moment;
    const town = this.#land.towns.find((t) => t.settlement.id === this.#townId);
    if (town && Math.hypot(town.x - x, town.z - z) > town.radius + VANISH) this.#clear();
    if (this.#townId === undefined) {
      const near = this.#land.towns.find((t) => Math.hypot(t.x - x, t.z - z) < t.radius + APPEAR);
      if (near) this.#gather(near, moment);
    }
    const next = this.#waiting.shift();
    if (next) this.#people.push(next());

    let planned = false;
    for (const person of this.#people) {
      // Working out a way takes a moment, so only one person does it each frame.
      if (person.way.length === 0 && !planned) planned = this.#decide(person, moment);
      this.#move(person, moment);
    }
  }

  /** Turns someone toward a spot and has them stop for a while. */
  greet(person: Person, x: number, z: number): void {
    const walking = this.#people.find((p) => p === person);
    if (!walking) return;
    walking.way = [];
    walking.rest = 5;
    walking.face = Math.atan2(x - walking.x, z - walking.z);
    walking.figure.play('talk', { loop: true });
  }

  dispose(): void {
    this.#clear();
  }

  #clear(): void {
    for (const person of this.#people) {
      person.figure.group.removeFromParent();
      person.figure.dispose();
    }
    this.#people = [];
    this.#waiting = [];
    this.#townId = undefined;
  }

  /** Prepares the people of a settlement. */
  #gather(town: Land['towns'][number], { hour, residents }: CrowdMoment): void {
    const { settlement } = town;
    this.#townId = settlement.id;
    const plan = this.#land.planOf(settlement.id);
    const cultureId = countryOf(this.#land.world, settlement).cultureId;
    const dice = new Dice(seedRng(`crowd:${settlement.id}:${settlement.name}`));
    this.#dice = new Dice(seedRng(`errands:${settlement.id}:${hour}`));

    const doors = plan.buildings
      .filter((b) => b.use !== 'wall' && b.use !== 'tower')
      .map((b) => ({ at: doorOf(b), face: Math.atan2(-b.faceX, -b.faceZ) }));
    const things = plan.fixtures
      .filter((f) => ['stall', 'well', 'board', 'trough', 'woodpile'].includes(f.kind))
      .map((f) => ({
        at: { x: f.x + f.faceX * 1.7, z: f.z + f.faceZ * 1.7 },
        face: Math.atan2(-f.faceX, -f.faceZ),
      }));
    const square = Array.from({ length: 6 }, (_, i) => {
      const angle = (i / 6) * Math.PI * 2;
      const far = plan.squareRadius * 0.6;
      return {
        at: { x: plan.x + Math.sin(angle) * far, z: plan.z + Math.cos(angle) * far },
        face: angle + Math.PI,
      };
    });
    // Things in the square draw more people than doors do.
    this.#stops = [...doors, ...things, ...things, ...things, ...square].filter(({ at }) =>
      this.#land.canStand(at.x, at.z),
    );
    if (this.#stops.length === 0) return;

    for (const place of residents) {
      if (place.settlementId === settlement.id) {
        this.#waiting.push(() => this.#makeResident(place));
      }
    }
    const night = isNight(hour);
    for (let i = 0; i < PEOPLE[settlement.kind]; i++) {
      this.#waiting.push(() => {
        const race = randomRace(dice, this.#races, cultureId);
        const appearance = randomAppearance(dice, cultureId, race.looks);
        const outfit = townsfolkOutfit(dice, cultureId, appearance.form);
        const home = dice.pick(doors).at;
        const owl = dice.chance(NIGHT_OWLS * 100);
        const start = dice.pick(this.#stops);
        return this.#make(`folk-${i}`, new Figure(appearance, outfit, this.#look), {
          at: night ? home : start.at,
          face: start.face,
          home,
          owl,
          indoors: night && !owl,
          rest: dice.int(0, 12),
          pace: dice.int(11, 16) / 10,
        });
      });
    }
  }

  #makeResident(place: ResidentPlace): Walking {
    const { resident, x, z, faceX, faceZ } = place;
    const outfit = { ...emptyOutfit(), ...resident.outfit };
    const person = this.#make(
      resident.id,
      new Figure(resident.appearance, outfit, this.#look),
      {
        at: { x, z },
        face: Math.atan2(faceX, faceZ),
        home: { x, z },
        owl: true,
        indoors: place.indoors,
        rest: 0,
        pace: 1.4,
      },
      resident,
    );
    person.sentTo = { x, z };
    return person;
  }

  #make(
    id: string,
    figure: Figure,
    start: {
      at: Step;
      face: number;
      home: Step;
      owl: boolean;
      indoors: boolean;
      rest: number;
      pace: number;
    },
    resident?: ResidentPlace['resident'],
  ): Walking {
    this.group.add(figure.group);
    const { at, face, ...rest } = start;
    return {
      id,
      figure,
      ...(resident ? { resident } : {}),
      x: at.x,
      z: at.z,
      facing: face,
      face,
      way: [],
      ...rest,
    };
  }

  /** Gives someone who has arrived a new errand, once rested. Returns whether a way was worked out. */
  #decide(person: Walking, { seconds, hour, residents }: CrowdMoment): boolean {
    if (person.resident) {
      const place = residents.find((r) => r.resident === person.resident);
      if (!place) return false;
      const { x, z } = place;
      if (person.sentTo?.x === x && person.sentTo.z === z) {
        person.indoors = place.indoors;
        return false;
      }
      person.indoors = false;
      person.sentTo = { x, z };
      person.face = Math.atan2(place.faceX, place.faceZ);
      person.way = findWay(this.#land, person, place);
      return true;
    }
    person.rest -= seconds;
    if (person.rest > 0) return false;
    person.rest = this.#dice.int(...REST);

    const bedtime = isNight(hour) && !person.owl;
    if (bedtime) {
      const { home } = person;
      if (Math.hypot(home.x - person.x, home.z - person.z) < 1.2) {
        person.indoors = true;
        return false;
      }
      person.face = undefined;
      person.way = findWay(this.#land, person, home);
      // Whoever cannot find the way home still should not stand outside all night.
      if (person.way.length === 0) person.indoors = true;
      return true;
    }
    person.indoors = false;
    // Safe to pick: people are only made where there are stops.
    const stop = this.#dice.pick(this.#stops);
    const spot = {
      x: stop.at.x + this.#dice.int(-8, 8) / 10,
      z: stop.at.z + this.#dice.int(-8, 8) / 10,
    };
    person.face = stop.face;
    person.way = findWay(this.#land, person, spot);
    return true;
  }

  /** Walks someone along their way, and animates them if they are near enough to see. */
  #move(person: Walking, { seconds, x, z }: CrowdMoment): void {
    const { figure } = person;
    const next = person.way[0];
    let speed = 0;
    if (next && !person.indoors) {
      const dx = next.x - person.x;
      const dz = next.z - person.z;
      const left = Math.hypot(dx, dz);
      speed = person.pace;
      const step = Math.min(left, speed * seconds);
      if (left > 0.001) {
        person.x += (dx / left) * step;
        person.z += (dz / left) * step;
        this.#turn(person, Math.atan2(dx, dz), seconds);
      }
      if (left - step < 0.1) person.way.shift();
      this.#makeRoom(person, seconds);
    } else if (person.face !== undefined) {
      this.#turn(person, person.face, seconds);
    }

    const away = Math.hypot(person.x - x, person.z - z);
    figure.group.visible = !person.indoors && away < DRAW_WITHIN;
    if (!figure.group.visible) return;
    figure.group.position.set(person.x, this.#heightAt(person.x, person.z), person.z);
    figure.group.rotation.y = person.facing;
    if (speed > 0) figure.play('walk');
    else if (figure.pose === 'walk') figure.play('stand');
    figure.speed = speed;
    if (away < ANIMATE_WITHIN) figure.update(seconds);
  }

  #turn(person: Walking, angle: number, seconds: number): void {
    const turn = Math.atan2(Math.sin(angle - person.facing), Math.cos(angle - person.facing));
    person.facing += turn * (1 - Math.exp(-seconds * TURNING));
  }

  /** Steps aside a little for anyone close. */
  #makeRoom(person: Walking, seconds: number): void {
    for (const other of this.#people) {
      if (other === person || other.indoors) continue;
      const dx = person.x - other.x;
      const dz = person.z - other.z;
      const apart = Math.hypot(dx, dz);
      if (apart > ELBOW_ROOM || apart < 0.001) continue;
      const push = (seconds * 0.9) / apart;
      const spot = { x: person.x + (dx - dz * 0.6) * push, z: person.z + (dz + dx * 0.6) * push };
      if (this.#land.canStand(spot.x, spot.z)) Object.assign(person, spot);
    }
  }
}

function isNight(hour: number): boolean {
  return hour < MORNING || hour >= NIGHT;
}
