/**
 * Keeps the settlements around the player built, with their smoke and their
 * lamplight, and drops those far behind. One is built at a time, a little in
 * each frame. Opens the building the hero walks into, and tells how high its
 * floor is.
 *
 * Depends on: three.js, core/land.ts, look.ts, particles.ts, quality.ts,
 * town/town.ts,
 * town/surface.ts, work.ts.
 */
import { Group, PointLight, Vector3, type PerspectiveCamera, type Points } from 'three';
import type { Land } from '../../core/land';
import { countryOf } from '../../core/world';
import type { Look } from './look';
import { buildSmoke } from './particles';
import type { Quality } from './quality';
import { CROPS_NEAR, OPENED } from './town/surface';
import { raiseTown, type TownModel } from './town/town';
import { finishNow, type Work } from './work';

/** Metres from the player at which a settlement is built, and dropped. */
const BUILD_WITHIN = 700;
const DROP_BEYOND = 1000;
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
}

/** The settlements near the player. */
export class Settlements {
  readonly group = new Group();
  readonly #land: Land;
  readonly #look: Look;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #built = new Map<string, Built>();
  /** Settlements to be built anew. The old ones stand until then. */
  readonly #stale = new Set<string>();
  readonly #lights: PointLight[] = [];
  #lamps: Vector3[] = [];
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

  constructor(land: Land, look: Look, heightAt: (x: number, z: number) => number) {
    this.#land = land;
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
    for (const town of this.#land.towns) {
      const away = this.#land.metresTo(town, x, z);
      if (away > DROP_BEYOND) this.#drop(town.settlement.id);
    }
    if (!this.#building) {
      const town = this.#missing(x, z);
      if (town) this.#building = { id: town.settlement.id, work: this.#build(town) };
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

  /** The nearest settlement that should be there and is not. */
  #missing(x: number, z: number): Land['towns'][number] | undefined {
    let nearest: Land['towns'][number] | undefined;
    let best = BUILD_WITHIN;
    for (const town of this.#land.towns) {
      const away = this.#land.metresTo(town, x, z);
      const { id } = town.settlement;
      if (away > best || (this.#built.has(id) && !this.#stale.has(id))) continue;
      [best, nearest] = [away, town];
    }
    return nearest;
  }

  *#build(town: Land['towns'][number]): Work {
    const { world } = this.#land;
    const { settlement } = town;
    const model = yield* raiseTown(
      this.#land.planOf(settlement.id),
      countryOf(world, settlement).cultureId,
      this.#heightAt,
      this.#look,
    );
    const smoke = buildSmoke(model.smoke, this.#look);
    model.group.visible = smoke.visible = this.#shown;
    model.chalked = this.#chalked;
    if (this.#stale.has(settlement.id)) this.#drop(settlement.id);
    this.group.add(model.group, smoke);
    this.#built.set(settlement.id, { model, smoke });
    this.#lamps = [...this.#built.values()].flatMap((b) => b.model.lamps);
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
    this.#lamps = [...this.#built.values()].flatMap((b) => b.model.lamps);
  }

  /** Puts the few real lights at the lamps nearest the player, fading at the edge of reach. */
  #light(x: number, z: number): void {
    const night = Math.max(this.#look.uNight.value, this.#isInside ? INDOORS : 0);
    if (night < 0.02) {
      for (const light of this.#lights) light.intensity = 0;
      return;
    }
    const near = this.#near;
    for (const one of near) Object.assign(one, { at: undefined, away: Infinity });
    for (const at of this.#lamps) {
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
      light.intensity = LAMP_STRENGTH * night * fade * flicker;
    });
  }
}
