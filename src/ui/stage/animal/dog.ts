/**
 * A dog in the 3D world: one mesh on its own skeleton. Say what it should be
 * doing with `play`, set `speed`, and call `update` every frame. Its feet are
 * put on the ground of the world by dogGait.ts, and the legs bend to reach
 * them, whatever the back does above. `new Dog`
 * makes one at once; `raiseDog` makes one bit by bit, while someone is playing.
 *
 * Depends on: three.js, dogFace.ts (how far a lid turns),
 * dogGait.ts, dogModel.ts, dogPoses.ts, dogRig.ts, figure/figure.ts (its material),
 * look.ts, random.ts, work.ts.
 */
import {
  Bone,
  Group,
  Matrix4,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type DataTexture,
} from 'three';
import { figureMaterial } from '../figure/figure';
import type { Rig } from '../figure/skeleton';
import { Solver } from '../figure/solve';
import type { Look } from '../look';
import { groundUnder, Ragdoll, type LastBlow } from '../ragdoll';
import { hash } from '../random';
import type { Work } from '../work';
import { LID_SWING, lidSweep } from './dogFace';
import { sculptDog, sculptDogSlowly } from './dogModel';
import { Footing, type Foot, type Footfall } from './dogGait';
import { createDogStance, easeStance, writePose, type DogAct, type DogPose } from './dogPoses';
import { dogLimp } from './dogLimp';
import {
  bend,
  bendsAt,
  dogRig,
  hindRest,
  LEGS,
  sizeOf,
  snarlAt,
  TAIL_LINKS,
  type BeastLooks,
  type DogSize,
} from './dogRig';

/** How quickly it changes from one pose to another, per second. */
const EASE = 9;
/** Gaits follow their steps closely. */
const EASE_MOVING = 26;
/** How quickly a shoulder answers its leg being lifted or put down, per second. */
const EASE_WEIGHT = 16;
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
/** How far hips and chest tip when the back folds, in radians. */
const FOLD = { hips: 0.36, chest: 0.2 } as const;
/** How far a dog bends its back and leans into a turn, for each radian a second it turns. */
const TURNS = { hips: -0.035, chest: 0.05, head: 0.07, lean: 0.03, most: 4 } as const;
/** How the shoulder blades slide: up with the weight on the leg, and along with the paw, in shoulder heights and shares. */
const BLADE = { up: 0.035, down: -0.02, along: 0.28, most: 0.14 } as const;
/** How the paws hang while they swing: folded back at first, and reaching out at the end, in radians. */
const WRIST = { folds: 1.25, reaches: -0.3 } as const;
const TOES = { folds: 0.8, reaches: -0.25 } as const;
/** How far a hind heel comes up as the foot trails behind, in radians for each hip height. */
const HEEL = 0.75;
/** Poses that stand on the ground of the world. The others lay their paws out themselves. */
const STANDING: ReadonlySet<DogPose> = new Set(['stand', 'walk', 'run', 'sniff', 'petted']);
/** Springs that ears and tail hang on: how stiff they are, and how much they are damped. */
const SPRING = { stiff: 130, damped: 9, most: 0.9 } as const;
/** How strongly they answer the body's movement up and down, and its turning. */
const LAG = { ears: 0.045, tail: 0.03, sway: 0.2 } as const;
/** How a kink in the tail is shared out over its links, from the root. */
const KINK = [0, 0.45, 0.55, 0];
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
  readonly relief: DataTexture | null;
  /** The same shape from fewer points, for far away. Only wild beasts have one. */
  readonly coarse?: BufferGeometry;
}

/** The share of points along each side of a shape that a wild beast far away has. */
const COARSE = 0.5;
/** Where the teeth of a snarl are while the lips are shut: up inside the muzzle, in skull radii, and drawn in. */
const HIDDEN = { up: 0.2, size: 0.72 } as const;

/**
 * Makes a dog bit by bit, for one that appears while someone is playing.
 * `new Dog` does it all at once.
 */
export function* raiseDog(looks: BeastLooks, look: Look, self: number): Work<Dog> {
  const size = sizeOf(looks);
  const rig = dogRig(size);
  const sculpt = yield* sculptDogSlowly(rig, looks, size);
  yield;
  const model = yield* sculpt.finishSlowly();
  yield;
  if (!looks.wild) return new Dog(looks, look, self, { rig, ...model });
  const far = yield* sculptDogSlowly(rig, looks, size, COARSE);
  yield;
  return new Dog(looks, look, self, { rig, ...model, coarse: far.shape(model.packed) });
}

