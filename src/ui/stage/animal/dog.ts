/**
 * A dog in the 3D world: one mesh on its own skeleton. Say what it should be
 * doing with `play`, set `speed`, and call `update` every frame. `new Dog`
 * makes one at once; `raiseDog` makes one bit by bit, while someone is playing.
 *
 * Depends on: three.js, core/animals.ts, dogFace.ts (how far a lid turns),
 * dogModel.ts, dogPoses.ts, dogRig.ts, figure/figure.ts (its material),
 * look.ts, random.ts, work.ts.
 */
import {
  Bone,
  Group,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type DataTexture,
} from 'three';
import type { DogLooks } from '../../../core/animals';
import { figureMaterial } from '../figure/figure';
import type { Rig } from '../figure/skeleton';
import type { Look } from '../look';
import { hash } from '../random';
import type { Work } from '../work';
import { LID_SWEEP, LID_SWING } from './dogFace';
import { sculptDog, sculptDogSlowly } from './dogModel';
import { createDogStance, easeStance, strideOf, writePose, type DogPose } from './dogPoses';
import { bend, dogRig, hindRest, LEGS, sizeOf, TAIL_LINKS, type DogSize } from './dogRig';

/** How quickly it changes from one pose to another, per second. */
const EASE = 9;
/** Gaits follow their steps closely. */
const EASE_MOVING = 26;
/**
 * How high the elbows of a finely sculpted dog stay off the ground when it
 * lies down or bows, as a share of the height of the shoulder: half the
 * thickness of the leg there.
 */
const ELBOW_FLOOR = 0.13;
/** The same for the hocks, as a share of the height of the hip; plain dogs keep theirs lower. */
const HOCK_FLOOR = { plain: 0.07, fine: 0.1 } as const;
/** How high the middle of a finely sculpted dog stays, in depths of its chest, so that it lies on the ground. */
const CHEST_FLOOR = 1.1;
/** The axes the two upper lids turn about: across each eye. */
const LID_AXIS = {
  left: new Vector3(Math.cos(LID_SWING), 0, -Math.sin(LID_SWING)),
  right: new Vector3(Math.cos(LID_SWING), 0, Math.sin(LID_SWING)),
} as const;
/** Seconds between blinks, at least and at most, and how long one takes. */
const BLINK = { least: 2.2, most: 6, takes: 0.16 } as const;

/** What a dog is made of, once sculpted: its skeleton, its shape, and its picture. */
interface Made {
  readonly rig: Rig;
  readonly geometry: BufferGeometry;
  readonly texture: DataTexture;
}

/**
 * Makes a dog bit by bit, for one that appears while someone is playing.
 * `new Dog` does it all at once.
 */
export function* raiseDog(looks: DogLooks, look: Look, self: number): Work<Dog> {
  const size = sizeOf(looks);
  const rig = dogRig(size);
  const sculpt = yield* sculptDogSlowly(rig, looks, size);
  yield;
  const model = yield* sculpt.finishSlowly();
  yield;
  return new Dog(looks, look, self, { rig, ...model });
}

/** The angle of a bone from one joint to the next, seen from the side: 0 is straight up. */
const slant = (from: readonly [number, number], to: readonly [number, number]): number =>
  Math.atan2(to[1] - from[1], to[0] - from[0]);

/** A dog in the 3D world. */
export class Dog {
  /** Put this in the scene. Its origin is on the ground under the middle, and it faces +Z. */
  readonly group = new Group();
  /** Speed over the ground in metres a second, so that feet do not slide. */
  speed = 0;
  /** How happy it is, 0 to 1. */
  joy = 0.3;
  /** Where to look, from the way it faces, in radians; null to look about. */
  gaze: number | null = null;

  readonly size: DogSize;
  readonly #rig: Rig;
  readonly #skeleton: Skeleton;
  readonly #mesh: SkinnedMesh;
  readonly #self: number;
  /** Whether it is finely sculpted: then its elbows rest on the ground, not in it. */
  readonly #fine: boolean;
  readonly #goal = createDogStance();
  readonly #now = createDogStance();
  #pose: DogPose = 'stand';
  #time = 0;
  #stride = 0;
  #wag = 0;
  /** When the next blink begins, in its own time, and how many there have been. */
  #blinkAt = 1;
  #blinks = 0;

