/**
 * The one skeleton every figure shares: which bones there are, where they
 * sit when nothing moves (the "bind" pose), and where the joints of the body
 * are. A figure stands on y = 0, faces +Z, and its left side is +X.
 *
 * Depends on: three.js.
 */
import { Bone, Matrix4, Vector3 } from 'three';

/** The two sides of the body. Left is +X. */
export type Side = 'L' | 'R';
/** Both sides. */
export const SIDES: readonly Side[] = ['L', 'R'];
/** +1 for the left, -1 for the right. */
export const sign = (side: Side): 1 | -1 => (side === 'L' ? 1 : -1);

/** How many columns of cloth bones a skirt has, starting at the front, going left. */
export const SKIRT_COLUMNS = 8;
/** How many columns and rows of cloth bones a cloak has. */
export const CLOAK_COLUMNS = 3;
/** How many bones each cloak column has. */
export const CLOAK_ROWS = 3;

/** Heights of joints above the ground, in metres. */
export const JOINT = {
  hip: 0.8,
  knee: 0.435,
  ankle: 0.09,
  pelvis: 0.84,
  waist: 0.95,
  chest: 1.08,
  shoulder: 1.248,
  neck: 1.335,
  head: 1.385,
  skirt: 0.88,
  skirtKnee: 0.46,
  cloak: 1.22,
} as const;
/** Length of the upper arm, forearm, and one cloak bone. */
export const UPPER_ARM = 0.235;
/** Length of the forearm. */
export const FOREARM = 0.215;
/** Length of one cloak bone. */
export const CLOAK_LINK = 0.33;
/** How far the arms are held out from the body when nothing moves, in radians. */
export const ARM_SPREAD = 0.5;
/** Half the distance between the hip joints. */
export const HIP_WIDE = 0.088;

/** The name of a bone. */
export type BoneName = string;

/** Where fingers bend at the knuckles, below the wrist, and how far on they bend again, in metres. */
export const FINGER_ROOT = -0.078;
export const FINGER_JOINT = 0.046;
/** The middle of a held handle, from the wrist, in the space of the left hand. */
export const GRIP_AT = [-0.031, -0.056, 0] as const;
/** The root, the joint, and the end of the thumb, in the same space. */
export const THUMB = [
  [-0.01, -0.034, 0.042],
  [-0.018, -0.061, 0.056],
  [-0.026, -0.088, 0.06],
] as const;

/** One bone: its name, its parent, and its place relative to its parent. */
export interface BoneSpec {
  readonly name: BoneName;
  readonly parent: BoneName | null;
  readonly at: readonly [number, number, number];
  /** Turns around X and Z when nothing moves. */
  readonly pitch?: number;
  readonly roll?: number;
}

/** The angle of a skirt column around the body: 0 at the front, growing to the left. */
export const skirtAngle = (column: number): number => (column / SKIRT_COLUMNS) * Math.PI * 2;

/** Half the width and depth of the ring the skirt columns hang from. */
export const SKIRT_RING = { x: 0.125, z: 0.095 } as const;

/** Where a beard hangs from, seen from the head. */
export const BEARD_AT = [0, 0.005, 0.125] as const;

