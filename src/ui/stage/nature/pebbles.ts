/**
 * Loose stones on roads and bare ground, which roll away when walked into.
 * They are for the eye only: never saved, and nobody trips over them. Where
 * they lie comes from the place itself, so an untouched stone is always there.
 *
 * Depends on: three.js, core/land.ts, look.ts, random.ts.
 */
import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import type { Land } from '../../../core/land';
import { dress, type Look } from '../look';
import { hash } from '../random';

/** Stones lie at most one to a square of this many metres, out to this far from the hero. */
const SQUARE = 1.7;
const REACH = 20;
/** How far the hero walks before the ground ahead is looked over again, in metres. */
const STRIDE = 1.5;
/** The chance of a stone in a square: on a road's edge, and on mountains. */
const BY_ROAD = 0.4;
const ON_ROCK = 0.22;
/** Sizes, in metres from the middle to the edge. */
const SMALLEST = 0.045;
const LARGEST = 0.1;
/** How things move: gravity, the part of a fall that bounces back, and slowing down on the ground. */
const FALL = 9.8;
const BOUNCE = 0.25;
const FRICTION = 3.2;
/** Slower than this, in metres a second, a stone comes to rest. */
const REST = 0.05;
/** The share of a walker's speed a stone takes, and the most it can get, in metres a second. */
const KICK = 0.75;
const MOST = 2.5;
/** How near a foot has to come, in metres from a person's middle. */
const FOOT = 0.24;
const TINTS = ['#8d877a', '#a39a88', '#77746d', '#94826c'].map((tint) => new Color(tint));

/** Someone who may walk into a stone. */
export interface Kicker {
  readonly x: number;
  readonly z: number;
  /** How fast they move, in metres a second along each axis. */
  readonly vx: number;
  readonly vz: number;
  readonly size: number;
}

interface Stone {
  readonly size: number;
  readonly tint: number;
  readonly squash: number;
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly turn: Quaternion;
  awake: boolean;
}

const M = new Matrix4();
const S = new Vector3();
const AXIS = new Vector3();
const ROLL = new Quaternion();

/** The loose stones around the hero. */
export class Pebbles {
  readonly mesh: InstancedMesh;
  readonly #land: Land;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #free: (x: number, z: number) => boolean;
  readonly #most: number;
  /** What lies in each square that was looked at; null for nothing. */
  readonly #squares = new Map<string, Stone | null>();
  #x = Infinity;
  #z = Infinity;

