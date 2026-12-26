/**
 * Finds where arms and held things pass through the body, for tests and for
 * measuring a change. The trunk, with everything worn on it, is turned into a
 * map of how far it reaches at each height and in each direction. Every point
 * of the arms is then held against that map.
 *
 * Used only by tests. Depends on: three.js, figure.ts.
 */
import { Line3, Matrix4, Quaternion, SkinnedMesh, Vector3 } from 'three';
import type { Figure } from './figure';
import { JOINT } from './skeleton';

/** Fineness of the map: metres of height, and directions around. */
const STEP = 0.015;
const DIRECTIONS = 60;
/** The first part of the arm lies against the body on purpose, in metres from the shoulder. */
const ARMPIT = 0.13;
/** Less than this is a touch, not a cut, in metres. */
const TOUCH = 0.004;

const TRUNK = /^(hips|spine|chest)$/;
const ARM = /^(upperArm|foreArm|hand|fingers|tips|thumb|thumbTip|grip)[LR]$/;

/** How far arms and held things are in the trunk. */
export interface Clipping {
  /** The share of all points of the arms that are inside, 0 to 1. */
  readonly share: number;
  /** How deep the deepest one is, in metres, and which bone moves it. */
  readonly deepest: number;
  readonly by: string;
  /** The same for forearms, hands, and what they hold only: what the eye notices. */
  readonly hands: number;
}

/** Measures a figure as it stands at this moment. */
export function clippingOf(figure: Figure): Clipping {
  figure.group.updateMatrixWorld(true);
  const mesh = figure.group.children.find((c): c is SkinnedMesh => c instanceof SkinnedMesh);
  if (!mesh) throw new Error('The figure has no mesh.');
  const { bones } = mesh.skeleton;
  mesh.skeleton.update();
  const chest = bones.find(({ name }) => name === 'chest');
  if (!chest) throw new Error('The figure has no chest.');
  const toChest = new Matrix4().copy(chest.matrixWorld).invert().multiply(mesh.matrixWorld);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const index = mesh.geometry.index;
  if (!position || !skinIndex || !skinWeight || !index) throw new Error('The mesh is not whole.');

  const owner = (i: number): string => {
    let [best, name] = [-1, ''];
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(i, k);
      if (weight > best) [best, name] = [weight, bones[skinIndex.getComponent(i, k)]?.name ?? ''];
    }
    return name;
  };
  const place = (i: number): Vector3 =>
    mesh.getVertexPosition(i, new Vector3()).applyMatrix4(toChest);
  const cell = ({ x, y, z }: Vector3): string => {
    const turn = Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 1) * DIRECTIONS) % DIRECTIONS;
    return `${Math.floor(y / STEP)},${turn}`;
  };

  const owners = Array.from({ length: position.count }, (_, i) => owner(i));
  const reach = new Map<string, number>();
  const at = new Vector3();
  for (let f = 0; f < index.count; f += 3) {
    const corners = [index.getX(f), index.getX(f + 1), index.getX(f + 2)];
    if (!corners.every((i) => TRUNK.test(owners[i] ?? ''))) continue;
    const [a, b, c] = corners.map(place) as [Vector3, Vector3, Vector3];
    const cuts = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c)) / 0.008));
    for (let i = 0; i <= cuts; i++) {
      for (let j = 0; j <= cuts - i; j++) {
        at.copy(a)
          .multiplyScalar(1 - (i + j) / cuts)
          .addScaledVector(b, i / cuts)
          .addScaledVector(c, j / cuts);
        const key = cell(at);
        reach.set(key, Math.max(reach.get(key) ?? 0, Math.hypot(at.x, at.z)));
      }
    }
  }

  let [points, inside, deepest, by, hands] = [0, 0, 0, '', 0];
  const used = new Set(index.array as Iterable<number>);
  const rest = new Vector3();
  for (const i of used) {
    const name = owners[i] ?? '';
    if (!ARM.test(name)) continue;
    if (name.startsWith('upperArm')) {
      const shoulder = bones.find((bone) => bone.name === name)?.position.x ?? 0;
      rest.fromBufferAttribute(position, i);
      if (rest.distanceTo(at.set(shoulder, JOINT.shoulder, 0)) < ARMPIT) continue;
    }
    points++;
    const p = place(i);
    const deep = (reach.get(cell(p)) ?? 0) - Math.hypot(p.x, p.z);
    if (deep <= TOUCH) continue;
    inside++;
    if (deep > deepest) [deepest, by] = [deep, name];
    if (!name.startsWith('upperArm')) hands = Math.max(hands, deep);
  }
  return { share: points > 0 ? inside / points : 0, deepest, by, hands };
}

