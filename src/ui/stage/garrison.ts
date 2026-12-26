/**
 * The soldiers of the camps and the village, as core says where they are to
 * be (core/posts.ts): sentries, pairs on their rounds, a row at drill under a
 * sergeant, cooks, and those who rest by a fire. They walk to their next place
 * when the hour changes. All of it is for the eye.
 *
 * Only so many are drawn at once, the nearest first, and few models serve
 * them all.
 *
 * Depends on: three.js, core (land, looks, posts, wayfinding), bystander.ts,
 * figure/figure.ts, look.ts, quality.ts, work.ts.
 */
import { Group } from 'three';
import type { GameContent } from '../../core/content';
import type { Land } from '../../core/land';
import { outfitOf } from '../../core/looks';
import type { PostPlace } from '../../core/posts';
import { seekWay, type Step } from '../../core/wayfinding';
import { Bystander, type Scene } from './bystander';
import type { Person } from './crowd';
import { raiseFigure, type Pose } from './figure/figure';
import type { Look } from './look';
import type { Quality } from './quality';
import type { Work } from './work';

/** From how near soldiers are made, and how far they are taken away again, in metres. */
const MEET_WITHIN = 120;
const LOSE_BEYOND = 165;
/** The most who are drawn at once, times the share of people the settings ask for. */
const MOST_SHOWN = 30;
/** How often those are chosen anew, in frames. */
const CHOOSE_EVERY = 20;
/** Farther than this they do not walk to a new place, but are simply there, in metres. */
const TOO_FAR_TO_WALK = 70;
/** How fast soldiers walk, on a round and otherwise, in metres a second. */
const PACE = { round: 1.15, other: 1.4 } as const;
/** Seconds a pair stands at each spot of its round. */
const ROUND_REST = 7;
/** A pair waits for each other when one is this far behind, in metres. */
const WAIT_FOR = 2.2;
/** Seconds from one blow to the next at drill, and those in which it is struck. */
const DRILL = { every: 3.4, blow: 1.3 } as const;
/** How long someone who is greeted looks at the hero, in seconds. */
const ATTENTION = 5;

/** A soldier on the stage. */
interface Soldier extends Bystander {
  place: PostPlace;
  /** Where on the round they are going, and how long they still stand there. */
  leg: number;
  rest: number;
  /** Seconds left of looking at whoever greeted them, and the way there. */
  greets: number;
  greeted: number;
}

/** What the garrison needs to know each frame. */
export interface GarrisonMoment extends Omit<Scene, 'heightAt' | 'quality' | 'frame'> {
  /** Everybody at a post, and where they are to be now. */
  readonly posts: readonly PostPlace[];
  /** Until when people may be made and ways worked out, as `performance.now()` counts. */
  readonly deadline: number;
}