/** Lists every bone, parents before children, for shoulders of a given half width. */
function boneSpecs(shoulder: number): BoneSpec[] {
  const bones: BoneSpec[] = [
    { name: 'hips', parent: null, at: [0, JOINT.pelvis, 0] },
    { name: 'spine', parent: 'hips', at: [0, JOINT.waist - JOINT.pelvis, 0] },
    { name: 'chest', parent: 'spine', at: [0, JOINT.chest - JOINT.waist, 0] },
    { name: 'neck', parent: 'chest', at: [0, JOINT.neck - JOINT.chest, 0] },
    { name: 'head', parent: 'neck', at: [0, JOINT.head - JOINT.neck, 0] },
    { name: 'lids', parent: 'head', at: [0, 0, 0] },
    { name: 'mouth', parent: 'head', at: [0, 0, 0] },
    { name: 'mouthWide', parent: 'head', at: [0, 0, 0] },
    { name: 'hair1', parent: 'head', at: [0, 0.1, -0.13] },
    { name: 'hair2', parent: 'hair1', at: [0, -0.14, 0] },
    { name: 'hair3', parent: 'hair2', at: [0, -0.14, 0] },
    { name: 'beard', parent: 'head', at: BEARD_AT },
    { name: 'back', parent: 'chest', at: [0, 0.07, -0.13] },
    { name: 'necklace', parent: 'chest', at: [0, 0.2, 0.08] },
  ];
  for (const side of SIDES) {
    const s = sign(side);
    bones.push(
      // Locks and braids that fall in front of the shoulders.
      { name: `lockA${side}`, parent: 'head', at: [s * 0.142, 0.075, 0.02] },
      { name: `lockB${side}`, parent: `lockA${side}`, at: [-s * 0.008, -0.16, 0.06] },
      {
        name: `upperArm${side}`,
        parent: 'chest',
        at: [s * shoulder, JOINT.shoulder - JOINT.chest, -0.005],
        roll: s * ARM_SPREAD,
      },
      { name: `foreArm${side}`, parent: `upperArm${side}`, at: [0, -UPPER_ARM, 0] },
      { name: `hand${side}`, parent: `foreArm${side}`, at: [0, -FOREARM, 0] },
      { name: `fingers${side}`, parent: `hand${side}`, at: [0, FINGER_ROOT, 0] },
      { name: `tips${side}`, parent: `fingers${side}`, at: [0, -FINGER_JOINT, 0] },
      {
        name: `thumb${side}`,
        parent: `hand${side}`,
        at: [s * THUMB[0][0], THUMB[0][1], THUMB[0][2]],
      },
      {
        name: `thumbTip${side}`,
        parent: `thumb${side}`,
        at: [s * (THUMB[1][0] - THUMB[0][0]), THUMB[1][1] - THUMB[0][1], THUMB[1][2] - THUMB[0][2]],
      },
      {
        name: `grip${side}`,
        parent: `hand${side}`,
        at: [s * GRIP_AT[0], GRIP_AT[1], GRIP_AT[2]],
        pitch: Math.PI / 2,
      },
      { name: `thigh${side}`, parent: 'hips', at: [s * HIP_WIDE, JOINT.hip - JOINT.pelvis, 0] },
      { name: `shin${side}`, parent: `thigh${side}`, at: [0, JOINT.knee - JOINT.hip, 0] },
      { name: `foot${side}`, parent: `shin${side}`, at: [0, JOINT.ankle - JOINT.knee, 0] },
    );
  }
  // The middle of a bow's string, and the arrow resting on it.
  bones.push(
    { name: 'string', parent: 'gripL', at: [0, 0, 0] },
    { name: 'arrow', parent: 'gripL', at: [0, 0, 0] },
  );
  for (let c = 0; c < SKIRT_COLUMNS; c++) {
    const angle = skirtAngle(c);
    bones.push(
      {
        name: `skirtA${c}`,
        parent: 'hips',
        at: [
          Math.sin(angle) * SKIRT_RING.x,
          JOINT.skirt - JOINT.pelvis,
          Math.cos(angle) * SKIRT_RING.z,
        ],
      },
      { name: `skirtB${c}`, parent: `skirtA${c}`, at: [0, JOINT.skirtKnee - JOINT.skirt, 0] },
    );
  }
  for (let c = 0; c < CLOAK_COLUMNS; c++) {
    for (let r = 0; r < CLOAK_ROWS; r++) {
      bones.push({
        name: `cloak${c}${r}`,
        parent: r === 0 ? 'chest' : `cloak${c}${r - 1}`,
        at: r === 0 ? [(1 - c) * 0.15, JOINT.cloak - JOINT.chest, -0.15] : [0, -CLOAK_LINK, 0],
      });
    }
  }
  // Belt hooks: left hip, right hip, and a little behind on the left.
  bones.push(
    { name: 'belt1', parent: 'hips', at: [0.15, 0.075, 0.075] },
    { name: 'belt2', parent: 'hips', at: [-0.15, 0.075, 0.075] },
    { name: 'belt3', parent: 'hips', at: [0.13, 0.075, -0.09] },
  );
  return bones;
}

/** A skeleton's bones, by name and in order. */
export interface Rig {
  readonly list: readonly Bone[];
  readonly index: Readonly<Record<BoneName, number>>;
  /** For every bone, the place of its parent in the list, or -1. */
  readonly parents: readonly number[];
  /** Where each bone sits when nothing moves, in figure space. */
  readonly bind: readonly Matrix4[];
}

/** Makes the bones of one figure, in the bind pose. */
export function createRig(shoulder: number): Rig {
  return buildRig(boneSpecs(shoulder));
}

/** Makes any skeleton from its list of bones, parents before children. */
export function buildRig(specs: readonly BoneSpec[]): Rig {
  const list: Bone[] = [];
  const index: Record<BoneName, number> = {};
  const parents: number[] = [];
  const bind: Matrix4[] = [];
  for (const { name, parent, at, pitch = 0, roll = 0 } of specs) {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(...at);
    bone.rotation.set(pitch, 0, roll);
    bone.updateMatrix();
    const up = parent === null ? -1 : (index[parent] ?? -1);
    index[name] = list.length;
    list.push(bone);
    parents.push(up);
    const above = bind[up];
    bind.push(above ? above.clone().multiply(bone.matrix) : bone.matrix.clone());
    list[up]?.add(bone);
  }
  return { list, index, parents, bind };
}

/** Finds a bone's place in the list. Throws if there is no such bone. */
export function boneIndex(rig: Rig, name: BoneName): number {
  const i = rig.index[name];
  if (i === undefined) throw new Error(`No bone is called "${name}".`);
  return i;
}

/**
 * The space arms are sculpted in: the origin is the shoulder, the arm hangs
 * straight down -Y, and +X points away from the body. The right arm is a
 * mirror image of the left.
 */
export function armSpace(side: Side, shoulder: number): Matrix4 {
  return new Matrix4()
    .makeScale(sign(side), 1, 1)
    .multiply(new Matrix4().makeTranslation(new Vector3(shoulder, JOINT.shoulder, -0.005)))
    .multiply(new Matrix4().makeRotationZ(ARM_SPREAD));
}

/** The space legs are sculpted in: under the hip joint, with +X pointing away from the body. */
export function legSpace(side: Side): Matrix4 {
  return new Matrix4()
    .makeScale(sign(side), 1, 1)
    .multiply(new Matrix4().makeTranslation(HIP_WIDE, 0, 0));
}

/** The space hands are sculpted in: the wrist is the origin and the palm faces -X. */
export function handSpace(side: Side, shoulder: number): Matrix4 {
  return armSpace(side, shoulder).multiply(
    new Matrix4().makeTranslation(0, -UPPER_ARM - FOREARM, 0),
  );
}

/**
 * The space held things are sculpted in: the origin is inside the closed
 * hand, +Y runs along the handle past the thumb, and +Z points the way the
 * knuckles do.
 */
export function gripSpace(side: Side, shoulder: number): Matrix4 {
  return handSpace(side, shoulder)
    .multiply(new Matrix4().makeTranslation(...GRIP_AT))
    .multiply(new Matrix4().makeRotationX(Math.PI / 2));
}