  /** `free` says whether a spot is open ground, not a field or a house. `most` is how many are drawn. */
  constructor(
    land: Land,
    look: Look,
    heightAt: (x: number, z: number) => number,
    free: (x: number, z: number) => boolean,
    most: number,
  ) {
    this.#land = land;
    this.#heightAt = heightAt;
    this.#free = free;
    this.#most = most;
    const material = dress(new MeshStandardMaterial({ roughness: 1, flatShading: true }), look);
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), material, Math.max(1, most));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.boundingSphere = new Sphere();
  }

  /** How many stones lie around, for tests. */
  get count(): number {
    return this.mesh.count;
  }

  /** Moves the stones on by some seconds. */
  update(seconds: number, x: number, z: number, kickers: Iterable<Kicker>): void {
    if (this.#most === 0) return;
    let changed = false;
    if (Math.hypot(x - this.#x, z - this.#z) > STRIDE) {
      this.#look(x, z);
      changed = true;
    }
    const all = [...this.#squares.values()].filter((stone) => stone !== null);
    for (const kicker of kickers) {
      const pace = Math.hypot(kicker.vx, kicker.vz);
      if (pace > 0.3) for (const stone of all) kick(stone, kicker, pace);
    }
    for (const stone of all) {
      if (!stone.awake) continue;
      this.#roll(stone, Math.min(seconds, 0.05));
      changed = true;
    }
    if (changed) this.#place(all);
  }

  /** Frees everything. */
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }

  /** Finds the stones that came near, and forgets those left behind. */
  #look(x: number, z: number): void {
    this.#x = x;
    this.#z = z;
    const [a, b, span] = [
      Math.floor(x / SQUARE),
      Math.floor(z / SQUARE),
      Math.ceil(REACH / SQUARE),
    ];
    for (const key of this.#squares.keys()) {
      const [i, j] = key.split(':').map(Number) as [number, number];
      if (Math.max(Math.abs(i - a), Math.abs(j - b)) > span + 1) this.#squares.delete(key);
    }
    for (let j = b - span; j <= b + span; j++) {
      for (let i = a - span; i <= a + span; i++) {
        const key = `${i}:${j}`;
        if (!this.#squares.has(key)) this.#squares.set(key, this.#stoneIn(i, j));
      }
    }
  }

  #stoneIn(i: number, j: number): Stone | null {
    const roll = hash(i, j, 401);
    if (roll > BY_ROAD) return null;
    const x = (i + hash(i, j, 402)) * SQUARE;
    const z = (j + hash(i, j, 403)) * SQUARE;
    const ground = this.#land.groundAt(x, z);
    // Traffic pushes stones to the edges of a road.
    const chance =
      ground.road > -1.3 && ground.road < 0.7 ? BY_ROAD : ground.height > 45 ? ON_ROCK : 0;
    if (roll > chance || ground.height < 0.3 || !this.#free(x, z)) return null;
    const size = SMALLEST + (LARGEST - SMALLEST) * hash(i, j, 404) ** 2;
    return {
      size,
      tint: Math.floor(hash(i, j, 405) * TINTS.length),
      squash: 0.6 + hash(i, j, 406) * 0.3,
      at: new Vector3(x, this.#heightAt(x, z) + size * 0.4, z),
      speed: new Vector3(),
      turn: new Quaternion().setFromAxisAngle(AXIS.set(0, 1, 0), hash(i, j, 407) * 6.3),
      awake: false,
    };
  }

  #roll(stone: Stone, dt: number): void {
    const { at, speed, size } = stone;
    speed.y -= FALL * dt;
    at.addScaledVector(speed, dt);
    const floor = this.#heightAt(at.x, at.z) + size * 0.4;
    if (at.y <= floor) {
      at.y = floor;
      speed.y = speed.y < -0.6 ? -speed.y * BOUNCE : 0;
      const slow = Math.exp(-FRICTION * dt);
      speed.x *= slow;
      speed.z *= slow;
    }
    const pace = Math.hypot(speed.x, speed.z);
    if (pace > 1e-4) {
      AXIS.set(speed.z / pace, 0, -speed.x / pace);
      stone.turn.premultiply(ROLL.setFromAxisAngle(AXIS, (pace * dt) / size));
    }
    if (pace < REST && speed.y === 0) {
      stone.awake = false;
      speed.set(0, 0, 0);
    }
  }

  /** Puts the shapes where the stones are. */
  #place(all: readonly Stone[]): void {
    const count = Math.min(this.#most, all.length);
    for (let i = 0; i < count; i++) {
      const { at, turn, size, squash, tint } = all[i] as Stone;
      this.mesh.setMatrixAt(i, M.compose(at, turn, S.set(size, size * squash, size * 0.85)));
      this.mesh.setColorAt(i, TINTS[tint] as Color);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.boundingSphere?.set(
      S.set(this.#x, this.#heightAt(this.#x, this.#z), this.#z),
      REACH * 2,
    );
  }
}

/** Sends a stone off if a foot runs into it. */
function kick(stone: Stone, { x, z, vx, vz, size }: Kicker, pace: number): void {
  const dx = stone.at.x - x;
  const dz = stone.at.z - z;
  const away = Math.hypot(dx, dz);
  // Only what is ahead is hit, not what a foot has passed.
  if (away > FOOT * size + stone.size || dx * vx + dz * vz <= 0) return;
  const force = Math.min(MOST, pace * KICK) * Math.min(1, (LARGEST * 0.8) / stone.size);
  // Mostly the way they walk, and partly away from the foot.
  const out = 0.6 / Math.max(0.05, away);
  const wx = vx / pace + dx * out;
  const wz = vz / pace + dz * out;
  const long = Math.max(1e-6, Math.hypot(wx, wz));
  stone.speed.set((wx / long) * force, 0.35 * force, (wz / long) * force);
  stone.awake = true;
}
