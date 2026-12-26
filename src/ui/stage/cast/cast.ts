/**
 * The people without a name in the tableaux of the story (core/tableaux.ts):
 * survivors along a wall, the dead where they fell, and dark figures in a
 * film. Each does the one thing they are there for, and walks to a new place
 * when the story gives them one. Cloaks that lie over them are here, too.
 * Residents in a tableau stay with the crowd (crowd.ts). All of it is for the eye.
 *
 * Depends on: three.js, core (appearance, dice, land, looks, race, tableaux,
 * wayfinding), bystander.ts, cloaks.ts, doings.ts, figure/figure.ts, look.ts,
 * quality.ts, work.ts.
 */
import { Group } from 'three';
import { randomAppearance, townsfolkOutfit } from '../../../core/appearance';
import type { GameContent } from '../../../core/content';
import { Dice } from '../../../core/dice';
import type { Land } from '../../../core/land';
import { outfitOf } from '../../../core/looks';
import { randomRace } from '../../../core/race';
import { seedRng } from '../../../core/rng';
import type { CastPlace, CloakPlace } from '../../../core/tableaux';
import { seekWay, type Step } from '../../../core/wayfinding';
import { Bystander, type Scene } from '../bystander';
import type { Person } from '../crowd';
import { raiseFigure, type Figure } from '../figure/figure';
import type { Look } from '../look';
import type { Quality } from '../quality';
import type { Work } from '../work';
import { makeCloak } from './cloaks';
import { isOnFeet, POSE_OF, Prop } from './doings';

/** From how near people are made, and how far they are taken away again, in metres. */
const MEET_WITHIN = 120;
const LOSE_BEYOND = 165;
/** Farther than this they do not walk to a new place, but are simply there, in metres. */
const TOO_FAR_TO_WALK = 90;
/** How fast they walk unless their data says otherwise, in metres a second. */
const PACE = 1.4;
/** How fast somebody turns in a film, next to how fast they usually do. */
const FILM_TURNS = 0.35;
/** The size of a child next to a grown person. */
const CHILD = 0.7;
/** Milliseconds of each frame in which people are made, even if no time is left. */
const LEAST = 1.2;
/** How long someone who is greeted looks at the hero, in seconds. */
const ATTENTION = 5;

/** Somebody of a tableau on the stage. */
interface Player extends Bystander {
  place: CastPlace;
  /** Whether they still have to go to their place, and the seconds until they set out. */
  isLate: boolean;
  waits: number;
  readonly prop: Prop;
  greets: number;
  greeted: number;
}

/** What the cast needs to know each frame. */
export interface CastMoment extends Omit<Scene, 'heightAt' | 'quality' | 'frame'> {
  /** Everybody in a tableau, and the cloaks. Core makes the lists anew when anything may have changed. */
  readonly places: readonly CastPlace[];
  readonly cloaks: readonly CloakPlace[];
  /** What a film shows now, if one does. */
  readonly filmed?: Step | undefined;
  /** Until when people may be made and ways worked out, as `performance.now()` counts. */
  readonly deadline: number;
}