/** How a weapon in the right hand is held, and what else it cuts through. */
export interface Holding {
  /** How far the middle of the left palm is from the middle of the handle, in metres. */
  readonly apart: number;
  /** The angle between the handle and the way the fist closes, in degrees. */
  readonly tilt: number;
  /** How deep the weapon is in a leg, the head, or the other arm, in metres, and in which. */
  readonly cut: number;
  readonly into: string;
}

/** Parts a weapon must not pass through: from bone to bone, and how thick they are at least, in metres. */
const SOLID = [
  ['thighL', 'shinL', 0.055],
  ['shinL', 'footL', 0.042],
  ['thighR', 'shinR', 0.055],
  ['shinR', 'footR', 0.042],
  ['neck', 'head', 0.05],
  ['upperArmL', 'foreArmL', 0.035],
  ['foreArmL', 'handL', 0.03],
  ['upperArmR', 'foreArmR', 0.035],
  ['foreArmR', 'handR', 0.03],
] as const;
/** The middle of the head above its bone, and its size, in metres. */
const HEAD = { up: 0.1, size: 0.11 } as const;
/** Spacing of points along the edges of a weapon, in metres. */
const FINE = 0.03;

/** Measures how the right hand holds its weapon at this moment. */
export function holdingOf(figure: Figure): Holding {
  figure.group.updateMatrixWorld(true);
  const mesh = figure.group.children.find((c): c is SkinnedMesh => c instanceof SkinnedMesh);
  if (!mesh) throw new Error('The figure has no mesh.');
  const { bones } = mesh.skeleton;
  mesh.skeleton.update();
  const bone = (name: string): (typeof bones)[number] => {
    const found = bones.find((b) => b.name === name);
    if (!found) throw new Error(`There is no bone ${name}.`);
    return found;
  };
  const at = (name: string): Vector3 => bone(name).getWorldPosition(new Vector3());
  const way = (name: string, axis: Vector3): Vector3 =>
    axis.applyQuaternion(bone(name).getWorldQuaternion(new Quaternion()));

  const handle = way('gripR', new Vector3(0, 1, 0));
  const off = at('gripL').sub(at('gripR'));
  const apart = off.addScaledVector(handle, -off.dot(handle)).length();
  const tilt = (handle.angleTo(way('handR', new Vector3(0, 0, 1))) * 180) / Math.PI;

  const solids = SOLID.map(([a, b, thick]) => ({ line: new Line3(at(a), at(b)), thick, name: a }));
  const skull = at('head').add(way('head', new Vector3(0, HEAD.up, 0)));
  const index = mesh.geometry.index;
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!index || !skinIndex || !skinWeight) throw new Error('The mesh is not whole.');
  const held = bones.indexOf(bone('gripR'));
  const mine = (i: number): boolean =>
    [0, 1, 2, 3].some(
      (k) => skinIndex.getComponent(i, k) === held && skinWeight.getComponent(i, k) > 0.5,
    );
  let [cut, into] = [0, ''];
  const near = new Vector3();
  const point = new Vector3();
  const look = (deep: number, name: string): void => {
    if (deep > cut) [cut, into] = [deep, name];
  };
  for (let i = 0; i < index.count; i++) {
    const [a, b] = [index.getX(i), index.getX(i % 3 === 2 ? i - 2 : i + 1)];
    if (!mine(a) || !mine(b)) continue;
    const [from, to] = [a, b].map((v) =>
      mesh.getVertexPosition(v, new Vector3()).applyMatrix4(mesh.matrixWorld),
    ) as [Vector3, Vector3];
    const steps = Math.max(1, Math.ceil(from.distanceTo(to) / FINE));
    for (let k = 0; k <= steps; k++) {
      point.lerpVectors(from, to, k / steps);
      for (const { line, thick, name } of solids) {
        line.closestPointToPoint(point, true, near);
        look(thick - near.distanceTo(point), name);
      }
      look(HEAD.size - skull.distanceTo(point), 'head');
    }
  }
  return { apart, tilt, cut, into };
}