  /** `made` is for `raiseDog`, which has sculpted it already. */
  constructor(looks: DogLooks, look: Look, self: number, made?: Made) {
    this.size = sizeOf(looks);
    this.#self = self;
    this.#fine = looks.sculpt === 'fine';
    this.#blinkAt = 1 + (self % 1) * BLINK.least;
    this.#rig = made?.rig ?? dogRig(this.size);
    const { geometry, texture } = made ?? sculptDog(this.#rig, looks, this.size).finish();
    this.group.add(this.#rig.list[0] as Bone);
    this.#skeleton = new Skeleton(
      [...this.#rig.list],
      this.#rig.bind.map((matrix) => matrix.clone().invert()),
    );
    this.#mesh = new SkinnedMesh(geometry, figureMaterial(texture, look));
    this.#mesh.castShadow = true;
    this.#mesh.receiveShadow = true;
    this.#mesh.boundingSphere = new Sphere(
      new Vector3(0, this.size.middle, 0),
      this.size.half * 3 + 0.3,
    );
    this.group.add(this.#mesh);
    this.#mesh.bind(this.#skeleton, this.#mesh.matrix.clone().identity());
    this.update(1);
  }

  /** How many triangles it has. */
  get triangles(): number {
    return (this.#mesh.geometry.index?.count ?? 0) / 3;
  }

  /** What it is doing. */
  get pose(): DogPose {
    return this.#pose;
  }

  /** Has it do something else, changing over smoothly. */
  play(pose: DogPose): void {
    this.#pose = pose;
  }

  /** Moves it on by some seconds. */
  update(seconds: number): void {
    this.#time += seconds;
    const moving = this.#pose === 'walk' || this.#pose === 'run';
    if (moving) {
      this.#stride = (this.#stride + (this.speed / strideOf(this.size, this.#pose)) * seconds) % 1;
    }
    writePose(this.#goal, this.#pose, {
      time: this.#time,
      stride: this.#stride,
      joy: this.joy,
      self: this.#self,
    });
    if (this.gaze !== null) this.#goal.headYaw = Math.max(-1.1, Math.min(1.1, this.gaze));
    easeStance(this.#now, this.#goal, 1 - Math.exp(-seconds * (moving ? EASE_MOVING : EASE)));
    this.#wag += seconds * this.#now.wagSpeed * Math.PI * 2;
    this.#bones();
  }

  /** Frees what it uses. Take its group out of the scene as well. */
  dispose(): void {
    this.#mesh.geometry.dispose();
    const { material } = this.#mesh;
    for (const each of Array.isArray(material) ? material : [material]) {
      if ('map' in each) (each.map as { dispose(): void } | null)?.dispose();
      each.dispose();
    }
    this.#skeleton.dispose();
  }

  #bone(name: string): Bone {
    // Safe: names come from the same list the skeleton was made from.
    return this.#rig.list[this.#rig.index[name] ?? 0] as Bone;
  }

  /** How far a blink has shut the eyes, 0 to 1. Each dog blinks in its own time. */
  #blink(): number {
    const since = this.#time - this.#blinkAt;
    if (since < 0) return 0;
    if (since > BLINK.takes) {
      this.#blinks++;
      const wait = hash(this.#blinks, Math.round(this.#self * 1000), 61);
      this.#blinkAt = this.#time + BLINK.least + (BLINK.most - BLINK.least) * wait;
      return 0;
    }
    return Math.sin((since / BLINK.takes) * Math.PI);
  }

  /** Turns the stance into the angles of every bone. */
  #bones(): void {
    const [d, s] = [this.size, this.#now];
    // The body hangs between the shoulders and the hips.
    const shoulder = d.shoulder * s.front;
    const hip = d.hip * s.rear;
    const rise = d.shoulder - d.hip;
    const pitch = -Math.asin(
      Math.max(-0.95, Math.min(0.95, (shoulder - hip - rise) / (d.half * 2))),
    );
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
    const ahead = s.ahead * d.half * 2;
    const hung = (shoulder + hip) / 2 + (d.middle - (d.shoulder + d.hip) / 2) * cos;
    const middle = this.#fine ? Math.max(hung, d.deep * CHEST_FLOOR) : hung;
    const body = this.#bone('body');
    body.position.set(0, middle, ahead);
    body.rotation.set(pitch, 0, s.roll);

    LEGS.forEach((leg, i) => {
      const front = i < 2;
      const paw = s.paws[i] ?? { z: 0, y: 0 };
      const [up, along] = front ? [d.shoulder - d.middle, d.half] : [d.hip - d.middle, -d.half];
      const top = [middle + up * cos - along * sin, ahead + up * sin + along * cos] as const;
      const home = front ? d.half : -d.half;
      const reach = (front ? d.shoulder : d.hip) * paw.z;
      const lift = (front ? d.shoulder : d.hip) * paw.y;
      let before = pitch;
      const aim = (name: string, rest: number, now: number): void => {
        this.#bone(name).rotation.x = now - rest - before;
        before = now - rest;
      };
      if (front) {
        const ankle = d.shoulder * 0.08;
        let foot = [lift + ankle, home + reach] as const;
        const lower = d.front[1] - ankle;
        let elbow = bend(top, foot, d.front[0], lower, -1);
        const floor = d.shoulder * ELBOW_FLOOR;
        if (this.#fine && elbow[0] < floor) {
          // Lying or bowing: the elbow rests on the ground behind the shoulder,
          // and the forearm lies from it toward where the paw was wanted.
          const drop = Math.min(d.front[0], Math.max(0, top[0] - floor));
          elbow = [top[0] - drop, top[1] - Math.sqrt(d.front[0] ** 2 - drop ** 2)];
          const far = Math.hypot(foot[0] - elbow[0], foot[1] - elbow[1]) || 1;
          const share = lower / far;
          foot = [elbow[0] + (foot[0] - elbow[0]) * share, elbow[1] + (foot[1] - elbow[1]) * share];
        }
        aim(`upper${leg}`, Math.PI, slant(top, elbow));
        aim(`lower${leg}`, Math.PI, slant(elbow, foot));
        // The paw stays flat, and droops while it swings.
        aim(`paw${leg}`, 0, paw.y * 2.4);
      } else {
        const [r0, r1, r2, r3] = hindRest(d);
        if (!r0 || !r1 || !r2 || !r3) return;
        const toe = [lift + r3[0], home + r3[1] + reach] as const;
        // Low hips lay the lower leg along the ground.
        const flat = Math.max(0, Math.min(1, (0.9 - s.rear) / 0.5));
        const foot = slant(r2, r3) + (Math.PI * 0.52 - slant(r2, r3)) * flat + paw.y * 1.6;
        const long = d.hind[2];
        const hock = [
          Math.max(
            d.hip * (this.#fine ? HOCK_FLOOR.fine : HOCK_FLOOR.plain),
            toe[0] - Math.cos(foot) * long,
          ),
          toe[1] - Math.sin(foot) * long,
        ] as const;
        const knee = bend(top, hock, d.hind[0], d.hind[1], 1);
        aim(`upper${leg}`, slant(r0, r1), slant(top, knee));
        aim(`lower${leg}`, slant(r1, r2), slant(knee, hock));
        aim(`paw${leg}`, slant(r2, r3), foot);
        // The toes stay flat on the ground, and droop while they swing.
        aim(`toe${leg}`, 0, paw.y * 1.6);
      }
    });

    // The neck and head are aimed from outside, so they stay steady while the body moves.
    const neck = s.neck * 0.95;
    this.#bone('neck').rotation.set(neck - pitch, s.headYaw * 0.4, 0);
    this.#bone('head').rotation.set(s.headPitch - neck, s.headYaw * 0.6, s.headRoll, 'YXZ');
    this.#bone('jaw').rotation.x = s.jaw;
    this.#bone('earL').rotation.set(-s.ears * 0.5, 0, -s.ears * 0.35);
    this.#bone('earR').rotation.set(-s.ears * 0.5, 0, s.ears * 0.35);
    const lids = Math.min(1, s.lids + this.#blink()) * LID_SWEEP;
    this.#bone('lidL').quaternion.setFromAxisAngle(LID_AXIS.left, lids);
    this.#bone('lidR').quaternion.setFromAxisAngle(LID_AXIS.right, lids);
    for (let i = 0; i < TAIL_LINKS; i++) {
      const wag = Math.sin(this.#wag - i * 0.7) * s.tailWag * (0.5 + i * 0.18);
      const lift = i === 0 ? s.tailLift * 1.1 - 0.25 - pitch * 0.8 : s.tailLift * 0.32;
      this.#bone(`tail${i}`).rotation.set(lift, wag, 0, 'YXZ');
    }
  }
}
