/**
 * Puffs: a few small lumps thrown up where an ability lands, so that dirt,
 * bright powder, and frost can be told apart without words. They fly, fall, and
 * are gone within a second or two. Everything is one instanced mesh per puff.
 *
 * To add a kind: an entry in `PUFFS`, and in `SHOWN` of core/fight/abilities.ts.
 *
 * Depends on: three.js, random.ts, core/fight (types).
 */
import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Shown, Spot } from '../../../core/fight';
import { hash } from '../random';

/** How one kind of puff looks. Speeds in metres a second. */
interface Look {
  readonly colours: readonly string[];
  /** Whether it gives its own light. */
  readonly bright: boolean;
  readonly many: number;
  /** The edge of a lump, in metres. */
  readonly size: number;
  readonly up: number;
  /** How high above the ground it bursts, in metres. */
  readonly from: number;
  readonly lasts: number;
  /** Whether lumps lie still where they come out of the ground, instead of flying apart. */
  readonly lies: boolean;
}

const PUFFS: Readonly<Record<Shown, Look>> = {
  dirt: {
    colours: ['#3A2A1E', '#6b5238', '#77705E'],
    bright: false,
    many: 40,
    size: 0.055,
    up: 3.2,
    from: 0.15,
    lasts: 0.9,
    lies: false,
  },
  flash: {
    colours: ['#fff6d8', '#ffe9a8', '#E8D5A8'],
    bright: true,
    many: 60,
    size: 0.05,
    up: 2.6,
    from: 1.1,
    lasts: 0.9,
    lies: false,
  },
  frost: {
    colours: ['#dfeaf0', '#b9ccd6', '#8FA6B2'],
    bright: false,
    many: 90,
    size: 0.16,
    up: 0,
    from: 0,
    lasts: 2.4,
    lies: true,
  },
};
/** How fast lumps fall, and the share of the time in which they shrink away at the end. */
const GRAVITY = 7;
const SHRINKS = 0.35;
/** How much of its time frost takes to come out of the ground. */
const GROWS = 0.12;

const PLACE = new Vector3();
const TURN = new Quaternion();
const SIZE = new Vector3();
const UP = new Vector3(0, 1, 0);
const MATRIX = new Matrix4();

/** One puff, in the air until `update` says that it is over. */
export class Puff {
  readonly group = new Group();
  readonly #look: Look;
  readonly #mesh: InstancedMesh<BoxGeometry, MeshBasicMaterial | MeshStandardMaterial>;
  /** Where each lump is at the start, and how it flies. */
  readonly #lumps: { readonly at: Vector3; readonly speed: Vector3; readonly turn: number }[] = [];
  #age = 0;

  /** `at` is on the ground, `radius` how far around it reaches in metres, `floor` the height of the ground. */
  constructor(kind: Shown, at: Spot, radius: number, floor: (x: number, z: number) => number) {
    const look = PUFFS[kind];
    this.#look = look;
    const material = look.bright
      ? new MeshBasicMaterial()
      : new MeshStandardMaterial({ roughness: 1 });
    this.#mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), material, look.many);
    this.#mesh.frustumCulled = false;
    const colour = new Color();
    for (let i = 0; i < look.many; i++) {
      const way = hash(i, 11) * Math.PI * 2;
      const far = Math.sqrt(hash(i, 12)) * radius;
      const x = Math.cos(way) * far;
      const z = Math.sin(way) * far;
      const start = look.lies
        ? new Vector3(at.x + x, floor(at.x + x, at.z + z), at.z + z)
        : new Vector3(at.x, floor(at.x, at.z) + look.from, at.z);
      const speed = look.lies
        ? new Vector3()
        : new Vector3(x / look.lasts, look.up * (0.5 + hash(i, 13)), z / look.lasts);
      this.#lumps.push({ at: start, speed, turn: hash(i, 14) * Math.PI });
      this.#mesh.setColorAt(i, colour.set(look.colours[i % look.colours.length] ?? '#ffffff'));
    }
    this.group.add(this.#mesh);
    this.#place();
  }

  /** Moves it on by some seconds. False once it is over. */
  update(seconds: number): boolean {
    this.#age += seconds;
    this.#place();
    return this.#age < this.#look.lasts;
  }

  /** Frees what it uses, and takes it out of the scene. */
  dispose(): void {
    this.group.removeFromParent();
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
    this.#mesh.dispose();
  }

  #place(): void {
    const { lasts, size, lies } = this.#look;
    const age = this.#age;
    const end = Math.max(0, Math.min(1, (lasts - age) / (lasts * SHRINKS)));
    const begin = lies ? Math.min(1, age / (lasts * GROWS)) : 1;
    this.#lumps.forEach(({ at, speed, turn }, i) => {
      const edge = size * (0.5 + hash(i, 15)) * end * begin;
      PLACE.copy(speed).multiplyScalar(age).add(at);
      if (!lies) PLACE.y -= (GRAVITY * age * age) / 2;
      TURN.setFromAxisAngle(UP, turn + (lies ? 0 : age * 5));
      // Frost is flat plates; the rest is lumps.
      SIZE.set(edge, lies ? edge * 0.35 : edge, lies ? edge * 1.8 : edge);
      this.#mesh.setMatrixAt(i, MATRIX.compose(PLACE, TURN, SIZE));
    });
    this.#mesh.instanceMatrix.needsUpdate = true;
  }
}
