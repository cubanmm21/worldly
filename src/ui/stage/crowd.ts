/**
 * The people of the world. Townsfolk of the settlement at hand come and go
 * between doors, stalls, and the square by day and are at home by night.
 * Residents, the handcrafted people, are wherever core says at this hour, in a
 * settlement or far from any, and walk there when that changes. All of it is
 * for the eye: nothing here changes the game.
 *
 * Depends on: three.js, core (appearance, dice, land, residents, townPlan,
 * wayfinding), figure/figure.ts, look.ts, quality.ts, work.ts.
 */
import { Group } from 'three';
import { randomAppearance, townsfolkOutfit, emptyOutfit } from '../../core/appearance';
import { Dice } from '../../core/dice';
import type { Land } from '../../core/land';
import type { ResidentPlace } from '../../core/residents';
import { seedRng } from '../../core/rng';
import { doorOf } from '../../core/townPlan';
import { seekWay, type Step } from '../../core/wayfinding';
import { countryOf } from '../../core/world';
import { raiseFigure, type Figure } from './figure/figure';
import type { Handed } from './followers';
import { randomRace, type Race } from '../../core/race';
import type { Look } from './look';
import type { Quality } from './quality';
import { isOnFeet, POSE_OF, Prop } from './cast/doings';
import type { Work } from './work';

