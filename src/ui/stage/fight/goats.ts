/**
 * Goats let out of their pen, running for it. They are seen for two or three
 * seconds and from a few metres away, so they are plain shapes with legs that
 * swing, all of one herd in a handful of meshes.
 *
 * Depends on: three.js (with its geometry merging), core/fight (types), random.ts, staging.ts (ways).
 */
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Spot } from '../../../core/fight';
import { hash } from '../random';
import { along } from './staging';

/** Metres between one goat and the next on the same way, and how many follow each other. */
const BEHIND = 1.5;
const IN_FILE = 2;
/** Strides a second, how far legs swing in radians, and how high they bound in metres. */
const STRIDES = 3.1;
const SWING = 0.75;
const BOUND = 0.12;
const COATS = ['#d8cdb8', '#8a6a4c', '#4a3f38', '#b79a72'] as const;
const HORN = '#5c5246';

/** The parts of a goat: size, and place of the middle, in metres, looking along +z. */
const BODY = [
  // Trunk, chest, rump, neck, head, muzzle, beard, tail.
  [0.27, 0.3, 0.62, 0, 0.62, -0.02],
  [0.24, 0.32, 0.2, 0, 0.64, 0.28],
  [0.25, 0.24, 0.16, 0, 0.66, -0.34],
  [0.15, 0.34, 0.17, 0, 0.86, 0.38],
  [0.15, 0.17, 0.22, 0, 1.03, 0.47],
  [0.1, 0.11, 0.13, 0, 0.98, 0.62],
  [0.04, 0.14, 0.04, 0, 0.86, 0.62],
  [0.07, 0.13, 0.05, 0, 0.8, -0.44],
] as const;
const HORNS = [
  [0.035, 0.17, 0.04, 0.045, 1.18, 0.43],
  [0.035, 0.05, 0.14, 0.05, 1.26, 0.35],
] as const;
const EARS = [0.13, 0.04, 0.07, 0.13, 1.04, 0.42] as const;
const LEG = [0.075, 0.5, 0.085] as const;
const HIPS = [
  [0.09, 0.27],
  [-0.09, 0.27],
  [0.09, -0.3],
  [-0.09, -0.3],
] as const;
/** How high the hips are, in metres. */
const HIP = 0.52;

/** Goats in a pen: how many, how far from its middle, and how they nod, in radians. */
const PENNED = { many: 4, apart: 0.75, nod: 0.05 } as const;

/** One goat. */
interface Goat {
  readonly group: Group;
  readonly legs: readonly Group[];
  readonly way: readonly Spot[];
  /** How far behind the first it runs, in metres. */
  readonly behind: number;
  readonly phase: number;
}

/** A herd on the run, until `update` says that all are gone. */
export class Herd {
  readonly group = new Group();
  readonly #goats: Goat[] = [];
  readonly #floor: (x: number, z: number) => number;
  readonly #pace: number;
  readonly #made: (BufferGeometry | MeshStandardMaterial)[] = [];
  #age = 0;
  #isPenned = false;

  constructor(
    ways: readonly (readonly Spot[])[],
    pace: number,
    floor: (x: number, z: number) => number,
  ) {
    this.#pace = pace;
    this.#floor = floor;
    ways.forEach((way, i) => {
      for (let j = 0; j < IN_FILE; j++) this.#raise(way, i * IN_FILE + j, j * BEHIND);
    });
    this.update(0);
  }

  /** Moves them on by some seconds. False once all have run out of sight. */
  update(seconds: number): boolean {
    this.#age += seconds;
    if (this.#isPenned) {
      this.#graze();
      return true;
    }
    let isAny = false;
    for (const { group, legs, way, behind, phase } of this.#goats) {
      const gone = this.#age * this.#pace - behind;
      const { spot, facing } = along(way, Math.max(0, gone));
      const end = way.at(-1);
      const isThere = !end || (Math.abs(end.x - spot.x) < 0.01 && Math.abs(end.z - spot.z) < 0.01);
      group.visible = gone >= 0 && !isThere;
      isAny ||= !isThere;
      const beat = (this.#age * STRIDES + phase) * Math.PI * 2;
      const lift = Math.max(0, Math.sin(beat)) * BOUND;
      group.position.set(spot.x, this.#floor(spot.x, spot.z) + lift, spot.z);
      group.rotation.set(Math.cos(beat) * 0.12, facing, 0);
      // Front and hind legs gather and stretch in turn, as in a gallop.
      legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(beat + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.5) * SWING;
      });
    }
    return isAny;
  }

