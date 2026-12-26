/**
 * The animals of a settlement, and what they get up to. Each has a temper,
 * which picks its next errand: somewhere to go, how fast, and what to do
 * once there. All of it is for the eye: nothing here changes the game.
 *
 * Depends on: three.js, core (animals, dice, land, rng, townPlan,
 * wayfinding), dog.ts, dogPoses.ts, look.ts, work.ts.
 */
import { Group } from 'three';
import type { Animal, AnimalPlace } from '../../../core/animals';
import { Dice } from '../../../core/dice';
import type { Land } from '../../../core/land';
import { seedRng } from '../../../core/rng';
import { doorOf } from '../../../core/townPlan';
import { findWay, type Step } from '../../../core/wayfinding';
import type { Look } from '../look';
import type { Work } from '../work';
import { raiseDog, type Dog } from './dog';
import type { DogPose } from './dogPoses';

/** Metres from its place at which an animal appears, and at which it is gone again. */
const APPEAR = 130;
const VANISH = 190;
/** Animals farther than this from the player are not animated, and farther still not drawn. */
const ANIMATE_WITHIN = 60;
const DRAW_WITHIN = 130;
/** Hours between which they are awake. */
const MORNING = 6;
const NIGHT = 21;
/** Speeds in metres a second, for a dog 50 cm tall; smaller ones are a little slower. */
const PACE = { walk: 1.15, run: 5 } as const;
/** How quickly they gather speed, in metres a second for each second. */
const GATHERS = { walk: 2.4, run: 6.5 } as const;
/** The same for slowing down before they stop. */
const SLOWS = { walk: 2, run: 5.5 } as const;
/** How much of its speed a dog keeps while it still faces the wrong way. */
const SIDEWAYS = 0.12;
/** How quickly they turn, per second. */
const TURNING = { walk: 6, run: 9 } as const;
/** How far away they notice the player, in metres. */
const NOTICE = 6;
/** How close the player must be to a dog to stop it wandering off. */
const COMPANY = 2.6;
/** Metres kept from walls when running around a house. */
const LAP_ROOM = 1.6;

/** Something to go and do. */
interface Errand {
  /** Where to go; left out to stay. */
  readonly to?: Step;
  readonly gait: 'walk' | 'run';
  readonly then: DogPose;
  readonly seconds: number;
  readonly joy: number;
  /** Which way to face there; left out to keep facing the way it came. */
  readonly face?: number;
}

/** An animal that can be petted. */
export interface PackAnimal {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Its height at the shoulder, in metres. */
  readonly tall: number;
  /** What it is doing now. */
  readonly doing: DogPose;
}

interface Roaming extends PackAnimal {
  readonly animal: Animal;
  readonly dog: Dog;
  /** Where it belongs. */
  spot: AnimalPlace;
  x: number;
  z: number;
  doing: DogPose;
  facing: number;
  /** Metres a second, now. */
  speed: number;
  way: Step[];
  errands: Errand[];
  now: Errand | undefined;
  /** Seconds left of what it is doing. */
  rest: number;
  indoors: boolean;
}

/** What the animals need to know each frame. */
export interface PackMoment {
  readonly seconds: number;
  /** The player. */
  readonly x: number;
  readonly z: number;
  /** The hour of the day, 0 to 24. */
  readonly hour: number;
  readonly animals: readonly AnimalPlace[];
  /** Everyone who is out, by ID. */
  readonly people: readonly { readonly id: string; readonly x: number; readonly z: number }[];
  /** Whether a scene is open, so that whoever is being petted stays. */
  readonly talking: boolean;
  /** Until when an animal may be made, as `performance.now()` counts. */
  readonly deadline: number;
}

/** The animals around the player. */
export class Pack {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  /** Chance here is for the eye only, so it need not repeat. */
  readonly #dice = new Dice(seedRng('pack'));
  #pack: Roaming[] = [];
  /** The animal being made, a little each frame. */
  #coming: { readonly place: AnimalPlace; readonly work: Work<Dog> } | undefined;

  constructor(land: Land, look: Look, heightAt: (x: number, z: number) => number) {
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
  }

  /** Every animal that is out. */
  get near(): readonly PackAnimal[] {
    return this.#pack.filter((a) => !a.indoors);
  }

  /** Moves every animal on. */
  update(moment: PackMoment): void {
    this.#comeAndGo(moment);
    let planned = false;
    for (const one of this.#pack) {
      // Working out a way takes a moment, so only one does it each frame.
      if (!planned) planned = this.#decide(one, moment);
      this.#move(one, moment);
    }
  }

