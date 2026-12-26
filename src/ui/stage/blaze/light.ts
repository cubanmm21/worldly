/**
 * Works out what the great fire does to the ground around it: how much of its
 * light reaches each spot of a net, and which ground is scorched, when, and how
 * badly. Both go into small pictures that every surface reads (fire.ts).
 *
 * The light changes as houses catch and burn down, so it is worked out anew
 * now and then, a few rows of the net in a frame. Scorched ground is worked out
 * once: when each spot burns is part of the picture.
 *
 * Depends on: three.js (types), fire.ts, core/townPlan.ts (types), random.ts, work.ts.
 */
import type { TownPlan } from '../../../core/townPlan';
import { hash } from '../random';
import type { Work } from '../work';
import { FIRE, LIGHT_NET, MOST_LIGHT, SCORCH_NET } from './fire';

/** Something that burns and gives light. */
export interface Source {
  readonly x: number;
  readonly z: number;
  /** How large its flames are: 1 for a small house. */
  readonly size: number;
  /** When it catches on the clock of the fire, and how much of the clock it burns. */
  readonly from: number;
  readonly lasts: number;
}

/** Light of a small house at its own walls, and how wide its flames spread it, in metres. */
const STRENGTH = 62;
const SPREAD = 5.5;
/** From far away the whole fire is seen, flames and lit smoke together, which is brighter. */
const FAR_GAIN = 3.4;
/** Rows of the net worked out in one frame. */
const ROWS = 8;
/** The light is worked out anew once the clock has moved on by this much. */
const STALE = 0.006;
/** How far ground around a burning house is scorched, in metres. */
const SINGED = 6.5;

/** How high the flames of something stand, from 0 to 1, by how far it has burnt. Matches `HEAT_GLSL`. */
export function heatOf(burnt: number): number {
  if (burnt <= 0) return 0;
  return ramp(0, 0.16, burnt) * (1 - 0.8 * ramp(0.62, 1, burnt));
}
/** The same in the shaders of flames and smoke. */
export const HEAT_GLSL = /* glsl */ `
float heatOf(float burnt) {
  return smoothstep(0.0, 0.16, burnt) * (1.0 - 0.8 * smoothstep(0.62, 1.0, burnt)) * step(0.0001, burnt);
}`;

