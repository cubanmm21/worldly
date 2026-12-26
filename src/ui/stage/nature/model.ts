/**
 * The model builder: puts trees, rocks, and logs together from a few kinds of
 * parts. Every part wears a sprite from one atlas, so whole models can be
 * drawn with one material.
 *
 * Besides the usual, each corner carries `aKind`: how much it is a leaf
 * (0 for wood, 0.1 for stone; for leaves, 0.5 to 1, a different number for each
 * card so they flutter separately) and how readily moss grows there.
 *
 * Depends on: three.js, atlas.ts.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { Sprite } from './atlas';

/** Metres of trunk that one bark painting covers. */
const BARK_SPAN = 2.4;

/** A finished model: its shape and its measurements, in metres. */
export interface Model {
  readonly geometry: BufferGeometry;
  readonly height: number;
  /** The furthest any part reaches from the upright line through its foot. */
  readonly reach: number;
}

/** A flat card of leaves. */
export interface Card {
  readonly centre: Vector3;
  /** Half the card's extent along its width and its height. */
  readonly right: Vector3;
  readonly up: Vector3;
  readonly sprite: Sprite;
  /** Light falls on the card as on a ball around this spot. */
  readonly bulge: Vector3;
  /** Brightness at the foot and the head of the card. */
  readonly low: number;
  readonly high: number;
}

const A = new Vector3();
const B = new Vector3();
const C = new Vector3();

/** Collects parts and turns them into a model. */
export class ModelBuilder {
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #uvs: number[] = [];
  readonly #colours: number[] = [];
  readonly #kinds: number[] = [];
  readonly #index: number[] = [];
  #cards = 0;

  /** Adds one corner and returns its number. */
  corner(
    at: Vector3,
    normal: Vector3,
    u: number,
    v: number,
    light: number,
    leaf: number,
    moss: number,
  ): number {
    this.#positions.push(at.x, at.y, at.z);
    this.#normals.push(normal.x, normal.y, normal.z);
    this.#uvs.push(u, v);
    this.#colours.push(light, light, light);
    this.#kinds.push(leaf, moss);
    return this.#positions.length / 3 - 1;
  }

  /** Adds a triangle between three corners. */
  face(a: number, b: number, c: number): void {
    this.#index.push(a, b, c);
  }

  /** A trunk, branch, or log along a line of points, as thick as `radii` says. */
  tube(
    points: readonly Vector3[],
    radii: readonly number[],
    sides: number,
    sprite: Sprite,
    { moss = 0, light = 1 }: { moss?: number; light?: number } = {},
  ): void {
    let along = 0;
    let previous: number[] = [];
    const side = new Vector3(1, 0, 0);
    const forward = new Vector3();
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)] ?? point;
      const after = points[Math.min(points.length - 1, i + 1)] ?? point;
      const way = A.subVectors(after, before).normalize();
      // Carrying `side` along keeps the tube from twisting.
      side.addScaledVector(way, -side.dot(way));
      if (side.lengthSq() < 0.01) side.set(0, 0, 1).addScaledVector(way, -way.z);
      side.normalize();
      forward.crossVectors(side, way).normalize();
      const radius = radii[i] ?? 0.05;
      const around = Math.min(1, (Math.PI * 2 * Math.max(...radii)) / BARK_SPAN);
      const ring = (v: number): number[] =>
        Array.from({ length: sides + 1 }, (_, k) => {
          const angle = (k / sides) * Math.PI * 2;
          const normal = B.copy(side)
            .multiplyScalar(Math.cos(angle))
            .addScaledVector(forward, Math.sin(angle));
          const at = C.copy(point).addScaledVector(normal, radius);
          return this.corner(
            at,
            normal,
            sprite.u + sprite.width * (0.01 + 0.98 * around * (k / sides)),
            sprite.v + sprite.height * (0.01 + 0.98 * v),
            light,
            0,
            moss,
          );
        });
      if (i > 0) {
        const length = Math.min(1, before.distanceTo(point) / BARK_SPAN);
        // A painting cannot repeat on the sheet, so it starts again when used up.
        if (along + length > 1.001) {
          along = 0;
          previous = previous.map((n) => this.#again(n, sprite.v + sprite.height * 0.01));
        }
        along += length;
        const ringNow = ring(Math.min(1, along));
        for (let k = 0; k < sides; k++) {
          const a = previous[k] ?? 0;
          const b = previous[k + 1] ?? 0;
          const c = ringNow[k] ?? 0;
          const d = ringNow[k + 1] ?? 0;
          this.face(a, c, b);
          this.face(b, c, d);
        }
        previous = ringNow;
      } else {
        previous = ring(0);
      }
    });
  }

  /** Adds a card of leaves. */
  card({ centre, right, up, sprite, bulge, low, high }: Card): void {
    const leaf = 0.5 + ((this.#cards++ * 0.618) % 1) * 0.5;
    const at = new Vector3();
    const normal = new Vector3();
    const put = (x: number, y: number): number => {
      at.copy(centre).addScaledVector(right, x).addScaledVector(up, y);
      normal.subVectors(at, bulge).normalize();
      return this.corner(
        at,
        normal,
        sprite.u + sprite.width * (0.5 + x * 0.5),
        sprite.v + sprite.height * (0.5 + y * 0.5),
        y > 0 ? high : low,
        leaf,
        0,
      );
    };
    const a = put(-1, -1);
    const b = put(1, -1);
    const c = put(1, 1);
    const d = put(-1, 1);
    this.face(a, b, c);
    this.face(a, c, d);
  }

  /** The finished model. */
  build(): Model {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.#positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.#normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.#uvs, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(this.#colours, 3));
    geometry.setAttribute('aKind', new Float32BufferAttribute(this.#kinds, 2));
    geometry.setIndex(this.#index);
    let height = 0;
    let reach = 0;
    for (let i = 0; i < this.#positions.length; i += 3) {
      const x = this.#positions[i] as number;
      const z = this.#positions[i + 2] as number;
      height = Math.max(height, this.#positions[i + 1] as number);
      reach = Math.max(reach, Math.sqrt(x * x + z * z));
    }
    return { geometry, height, reach };
  }

  /** Copies a corner, with another height on its painting. */
  #again(n: number, v: number): number {
    const p = this.#positions;
    const m = this.#normals;
    return this.corner(
      new Vector3(p[n * 3], p[n * 3 + 1], p[n * 3 + 2]),
      new Vector3(m[n * 3], m[n * 3 + 1], m[n * 3 + 2]),
      this.#uvs[n * 2] as number,
      v,
      this.#colours[n * 3] as number,
      0,
      this.#kinds[n * 2 + 1] as number,
    );
  }
}
