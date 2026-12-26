/**
 * Keeps the settlements around the player built, with their smoke and their
 * lamplight, and drops those far behind. One is built at a time.
 *
 * Depends on: three.js, core/land.ts, look.ts, particles.ts, town/town.ts.
 */
import { Group, PointLight, Vector3, type Points, type ShaderMaterial } from 'three';
import type { Land } from '../../core/land';
import { countryOf } from '../../core/world';
import type { Look } from './look';
import { buildSmoke } from './particles';
import { buildTown, type TownModel } from './town/town';

/** Metres from the player at which a settlement is built, and dropped. */
const BUILD_WITHIN = 700;
const DROP_BEYOND = 1000;
/** Lamps that light the ground at once, near the player. Others only glow. */
const LAMPS = 7;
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
  readonly #lights: PointLight[] = [];
  #lamps: Vector3[] = [];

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

  /** Builds and drops what the player's place calls for, and lights the nearest lamps. */
  update(seconds: number, x: number, z: number): void {
    let nearest: { town: Land['towns'][number]; away: number } | undefined;
    for (const town of this.#land.towns) {
      const { id } = town.settlement;
      const away = Math.hypot(town.x - x, town.z - z) - town.radius;
      if (away > DROP_BEYOND) this.#drop(id);
      if (away > BUILD_WITHIN || this.#built.has(id)) continue;
      if (!nearest || away < nearest.away) nearest = { town, away };
    }
    if (nearest) this.#build(nearest.town);
    for (const { model } of this.#built.values()) model.update?.(seconds);
    this.#light(x, z);
  }

  dispose(): void {
    for (const id of [...this.#built.keys()]) this.#drop(id);
  }

  #build(town: Land['towns'][number]): void {
    const { world } = this.#land;
    const { settlement } = town;
    const model = buildTown(
      this.#land.planOf(settlement.id),
      countryOf(world, settlement).cultureId,
      this.#heightAt,
      this.#look,
    );
    const smoke = buildSmoke(model.smoke, this.#look);
    this.group.add(model.group, smoke);
    this.#built.set(settlement.id, { model, smoke });
    this.#lamps = [...this.#built.values()].flatMap((b) => b.model.lamps);
  }

  #drop(id: string): void {
    const built = this.#built.get(id);
    if (!built) return;
    built.model.dispose();
    built.smoke.removeFromParent();
    built.smoke.geometry.dispose();
    (built.smoke.material as ShaderMaterial).dispose();
    this.#built.delete(id);
    this.#lamps = [...this.#built.values()].flatMap((b) => b.model.lamps);
  }

  /** Puts the few real lights at the lamps nearest the player, fading at the edge of reach. */
  #light(x: number, z: number): void {
    const night = this.#look.uNight.value;
    const near = this.#lamps
      .map((at) => ({ at, away: Math.hypot(at.x - x, at.z - z) }))
      .sort((a, b) => a.away - b.away)
      .slice(0, LAMPS + 1);
    // The first lamp left out sets where the others must have faded away, so none pops.
    const edge = near[LAMPS]?.away ?? Infinity;
    this.#lights.forEach((light, i) => {
      const lamp = near[i];
      if (!lamp || night < 0.02) {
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
