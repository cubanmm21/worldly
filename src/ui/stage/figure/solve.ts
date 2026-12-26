/**
 * Bends the bones to fit a stance. Arms and legs are worked out backwards
 * from where the hand or foot should be ("inverse kinematics"), so feet stay
 * on the ground and hands stay on their weapons.
 *
 * Depends on: three.js, skeleton.ts, stance.ts, head.ts (sunken face parts).
 */
import { Euler, Matrix4, Quaternion, Vector3, type Bone } from 'three';
import type { Hold } from './piece';
import { FACE_SUNK } from './head';
import {
  boneIndex,
  FOREARM,
  JOINT,
  SIDES,
  sign,
  UPPER_ARM,
  type BoneName,
  type Rig,
  type Side,
} from './skeleton';
import type { Stance } from './stance';

const THIGH = JOINT.hip - JOINT.knee;
const SHIN = JOINT.knee - JOINT.ankle;
/** How far back a bow's string rests from its grip, in metres. */
const STRING_REST = 0.12;

const E = new Euler(0, 0, 0, 'YXZ');
const Q = new Quaternion();
const M = new Matrix4();
const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const A = new Vector3();
const B = new Vector3();

/** Works out where every bone is, in the space of the figure. */
export class Solver {
  readonly #rig: Rig;
  /** Places and turns of all bones in the space of the figure, by bone number. */
  readonly places: readonly Vector3[];
  readonly turns: readonly Quaternion[];

  constructor(rig: Rig) {
    this.#rig = rig;
    this.places = rig.list.map(() => new Vector3());
    this.turns = rig.list.map(() => new Quaternion());
    rig.list.forEach((_, i) => {
      this.#follow(i);
    });
  }

  /** The number of a bone. */
  at(name: BoneName): number {
    return boneIndex(this.#rig, name);
  }

  /** Where a bone is, in the space of the figure. */
  place(name: BoneName): Vector3 {
    return this.places[this.at(name)] as Vector3;
  }

  /** How a bone is turned, in the space of the figure. */
  turn(name: BoneName): Quaternion {
    return this.turns[this.at(name)] as Quaternion;
  }

  /** Works out one bone from its parent and its own turn. */
  #follow(i: number): void {
    const bone = this.#rig.list[i] as Bone;
    const up = this.#rig.parents[i] ?? -1;
    const place = this.places[i] as Vector3;
    const turn = this.turns[i] as Quaternion;
    if (up < 0) {
      place.copy(bone.position);
      turn.copy(bone.quaternion);
      return;
    }
    const above = this.turns[up] as Quaternion;
    place
      .copy(bone.position)
      .applyQuaternion(above)
      .add(this.places[up] as Vector3);
    turn.copy(above).multiply(bone.quaternion);
  }