  /** Has an animal stop and enjoy being petted by whoever is at a spot. */
  greet(id: string, x: number, z: number): void {
    const one = this.#pack.find((a) => a.id === id);
    if (!one) return;
    one.way = [];
    one.errands = [];
    one.now = {
      gait: 'walk',
      then: 'petted',
      seconds: 4,
      joy: 1,
      face: Math.atan2(x - one.x, z - one.z),
    };
    one.rest = 4;
  }

  dispose(): void {
    for (const one of this.#pack) this.#drop(one);
    this.#pack = [];
    this.#coming = undefined;
  }

  #drop(one: Roaming): void {
    one.dog.group.removeFromParent();
    one.dog.dispose();
  }

  /** Makes animals as the player nears their place, one at a time and a little each frame, and lets them go again. */
  #comeAndGo({ x, z, animals, deadline }: PackMoment): void {
    this.#pack = this.#pack.filter((one) => {
      const stays = Math.hypot(one.spot.x - x, one.spot.z - z) < VANISH;
      if (!stays) this.#drop(one);
      return stays;
    });
    for (const one of this.#pack) {
      const now = animals.find((each) => each.animal.id === one.id);
      if (!now || (now.x === one.spot.x && now.z === one.spot.z && now.keeps === one.spot.keeps)) {
        continue;
      }
      // The story has it somewhere else from now on.
      one.spot = now;
      one.errands = [];
      one.rest = 0;
    }
    if (!this.#coming) {
      const place = animals.find(
        (each) =>
          Math.hypot(each.x - x, each.z - z) < APPEAR &&
          !this.#pack.some((one) => one.id === each.animal.id),
      );
      if (!place) return;
      const self = this.#pack.length * 0.37 + 0.1;
      this.#coming = { place, work: raiseDog(place.animal.looks, this.#look, self) };
    }
    const { place: next, work } = this.#coming;
    // At least a little every frame, so that a busy town cannot keep it waiting for ever.
    let step = work.next();
    while (!step.done && performance.now() < deadline) step = work.next();
    if (!step.done) return;
    this.#coming = undefined;
    const { animal } = next;
    const dog = step.value;
    this.group.add(dog.group);
    this.#pack.push({
      id: animal.id,
      name: animal.name,
      animal,
      dog,
      spot: next,
      x: next.x,
      z: next.z,
      tall: animal.looks.height / 100,
      doing: 'stand',
      facing: Math.atan2(next.faceX, next.faceZ),
      speed: 0,
      way: [],
      errands: [],
      now: undefined,
      rest: 0,
      indoors: false,
    });
  }

  /** Starts the next errand once the last is done. Returns whether a way was worked out. */
  #decide(one: Roaming, moment: PackMoment): boolean {
    if (one.way.length > 0) return false;
    const together = Math.hypot(one.x - moment.x, one.z - moment.z) < COMPANY;
    // Nobody walks away from being petted.
    if (one.now?.then === 'petted' && (moment.talking || one.rest > 0) && together) {
      one.rest = Math.max(0, one.rest - moment.seconds);
      return false;
    }
    one.rest -= moment.seconds;
    if (one.rest > 0) return false;
    if (one.errands.length === 0) one.errands = this.#plan(one, moment);
    const next = one.errands.shift();
    if (!next) return false;
    one.now = next;
    one.rest = next.seconds;
    if (!next.to) return false;
    one.indoors = false;
    one.way = findWay(this.#land, one, next.to);
    return true;
  }

  /** What an animal of its temper does next. */
  #plan(one: Roaming, moment: PackMoment): Errand[] {
    const asleep = moment.hour < MORNING || moment.hour >= NIGHT;
    const { spot, animal } = one;
    const home: Step = { x: spot.x, z: spot.z };
    const outward = Math.atan2(spot.faceX, spot.faceZ);
    if (spot.keeps) {
      const to = Math.hypot(one.x - home.x, one.z - home.z) < 0.4 ? {} : { to: home };
      one.indoors = false;
      return [{ ...to, gait: 'walk', then: spot.keeps, seconds: 12, joy: 0.1, face: outward }];
    }
    if (asleep) {
      if (Math.hypot(one.x - home.x, one.z - home.z) < 1.5) {
        one.indoors = animal.nights === 'indoors';
        return [{ gait: 'walk', then: 'lie', seconds: 20, joy: 0, face: outward }];
      }
      return [{ to: home, gait: 'walk', then: 'sit', seconds: 2, joy: 0.2, face: outward }];
    }
    one.indoors = false;
    return this.#tempers[animal.temper](one, moment, home, outward);
  }

  readonly #tempers: Readonly<
    Record<
      Animal['temper'],
      (one: Roaming, moment: PackMoment, home: Step, outward: number) => Errand[]
    >
  > = {
    // Tears around the house, and around its people.
    lively: (one, moment, home, outward) => {
      const roll = this.#dice.int(1, 10);
      const rest: Errand = { gait: 'walk', then: 'sit', seconds: this.#dice.int(2, 5), joy: 0.8 };
      if (roll <= 4) return [...this.#lap(one), { ...rest, then: 'bow', seconds: 2, joy: 1 }, rest];
      const friend = this.#friendOf(one, moment);
      if (roll <= 8 && friend) {
        return [...this.#circle(one, friend), this.#visit(one, friend, 'run', 'sit', 4), rest];
      }
      return [
        { to: home, gait: 'run', then: 'sniff', seconds: 3, joy: 0.6 },
        { ...rest, face: outward },
      ];
    },
    // Keeps watch by the house, and now and then goes to its people for affection.
    watchful: (one, moment, home, outward) => {
      const friend = this.#dice.chance(22) ? this.#friendOf(one, moment) : undefined;
      if (friend) {
        const back: Errand = { to: home, gait: 'walk', then: 'sit', seconds: 6, joy: 0.3 };
        return [this.#visit(one, friend, 'walk', 'petted', 7), { ...back, face: outward }];
      }
      const then = this.#dice.chance(55) ? 'sit' : 'lie';
      const seconds = this.#dice.int(14, 30);
      return [{ to: home, gait: 'walk', then, seconds, joy: 0.2, face: outward }];
    },
    // Does the rounds of the square and the shops, where everyone has something for it.
    wandering: (one, moment, home, outward) => {
      const plan = this.#land.planOf(one.spot.settlementId);
      const near = moment.people.filter((p) => Math.hypot(p.x - plan.x, p.z - plan.z) < 45);
      if (near.length > 0 && this.#dice.chance(40)) {
        return [this.#visit(one, this.#dice.pick(near), 'walk', 'petted', 5)];
      }
      if (this.#dice.chance(25)) {
        return [{ to: home, gait: 'walk', then: 'lie', seconds: 16, joy: 0.3, face: outward }];
      }
      const shops = plan.buildings
        .filter((b) => ['inn', 'smith', 'alchemist', 'store', 'healer'].includes(b.use))
        .map(doorOf);
      const things = plan.fixtures.map((f) => ({ x: f.x + f.faceX * 1.4, z: f.z + f.faceZ * 1.4 }));
      const stops = [...shops, ...shops, ...things].filter((s) => this.#land.canStand(s.x, s.z));
      if (stops.length === 0) return [{ gait: 'walk', then: 'sit', seconds: 8, joy: 0.3 }];
      return [
        { to: this.#dice.pick(stops), gait: 'walk', then: 'sniff', seconds: 4, joy: 0.3 },
        { gait: 'walk', then: 'sit', seconds: this.#dice.int(4, 10), joy: 0.4 },
      ];
    },
  };

  /** Someone it loves who is out and not far off. */
  #friendOf(one: Roaming, { people }: PackMoment): Step | undefined {
    const near = people.filter(
      (p) =>
        one.animal.people.includes(p.id) && Math.hypot(p.x - one.spot.x, p.z - one.spot.z) < 90,
    );
    return near.length > 0 ? this.#dice.pick(near) : undefined;
  }

  /** Goes up to someone and faces them. */
  #visit(one: Roaming, to: Step, gait: Errand['gait'], then: DogPose, seconds: number): Errand {
    const [dx, dz] = [one.x - to.x, one.z - to.z];
    const away = Math.hypot(dx, dz) || 1;
    const spot = { x: to.x + (dx / away) * 0.95, z: to.z + (dz / away) * 0.95 };
    return { to: spot, gait, then, seconds, joy: 1, face: Math.atan2(-dx, -dz) };
  }

  /** Once or twice around the house it belongs to. */
  #lap(one: Roaming): Errand[] {
    const plan = this.#land.planOf(one.spot.settlementId);
    const house = plan.buildings.find((b) => b.use === one.animal.haunt.at);
    if (!house) return [];
    const { faceX, faceZ } = house;
    const [across, along] = [house.width / 2 + LAP_ROOM, house.depth / 2 + LAP_ROOM];
    const corners = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ].map(([a = 0, b = 0]) => ({
      x: house.x + faceX * along * b - faceZ * across * a,
      z: house.z + faceZ * along * b + faceX * across * a,
    }));
    return this.#dash([...corners, ...corners, ...corners.slice(0, 1)]);
  }

  /** Around someone, close by. */
  #circle(one: Roaming, { x, z }: Step): Errand[] {
    const start = Math.atan2(one.x - x, one.z - z);
    const turns = this.#dice.int(2, 3) * 6;
    return this.#dash(
      Array.from({ length: turns }, (_, i) => {
        const angle = start + (i / 6) * Math.PI * 2;
        return { x: x + Math.sin(angle) * 1.7, z: z + Math.cos(angle) * 1.7 };
      }),
    );
  }

  /** Runs through spots without stopping, leaving out any that are blocked. */
  #dash(spots: readonly Step[]): Errand[] {
    return spots
      .filter((s) => this.#land.canStand(s.x, s.z))
      .map((to) => ({ to, gait: 'run', then: 'run', seconds: 0, joy: 1 }));
  }

  /** Moves one along its way and animates it if near enough to see. */
  #move(one: Roaming, { seconds, x, z }: PackMoment): void {
    const { dog, now } = one;
    const gait = now?.gait ?? 'walk';
    const next = one.way[0];
    const away = Math.hypot(one.x - x, one.z - z);
    if (next && !one.indoors) {
      const [dx, dz] = [next.x - one.x, next.z - one.z];
      const left = Math.hypot(dx, dz);
      const full = PACE[gait] * (0.6 + (0.4 * one.animal.looks.height) / 50);
      // It slows for corners it does not face yet, and before the end of its way.
      const off = Math.atan2(dx, dz) - one.facing;
      const faces = SIDEWAYS + (1 - SIDEWAYS) * Math.max(0, Math.cos(off));
      const last = one.way.length === 1 ? Math.sqrt(2 * SLOWS[gait] * left) + 0.12 : full;
      const goal = Math.min(full * faces, last);
      const change = (goal > one.speed ? GATHERS[gait] : SLOWS[gait] * 1.6) * seconds;
      one.speed += Math.max(-change, Math.min(change, goal - one.speed));
      const step = Math.min(left, one.speed * seconds);
      if (left > 0.001) {
        one.x += (dx / left) * step;
        one.z += (dz / left) * step;
        this.#turn(one, Math.atan2(dx, dz), seconds * TURNING[gait]);
      }
      // Running dogs cut corners instead of stopping at each.
      if (left - step < (gait === 'run' ? 0.35 : 0.08)) one.way.shift();
      dog.speed = one.speed;
      one.doing = gait;
      dog.play(gait);
    } else if (now && now.then !== 'run') {
      one.speed = 0;
      if (now.face !== undefined) this.#turn(one, now.face, seconds * 5);
      one.doing = now.then;
      dog.play(now.then);
    }

    dog.group.visible = !one.indoors && away < DRAW_WITHIN;
    if (!dog.group.visible || away > ANIMATE_WITHIN) return;
    // A friendly face nearby is worth looking at.
    const noticing = away < NOTICE && away > 0.3 && !next && now?.then !== 'sniff';
    const toward = Math.atan2(x - one.x, z - one.z) - one.facing;
    const side = Math.atan2(Math.sin(toward), Math.cos(toward));
    dog.gaze = noticing && Math.abs(side) < 1.7 ? side : null;
    dog.joy = Math.min(1, (now?.joy ?? 0.3) + (noticing ? 0.35 : 0));

    // Four feet follow the slope of the ground.
    const reach = dog.size.half;
    const [sin, cos] = [Math.sin(one.facing) * reach, Math.cos(one.facing) * reach];
    const front = this.#heightAt(one.x + sin, one.z + cos);
    const back = this.#heightAt(one.x - sin, one.z - cos);
    dog.group.position.set(one.x, (front + back) / 2, one.z);
    dog.group.rotation.set(-Math.atan2(front - back, reach * 2), one.facing, 0, 'YXZ');
    dog.update(seconds, { x: one.x, z: one.z, facing: one.facing, heightAt: this.#heightAt });
  }

  #turn(one: Roaming, angle: number, amount: number): void {
    const turn = Math.atan2(Math.sin(angle - one.facing), Math.cos(angle - one.facing));
    one.facing += turn * (1 - Math.exp(-amount));
  }
}