/** The soldiers around the hero. */
export class Garrison {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #looks: GameContent['looks'];
  #quality: Quality;
  #soldiers: Soldier[] = [];
  readonly #met = new Set<string>();
  #waiting: { readonly id: string; readonly work: Work<Soldier> }[] = [];
  /** Someone working out a way. Only one does at a time. */
  #seeking: { readonly soldier: Soldier; readonly work: Work<Step[]> } | undefined;
  #posts: readonly PostPlace[] | undefined;
  #out: readonly Person[] = [];
  #frame = 0;
  #made = 0;
  #time = 0;

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    looks: GameContent['looks'],
    quality: Quality,
  ) {
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
    this.#looks = looks;
    this.#quality = quality;
  }

  /** Every soldier who can be seen now. */
  get people(): readonly Person[] {
    return this.#out;
  }

  /** Whether soldiers are still to be made. */
  get busy(): boolean {
    return this.#waiting.length > 0;
  }

  /** Takes the settings that concern people. */
  configure(quality: Quality): void {
    this.#quality = quality;
  }

  /** Moves everyone on. */
  update(moment: GarrisonMoment): void {
    const { seconds, posts, deadline } = moment;
    this.#time += seconds;
    this.#frame += 1;
    this.#meet(moment);
    while (this.#waiting[0] && performance.now() < deadline) {
      const step = this.#waiting[0].work.next();
      if (!step.done) continue;
      this.#soldiers.push(step.value);
      this.#waiting.shift();
    }
    // Core makes the list anew whenever anything may have changed.
    if (posts !== this.#posts) {
      this.#posts = posts;
      const now = new Map(posts.map((p) => [p.id, p]));
      for (const soldier of this.#soldiers) {
        const place = now.get(soldier.id);
        if (place) this.#send(soldier, place);
      }
    }
    if (this.#frame % CHOOSE_EVERY === 1) this.#choose(moment);
    const scene: Scene = {
      ...moment,
      heightAt: this.#heightAt,
      quality: this.#quality,
      frame: this.#frame,
    };
    for (const soldier of this.#soldiers) this.#live(soldier, scene);
    this.#seek(deadline);
    const out = this.#soldiers.filter((s) => !s.hidden && !s.crowdedOut);
    if (out.length !== this.#out.length || out.some((s, i) => s !== this.#out[i])) this.#out = out;
  }

  /** Has somebody turn to the hero for a while. */
  greet(person: Person, x: number, z: number): boolean {
    const soldier = this.#soldiers.find((s) => s === person);
    if (!soldier) return false;
    soldier.greets = ATTENTION;
    soldier.greeted = Math.atan2(x - soldier.x, z - soldier.z);
    return true;
  }

  /** Takes everyone away. */
  dispose(): void {
    for (const soldier of this.#soldiers) soldier.dispose();
    this.#soldiers = [];
    this.#waiting = [];
    this.#met.clear();
    this.#out = [];
    this.#seeking = undefined;
  }

  /** Sees to it that the soldiers nearby are there, and those far off or gone are not. */
  #meet({ x, z, posts }: GarrisonMoment): void {
    for (const place of posts) {
      if (this.#met.has(place.id) || Math.hypot(place.x - x, place.z - z) > MEET_WITHIN) continue;
      this.#met.add(place.id);
      this.#waiting.push({ id: place.id, work: this.#make(place) });
    }
    if (this.#frame % CHOOSE_EVERY !== 0) return;
    const there = new Set(posts.map((p) => p.id));
    this.#soldiers = this.#soldiers.filter((soldier) => {
      if (there.has(soldier.id) && Math.hypot(soldier.x - x, soldier.z - z) <= LOSE_BEYOND) {
        return true;
      }
      soldier.dispose();
      this.#met.delete(soldier.id);
      if (this.#seeking?.soldier === soldier) this.#seeking = undefined;
      return false;
    });
  }

  *#make(place: PostPlace): Work<Soldier> {
    const look = this.#looks[place.lookId];
    if (!look) throw new Error(`There is no look "${place.lookId}".`);
    const figure = yield* raiseFigure(look.appearance, outfitOf(look), this.#look);
    figure.manner = look.manner ?? 'ease';
    this.#made += 1;
    const soldier: Soldier = Object.assign(new Bystander(place.id, figure, this.#made), {
      place,
      leg: 0,
      rest: 0,
      greets: 0,
      greeted: 0,
    });
    this.#arrive(soldier);
    this.group.add(figure.group);
    return soldier;
  }

  /** Puts somebody straight where they belong. */
  #arrive(soldier: Soldier): void {
    const { x, z, faceX, faceZ, indoors, round, beside } = soldier.place;
    const side = round ? beside : 0;
    soldier.put(x - faceZ * side, z + faceX * side, Math.atan2(faceX, faceZ));
    soldier.hidden = indoors;
    soldier.leg = 0;
    soldier.rest = 0;
  }

  /** Gives somebody a new place, if it is another one. */
  #send(soldier: Soldier, place: PostPlace): void {
    const before = soldier.place;
    soldier.place = place;
    if (before.x === place.x && before.z === place.z && before.indoors === place.indoors) return;
    if (Math.hypot(place.x - soldier.x, place.z - soldier.z) > TOO_FAR_TO_WALK) {
      this.#arrive(soldier);
      return;
    }
    soldier.hidden = false;
    soldier.way = [];
    soldier.leg = 0;
    soldier.rest = 0;
    if (this.#seeking?.soldier === soldier) this.#seeking = undefined;
  }

  /** Chooses who is drawn: the nearest. */
  #choose({ x, z }: GarrisonMoment): void {
    const most = Math.round(MOST_SHOWN * this.#quality.folk);
    const away = (s: Soldier): number => (s.x - x) ** 2 + (s.z - z) ** 2;
    const near = this.#soldiers.filter((s) => !s.hidden).sort((a, b) => away(a) - away(b));
    for (const [i, soldier] of near.entries()) soldier.crowdedOut = i >= most;
  }

  /** Has somebody do for a frame what they are there for. */
  #live(soldier: Soldier, scene: Scene): void {
    if (soldier.hidden) {
      soldier.show(scene, 'stand');
      return;
    }
    const { seconds } = scene;
    const { place } = soldier;
    if (soldier.greets > 0) {
      soldier.greets -= seconds;
      // Those on the ground only look up.
      const stays = place.doing === 'sit' || place.doing === 'tend';
      if (stays && this.#isThere(soldier)) {
        soldier.show(scene, poseOf(place.doing));
        return;
      }
      soldier.turnTo(soldier.greeted, seconds);
      soldier.show(scene, 'talk');
      return;
    }
    if (place.round) {
      this.#walkRound(soldier, place.round, scene);
      return;
    }
    if (soldier.walkOn(PACE.other, seconds)) {
      soldier.show(scene, 'walk', PACE.other);
      return;
    }
    if (!this.#isThere(soldier)) {
      this.#ask(soldier, place);
      soldier.show(scene, 'stand');
      return;
    }
    if (place.indoors) {
      soldier.hidden = true;
      soldier.show(scene, 'stand');
      return;
    }
    soldier.turnTo(Math.atan2(place.faceX, place.faceZ), seconds);
    soldier.show(scene, this.#poseAt(soldier));
  }

  #isThere({ x, z, place }: Soldier): boolean {
    return Math.hypot(place.x - x, place.z - z) < 0.6;
  }

  /** What somebody does at their place. A row at drill strikes as one, and the sergeant calls between. */
  #poseAt({ place }: Soldier): Pose {
    const beat = this.#time % DRILL.every;
    if (place.doing === 'drill') return beat < DRILL.blow ? 'strike' : 'ready';
    if (place.doing === 'lead') return beat > DRILL.every - 1.1 ? 'talk' : 'stand';
    return poseOf(place.doing);
  }

  /** Walks somebody on along a round, beside whoever walks it with them. */
  #walkRound(soldier: Soldier, round: NonNullable<PostPlace['round']>, scene: Scene): void {
    const { seconds } = scene;
    const mate = this.#soldiers.find(
      (s) => s !== soldier && s.place.postId === soldier.place.postId && !s.hidden,
    );
    const end = soldier.way[soldier.way.length - 1];
    // Whoever has less way left waits for the other.
    if (mate && end && mate.leg === soldier.leg && mate.way.length > 0) {
      const left = (s: Soldier): number => Math.hypot(end.x - s.x, end.z - s.z);
      if (left(mate) - left(soldier) > WAIT_FOR) {
        soldier.show(scene, 'stand');
        return;
      }
    }
    if (soldier.walkOn(PACE.round, seconds)) {
      if (soldier.way.length === 0) soldier.rest = ROUND_REST;
      soldier.show(scene, 'walk', PACE.round);
      return;
    }
    const spot = round[soldier.leg % round.length];
    if (soldier.rest > 0 && spot) {
      // They stand a while and look the way a sentry there would.
      soldier.rest -= seconds;
      soldier.turnTo(Math.atan2(spot.faceX, spot.faceZ), seconds);
      soldier.show(scene, 'stand');
      return;
    }
    if (this.#seeking) {
      soldier.show(scene, 'stand');
      return;
    }
    const next = round[(soldier.leg + 1) % round.length];
    if (next) {
      const [dx, dz] = [next.x - soldier.x, next.z - soldier.z];
      const far = Math.hypot(dx, dz) || 1;
      const { beside } = soldier.place;
      const own = { x: next.x - (dz / far) * beside, z: next.z + (dx / far) * beside };
      soldier.leg += 1;
      this.#ask(soldier, this.#land.canStand(own.x, own.z) ? own : next);
    }
    soldier.show(scene, 'stand');
  }

  /** Begins to work out a way for somebody, unless another one is being worked out. */
  #ask(soldier: Soldier, to: Step): void {
    if (this.#seeking) return;
    this.#seeking = { soldier, work: seekWay(this.#land, soldier, to) };
  }

  /** Goes on with working out a way, at least a little. */
  #seek(deadline: number): void {
    if (!this.#seeking) return;
    const { soldier, work } = this.#seeking;
    let step = work.next();
    while (!step.done && performance.now() < deadline) step = work.next();
    if (!step.done) return;
    this.#seeking = undefined;
    soldier.way = step.value;
    // Whoever finds no way is simply there.
    if (soldier.way.length === 0 && !soldier.place.round) this.#arrive(soldier);
  }
}

/** The pose for what somebody does at their place. */
function poseOf(doing: PostPlace['doing']): Pose {
  switch (doing) {
    case 'sit':
      return 'camp';
    case 'tend':
      return 'tend';
    case 'work':
      return 'use';
    case 'talk':
      return 'talk';
    default:
      return 'stand';
  }
}
