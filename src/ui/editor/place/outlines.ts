/**
 * Lines drawn over the picture in the World room: around what is picked and
 * what the pointer is on, around cleared ground, and the handle for turning.
 * They are never hidden by anything and stay equally thick at any distance.
 *
 * Depends on: three.js and its thick lines, core/townPlan.ts (corners).
 */
import {
  Mesh,
  MeshBasicMaterial,
  Scene,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { corners, type Box, type Spot } from '../../../core/townPlan';

/** What to draw around something. */
export interface Outline {
  readonly box: Box;
  /** How high it is, in metres. 0 for what lies flat. */
  readonly height: number;
  readonly isRound: boolean;
}

/** Colours and thickness, in pixels. */
const PICKED = '#ffc24a';
const WARNS = '#ff6b4a';
const HOVERED = '#ffffff';
const CLEARED = '#9fe07a';
/** Metres between the points of a line, so that it follows the ground, and its height above it. */
const STEP = 1.5;
const LIFT = 0.1;
/** Sides of a circle. */
const ROUND = 48;
/** How far the handle stands from its thing, and how large it is, for each metre of distance. */
const HANDLE_OUT = 0.05;
const HANDLE_SIZE = 0.009;

type Surface = (x: number, z: number) => number;

/** One set of lines, drawn anew whenever it is set. */
class Lines {
  readonly mesh: LineSegments2;
  readonly material: LineMaterial;

  constructor(colour: string, width: number, opacity = 1) {
    this.material = new LineMaterial({
      color: colour,
      linewidth: width,
      transparent: true,
      opacity,
      depthTest: false,
      toneMapped: false,
    });
    this.mesh = new LineSegments2(new LineSegmentsGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Shows lines, given as the two ends of each. */
  set(points: readonly number[]): void {
    this.mesh.visible = points.length > 0;
    if (points.length === 0) return;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new LineSegmentsGeometry().setPositions([...points]);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/** The edge of something on the ground, as the two ends of each piece. */
function edgeOf({ box, isRound }: Outline, surface: Surface): number[] {
  const turns = Array.from({ length: ROUND }, (_, i): Spot => {
    const angle = (i / ROUND) * Math.PI * 2;
    const radius = box.width / 2;
    return { x: box.x + Math.cos(angle) * radius, z: box.z + Math.sin(angle) * radius };
  });
  const points = isRound ? turns : corners(box, 0.15);
  return points.flatMap((a, i) => {
    // Safe: the index wraps around the list.
    const b = points[(i + 1) % points.length] as Spot;
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
    const at = (n: number): number[] => {
      const x = a.x + ((b.x - a.x) * n) / pieces;
      const z = a.z + ((b.z - a.z) * n) / pieces;
      return [x, surface(x, z) + LIFT, z];
    };
    return Array.from({ length: pieces }, (_, n) => [...at(n), ...at(n + 1)]).flat();
  });
}

/** The upright edges of something, and those around its top. */
function cageOf({ box, height }: Outline, surface: Surface): number[] {
  if (height <= 0) return [];
  const top = surface(box.x, box.z) + height;
  const points = corners(box, 0.15);
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length] as Spot;
    return [a.x, surface(a.x, a.z), a.z, a.x, top, a.z, a.x, top, a.z, b.x, top, b.z];
  });
}

/** Everything that is drawn over the picture. */
export class Outlines {
  readonly #scene = new Scene();
  readonly #surface: Surface;
  readonly #picked = new Lines(PICKED, 4);
  readonly #cage = new Lines(PICKED, 1.5, 0.55);
  readonly #hovered = new Lines(HOVERED, 2.5, 0.75);
  readonly #cleared = new Lines(CLEARED, 1.5, 0.6);
  readonly #arm = new Lines(PICKED, 2.5);
  readonly #handle = new Mesh(
    new SphereGeometry(1, 20, 14),
    new MeshBasicMaterial({ color: PICKED, depthTest: false, toneMapped: false }),
  );
  #turning: Box | undefined;

  constructor(surface: Surface) {
    this.#surface = surface;
    this.#handle.visible = false;
    // The handle lies over its arm.
    this.#handle.renderOrder = 1;
    for (const { mesh } of this.#lines) this.#scene.add(mesh);
    this.#scene.add(this.#handle);
  }

  get #lines(): Lines[] {
    return [this.#cleared, this.#hovered, this.#cage, this.#picked, this.#arm];
  }

  /** Draws around what is picked. `warns` if something is wrong with its place. */
  pick(outline: Outline | undefined, canTurn: boolean, warns: boolean): void {
    this.#picked.set(outline ? edgeOf(outline, this.#surface) : []);
    this.#cage.set(outline && !outline.isRound ? cageOf(outline, this.#surface) : []);
    for (const { material } of [this.#picked, this.#cage])
      material.color.set(warns ? WARNS : PICKED);
    this.#turning = canTurn ? outline?.box : undefined;
  }

  /** Draws around what the pointer is on. */
  hover(outline: Outline | undefined): void {
    this.#hovered.set(outline ? edgeOf(outline, this.#surface) : []);
  }

  /** Draws around all cleared ground. */
  clear(outlines: readonly Outline[]): void {
    this.#cleared.set(outlines.flatMap((o) => edgeOf(o, this.#surface)));
  }

  /** Where the handle for turning is, if there is one. */
  get handle(): Vector3 | undefined {
    return this.#turning && this.#handle.position;
  }

  /** Draws everything over a finished picture. */
  render(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
    const box = this.#turning;
    this.#handle.visible = box !== undefined;
    if (box) {
      const away = camera.position.distanceTo(this.#handle.position.set(box.x, 0, box.z));
      const out = box.depth / 2 + 0.6 + away * HANDLE_OUT;
      const x = box.x + box.faceX * out;
      const z = box.z + box.faceZ * out;
      this.#handle.position.set(x, this.#surface(x, z) + LIFT, z);
      this.#handle.scale.setScalar(away * HANDLE_SIZE);
      const [fromX, fromZ] = [
        box.x + (box.faceX * box.depth) / 2,
        box.z + (box.faceZ * box.depth) / 2,
      ];
      this.#arm.set([
        ...[fromX, this.#surface(fromX, fromZ) + LIFT, fromZ],
        ...this.#handle.position.toArray(),
      ]);
    } else this.#arm.set([]);
    renderer.autoClear = false;
    renderer.render(this.#scene, camera);
    renderer.autoClear = true;
  }

  dispose(): void {
    for (const lines of this.#lines) lines.dispose();
    this.#handle.geometry.dispose();
    this.#handle.material.dispose();
  }
}
