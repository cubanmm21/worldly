/**
 * Keeps the settlements and sites around the player built, with their smoke and their
 * lamplight, and drops those far behind. One is built at a time, a little in
 * each frame. Opens the building the hero walks into, and tells how high its
 * floor is. What the story puts at a site (core/dressing.ts) is built and
 * dropped in the same way as the rest.
 *
 * Depends on: three.js, core/land.ts, hemmedIn.ts, look.ts, particles.ts, places.ts,
 * quality.ts, town/town.ts, town/surface.ts, work.ts.
 */
import { Group, PointLight, Vector3, type PerspectiveCamera, type Points } from 'three';
import type { Dressing } from '../../core/dressing';
import type { Land } from '../../core/land';
import { standingOf, type Standing } from './hemmedIn';
import type { Look } from './look';
import { buildSmoke } from './particles';
import { dressingPlaces, placesOf, type Place } from './places';
import type { Quality } from './quality';
import { CROPS_NEAR, OPENED } from './town/surface';
import { raiseTown, type TownModel } from './town/town';
import { finishNow, type Work } from './work';

/** Lamps that light the ground at once, near the player. Others only glow. */
const LAMPS = 7;
/** How far crops are planted for real, as a share of how far grass is drawn. */
const CROP_SHARE = 0.5;
/** Set once the doors of the first village have been numbered in chalk; see docs/design/ashfield.md. */
const CHALKED = 'a1-doors-chalked';
/** How bright lamps are by day in a room one stands in. */
const INDOORS = 0.55;
/** Brightness of a lamp by night. */
const LAMP_STRENGTH = 26;
const LAMP_REACH = 17;

interface Built {
  readonly model: TownModel;
  readonly smoke: Points;
  /** Its buildings, as what hides the hero from the camera. */
  readonly standing: readonly Standing[];
}