/** Townsfolk out and about in each size of settlement. */
const PEOPLE = { village: 9, town: 18, city: 28 } as const;
/** How far from the edge of a settlement its people appear, and how far they vanish, in metres. */
const APPEAR = 70;
const VANISH = 130;
/** From how near residents are made, and how far they are taken away again, in metres. */
const MEET_WITHIN = 140;
const LOSE_BEYOND = 190;
/** Residents who are to be farther off than this are put there, instead of walking, in metres. */
const TOO_FAR_TO_WALK = 170;
/** People farther than this from the player are not animated, and farther still not drawn. */
const ANIMATE_WITHIN = 75;
const DRAW_WITHIN = 170;
/** Cloaks move at least this near the camera, on any setting, or legs would show through. */
const CLOAKS_WITHIN = 14;
/** People in less detail move only every so many frames. */
const COARSE_EVERY = 3;
/** Once drawn in less detail, someone must come this share nearer to change back, so nobody flickers. */
const RETURN = 0.85;
/** Hours between which most people are out. */
const MORNING = 6;
const NIGHT = 21;
/** The part of the people who stay out at night. */
const NIGHT_OWLS = 0.2;
/** Seconds spent at each stop. */
const REST = [3, 16] as const;
/** How quickly they turn, per second. */
const TURNING = 7;
/** How much faster than usual people walk when they come to talk to the hero. */
const HURRY = 1.9;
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
  /** For residents: where someone has them come for as long as they talk, and which way they face. */
  called?: { readonly to: Step; readonly face: number } | undefined;
  /** For residents: what they do there, and what they have in their hands for it. */
  doing?: ResidentPlace['doing'];
  prop?: Prop;
  /** Seconds since they were last animated. */
  stale: number;
  /** Which frames are theirs, when not all are. */
  readonly turn: number;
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
  /** What a film shows now, if one does. Those there are to be seen, too. */
  readonly filmed?: Step | undefined;
  /** Whether nobody walks the lanes of a settlement any more. Its residents may still be there. */
  readonly isDeserted?: (settlementId: string) => boolean;
  /** Whether a resident is with the party, in a fight, or dead, and so not here. */
  readonly isElsewhere: (id: string) => boolean;
  /** Whoever is in a dialogue, who stays until it is over. */
  readonly talking?: object | undefined;
  /** How far a spot is from the camera, or infinity if it is out of view. */
  readonly seenFrom: (x: number, y: number, z: number) => number;
  /** Until when people may be made and ways worked out, as `performance.now()` counts. */
  readonly deadline: number;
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
  /** People still to be made. */
  #waiting: Work<Walking>[] = [];
  /** The residents who are there or being made. */
  readonly #met = new Set<string>();
  /** Someone working out a way. Only one does at a time. */
  #seeking:
    { readonly person: Walking; readonly work: Work<Step[]>; readonly bed: boolean } | undefined;
  #stops: { at: Step; face: number }[] = [];
  #out: readonly Person[] = [];
  #frame = 0;
  #quality: Quality;

  readonly #races: Readonly<Record<string, Race>>;

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    races: Readonly<Record<string, Race>>,
    quality: Quality,
  ) {
    this.#quality = quality;
    this.#races = races;
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
  }

  /** Everyone who can be seen now. */
  get people(): readonly Person[] {
    return this.#out;
  }

  /** Whether people are still to be made. */
  get busy(): boolean {
    return this.#waiting.length > 0;
  }

  /** Takes the settings that concern people. How many are about changes in the next settlement. */
  configure(quality: Quality): void {
    this.#quality = quality;
  }

  /** Moves everyone on. */
  update(moment: CrowdMoment): void {
    const town = this.#land.towns.find((t) => t.settlement.id === this.#townId);
    const isEmpty = (id: string): boolean => moment.isDeserted?.(id) ?? false;
    if (town && (nearest(moment, town) > town.radius + VANISH || isEmpty(town.settlement.id))) {
      this.#clear();
    }
    if (this.#townId === undefined) {
      const spots = [moment, ...(moment.filmed ? [moment.filmed] : [])];
      const near = this.#land.towns.find(
        (t) =>
          spots.some((s) => Math.hypot(t.x - s.x, t.z - s.z) < t.radius + APPEAR) &&
          !isEmpty(t.settlement.id),
      );
      if (near) this.#gather(near, moment);
    }
    this.#meetResidents(moment);
    this.#makeSome(moment.deadline);
    for (const person of this.#people) {
      const isFree = person.way.length === 0 && this.#seeking?.person !== person;
      if (isFree && person !== moment.talking) this.#decide(person, moment);
      this.#move(person, moment);
    }
    this.#seek(moment.deadline);
    this.#frame += 1;
    // Made anew only when someone comes or goes.
    const out = this.#people.filter((p) => !p.indoors);
    if (out.length !== this.#out.length || out.some((p, i) => p !== this.#out[i])) this.#out = out;
  }

  /** Sees to it that the residents nearby are there, and those who are gone or far off are not. */
  #meetResidents(moment: CrowdMoment): void {
    const { residents, seenFrom, isElsewhere } = moment;
    for (const place of residents) {
      const { id } = place.resident;
      if (place.indoors || this.#met.has(id)) continue;
      if (nearest(moment, place) > MEET_WITHIN || isElsewhere(id)) continue;
      this.#met.add(id);
      // Before the townsfolk, who matter less.
      this.#waiting.unshift(this.#makeResident(place));
    }
    for (const person of this.#people) {
      if (!person.resident) continue;
      const away = nearest(moment, person);
      const isGone = !residents.some((r) => r.resident === person.resident);
      // Whoever leaves the world does so while nobody looks.
      const unseen = person.indoors || seenFrom(person.x, 0, person.z) === Infinity;
      if (isElsewhere(person.id)) this.#remove(person);
      else if (away > LOSE_BEYOND || (isGone && (unseen || away > DRAW_WITHIN)))
        this.#remove(person);
    }
  }

  /** Gives away the figure of a resident who is somewhere else from now on, if they are here. */
  release(id: string): Handed | undefined {
    const person = this.#people.find((p) => p.resident?.id === id);
    if (!person || person.indoors) return undefined;
    this.#forget(person);
    const { figure, x, z, facing } = person;
    person.prop?.hold(undefined);
    return { figure, x, z, facing };
  }

  /** Takes in a resident who was somewhere else. They walk to where they belong. */
  adopt(resident: ResidentPlace['resident'], { figure, x, z, facing }: Handed): void {
    figure.setOutfit({ ...emptyOutfit(), ...resident.outfit });
    figure.manner = resident.manner ?? 'ease';
    figure.play('stand');
    this.#met.add(resident.id);
    const at = { x, z };
    const rest = { home: at, owl: true, indoors: false, rest: 0, pace: 1.4 };
    this.#people.push(this.#make(resident.id, figure, { at, face: facing, ...rest }, resident));
  }

  #remove(person: Walking): void {
    person.figure.group.removeFromParent();
    person.figure.dispose();
    this.#forget(person);
  }

  #forget(person: Walking): void {
    this.#people = this.#people.filter((p) => p !== person);
    this.#met.delete(person.id);
    if (this.#seeking?.person === person) this.#seeking = undefined;
  }

  /** Makes people for as long as there is time. */
  #makeSome(deadline: number): void {
    while (this.#waiting[0] && performance.now() < deadline) {
      const step = this.#waiting[0].next();
      if (!step.done) continue;
      this.#people.push(step.value);
      this.#waiting.shift();
    }
  }

  /** Goes on with working out a way, at least a little, and sends whoever asked on it. */
  #seek(deadline: number): void {
    if (!this.#seeking) return;
    const { person, work, bed } = this.#seeking;
    let step = work.next();
    while (!step.done && performance.now() < deadline) step = work.next();
    if (!step.done) return;
    this.#seeking = undefined;
    person.way = step.value;
    // Whoever cannot find the way home still should not stand outside all night.
    if (bed && person.way.length === 0) person.indoors = true;
  }

  /** Has a resident come to a spot to talk to someone at `x`, `z`. With nobody, all go back. */
  call(person: Person | undefined, to?: Step, x = 0, z = 0): void {
    for (const walking of this.#people) {
      walking.called =
        walking === person && to
          ? { to: { x: to.x, z: to.z }, face: Math.atan2(x - to.x, z - to.z) }
          : undefined;
    }
  }

  /** Turns someone toward a spot and has them stop for a while. */
  greet(person: Person, x: number, z: number): void {
    const walking = this.#people.find((p) => p === person);
    if (!walking) return;
    walking.way = [];
    if (this.#seeking?.person === walking) this.#seeking = undefined;
    walking.rest = 5;
    // Whoever sits by a fire goes on with it.
    if (walking.doing && !isOnFeet(walking.doing)) return;
    walking.face = Math.atan2(x - walking.x, z - walking.z);
    walking.figure.play('talk', { loop: true });
  }

  dispose(): void {
    this.#clear();
    for (const person of this.#people) this.#remove(person);
    this.#out = [];
  }

  /** Takes the townsfolk away. */
  #clear(): void {
    for (const person of this.#people) if (!person.resident) this.#remove(person);
    // Residents on their way are made anew if they are still near.
    for (const id of this.#met) {
      if (!this.#people.some((p) => p.id === id)) this.#met.delete(id);
    }
    this.#waiting = [];
    this.#townId = undefined;
  }

  /** Prepares the people of a settlement. */
  #gather(town: Land['towns'][number], { hour }: CrowdMoment): void {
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

    const night = isNight(hour);
    for (let i = 0; i < PEOPLE[settlement.kind] * this.#quality.folk; i++) {
      this.#waiting.push(this.#makeFolk(`folk-${i}`, dice, cultureId, doors, night));
    }
  }

  /** Makes one of the townsfolk. */
  *#makeFolk(
    id: string,
    dice: Dice,
    cultureId: string,
    doors: readonly { at: Step }[],
    night: boolean,
  ): Work<Walking> {
    const race = randomRace(dice, this.#races, cultureId);
    const appearance = randomAppearance(dice, cultureId, race.looks);
    const outfit = townsfolkOutfit(dice, cultureId, appearance.form);
    const home = dice.pick(doors).at;
    const owl = dice.chance(NIGHT_OWLS * 100);
    const start = dice.pick(this.#stops);
    const rest = dice.int(0, 12);
    const pace = dice.int(11, 16) / 10;
    const figure = yield* raiseFigure(appearance, outfit, this.#look);
    return this.#make(id, figure, {
      at: night ? home : start.at,
      face: start.face,
      home,
      owl,
      indoors: night && !owl,
      rest,
      pace,
    });
  }

  *#makeResident(place: ResidentPlace): Work<Walking> {
    const { resident, x, z, faceX, faceZ } = place;
    const outfit = { ...emptyOutfit(), ...resident.outfit };
    const figure = yield* raiseFigure(resident.appearance, outfit, this.#look);
    figure.manner = resident.manner ?? 'ease';
    const person = this.#make(
      resident.id,
      figure,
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
    if (place.doing) person.doing = place.doing;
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
      stale: 0,
      turn: this.#people.length,
      ...rest,
    };
  }

  /** Gives someone who has arrived a new errand, once rested. */
  #decide(person: Walking, { seconds, hour, residents }: CrowdMoment): void {
    if (person.resident) {
      const place = residents.find((r) => r.resident === person.resident);
      if (!place) return;
      const { doing } = place;
      const { x, z } = person.called?.to ?? place;
      if (person.doing !== doing) {
        person.doing = doing;
        person.prop?.hold(undefined);
        if (!doing) person.figure.play('stand');
      }
      if (person.sentTo?.x === x && person.sentTo.z === z) {
        person.indoors = place.indoors && !person.called;
        // Whoever has a part to play turns back to it after a greeting.
        if (doing && person.rest <= 0 && !person.called)
          person.face = Math.atan2(place.faceX, place.faceZ);
        return;
      }
      if (this.#seeking) return;
      person.indoors = false;
      person.sentTo = { x, z };
      person.face = person.called?.face ?? Math.atan2(place.faceX, place.faceZ);
      if (Math.hypot(x - person.x, z - person.z) > TOO_FAR_TO_WALK) {
        Object.assign(person, { x, z });
        return;
      }
      this.#seeking = { person, work: seekWay(this.#land, person, { x, z }), bed: false };
      return;
    }
    person.rest -= seconds;
    if (person.rest > 0 || this.#seeking) return;
    person.rest = this.#dice.int(...REST);

    const bedtime = isNight(hour) && !person.owl;
    if (bedtime) {
      const { home } = person;
      if (Math.hypot(home.x - person.x, home.z - person.z) < 1.2) {
        person.indoors = true;
        return;
      }
      person.face = undefined;
      this.#seeking = { person, work: seekWay(this.#land, person, home), bed: true };
      return;
    }
    person.indoors = false;
    // Safe to pick: people are only made where there are stops.
    const stop = this.#dice.pick(this.#stops);
    const spot = {
      x: stop.at.x + this.#dice.int(-8, 8) / 10,
      z: stop.at.z + this.#dice.int(-8, 8) / 10,
    };
    person.face = stop.face;
    this.#seeking = { person, work: seekWay(this.#land, person, spot), bed: false };
  }

  /** Walks someone along their way, and animates them if they are near enough to see. */
  #move(person: Walking, moment: CrowdMoment): void {
    const { seconds } = moment;
    const { figure } = person;
    const next = person.way[0];
    let speed = 0;
    if (next && !person.indoors) {
      const dx = next.x - person.x;
      const dz = next.z - person.z;
      const left = Math.hypot(dx, dz);
      speed = person.pace * (person.called ? HURRY : 1);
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

    const away = nearest(moment, person);
    figure.group.visible = !person.indoors && away < DRAW_WITHIN;
    if (!figure.group.visible) return;
    const y = this.#heightAt(person.x, person.z);
    figure.group.position.set(person.x, y, person.z);
    figure.group.rotation.y = person.facing;
    if (speed > 0) figure.play('walk');
    else if (person.doing && person !== moment.talking) this.#act(person, moment);
    else if (figure.pose === 'walk') figure.play('stand');
    // Whoever speaks to the hero gets up, and has their hands free.
    if (speed > 0 || person === moment.talking) person.prop?.hold(undefined);
    figure.speed = speed;
    person.stale += seconds;
    // Nobody out of view is animated; their shadows can wait.
    const seen = moment.seenFrom(person.x, y, person.z);
    if (away > ANIMATE_WITHIN || seen === Infinity) return;
    const range = this.#quality.figureRange;
    figure.coarse = seen > (figure.coarse ? range * RETURN : range);
    const { looseRange } = this.#quality;
    figure.loose =
      seen < looseRange ? 'all' : seen < looseRange * 1.6 + CLOAKS_WITHIN ? 'cloak' : 'none';
    // They take turns, so that no frame has them all.
    if (figure.coarse && (this.#frame + person.turn) % COARSE_EVERY !== 0) return;
    figure.update(person.stale);
    person.stale = 0;
  }

  /** Has a resident do what a tableau says, once they are there and have looked up long enough. */
  #act(person: Walking, { seconds }: CrowdMoment): void {
    const { doing, figure } = person;
    if (!doing) return;
    person.rest -= seconds;
    if (person.rest > 0 && isOnFeet(doing)) return;
    if (figure.pose !== POSE_OF[doing]) figure.play(POSE_OF[doing], { loop: true, blend: 0.3 });
    person.prop ??= new Prop(figure, this.#look);
    person.prop.hold(doing);
    person.prop.update();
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

/** How far a spot is from the player, or from what a film shows, whichever is nearer. */
function nearest({ x, z, filmed }: CrowdMoment, at: Step): number {
  const away = Math.hypot(at.x - x, at.z - z);
  return filmed ? Math.min(away, Math.hypot(at.x - filmed.x, at.z - filmed.z)) : away;
}

function isNight(hour: number): boolean {
  return hour < MORNING || hour >= NIGHT;
}