/** Something loose that swings after what it hangs on. */
class Loose {
  at = 0;
  #speed = 0;

  /** Pushes it and lets it swing back. */
  swing(push: number, seconds: number): void {
    // Small steps, so that a slow frame cannot throw it about.
    const steps = Math.ceil(seconds / 0.01);
    const dt = seconds / Math.max(1, steps);
    for (let i = 0; i < steps; i++) {
      this.#speed += (push - this.at * SPRING.stiff - this.#speed * SPRING.damped) * dt;
      this.at = Math.max(-SPRING.most, Math.min(SPRING.most, this.at + this.#speed * dt));
    }
  }
}

/** Where a dog is in the world, for its feet to find the ground. */
export type Ground = Pick<Footfall, 'x' | 'z' | 'facing' | 'heightAt'>;

/** The angle of a bone from one joint to the next, seen from the side: 0 is straight up. */
const slant = (from: readonly [number, number], to: readonly [number, number]): number =>
  Math.atan2(to[1] - from[1], to[0] - from[0]);

/** The same angle within half a turn of nothing. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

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
  /** Changes what it plays, for what no pose has; null for nothing. */
  act: DogAct | null = null;

  readonly size: DogSize;
  readonly #rig: Rig;
  readonly #skeleton: Skeleton;
  readonly #relief: DataTexture | null;
  readonly #mesh: SkinnedMesh;
  readonly #self: number;
  /** Whether it is finely sculpted: then its elbows rest on the ground, not in it. */
  readonly #fine: boolean;
  /** How far its upper lids turn to shut its eyes, in radians. */
  readonly #sweep: number;
  readonly #near: BufferGeometry;
  readonly #far: BufferGeometry | null;
  readonly #goal = createDogStance();
  readonly #now = createDogStance();
  #pose: DogPose = 'stand';
  #time = 0;
  #wag = 0;
  readonly #footing: Footing;
  /** Where it would be if it really went, for a dog that is shown walking on the spot. */
  readonly #spot = { x: 0, z: 0, facing: 0, heightAt: (): number => 0 };
  /** How much the feet of the world count, 0 to 1; the rest is the paws of a pose. */
  #stands = 1;
  /** How much weight each leg carries, eased. */
  readonly #weight = [1, 1];
  readonly #ears = new Loose();
  /** How far the tail is bent to the right, in radians. */
  readonly #kink: number;
  readonly #tailUp = new Loose();
  readonly #tailSide = new Loose();
  /** The height of its chest a frame ago, and how fast that was changing. */
  #bob = { high: 0, speed: 0, set: false };
  /** The body as it falls when it is limp, made the first time it is. */
  #limp: { readonly doll: Ragdoll; readonly solver: Solver } | null = null;
  #settled = false;
  /** When the next blink begins, in its own time, and how many there have been. */
  #blinkAt = 1;
  #blinks = 0;

  /** `made` is for `raiseDog`, which has sculpted it already. */
  constructor(looks: BeastLooks, look: Look, self: number, made?: Made) {
    this.size = sizeOf(looks);
    this.#self = self;
    this.#fine = looks.sculpt === 'fine';
    this.#sweep = lidSweep(looks);
    this.#kink = ((looks.tailBend ?? 0) * Math.PI) / 180;
    const d = this.size;
    const toe = hindRest(d)[3]?.[1] ?? 0;
    this.#footing = new Footing({
      shoulder: d.shoulder,
      homes: LEGS.map(
        (leg) =>
          [
            leg.endsWith('L') ? d.apart : -d.apart,
            leg.startsWith('F') ? d.half : toe - d.half,
          ] as const,
      ),
    });
    this.#blinkAt = 1 + (self % 1) * BLINK.least;
    this.#rig = made?.rig ?? dogRig(this.size);
    const { geometry, texture, relief } = made ?? sculptDog(this.#rig, looks, this.size).finish();
    this.#near = geometry;
    this.#far = made?.coarse ?? null;
    this.group.add(this.#rig.list[0] as Bone);
    this.#skeleton = new Skeleton(
      [...this.#rig.list],
      this.#rig.bind.map((matrix) => matrix.clone().invert()),
    );
    this.#mesh = new SkinnedMesh(geometry, figureMaterial(texture, look, relief));
    this.#relief = relief;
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

  /** Whether it is drawn with fewer points, for when it is far away. Dogs have no such shape, and stay as they are. */
  get coarse(): boolean {
    return this.#mesh.geometry === this.#far;
  }

  set coarse(coarse: boolean) {
    this.#mesh.geometry = coarse && this.#far ? this.#far : this.#near;
  }

  /** Lets it go limp from the pose it is in, until `rise`. `settled` if it has lain there for a while. */
  goLimp(blow: LastBlow, settled = false): void {
    this.#limp ??= {
      doll: new Ragdoll(this.#rig, dogLimp(this.size)),
      solver: new Solver(this.#rig),
    };
    this.#limp.solver.refresh();
    this.#limp.doll.start(this.#limp.solver, blow);
    this.#settled = settled;
  }

  /** Ends being limp. */
  rise(): void {
    this.#limp?.doll.stop();
  }

  /** What it is doing. */
  get pose(): DogPose {
    return this.#pose;
  }

  /** Has it do something else, changing over smoothly. */
  play(pose: DogPose): void {
    this.#pose = pose;
  }

  /**
   * Moves it on by some seconds. `ground` is where it is in the world; its
   * group must be there already. Without it, the dog goes on the spot.
   */
  update(seconds: number, ground?: Ground): void {
    this.#time += seconds;
    const going = this.#pose === 'walk' || this.#pose === 'run';
    const speed = going ? this.speed : 0;
    if (!ground) this.#spot.z += speed * seconds;
    const at = ground ?? this.#spot;
    this.#footing.update({ ...at, seconds, speed });
    const { stride, gait } = this.#footing;
    const moment = { time: this.#time, stride, gait, joy: this.joy, self: this.#self };
    writePose(this.#goal, this.#pose, moment);
    const act = this.act?.(this.#goal, moment);
    if (this.gaze !== null) this.#goal.headYaw = Math.max(-1.1, Math.min(1.1, this.gaze));
    easeStance(
      this.#now,
      this.#goal,
      1 - Math.exp(-seconds * (act?.ease ?? (going ? EASE_MOVING : EASE))),
    );
    this.#stands +=
      ((act?.planted ?? (STANDING.has(this.#pose) ? 1 : 0)) - this.#stands) *
      (1 - Math.exp(-seconds * Math.max(EASE, act?.ease ?? 0)));
    this.#wag += seconds * this.#now.wagSpeed * Math.PI * 2;
    this.#weight.forEach((weight, i) => {
      const goal = this.#footing.feet[i]?.lifted ? 0 : 1;
      this.#weight[i] = weight + (goal - weight) * (1 - Math.exp(-seconds * EASE_WEIGHT));
    });
    this.#follow(seconds);
    this.#bones(ground === undefined);
    this.#fall(seconds, ground);
  }

  /** Moves a limp body on. */
  #fall(seconds: number, ground?: Ground): void {
    const limp = this.#limp;
    if (!limp?.doll.shows) return;
    const under = groundUnder(this.group, ground?.heightAt ?? null);
    if (this.#settled) limp.doll.settle(under);
    this.#settled = false;
    limp.doll.update(seconds, under);
    // The pose moved the bones first: this knows of it before it moves them again.
    limp.solver.refresh();
    limp.doll.apply(limp.solver);
  }

  /** Frees what it uses. Take its group out of the scene as well. */
  dispose(): void {
    this.#near.dispose();
    this.#far?.dispose();
    const { material } = this.#mesh;
    for (const each of Array.isArray(material) ? material : [material]) {
      if ('map' in each) (each.map as { dispose(): void } | null)?.dispose();
      each.dispose();
    }
    this.#relief?.dispose();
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

  /** Lets ears and tail lag behind the body. */
  #follow(seconds: number): void {
    if (seconds <= 0) return;
    const high = this.size.shoulder * this.#now.front;
    const speed = this.#bob.set ? (high - this.#bob.high) / seconds : 0;
    const push = this.#bob.set
      ? Math.max(-40, Math.min(40, (speed - this.#bob.speed) / seconds))
      : 0;
    this.#bob = { high, speed, set: true };
    this.#ears.swing((push * LAG.ears * SPRING.stiff) / 4, seconds);
    this.#tailUp.swing((-push * LAG.tail * SPRING.stiff) / 4, seconds);
    this.#tailSide.swing(-this.#footing.turning * LAG.sway * SPRING.stiff * 0.5, seconds);
  }

  /** Turns the stance and the feet into the angles of every bone. */
  #bones(onTheSpot: boolean): void {
    const [d, s] = [this.size, this.#now];
    const turning =
      Math.max(-TURNS.most, Math.min(TURNS.most, this.#footing.turning)) * this.#stands;
    // The body hangs between the shoulders and the hips.
    const shoulder = d.shoulder * s.front;
    const hip = d.hip * s.rear;
    const rise = d.shoulder - d.hip;
    const pitch = -Math.asin(
      Math.max(-0.95, Math.min(0.95, (shoulder - hip - rise) / (d.half * 2))),
    );
    const cos = Math.cos(pitch);
    const hung = (shoulder + hip) / 2 + (d.middle - (d.shoulder + d.hip) / 2) * cos;
    const middle = this.#fine ? Math.max(hung, d.deep * CHEST_FLOOR) : hung;
    const body = this.#bone('body');
    const lean = -turning * TURNS.lean * Math.min(1, this.speed / 2);
    body.position.set(0, middle, s.ahead * d.half * 2);
    body.rotation.set(pitch, 0, s.roll + lean);
    // The back: chest and hips turn against each other, and fold toward each other.
    const chest = this.#bone('chest');
    const rump = this.#bone('rump');
    const tips = { chest: s.fold * FOLD.chest, rump: -s.fold * FOLD.hips };
    chest.rotation.set(tips.chest, s.chestTurn + turning * TURNS.chest, 0, 'YXZ');
    rump.rotation.set(tips.rump, s.hipTurn + turning * TURNS.hips, 0, 'YXZ');
    for (const bone of [body, chest, rump]) bone.updateMatrix();
    CHEST.multiplyMatrices(body.matrix, chest.matrix);
    RUMP.multiplyMatrices(body.matrix, rump.matrix);

    this.group.updateMatrix();
    HOME.copy(this.group.matrix).invert();
    LEGS.forEach((leg, i) => {
      const front = i < 2;
      const foot = this.#footing.feet[i];
      if (!foot) return;
      this.#place(foot, i, front, onTheSpot);
      if (front) this.#frontLeg(leg, i, foot, pitch + tips.chest);
      else this.#hindLeg(leg, foot, pitch + tips.rump);
    });

    // The neck and head are aimed from outside, so they stay steady while the body moves.
    const neck = s.neck * 0.95;
    const yaw = s.headYaw + turning * TURNS.head;
    const held = s.chestTurn + turning * TURNS.chest;
    this.#bone('neck').rotation.set(neck - pitch - tips.chest, yaw * 0.4 - held * 0.6, 0);
    this.#bone('head').rotation.set(
      s.headPitch - neck,
      yaw * 0.6 - held * 0.4,
      s.headRoll - lean,
      'YXZ',
    );
    this.#bone('jaw').rotation.x = s.jaw;
    const flop = this.#ears.at;
    this.#bone('earL').rotation.set(-s.ears * 0.5 + flop * 0.5, 0, -s.ears * 0.35 - flop);
    this.#bone('earR').rotation.set(-s.ears * 0.5 + flop * 0.5, 0, s.ears * 0.35 + flop);
    const lids = Math.min(1, s.lids + this.#blink()) * this.#sweep;
    this.#bone('lidL').quaternion.setFromAxisAngle(LID_AXIS.left, lids);
    this.#bone('lidR').quaternion.setFromAxisAngle(LID_AXIS.right, lids);
    for (let i = 0; i < TAIL_LINKS; i++) {
      const late = (i + 1) / TAIL_LINKS;
      const wag =
        Math.sin(this.#wag - i * 0.7) * s.tailWag * (0.5 + i * 0.18) +
        this.#tailSide.at * 0.4 * late +
        this.#kink * (KINK[i] ?? 0);
      const lift =
        (i === 0 ? s.tailLift * 1.1 - 0.25 - (pitch + tips.rump) * 0.8 : s.tailLift * 0.32) +
        this.#tailUp.at * 0.5 * late;
      this.#bone(`tail${i}`).rotation.set(lift, wag, 0, 'YXZ');
    }
    if (d.snarls) this.#lips(s.snarl);
    if (s.tip || s.aside || s.lift || s.leap) this.#toss(body);
  }

  /** Draws the lips back: the teeth wait inside the muzzle until then. */
  #lips(snarl: number): void {
    const bone = this.#bone('snarl');
    const [x, y, z] = snarlAt(this.size);
    bone.position.set(x, y + (1 - snarl) * HIDDEN.up * this.size.skull, z);
    bone.scale.setScalar(HIDDEN.size + (1 - HIDDEN.size) * snarl);
  }

  /** Moves the whole animal off its place, and tips it over onto its side. All bones hang on `body`. */
  #toss(body: Bone): void {
    const { aside, lift, leap, tip } = this.#now;
    const [sin, cos] = [Math.sin(tip), Math.cos(tip)];
    const { y } = body.position;
    // On its side it lies on its ribs, and still over its place.
    body.position.x = aside;
    body.position.y = y * cos + Math.abs(sin) * this.size.wide + lift;
    body.position.z += leap;
    TIP.setFromAxisAngle(AHEAD, tip);
    body.quaternion.premultiply(TIP);
  }

  /** Puts `FOOT` where a paw goes, from the dog: on the ground of the world, or as the pose lays it out. */
  #place(foot: Foot, i: number, front: boolean, onTheSpot: boolean): void {
    const d = this.size;
    if (onTheSpot) FOOT.set(foot.x - this.#spot.x, foot.y, foot.z - this.#spot.z);
    else FOOT.set(foot.x, foot.y, foot.z).applyMatrix4(HOME);
    if (this.#stands > 0.999) return;
    const paw = this.#now.paws[i] ?? { z: 0, y: 0 };
    const high = front ? d.shoulder : d.hip;
    const home = front ? d.half : (hindRest(d)[3]?.[1] ?? 0) - d.half;
    LAID.set(i % 2 === 0 ? d.apart : -d.apart, high * paw.y, home + high * paw.z);
    FOOT.lerp(LAID, 1 - this.#stands);
  }

  /**
   * Turns a leg out to the side toward `FOOT`, and gives how far up and ahead
   * of its top that is, on level ground: `tip` is how far the trunk is tipped.
   */
  #reach(
    upper: Bone,
    trunk: Matrix4,
    tip: number,
    lift: number,
  ): readonly [number, number, number] {
    const top = upper.position;
    REACH.copy(FOOT);
    REACH.y += lift;
    REACH.applyMatrix4(BACK.copy(trunk).invert()).sub(top);
    const out = Math.atan2(REACH.x, Math.max(0.01, -REACH.y));
    TOP.copy(top).applyMatrix4(trunk);
    const down = -Math.hypot(REACH.x, Math.min(0, REACH.y));
    const [sin, cos] = [Math.sin(tip), Math.cos(tip)];
    return [down * cos - REACH.z * sin, down * sin + REACH.z * cos, out];
  }

  /** Bends a front leg to reach `FOOT`. `tip` is how far the chest is tipped forward. */
  #frontLeg(leg: string, i: number, foot: Foot, tip: number): void {
    const d = this.size;
    const upper = this.#bone(`upper${leg}`);
    // The shoulder blade slides over the ribs: up under weight, and forward with the reaching paw.
    const weight = this.#weight[i] ?? 1;
    const far = FOOT.z - d.half;
    const most = BLADE.most * d.shoulder;
    const slides = Math.max(-most, Math.min(most, far * BLADE.along)) * this.#stands;
    const rises = (BLADE.down + (BLADE.up - BLADE.down) * weight) * d.shoulder * this.#stands;
    upper.position.set(
      i % 2 === 0 ? d.apart : -d.apart,
      d.shoulder - d.middle + rises,
      d.half - bendsAt(d) + slides,
    );
    const ankle = d.shoulder * 0.08;
    const lower = d.front[1] - ankle;
    const [down, ahead, out] = this.#reach(upper, CHEST, tip, ankle);
    const top = [0, 0] as const;
    let wrist = [down, ahead] as const;
    let elbow = bend(top, wrist, d.front[0], lower, -1);
    const floor = d.shoulder * ELBOW_FLOOR - TOP.y;
    if (this.#fine && elbow[0] < floor) {
      // Lying or bowing: the elbow rests on the ground behind the shoulder,
      // and the forearm lies from it toward where the paw was wanted.
      const drop = Math.min(d.front[0], Math.max(0, -floor));
      elbow = [-drop, -Math.sqrt(d.front[0] ** 2 - drop ** 2)];
      const long = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]) || 1;
      const share = lower / long;
      wrist = [elbow[0] + (wrist[0] - elbow[0]) * share, elbow[1] + (wrist[1] - elbow[1]) * share];
    }
    const above = wrap(slant(top, elbow) - Math.PI);
    const below = wrap(slant(elbow, wrist) - Math.PI);
    upper.rotation.set(above - tip, 0, out, 'ZYX');
    this.#bone(`lower${leg}`).rotation.x = below - above;
    // The paw stays flat on the ground. In the air it folds back, then reaches out.
    const flat = -below;
    const { folds, reaches } = WRIST;
    this.#bone(`paw${leg}`).rotation.x = foot.lifted
      ? flat + (hangs(foot.swing, folds, reaches) - flat * SWUNG(foot.swing)) * this.#stands
      : flat;
  }

  /** Bends a hind leg to reach `FOOT`. `tip` is how far the hips are tipped forward. */
  #hindLeg(leg: string, foot: Foot, tip: number): void {
    const d = this.size;
    const [r0, r1, r2, r3] = hindRest(d);
    if (!r0 || !r1 || !r2 || !r3) return;
    const upper = this.#bone(`upper${leg}`);
    const [down, ahead, out] = this.#reach(upper, RUMP, tip, 0);
    // Low hips lay the lower leg along the ground.
    const flat = Math.max(0, Math.min(1, (0.9 - this.#now.rear) / 0.5));
    const rest = slant(r2, r3);
    // Behind the hips the heel comes up, and the foot rolls over its toes.
    const trails = Math.max(-0.35, Math.min(0.9, (r3[1] - (FOOT.z + d.half)) / d.hip));
    const swung = foot.lifted ? hangs(foot.swing, TOES.folds, 0) : 0;
    const angle = rest + (Math.PI * 0.52 - rest) * flat + (trails * HEEL + swung) * this.#stands;
    const long = d.hind[2];
    const lowest = d.hip * (this.#fine ? HOCK_FLOOR.fine : HOCK_FLOOR.plain) - TOP.y;
    const hock = [
      Math.max(lowest, down - Math.cos(angle) * long),
      ahead - Math.sin(angle) * long,
    ] as const;
    const knee = bend([0, 0], hock, d.hind[0], d.hind[1], 1);
    const above = wrap(slant([0, 0], knee) - slant(r0, r1));
    const below = wrap(slant(knee, hock) - slant(r1, r2));
    upper.rotation.set(above - tip, 0, out, 'ZYX');
    this.#bone(`lower${leg}`).rotation.x = below - above;
    this.#bone(`paw${leg}`).rotation.x = angle - rest - below;
    // The toes stay flat on the ground, and droop while they swing.
    this.#bone(`toe${leg}`).rotation.x =
      rest - angle + (foot.lifted ? hangs(foot.swing, TOES.folds, TOES.reaches) : 0) * this.#stands;
  }
}

/** How a paw hangs through its swing: folds, then reaches, and is flat at both ends. */
const hangs = (t: number, folds: number, reaches: number): number =>
  Math.sin(Math.PI * Math.min(1, t / 0.75)) * folds * (t < 0.75 ? 1 : 0) +
  Math.sin(Math.PI * Math.max(0, (t - 0.65) / 0.35)) * reaches;

/** How little a paw keeps level with the ground through its swing. */
const SWUNG = (t: number): number => Math.sin(Math.PI * t) * 0.6;

/** Used again and again, so that moving dogs leave nothing behind to clean up. */
const [HOME, BACK, CHEST, RUMP] = [new Matrix4(), new Matrix4(), new Matrix4(), new Matrix4()];
const [TIP, AHEAD] = [new Quaternion(), new Vector3(0, 0, 1)];
const [FOOT, LAID, REACH, TOP] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
