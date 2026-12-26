/**
 * Where grass is trodden. A small map around the hero holds which way, and
 * how far, the grass at each spot is pushed. Feet press it down, and it
 * springs back up, swaying a little, after they have gone; a faint trail
 * stays a while. The grass shader reads the map as a texture, so any number of
 * walkers costs the graphics card nothing more.
 *
 * The map wraps around like a tiled floor: as the hero walks on, spots left
 * behind become spots ahead, which have long sprung back by then.
 *
 * Depends on: three.js.
 */
import {
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
} from 'three';

/** Spots along each side of the map, and metres that it covers. */
const SPOTS = 64;
export const TRAIL_SPAN = 32;
const SPOT = TRAIL_SPAN / SPOTS;
/** How far from a foot grass is pushed, in metres. */
const TREAD = 0.85;
/** Grass springs back with this strength, per second squared, and settles this quickly, per second. */
const SPRING = 87;
const SETTLE = 5;
/** Seconds a faint trail takes to fade by about two thirds. */
const LINGER = 5;
/** The longest step worked out at once, in seconds. */
const STEP = 1 / 50;

/** Someone or something that walks. */
export interface Treader {
  readonly x: number;
  readonly z: number;
  /** How big they are: 1 for a person, less for a dog. */
  readonly size: number;
}

/** Keeps the map of trodden grass. */
export class Trail {
  readonly texture: DataTexture;
  /** The middle of the map: grass more than half its span away is untouched. */
  readonly middle = new Vector2();
  /** For every spot: the push to the east and south, how fast each changes, and how flat it is. */
  readonly #push = new Float32Array(SPOTS * SPOTS * 2);
  readonly #speed = new Float32Array(SPOTS * SPOTS * 2);
  readonly #flat = new Float32Array(SPOTS * SPOTS);
  /** Spots under a foot now, which do not spring back. */
  readonly #held = new Uint8Array(SPOTS * SPOTS);
  readonly #pixels = new Uint8Array(SPOTS * SPOTS * 4);
  /** Whether anything is still moving. */
  #stirred = false;

  constructor() {
    for (let i = 0; i < SPOTS * SPOTS; i++) this.#pixels.set([128, 128, 0, 255], i * 4);
    const texture = new DataTexture(this.#pixels, SPOTS, SPOTS, RGBAFormat, UnsignedByteType);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.magFilter = texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    this.texture = texture;
  }

  /** How far the grass at a spot is pushed, for tests: 0 for not at all, 1 for flat. */
  pushedAt(x: number, z: number): number {
    const k = spotOf(Math.floor(x / SPOT), Math.floor(z / SPOT));
    return Math.hypot(this.#push[k * 2] as number, this.#push[k * 2 + 1] as number);
  }

  /** Moves on by some seconds, with everyone who walks near the hero. */
  update(seconds: number, x: number, z: number, treaders: Iterable<Treader>): void {
    this.middle.set(x, z);
    this.#held.fill(0);
    for (const treader of treaders) {
      // Leave out those so near the edge of the map that they would tread on the other side.
      const reach = TRAIL_SPAN / 2 - TREAD - SPOT;
      if (Math.abs(treader.x - x) < reach && Math.abs(treader.z - z) < reach) this.#tread(treader);
    }
    if (!this.#stirred) return;
    this.#spring(Math.min(seconds, 0.1));
    this.texture.needsUpdate = true;
  }

  /** Frees the texture. */
  dispose(): void {
    this.texture.dispose();
  }

  #tread({ x, z, size }: Treader): void {
    const reach = TREAD * size;
    const span = Math.ceil(reach / SPOT);
    const [a, b] = [Math.floor(x / SPOT), Math.floor(z / SPOT)];
    for (let j = b - span; j <= b + span; j++) {
      for (let i = a - span; i <= a + span; i++) {
        const dx = (i + 0.5) * SPOT - x;
        const dz = (j + 0.5) * SPOT - z;
        const away = Math.hypot(dx, dz);
        if (away >= reach) continue;
        const near = 1 - away / reach;
        const press = near * near * (3 - 2 * near) * Math.min(1, 0.4 + size * 0.6);
        const k = spotOf(i, j);
        if (press < Math.hypot(this.#push[k * 2] as number, this.#push[k * 2 + 1] as number))
          continue;
        const share = press / Math.max(0.05, away);
        this.#push[k * 2] = dx * share;
        this.#push[k * 2 + 1] = dz * share;
        this.#speed[k * 2] = this.#speed[k * 2 + 1] = 0;
        this.#flat[k] = Math.max(this.#flat[k] as number, press);
        this.#held[k] = 1;
        this.#stirred = true;
      }
    }
  }

  #spring(seconds: number): void {
    const steps = Math.max(1, Math.ceil(seconds / STEP));
    const dt = seconds / steps;
    const keep = Math.exp(-SETTLE * dt);
    const fade = Math.exp(-seconds / LINGER);
    let most = 0;
    for (let k = 0; k < SPOTS * SPOTS; k++) {
      let flat = this.#flat[k] as number;
      if (flat === 0) continue;
      const [u, v] = [k * 2, k * 2 + 1];
      let px = this.#push[u] as number;
      let pz = this.#push[v] as number;
      if (this.#held[k] === 0) {
        let vx = this.#speed[u] as number;
        let vz = this.#speed[v] as number;
        for (let i = 0; i < steps; i++) {
          vx = (vx - px * SPRING * dt) * keep;
          vz = (vz - pz * SPRING * dt) * keep;
          px += vx * dt;
          pz += vz * dt;
        }
        flat *= fade;
        if (flat < 0.02) flat = px = pz = vx = vz = 0;
        this.#push[u] = px;
        this.#push[v] = pz;
        this.#speed[u] = vx;
        this.#speed[v] = vz;
        this.#flat[k] = flat;
      }
      most = Math.max(most, flat);
      this.#pixels[k * 4] = 128 + Math.max(-1, Math.min(1, px)) * 127;
      this.#pixels[k * 4 + 1] = 128 + Math.max(-1, Math.min(1, pz)) * 127;
      this.#pixels[k * 4 + 2] = flat * 255;
    }
    this.#stirred = most > 0;
  }
}

/** The place in the map of a spot of the world, counted from the world's corner. */
function spotOf(i: number, j: number): number {
  const wrap = (n: number): number => ((n % SPOTS) + SPOTS) % SPOTS;
  return wrap(j) * SPOTS + wrap(i);
}