  /** Turns a bone, given its turn relative to its parent. */
  bend(name: BoneName, turn: Quaternion): void {
    const i = this.at(name);
    (this.#rig.list[i] as Bone).quaternion.copy(turn);
    this.#follow(i);
  }

  /** Turns a bone so that it faces a way in the space of the figure. */
  aim(name: BoneName, turn: Quaternion): void {
    const i = this.at(name);
    const above = this.turns[this.#rig.parents[i] ?? 0] as Quaternion;
    (this.#rig.list[i] as Bone).quaternion.copy(above).invert().multiply(turn);
    this.#follow(i);
  }

  /** Moves a bone relative to its parent. */
  shift(name: BoneName, x: number, y: number, z: number): void {
    const i = this.at(name);
    (this.#rig.list[i] as Bone).position.set(x, y, z);
    this.#follow(i);
  }

  /** Bends the whole body to fit a stance. */
  solve(stance: Stance, holds: Readonly<Record<Side, Hold>>): void {
    const { hips, tilt, twist, look } = stance;
    const bone = this.#rig.list[this.at('hips')] as Bone;
    bone.position.set(hips.x, JOINT.pelvis + hips.y, hips.z);
    this.bend('hips', Q.setFromEuler(E.set(tilt.x, tilt.y, tilt.z)));
    this.bend('spine', Q.setFromEuler(E.set(twist.x * 0.45, twist.y * 0.45, twist.z * 0.45)));
    this.bend('chest', Q.setFromEuler(E.set(twist.x * 0.55, twist.y * 0.55, twist.z * 0.55)));
    this.bend('neck', Q.setFromEuler(E.set(look.x * 0.35, look.y * 0.35, look.z * 0.35)));
    this.bend('head', Q.setFromEuler(E.set(look.x * 0.65, look.y * 0.65, look.z * 0.65)));
    // Eyelids and the open mouth are either out in front of the face, or hidden behind it.
    this.shift('lids', 0, 0, stance.lids > 0.5 ? FACE_SUNK : 0);
    this.shift('mouth', 0, 0, stance.mouth > 0.5 ? FACE_SUNK : 0);
    this.bend('back', Q.identity());
    this.bend('necklace', Q.identity());
    for (const side of SIDES) {
      this.#leg(stance, side);
      this.#arm(stance, side, holds[side]);
    }
    this.#string(stance);
  }

  /** Finds the two directions of a limb that reaches `target`, bending towards `pole`. */
  #reach(from: Vector3, target: Vector3, pole: Vector3, upper: number, lower: number): void {
    const line = A.copy(target).sub(from);
    const far = Math.min(
      upper + lower - 0.002,
      Math.max(Math.abs(upper - lower) + 0.02, line.length()),
    );
    line.normalize();
    const out = B.copy(pole).addScaledVector(line, -pole.dot(line)).normalize();
    const cos = (upper * upper + far * far - lower * lower) / (2 * upper * far);
    const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    // X: across the bend. Y: up the upper bone. Z: up the lower bone.
    X.crossVectors(line, out);
    Y.copy(line).multiplyScalar(cos).addScaledVector(out, sin);
    Z.copy(line).multiplyScalar(far).addScaledVector(Y, -upper).normalize().negate();
    Y.negate();
  }

  #leg(stance: Stance, side: Side): void {
    const s = sign(side);
    const leg = stance.legs[side];
    const thigh = `thigh${side}`;
    this.bend(thigh, Q.identity());
    const target = new Vector3(leg.foot.x * s + stance.hips.x * 0, leg.foot.y, leg.foot.z);
    const pole = new Vector3(leg.knee.x * s, leg.knee.y, leg.knee.z);
    this.#reach(this.place(thigh), target, pole, THIGH, SHIN);
    // Knees bend the other way from elbows.
    X.negate();
    const lower = Z.clone();
    this.aim(thigh, basis(X, Y));
    this.aim(`shin${side}`, basis(X, lower));
    this.aim(`foot${side}`, Q.setFromEuler(E.set(leg.pitch, leg.yaw * s, 0)));
  }

  #arm(stance: Stance, side: Side, hold: Hold): void {
    const s = sign(side);
    const arm = stance.arms[side];
    const chest = this.turn('chest');
    const upper = `upperArm${side}`;
    this.bend(upper, Q.identity());
    const from = this.place(upper);
    const inChest = (v: Vector3): Vector3 => new Vector3(v.x * s, v.y, v.z).applyQuaternion(chest);
    this.#reach(from, inChest(arm.hand).add(from), inChest(arm.elbow), UPPER_ARM, FOREARM);
    const lower = Z.clone();
    this.aim(upper, basis(X, Y));
    this.aim(`foreArm${side}`, basis(X, lower));

    // The fist lines up with the forearm as far as what it holds allows.
    const forearm = lower.negate();
    const thumb = inChest(arm.thumb).normalize();
    const lean = Math.max(-0.62, Math.min(0.62, thumb.dot(forearm)));
    const flat = thumb.clone().addScaledVector(forearm, -thumb.dot(forearm));
    if (flat.lengthSq() < 1e-4) flat.set(0, 1, 0).addScaledVector(forearm, -forearm.y);
    flat.normalize();
    const front = flat.multiplyScalar(Math.sqrt(1 - lean * lean)).addScaledVector(forearm, lean);
    const up = forearm.clone().addScaledVector(front, -forearm.dot(front)).normalize().negate();
    X.crossVectors(up, front);
    M.makeBasis(X, up, front);
    this.aim(`hand${side}`, Q.setFromRotationMatrix(M));

    const fist = arm.curl * 1.5;
    this.bend(`fingers${side}`, Q.setFromEuler(E.set(0, 0, -s * fist)));
    this.bend(`tips${side}`, Q.setFromEuler(E.set(0, 0, -s * (fist * 0.95 + 0.1))));

    // The weapon points exactly where the stance says; the fist only nearly does.
    if (hold === 'shield') {
      Z.copy(inChest(arm.face)).normalize();
      Y.copy(thumb).addScaledVector(Z, -thumb.dot(Z)).normalize();
    } else {
      Y.copy(thumb);
      Z.copy(up).negate();
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
    }
    X.crossVectors(Y, Z);
    M.makeBasis(X, Y, Z);
    this.aim(`grip${side}`, Q.setFromRotationMatrix(M));
    const grip = this.#rig.list[this.at(`grip${side}`)] as Bone;
    grip.scale.setScalar(stance.stowed > 0.5 ? 0.0001 : 1);
  }

  /** Pulls the string to the right hand, and shows the arrow while it is on the string. */
  #string({ draw, flight }: Stance): void {
    const pulled = new Vector3();
    if (draw > 0) {
      const grip = this.turn('gripL').clone().invert();
      const to = this.place('gripR').clone().sub(this.place('gripL')).applyQuaternion(grip);
      pulled.set(to.x * draw, to.y * draw, Math.min(0, (to.z + STRING_REST) * draw));
    }
    this.shift('string', pulled.x, pulled.y, pulled.z);
    this.shift('arrow', pulled.x * 0.5, pulled.y * 0.5, pulled.z + flight);
    const arrow = this.#rig.list[this.at('arrow')] as Bone;
    arrow.scale.setScalar(draw > 0 || (flight > 0 && flight < 11) ? 1 : 0.0001);
  }
}

/** The turn of a limb bone from the direction across its bend and the direction back up it. */
function basis(across: Vector3, up: Vector3): Quaternion {
  const front = new Vector3().crossVectors(across, up).normalize();
  M.makeBasis(new Vector3().crossVectors(up, front), up, front);
  return Q.setFromRotationMatrix(M);
}