/** The people without a name whom the story puts somewhere. */
export class Cast {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #content: Pick<GameContent, 'looks' | 'races'>;
  readonly #cultureId: string;
  #quality: Quality;
  #players: Player[] = [];
  readonly #met = new Set<string>();
  #waiting: { readonly id: string; readonly work: Work<Player> }[] = [];
  #seeking: { readonly player: Player; readonly work: Work<Step[]> } | undefined;
  #places: readonly CastPlace[] | undefined;
  #cloaksAt: readonly CloakPlace[] | undefined;
  #cloaks: ReturnType<typeof makeCloak>[] = [];
  #out: readonly Person[] = [];
  #frame = 0;
  #made = 0;

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    content: Pick<GameContent, 'looks' | 'races'>,
    cultureId: string,
    quality: Quality,
  ) {
    this.#land = land;
    this.#look = look;
    this.#heightAt = heightAt;
    this.#content = content;
    this.#cultureId = cultureId;
    this.#quality = quality;
  }

  /** Everybody who can be greeted now. */
  get people(): readonly Person[] {
    return this.#out;
  }

  /** Everybody who is there, whether or not they can be greeted. */
  get all(): readonly Bystander[] {
    return this.#players;
  }

  /** Whether a resident is to be seen here by their look, which has their ID: the dead of the story are. */
  readonly shows = (residentId: string): boolean =>
    this.#players.some(({ place }) => 'look' in place.cast && place.cast.look === residentId);

  /** Whether people are still to be made. */
  get busy(): boolean {
    return this.#waiting.length > 0;
  }

  /** Takes the settings that concern people. */
  configure(quality: Quality): void {
    this.#quality = quality;
  }

  /** Moves everyone on. */
  update(moment: CastMoment): void {
    const { places, cloaks, deadline, filmed } = moment;
    this.#frame += 1;
    if (places !== this.#places) this.#direct(places);
    if (cloaks !== this.#cloaksAt) this.#spread(cloaks);
    this.#meet(moment);
    // A battle uses up the time of every frame, and somebody falls in it whom one must see.
    const until = Math.max(deadline, performance.now() + LEAST);
    while (this.#waiting[0] && performance.now() < until) {
      const step = this.#waiting[0].work.next();
      if (!step.done) continue;
      this.#players.push(step.value);
      this.#waiting.shift();
    }
    const scene: Scene = {
      ...moment,
      heightAt: this.#heightAt,
      quality: this.#quality,
      frame: this.#frame,
    };
    const inFilm = filmed ? { ...scene, x: filmed.x, z: filmed.z } : scene;
    for (const player of this.#players) {
      this.#live(player, player.place.inFilm ? inFilm : scene);
      if (player.figure.group.visible) player.prop.update();
    }
    this.#seek(deadline);
    const out = this.#players.filter((p) => p.place.cast.voice !== undefined);
    if (out.length !== this.#out.length || out.some((p, i) => p !== this.#out[i])) this.#out = out;
  }

  /** Has somebody look at the hero for a while. */
  greet(person: Person, x: number, z: number): boolean {
    const player = this.#players.find((p) => p === person);
    if (!player) return false;
    player.greets = ATTENTION;
    player.greeted = Math.atan2(x - player.x, z - player.z);
    return true;
  }

  /** Takes everyone away. */
  dispose(): void {
    for (const player of this.#players) player.dispose();
    for (const cloak of this.#cloaks) cloak.dispose();
    this.#players = [];
    this.#cloaks = [];
    this.#waiting = [];
    this.#met.clear();
    this.#out = [];
    this.#seeking = undefined;
  }

  /** Gives everybody their place in the tableaux of now. Whoever has none leaves at once. */
  #direct(places: readonly CastPlace[]): void {
    this.#places = places;
    const now = new Map(places.map((p) => [p.id, p]));
    this.#players = this.#players.filter((player) => {
      const place = now.get(player.id);
      if (!place) {
        this.#lose(player);
        return false;
      }
      const { x, z } = player.place;
      player.place = place;
      player.waits = place.cast.after ?? 0;
      if (place.x === x && place.z === z) return true;
      player.way = [];
      player.isLate = true;
      if (this.#seeking?.player === player) this.#seeking = undefined;
      if (Math.hypot(place.x - player.x, place.z - player.z) > TOO_FAR_TO_WALK) {
        this.#arrive(player);
      }
      return true;
    });
    this.#waiting = this.#waiting.filter(({ id }) => {
      if (now.has(id)) return true;
      this.#met.delete(id);
      return false;
    });
  }

  #lose(player: Player): void {
    player.dispose();
    this.#met.delete(player.id);
    if (this.#seeking?.player === player) this.#seeking = undefined;
  }

  /** Sees to it that those nearby are there, and those far off are not. */
  #meet({ x, z, places }: CastMoment): void {
    for (const place of places) {
      const isNear = place.inFilm || Math.hypot(place.x - x, place.z - z) <= MEET_WITHIN;
      if (!isNear || this.#met.has(place.id)) continue;
      this.#met.add(place.id);
      this.#waiting.push({ id: place.id, work: this.#make(place) });
    }
    if (this.#frame % 20 !== 0) return;
    this.#players = this.#players.filter((player) => {
      const isNear = player.place.inFilm || Math.hypot(player.x - x, player.z - z) <= LOSE_BEYOND;
      if (!isNear) this.#lose(player);
      return isNear;
    });
  }

  *#make(first: CastPlace): Work<Player> {
    const figure = yield* this.#raise(first);
    this.#made += 1;
    // The story may have moved them while they were made.
    const place = this.#places?.find((p) => p.id === first.id) ?? first;
    const player: Player = Object.assign(new Bystander(place.id, figure, this.#made), {
      place,
      isLate: false,
      waits: 0,
      prop: new Prop(figure, this.#look),
      greets: 0,
      greeted: 0,
    });
    this.#arrive(player);
    this.group.add(figure.group);
    return player;
  }

  *#raise({ cast }: CastPlace): Work<Figure> {
    if (cast.look !== undefined) {
      const look = this.#content.looks[cast.look];
      if (!look) throw new Error(`There is no look "${cast.look}".`);
      const figure = yield* raiseFigure(look.appearance, outfitOf(look), this.#look);
      figure.manner = look.manner ?? 'ease';
      return figure;
    }
    const dice = new Dice(seedRng(`tableau:${cast.folk ?? ''}`));
    const race = randomRace(dice, this.#content.races, this.#cultureId);
    const grown = randomAppearance(dice, this.#cultureId, race.looks);
    const appearance = cast.child ? { ...grown, beard: 'none' as const } : grown;
    const outfit = townsfolkOutfit(dice, this.#cultureId, appearance.form);
    const figure = yield* raiseFigure(appearance, outfit, this.#look);
    if (cast.child) figure.group.scale.setScalar(CHILD * (0.88 + dice.int(0, 24) / 100));
    return figure;
  }

  /** Puts somebody straight where they belong. */
  #arrive(player: Player): void {
    const { x, z, faceX, faceZ } = player.place;
    player.put(x, z, Math.atan2(faceX, faceZ));
    player.isLate = false;
  }

  /** Lays out the cloaks. */
  #spread(places: readonly CloakPlace[]): void {
    this.#cloaksAt = places;
    for (const cloak of this.#cloaks) cloak.dispose();
    this.#cloaks = places.map(({ cloak: { over, long, colour }, x, z, faceX, faceZ }) => {
      const made = makeCloak(over, long, colour, this.#look);
      made.mesh.position.set(x, this.#heightAt(x, z), z);
      made.mesh.rotation.y = Math.atan2(faceX, faceZ);
      this.group.add(made.mesh);
      return made;
    });
  }

  /** Has somebody do for a frame what they are there for. */
  #live(player: Player, scene: Scene): void {
    const { seconds } = scene;
    const { place, prop } = player;
    if (player.isLate) {
      const pace = place.cast.pace ?? PACE;
      player.waits -= seconds;
      if (player.waits <= 0 && player.way.length === 0) {
        if (Math.hypot(place.x - player.x, place.z - player.z) < 0.2) player.isLate = false;
        else this.#seeking ??= { player, work: seekWay(this.#land, player, place) };
      }
      const walks = player.walkOn(pace, seconds);
      if (walks) prop.hold(undefined);
      player.show(scene, walks ? 'walk' : 'stand', walks ? pace : 0);
      return;
    }
    prop.hold(place.doing);
    player.waits -= seconds;
    if (player.greets > 0 && isOnFeet(place.doing)) {
      player.greets -= seconds;
      player.turnTo(player.greeted, seconds);
      player.show(scene, 'talk');
      return;
    }
    // In a film nobody whips round.
    const slowly = place.inFilm ? FILM_TURNS : 1;
    if (player.waits <= 0) {
      player.turnTo(Math.atan2(place.faceX, place.faceZ), seconds * slowly);
    }
    player.show(scene, POSE_OF[place.doing]);
  }

  /** Goes on with working out a way, at least a little. */
  #seek(deadline: number): void {
    // Several who set out together over open ground all get their way at once.
    for (let first = true; first || performance.now() < deadline; first = false) {
      if (!this.#seeking) return;
      const { player, work } = this.#seeking;
      let step = work.next();
      while (!step.done && performance.now() < deadline) step = work.next();
      if (!step.done) return;
      this.#seeking = undefined;
      player.way = step.value;
      // Whoever finds no way is simply there.
      if (player.way.length === 0) this.#arrive(player);
    }
  }
}