  /** Shifts from foot to foot, and looks about. */
  #graze(): void {
    this.#goats.forEach(({ group, way, phase }, i) => {
      const { x, z } = way[0] ?? { x: 0, z: 0 };
      const beat = this.#age * 0.9 + phase * 9;
      group.position.set(x, this.#floor(x, z), z);
      group.rotation.set(Math.sin(beat) * PENNED.nod, i * 1.9 + Math.sin(beat * 0.37) * 0.3, 0);
    });
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const made of this.#made) made.dispose();
  }

  /** Goats that stand in a pen, and wait. */
  static penned(middle: Spot, floor: (x: number, z: number) => number): Herd {
    const herd = new Herd([], 0, floor);
    herd.#isPenned = true;
    for (let i = 0; i < PENNED.many; i++) {
      const [x, z] = [i % 2 ? 1 : -1, i < 2 ? 1 : -1];
      const at = {
        x: middle.x + (x + hash(i, 61) - 0.5) * PENNED.apart,
        z: middle.z + (z + hash(i, 62) - 0.5) * PENNED.apart,
      };
      herd.#raise([at], i, 0, false);
    }
    herd.update(0);
    return herd;
  }

  #raise(way: readonly Spot[], number: number, behind: number, legsSwing = true): void {
    const group = new Group();
    const material = this.#keep(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    const coat = new Color(COATS[number % COATS.length] ?? COATS[0]);
    const horn = new Color(HORN);
    const put = (into: Group, boxes: BufferGeometry[]): void => {
      const mesh = new Mesh(this.#keep(mergeGeometries(boxes)), material);
      for (const one of boxes) one.dispose();
      mesh.castShadow = true;
      into.add(mesh);
    };
    const leg = (x = 0, y = 0, z = 0): BufferGeometry => box([...LEG, x, y - LEG[1] / 2, z], coat);
    const parts = BODY.map((part) => box(part, coat));
    for (const side of [1, -1]) {
      for (const [w, h, d, x, y, z] of HORNS) parts.push(box([w, h, d, x * side, y, z], horn));
      const [w, h, d, x, y, z] = EARS;
      parts.push(box([w, h, d, x * side, y, z], coat));
    }
    // One mesh for a goat that stands: each more is drawn twice, once for its shadow.
    if (!legsSwing) parts.push(...HIPS.map(([x, z]) => leg(x, HIP, z)));
    put(group, parts);
    const legs = (legsSwing ? HIPS : []).map(([x, z]) => {
      const hip = new Group();
      hip.position.set(x, HIP, z);
      put(hip, [leg()]);
      group.add(hip);
      return hip;
    });
    group.scale.setScalar(0.8 + hash(number, 51) * 0.25);
    this.group.add(group);
    this.#goats.push({ group, legs, way, behind, phase: hash(number, 52) });
  }

  #keep<T extends BufferGeometry | MeshStandardMaterial>(made: T): T {
    this.#made.push(made);
    return made;
  }
}

/** A box of one colour: its size, and where its middle is. */
function box(part: readonly number[], colour: Color): BufferGeometry {
  const [w = 0, h = 0, d = 0, x = 0, y = 0, z = 0] = part;
  const made = new BoxGeometry(w, h, d).translate(x, y, z);
  const { count } = made.getAttribute('position');
  const colours = Float32Array.from({ length: count * 3 }, (_, i) =>
    i % 3 === 0 ? colour.r : i % 3 === 1 ? colour.g : colour.b,
  );
  return made.setAttribute('color', new BufferAttribute(colours, 3));
}
