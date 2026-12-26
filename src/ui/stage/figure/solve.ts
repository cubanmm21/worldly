/**
 * Bends the bones to fit a stance. Arms and legs are worked out backwards
 * from where the hand or foot should be ("inverse kinematics"), so feet stay
 * on the ground and hands stay on their weapons.
 *
 * Depends on: three.js, skeleton.ts, stance.ts, grasp.ts, head.ts (sunken face parts).
 */
import { Box3, Euler, Matrix4, Quaternion, Vector3, type Bone } from 'three';
import { graspOf, type Grasp } from './grasp';
import type { Hold } from './piece';
import { FACE_SUNK } from './head';
import {
  BEARD_AT,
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

/**
 * How far the body and all that is worn on it reach at a height of the figure
 * at rest: to the side, to the front, and to the back, in metres.
 */
export type Room = (y: number) => {
  readonly x: number;
  readonly front: number;
  readonly back: number;
};

/** Places along an arm that must stay out of the body: bone, share of it, and how thick it is there. */
const CLEAR = [
  { upper: true, at: 0.75, thick: 1 },
  { upper: true, at: 1, thick: 1.05 },
  { upper: false, at: 0.5, thick: 1 },
  { upper: false, at: 0.85, thick: 0.85 },
  { upper: false, at: 1.25, thick: 0.75 },
  { upper: false, at: 1.6, thick: 0.4 },
] as const;
/** How often an arm that touches the body is moved and looked at again. */
const TRIES = 6;
/** Less than this share of the width of the body from its middle, an arm is in front of it. */
const IN_FRONT = 0.75;
/** How far a beard goes down with a wide open mouth, in metres. */
const JAW = 0.009;
/** How strongly a touching elbow swings away, for each metre it is inside. */
const SWING = 14;
/** How often two hands on one handle look for a place both can reach, and how often a hand settles there. */
const MEETINGS = 10;
const SETTLE = 3;
/** How far the second arm stretches at most, as a share of its length. */
const RELAXED = 0.88;
/** A palm this close to its place on a handle holds it, in metres. */
const LOCKED = 0.002;

/** How far a handle can tilt in a closed fist, in radians. */
const SLACK = 0.3;

/** Turns of the fingers at both joints in an empty fist, and at the second in an open hand, in radians. */
const FIST = [1.5, 1.52] as const;
const LIMP = 0.1;
/** How far the thumb of an empty hand closes with the fingers. */
const THUMB_REST = 0.6;

/** How far something held reaches from the fist, along its handle both ways, in metres. */
export interface HeldReach {
  readonly up: number;
  readonly down: number;
  /** The box around it, in the space of the bone that holds it. */
  readonly box: Box3;
}
/** A hand that holds nothing. */
export const NOTHING_HELD: HeldReach = { up: 0, down: 0, box: new Box3() };
/** How far above the ground a weapon stays at least, in metres. */
const OVER_GROUND = 0.02;

/** Where an arm goes once it is clear of the body. */
interface Clear {
  readonly wrist: Vector3;
  /** Which way the elbow points. */
  readonly pole: Vector3;
}

const E = new Euler(0, 0, 0, 'YXZ');
const Q = new Quaternion();
const C = new Quaternion();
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
  /** How far the body reaches with its clothes on, and how thick arms are, so that arms keep clear of it. */
  room: { readonly reach: Room; readonly arm: number } | null = null;

  /** The outermost points of the head and what is on it, from its bone. */
  skull: readonly Vector3[] = [];

  /** How far what each hand holds reaches past the thumb and the other way, in metres. */
  held: Readonly<Record<Side, HeldReach>> = { L: NOTHING_HELD, R: NOTHING_HELD };

  /** How each hand closes around what it holds. */
  grasps: Readonly<Record<Side, Grasp>> = { L: graspOf(), R: graspOf() };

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

  /** Looks again at where all bones are, after somebody else moved them. */
  refresh(): void {
    this.#rig.list.forEach((_, i) => {
      this.#follow(i);
    });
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
    // Eyelids and both open mouths are either out in front of the face, or hidden behind it.
    this.shift('lids', 0, 0, stance.lids > 0.5 ? FACE_SUNK : 0);
    const { mouth } = stance;
    this.shift('mouth', 0, 0, mouth > 0.25 && mouth <= 0.75 ? FACE_SUNK : 0);
    this.shift('mouthWide', 0, 0, mouth > 0.75 ? FACE_SUNK : 0);
    // A beard goes down with the jaw.
    this.shift('beard', BEARD_AT[0], BEARD_AT[1] - Math.min(1, mouth) * JAW, BEARD_AT[2]);
    this.bend('back', Q.identity());
    this.bend('necklace', Q.identity());
    for (const side of SIDES) this.#leg(stance, side);
    this.#arms(stance, holds);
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
    const flat = new Quaternion().setFromEuler(E.set(leg.pitch, leg.yaw * s, 0));
    if (leg.limp > 0) {
      const hanging = this.turn(`shin${side}`).clone();
      flat.slerp(hanging.multiply(Q.setFromEuler(E.set(leg.pitch, 0, 0))), leg.limp);
    }
    this.aim(`foot${side}`, flat);
  }

  /** Bends both arms, clear of the body, and with both hands on a weapon held in two. */
  #arms(stance: Stance, holds: Readonly<Record<Side, Hold>>): void {
    const { join, joinAt } = stance;
    const rightTo = this.#wanted(stance, 'R');
    const leftTo = this.#wanted(stance, 'L');
    this.#arm(stance, 'R', holds.R, this.#clear(stance, 'R', rightTo));
    if (join <= 0) {
      this.#arm(stance, 'L', holds.L, this.#clear(stance, 'L', leftTo));
      return;
    }
    const wrist = leftTo.clone();
    const on = new Vector3();
    for (let round = 0; round < MEETINGS; round++) {
      const handle = Y.set(0, 1, 0).applyQuaternion(this.turn('gripR')).clone();
      on.copy(this.place('gripR')).addScaledVector(handle, joinAt);
      // How the hand turns depends on where it is, so this takes a few looks.
      for (let i = 0; i < SETTLE; i++) {
        this.#arm(stance, 'L', holds.L, this.#clear(stance, 'L', wrist), handle);
        const off = on.clone().sub(this.place('gripL'));
        wrist.copy(this.place('handL')).add(off);
      }
      const off = this.place('gripL').clone().sub(on);
      // An arm stretched straight cannot keep its elbow off the body.
      const arm = this.place('upperArmL').clone().sub(wrist);
      const stretched = arm.length() - RELAXED * (UPPER_ARM + FOREARM);
      if (stretched > 0) off.addScaledVector(arm.normalize(), stretched);
      if (off.length() < LOCKED) break;
      // It cannot get there: the first hand brings the handle closer.
      if (round === MEETINGS - 1) break;
      rightTo.add(off);
      this.#arm(stance, 'R', holds.R, this.#clear(stance, 'R', rightTo));
    }
    if (join < 1) {
      this.#arm(stance, 'L', holds.L, this.#clear(stance, 'L', leftTo.lerp(wrist, join)));
    }
  }

  /** Where a stance wants a wrist, in the space of the figure. */
  #wanted(stance: Stance, side: Side): Vector3 {
    const { hand, brace, spot } = stance.arms[side];
    this.bend(`upperArm${side}`, Q.identity());
    const wanted = new Vector3(hand.x * sign(side), hand.y, hand.z)
      .applyQuaternion(this.turn('chest'))
      .add(this.place(`upperArm${side}`));
    if (brace > 0) wanted.lerp(A.set(spot.x * sign(side), spot.y, spot.z), brace);
    return wanted;
  }

  /** The space the ways of an arm are given in: the chest, or the figure when it is braced. */
  #frame(stance: Stance, side: Side): Quaternion {
    return this.turn('chest').clone().slerp(C.identity(), stance.arms[side].brace);
  }

  /** Tips a weapon so far that neither of its ends is in the ground. */
  #overGround(way: Vector3, height: number, { up, down }: HeldReach): void {
    if (up <= 0 && down <= 0) return;
    const least = up > 0 ? (OVER_GROUND - height) / up : -1;
    const most = down > 0 ? (height - OVER_GROUND) / down : 1;
    const y = Math.max(-0.98, Math.min(0.98, Math.max(least, Math.min(most, way.y))));
    if (Math.abs(y - way.y) < 1e-6) return;
    const flat = Math.hypot(way.x, way.z);
    const wide = Math.sqrt(1 - y * y);
    if (flat < 1e-3) way.set(0, y, wide);
    else way.set((way.x * wide) / flat, y, (way.z * wide) / flat);
  }

  /** Finds where a wrist can be, and which way the elbow points, clear of the body. */
  #clear(stance: Stance, side: Side, wanted: Vector3): Clear {
    const arm = stance.arms[side];
    const s = sign(side);
    const chest = this.turn('chest');
    const middle = this.place('chest');
    const frame = this.#frame(stance, side);
    const inChest = (v: Vector3): Vector3 => new Vector3(v.x * s, v.y, v.z).applyQuaternion(frame);
    this.bend(`upperArm${side}`, Q.identity());
    const from = this.place(`upperArm${side}`);
    const wrist = wanted.clone();
    const pole = inChest(arm.elbow).normalize();
    if (!this.room || arm.brace > 0.5) return { wrist, pole };
    const { reach, arm: thick } = this.room;
    const back = chest.clone().invert();
    const elbow = new Vector3();
    const point = new Vector3();
    for (let i = 0; i < TRIES; i++) {
      this.#reach(from, wrist, pole, UPPER_ARM, FOREARM);
      elbow.copy(from).addScaledVector(Y, -UPPER_ARM);
      const lower = Z.clone();
      const upper = Y.clone();
      let touched = false;
      const most = new Vector3();
      for (const { upper: high, at, thick: share } of CLEAR) {
        if (high) point.copy(from).addScaledVector(upper, -UPPER_ARM * at);
        else point.copy(elbow).addScaledVector(lower, -FOREARM * at);
        point.sub(middle).applyQuaternion(back);
        const body = reach(point.y + JOINT.chest);
        const wide = body.x + thick * share;
        const deep = (point.z > 0 ? body.front : body.back) + thick * share;
        const inside = Math.hypot(point.x / wide, point.z / deep);
        if (inside >= 1 || inside < 1e-3) continue;
        touched = true;
        // In front of the chest straight forward, so that hands stay in the middle;
        // elsewhere straight out from the middle of the body.
        const out = B.set(point.x, 0, point.z);
        const aside = Math.abs(point.x) / wide;
        if (!high && point.z > 0 && aside < IN_FRONT) {
          out.set(0, 0, deep * Math.sqrt(1 - aside * aside) - point.z);
        } else out.multiplyScalar(1 / inside - 1);
        if (high) {
          out.x += s * out.length() * 0.6;
          out.applyQuaternion(chest);
          pole.addScaledVector(out, SWING).normalize();
          // Two hands on one handle stay there: only the elbows give way.
          if (stance.join <= 0) wrist.addScaledVector(out, 0.35);
        } else if (out.length() > most.length()) most.copy(out);
      }
      if (!touched) break;
      // Only the deepest place counts: what frees it moves the others too.
      wrist.add(most.applyQuaternion(chest));
    }
    return { wrist, pole };
  }

  /** Bends one arm. `along` is the way the thumb points when that is not what the stance says. */
  #arm(stance: Stance, side: Side, hold: Hold, clear: Clear, along?: Vector3): void {
    const s = sign(side);
    const arm = stance.arms[side];
    const frame = this.#frame(stance, side);
    const upper = `upperArm${side}`;
    this.bend(upper, Q.identity());
    const from = this.place(upper);
    const inChest = (v: Vector3): Vector3 => new Vector3(v.x * s, v.y, v.z).applyQuaternion(frame);
    this.#reach(from, clear.wrist, clear.pole, UPPER_ARM, FOREARM);
    const lower = Z.clone();
    this.aim(upper, basis(X, Y));
    this.aim(`foreArm${side}`, basis(X, lower));

    // The fist lines up with the forearm as far as what it holds allows.
    const forearm = lower.negate();
    const thumb = along?.clone() ?? inChest(arm.thumb).normalize();
    const armed = hold !== 'empty' && hold !== 'shield' && stance.stowed <= 0.5;
    if (armed) this.#overGround(thumb, clear.wrist.y, this.held[side]);
    const lean = Math.max(-0.62, Math.min(0.62, thumb.dot(forearm)));
    const flat = thumb.clone().addScaledVector(forearm, -thumb.dot(forearm));
    if (flat.lengthSq() < 1e-4) flat.set(0, 1, 0).addScaledVector(forearm, -forearm.y);
    flat.normalize();
    const front = flat.multiplyScalar(Math.sqrt(1 - lean * lean)).addScaledVector(forearm, lean);
    const up = forearm.clone().addScaledVector(front, -forearm.dot(front)).normalize().negate();
    X.crossVectors(up, front);
    M.makeBasis(X, up, front);
    this.aim(`hand${side}`, Q.setFromRotationMatrix(M));

    this.#close(side, arm.curl, hold !== 'empty' || along !== undefined);

    // The weapon points where the stance says, as far as a handle can tilt in a closed fist.
    const tilt = thumb.angleTo(front);
    if (hold !== 'shield' && tilt > SLACK)
      thumb.lerpVectors(front, thumb, SLACK / tilt).normalize();
    if (hold === 'shield') {
      Z.copy(inChest(arm.face)).normalize();
      Y.copy(thumb).addScaledVector(Z, -thumb.dot(Z)).normalize();
    } else {
      // On the ground a weapon lies flat, however the fist is turned.
      if (armed) this.#overGround(thumb, this.place(`grip${side}`).y, this.held[side]);
      Y.copy(thumb);
      Z.copy(up).negate();
      if (armed && arm.brace > 0) {
        // A blade on the ground lies on its flat, so its guard is not in the ground.
        A.set(Y.z, 0, -Y.x).normalize();
        Z.lerp(A.multiplyScalar(A.dot(Z) < 0 ? -1 : 1), arm.brace);
      }
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
    }
    X.crossVectors(Y, Z);
    M.makeBasis(X, Y, Z);
    this.aim(`grip${side}`, Q.setFromRotationMatrix(M));
    const grip = this.#rig.list[this.at(`grip${side}`)] as Bone;
    grip.scale.setScalar(stance.stowed > 0.5 ? 0.0001 : 1);
  }

  /** Closes a hand: around what it holds, or into a fist. */
  #close(side: Side, curl: number, holding: boolean): void {
    const s = sign(side);
    const grasp = this.grasps[side];
    const [fingers, tips] = holding ? [grasp.fingers, grasp.tips] : FIST;
    this.bend(`fingers${side}`, Q.setFromEuler(E.set(0, 0, -s * fingers * curl)));
    this.bend(`tips${side}`, Q.setFromEuler(E.set(0, 0, -s * (tips * curl + LIMP * (1 - curl)))));
    // The right hand mirrors the left one.
    const mirror = ({ x, y, z, w }: Quaternion): Quaternion => C.set(x, y * s, z * s, w);
    const share = holding ? curl : curl * THUMB_REST;
    this.bend(`thumb${side}`, Q.identity().slerp(mirror(grasp.thumb), share));
    this.bend(`thumbTip${side}`, Q.identity().slerp(mirror(grasp.thumbTip), share));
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