/** The settlements near the player. */
export class Settlements {
  readonly group = new Group();
  readonly #land: Land;
  readonly #places: readonly Place[];
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #built = new Map<string, Built>();
  /** Settlements to be built anew. The old ones stand until then. */
  readonly #stale = new Set<string>();
  readonly #lights: PointLight[] = [];
  #lamps: Vector3[] = [];
  /** The lamps under the roof of a cave, which burn by day too, and how dark it is there. */
  readonly #dark = new Map<Vector3, number>();
  /** The settlement being built, if any. */
  #building: { readonly id: string; readonly work: Work } | undefined;
  #shown = true;
  #chalked = false;
  #cropRange = 0;
  /** Whether the hero stands in a room. */
  #isInside = false;
  /** How many of the lights are used. */
  #most = LAMPS;
  /** The nearest lamps and how far they are, nearest first. Kept, so that no frame makes new lists. */
  readonly #near: { at: Vector3 | undefined; away: number }[] = Array.from(
    { length: LAMPS + 1 },
    () => ({ at: undefined, away: Infinity }),
  );

  /** The dressings that the story has put in their places, by the IDs of those. */
  #dressed: ReadonlySet<string> = new Set();

  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    dressings: readonly Dressing[] = [],
  ) {
    this.#land = land;
    this.#places = [...placesOf(land), ...dressingPlaces(land, dressings)];
    this.#look = look;
    this.#heightAt = heightAt;
    for (let i = 0; i < LAMPS; i++) {
      const light = new PointLight('#ffb35c', 0, LAMP_REACH, 1.5);
      this.#lights.push(light);
      this.group.add(light);
    }
  }

  /** Shows or hides the houses. The lamps' lights stay, as their number must never change. */
  set shown(shown: boolean) {
    if (shown === this.#shown) return;
    this.#shown = shown;
    for (const { model, smoke } of this.#built.values())
      model.group.visible = smoke.visible = shown;
  }

  /** Tells which dressings are there now, by their IDs. */
  dress(ids: readonly string[]): void {
    this.#dressed = new Set(ids);
  }

  /** Whether a settlement is still being built. */
  get busy(): boolean {
    return this.#building !== undefined;
  }

  /** Takes the settings that concern lamps. */
  configure({ lamps, grassRange }: Quality): void {
    this.#most = Math.min(LAMPS, lamps);
    this.#cropRange = grassRange * CROP_SHARE;
    CROPS_NEAR.value = this.#cropRange;
  }

  /** Shows what the story has done to the settlements. */
  notice(flags: Readonly<Record<string, number>>): void {
    this.#chalked = CHALKED in flags;
    for (const { model } of this.#built.values()) model.chalked = this.#chalked;
  }

  /** How high the floor is over a spot, if it lies in a building one can walk into. */
  floorAt(x: number, z: number): number | undefined {
    for (const { model } of this.#built.values()) {
      const floor = model.floorAt(x, z);
      if (floor !== undefined) return floor;
    }
    return undefined;
  }

  /** Every building that stands, as what hides the hero from the camera. */
  *standing(): Iterable<Standing> {
    for (const { standing } of this.#built.values()) yield* standing;
  }

  /** The nearest lamp whose light reaches a spot, if there is one. */
  lampNear(x: number, z: number): Vector3 | undefined {
    const far = (at: Vector3): number => Math.hypot(at.x - x, at.z - z);
    return this.#lamps
      .filter((at) => far(at) < LAMP_REACH * 0.7)
      .reduce<Vector3 | undefined>((a, b) => (a && far(a) <= far(b) ? a : b), undefined);
  }

  /** The model of the settlement in the middle of a spot, once it stands. */
  modelAt(x: number, z: number): TownModel | undefined {
    const place = this.#places.find((p) => p.x === x && p.z === z);
    return place && this.#built.get(place.id)?.model;
  }

  /** Puts out the lamps and hearths of a settlement, as nobody is left to tend them. */
  quench(x: number, z: number): void {
    const place = this.#places.find((p) => p.x === x && p.z === z);
    const built = place && this.#built.get(place.id);
    if (!built) return;
    built.model.lamps.length = 0;
    built.smoke.geometry.setDrawRange(0, 0);
    this.#gatherLamps();
  }

  /** Builds everything near a spot at once, for the first frame. */
  settle(x: number, z: number): void {
    for (let town = this.#missing(x, z); town; town = this.#missing(x, z)) {
      this.#building = undefined;
      finishNow(this.#build(town));
    }
  }

  /**
   * Drops what is far behind, lights the nearest lamps, and builds what is
   * missing until `deadline` (as `performance.now()` counts).
   */
  update(camera: PerspectiveCamera, x: number, z: number, deadline: number): void {
    for (const place of this.#places) {
      if (!this.#isThere(place) || place.metresTo(x, z) > place.beyond) this.#drop(place.id);
    }
    if (!this.#building) {
      const town = this.#missing(x, z);
      if (town) this.#building = { id: town.id, work: this.#build(town) };
    }
    while (this.#building && performance.now() < deadline) {
      if (this.#building.work.next().done) this.#building = undefined;
    }
    this.#isInside = false;
    for (const { model } of this.#built.values()) {
      model.update(camera, this.#cropRange);
      this.#isInside ||= model.open(x, z);
    }
    if (!this.#isInside) OPENED.uOpenAt.value.w = 0;
    this.#light(x, z);
  }

  dispose(): void {
    for (const id of [...this.#built.keys()]) this.#drop(id);
  }

  /** Builds a settlement anew, after its plan was changed. The old one stands until the new one is done. */
  renew(id: string): void {
    if (this.#building?.id === id) this.#building = undefined;
    if (this.#built.has(id)) this.#stale.add(id);
  }

  /** Whether something solid that the story put at a site is in the way. */
  isBarred(x: number, z: number): boolean {
    if (this.#dressed.size === 0) return false;
    return this.#places.some(
      (p) =>
        p.dressing !== undefined &&
        this.#dressed.has(p.dressing) &&
        Math.abs(p.x - x) < p.reach &&
        Math.abs(p.z - z) < p.reach &&
        p.plan().blocks(x, z),
    );
  }

  #isThere({ dressing }: Place): boolean {
    return dressing === undefined || this.#dressed.has(dressing);
  }

  /** The nearest settlement that should be there and is not. */
  #missing(x: number, z: number): Place | undefined {
    let nearest: Place | undefined;
    let best = Infinity;
    for (const place of this.#places) {
      const away = place.metresTo(x, z);
      const { id } = place;
      if (!this.#isThere(place)) continue;
      if (away > Math.min(best, place.within) || (this.#built.has(id) && !this.#stale.has(id)))
        continue;
      [best, nearest] = [away, place];
    }
    return nearest;
  }

  *#build({ id, plan, cultureId }: Place): Work {
    const made = plan();
    const model = yield* raiseTown(made, cultureId, this.#heightAt, this.#look);
    const smoke = buildSmoke(model.smoke, this.#look);
    model.group.visible = smoke.visible = this.#shown;
    model.chalked = this.#chalked;
    if (this.#stale.has(id)) this.#drop(id);
    this.group.add(model.group, smoke);
    this.#built.set(id, { model, smoke, standing: standingOf(made.buildings, this.#heightAt) });
    this.#gatherLamps();
  }

  #drop(id: string): void {
    this.#stale.delete(id);
    if (this.#building?.id === id) this.#building = undefined;
    const built = this.#built.get(id);
    if (!built) return;
    built.model.dispose();
    built.smoke.removeFromParent();
    built.smoke.geometry.dispose();
    this.#built.delete(id);
    this.#gatherLamps();
  }

  /** Notes every lamp there is, and how dark the roof of a cave keeps it by day. */
  #gatherLamps(): void {
    this.#lamps = [...this.#built.values()].flatMap((b) => b.model.lamps);
    this.#dark.clear();
    for (const at of this.#lamps) {
      const roof = this.#land.roofAt(at.x, at.z);
      if (roof) this.#dark.set(at, roof.dark);
    }
  }

  /** Puts the few real lights at the lamps nearest the player, fading at the edge of reach. */
  #light(x: number, z: number): void {
    const night = Math.max(this.#look.uNight.value, this.#isInside ? INDOORS : 0);
    if (night < 0.02 && this.#dark.size === 0) {
      for (const light of this.#lights) light.intensity = 0;
      return;
    }
    const near = this.#near;
    for (const one of near) Object.assign(one, { at: undefined, away: Infinity });
    for (const at of night < 0.02 ? this.#dark.keys() : this.#lamps) {
      const away = Math.hypot(at.x - x, at.z - z);
      let i = this.#most;
      if (away >= (near[i]?.away ?? 0)) continue;
      // Moves farther ones down to make room.
      for (; i > 0 && away < (near[i - 1]?.away ?? 0); i--)
        Object.assign(near[i] ?? {}, near[i - 1]);
      Object.assign(near[i] ?? {}, { at, away });
    }
    // The first lamp left out sets where the others must have faded away, so none pops.
    const edge = near[this.#most]?.away ?? Infinity;
    this.#lights.forEach((light, i) => {
      const lamp = near[i];
      if (!lamp?.at || i >= this.#most) {
        light.intensity = 0;
        return;
      }
      light.position.copy(lamp.at);
      const fade = edge === Infinity ? 1 : Math.min(1, ((edge - lamp.away) / edge) * 4);
      const flicker = 1 + 0.06 * Math.sin(this.#look.uTime.value * 9 + i * 2.4);
      light.intensity =
        LAMP_STRENGTH * Math.max(night, this.#dark.get(lamp.at) ?? 0) * fade * flicker;
    });
  }
}