function ramp(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Keeps the light of the fire up to date. */
export class FireLight {
  readonly #sources: readonly Source[];
  readonly #x: number;
  readonly #z: number;
  readonly #next = new Uint8Array(LIGHT_NET.spots ** 2 * 4);
  #lit: { readonly x: number; readonly z: number; readonly light: number }[] = [];
  #row = -1;
  #clock = -1;

  constructor(plan: Pick<TownPlan, 'x' | 'z'>, sources: readonly Source[]) {
    this.#sources = sources;
    const side = LIGHT_NET.spots * LIGHT_NET.step;
    this.#x = plan.x - side / 2;
    this.#z = plan.z - side / 2;
    const { value: box } = FIRE.uFireBox;
    box.set(this.#x, this.#z, 1 / side, box.w);
  }

  /** Works on the light for a moment of the fire. `atOnce` does all of it. */
  update(clock: number, atOnce = false): void {
    if (this.#row < 0) {
      if (Math.abs(clock - this.#clock) < STALE && !atOnce) return;
      this.#begin(clock);
    }
    const until = atOnce ? LIGHT_NET.spots : Math.min(LIGHT_NET.spots, this.#row + ROWS);
    for (; this.#row < until; this.#row++) this.#work(this.#row);
    if (this.#row < LIGHT_NET.spots) return;
    this.#row = -1;
    const { value: map } = FIRE.uFireMap;
    (map.image.data as Uint8Array).set(this.#next);
    map.needsUpdate = true;
    // Seen from outside, it all comes from where most of it burns.
    let [all, x, z] = [0, 0, 0];
    for (const s of this.#lit) {
      all += s.light;
      x += s.x * s.light;
      z += s.z * s.light;
    }
    if (all > 0) FIRE.uFireMiddle.value.set(x / all, z / all, all * FAR_GAIN, 0);
  }

  #begin(clock: number): void {
    this.#clock = clock;
    this.#row = 0;
    this.#lit = this.#sources.flatMap(({ x, z, size, from, lasts }) => {
      const light = STRENGTH * size * heatOf((clock - from) / lasts);
      return light > 0.5 ? [{ x, z, light }] : [];
    });
  }

  #work(row: number): void {
    const z = this.#z + (row + 0.5) * LIGHT_NET.step;
    for (let i = 0; i < LIGHT_NET.spots; i++) {
      const x = this.#x + (i + 0.5) * LIGHT_NET.step;
      let [light, wayX, wayZ] = [0, 0, 0];
      for (const s of this.#lit) {
        const [dx, dz] = [s.x - x, s.z - z];
        const far = dx * dx + dz * dz;
        const here = s.light / (far + SPREAD * SPREAD);
        const root = Math.sqrt(far) + 2;
        light += here;
        wayX += (here * dx) / root;
        wayZ += (here * dz) / root;
      }
      const at = (row * LIGHT_NET.spots + i) * 4;
      this.#next[at] = Math.sqrt(Math.min(1, light / MOST_LIGHT)) * 255;
      this.#next[at + 1] = (light > 0 ? wayX / light : 0) * 127.5 + 127.5;
      this.#next[at + 2] = (light > 0 ? wayZ / light : 0) * 127.5 + 127.5;
    }
  }
}

/** Paints the ground that burns: around every house, and the fields it spreads to. */
export function* scorchGround(plan: TownPlan, sources: readonly Source[]): Work {
  const { spots, step } = SCORCH_NET;
  const { value: map } = FIRE.uScorch;
  const data = map.image.data as Uint8Array;
  const [x0, z0] = [plan.x - (spots * step) / 2, plan.z - (spots * step) / 2];
  for (let row = 0; row < spots; row++) {
    if (row % 8 === 7) yield;
    for (let i = 0; i < spots; i++) {
      const x = x0 + (i + 0.5) * step;
      const z = z0 + (row + 0.5) * step;
      let [much, when] = [0, 1];
      let near = 0;
      for (const s of sources) {
        const [dx, dz] = [s.x - x, s.z - z];
        const far = Math.sqrt(dx * dx + dz * dz);
        const reach = 3.2 * Math.sqrt(s.size) + SINGED;
        near += Math.max(0, 1 - far / (reach * 3.4));
        const here = 1 - ramp(reach * 0.42, reach, far);
        if (here > 0.02) when = Math.min(when, s.from + s.lasts * 0.25 + far * 0.004);
        much = Math.max(much, here);
      }
      // Among the houses hardly a blade is left; sparks lit patches farther out.
      const patch = hash(Math.floor(i / 5), Math.floor(row / 5), 31);
      const drift = Math.min(0.62, near * 0.42) + (patch > 0.8 ? near * 0.4 : 0);
      if (drift > much) when = Math.min(when, 0.55);
      much = Math.max(much, drift);
      const at = (row * spots + i) * 2;
      data[at] = Math.min(1, much) * 255;
      data[at + 1] = Math.min(0.92, when) * 255;
    }
  }
  for (const f of plan.fields) {
    yield;
    if (!f.crop || f.crop === 'stubble') continue;
    // The nearest houses set it alight, and the fire runs away from them.
    const lit = sources.reduce(
      (best, s) => {
        const far = Math.hypot(s.x - f.x, s.z - f.z);
        return far < best.far ? { far, from: s.from } : best;
      },
      { far: Infinity, from: 1 },
    );
    if (lit.far > 95) continue;
    const reach = Math.hypot(f.width, f.depth) / 2;
    const from = (v: number, start: number): number =>
      Math.max(0, Math.floor((v - reach - start) / step));
    const to = (v: number, start: number): number =>
      Math.min(spots - 1, Math.ceil((v + reach - start) / step));
    for (let row = from(f.z, z0); row <= to(f.z, z0); row++) {
      for (let i = from(f.x, x0); i <= to(f.x, x0); i++) {
        const [dx, dz] = [x0 + (i + 0.5) * step - f.x, z0 + (row + 0.5) * step - f.z];
        const across = Math.abs(dx * f.faceZ - dz * f.faceX);
        const along = Math.abs(dx * f.faceX + dz * f.faceZ);
        if (across > f.width / 2 || along > f.depth / 2) continue;
        const at = (row * spots + i) * 2;
        // Some corners are left, as they always are.
        const spared = hash(Math.floor(i / 4), Math.floor(row / 4), 7) > 0.86;
        data[at] = Math.max(data[at] ?? 0, spared ? 60 : 225);
        data[at + 1] = Math.min(0.62, lit.from + 0.12 + lit.far * 0.002) * 255;
      }
    }
  }
  map.needsUpdate = true;
  FIRE.uScorchBox.value.set(x0, z0, 1 / (spots * step), 1);
}
