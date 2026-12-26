/**
 * A scrattling in a fight: its body (scrattlingBody.ts) on the skeleton people
 * have, bent by what it does (scrattlingDeeds.ts). Its ears and rags lag
 * behind it, and a stone-thrower's sling hangs from its hand.
 *
 * Depends on: three.js, core/fight/foes.ts (type), actor.ts, beast.ts (type),
 * scrattlingBody.ts, scrattlingDeeds.ts, figure (figure: its material; poses,
 * skeleton, solve, stance), look.ts, random.ts, work.ts.
 */
import {
  Euler,
  Group,
  Matrix4,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Bone,
  type BufferGeometry,
  type DataTexture,
} from 'three';
import type { Foe } from '../../../core/fight/foes';
import { figureMaterial } from '../figure/figure';
import { PERSON_LIMP } from '../figure/personLimp';
import { cadence } from '../figure/poses';
import { SIDES, sign, type Rig } from '../figure/skeleton';
import { Solver } from '../figure/solve';
import { blendStances, createStance } from '../figure/stance';
import type { Look } from '../look';
import { hash } from '../random';
import { groundUnder, Ragdoll, type Limp } from '../ragdoll';
import type { Work } from '../work';
import type { Deed, DeedOptions, Timing } from './actor';
import type { FoeActor } from './beast';
import { scrattlingLooks, scrattlingRig, sculptScrattling, SLING } from './scrattlingBody';
import {
  createExtra,
  scrattlingDeed,
  variantOf,
  type Extra,
  type ScrattlingDeed,
} from './scrattlingDeeds';

/** How tall it stands in its crouch, ears aside, in metres of the figure it is sculpted as. */
const CROUCHED = 1.3;
/** How much one differs in height from the next, as a share. */
const VARIES = 0.06;
/** The share of points along each side of a shape that one far away has. */
const COARSE = 0.5;
/** How the ears turn when laid back, in radians: back, and down. */
const LAID = { back: 0.95, down: 0.35 } as const;
/** How strongly ears and rags are held, and damped, and how they answer speed and turning. */
const SPRING = { stiff: 90, damped: 8, speed: 0.05, bob: 0.02, most: 0.8 } as const;
/** How quickly the cord of the sling follows the way it is swung, per second. */
const CORD = 30;

/** What it is made of, once sculpted. */
interface Made {
  readonly rig: Rig;
  readonly near: BufferGeometry;
  readonly far: BufferGeometry;
  readonly texture: DataTexture;
  readonly relief: DataTexture | null;
}

/** Makes a scrattling bit by bit. The stone-thrower is told by the weapon of its body. */
export function* raiseScrattling(foe: Foe, seed: number, look: Look): Work<Scrattling> {
  const slinger = foe.natural === 'stones';
  const looks = scrattlingLooks(seed, slinger);
  const rig = scrattlingRig();
  const sculpt = yield* sculptScrattling(rig, looks);
  yield;
  const { geometry, texture, relief, packed } = yield* sculpt.finishSlowly();
  yield;
  const coarse = yield* sculptScrattling(rig, looks, COARSE);
  yield;
  const made = { rig, near: geometry, far: coarse.shape(packed), texture, relief };
  const scale = (foe.height / CROUCHED) * (1 + (hash(seed, 21) - 0.5) * 2 * VARIES);
  return new Scrattling(made, { slinger, scale, self: hash(seed, 22) }, look);
}

/** Used again and again, so that moving leaves nothing behind to clean up. */
const [E, Q, P] = [new Euler(0, 0, 0, 'YXZ'), new Quaternion(), new Quaternion()];
const [A, B, DOWN] = [new Vector3(), new Vector3(), new Vector3(0, -1, 0)];

/** Limp like a person, but with a hump to lie on, a big head, and flat feet. */
const LIMP: Limp = {
  ...PERSON_LIMP,
  points: {
    ...PERSON_LIMP.points,
    hump: { bone: 'chest', at: [0, 0, -0.17], thick: 0.12, mass: 1 },
    skull: { bone: 'head', at: [0, 0.12, 0], thick: 0.18, mass: 1.8 },
    face: { bone: 'head', at: [0, 0.07, 0.2], thick: 0.06, mass: 0.6 },
    ...Object.fromEntries(
      SIDES.map((side) => [`ankle${side}`, { bone: `foot${side}`, thick: 0.08, mass: 1 }]),
    ),
  },
  rods: [
    ...PERSON_LIMP.rods,
    ...['waist', 'heart', 'neck', 'shoulderL', 'shoulderR'].map((name) => ['hump', name] as const),
  ],
};

/** A scrattling. */
export class Scrattling implements FoeActor {
  readonly group = new Group();
  speed = 0;
  heightAt: ((x: number, z: number) => number) | null = null;

  /** Its body, which may be thrown off its place while the group stays there. */
  readonly #body = new Group();
  readonly #made: Made;
  readonly #mesh: SkinnedMesh;
  readonly #skeleton: Skeleton;
  readonly #solver: Solver;
  readonly #self: number;
  readonly #scale: number;
  readonly #slinger: boolean;

  #doing: ScrattlingDeed = scrattlingDeed('ready');
  #options: Required<Omit<DeedOptions, 'already'>> = { variant: 0, from: 0, force: 0.5 };
  #age = 0;
  #time = 0;
  #stride = 0;
  #blend = 1;
  readonly #from = createStance();
  readonly #to = createStance();
  readonly #now = createStance();
  readonly #extraFrom = createExtra();
  readonly #extraTo = createExtra();
  readonly #extra = createExtra();
  /** How far ears and rags lag, and how fast that changes. */
  #loose = { at: 0, speed: 0, high: 0 };
  /** The body as it falls when it is dead, made when it is needed. */
  #doll: Ragdoll | null = null;
  readonly #cord = new Vector3(0, -1, 0);

  constructor(
    made: Made,
    own: { readonly slinger: boolean; readonly scale: number; readonly self: number },
    look: Look,
  ) {
    this.#made = made;
    this.#self = own.self;
    this.#scale = own.scale;
    this.#slinger = own.slinger;
    this.#stride = own.self;
    const { rig } = made;
    this.#body.scale.setScalar(own.scale);
    this.group.add(this.#body);
    this.#body.add(rig.list[0] as Bone);
    this.#skeleton = new Skeleton(
      [...rig.list],
      rig.bind.map((matrix: Matrix4) => matrix.clone().invert()),
    );
    this.#solver = new Solver(rig);
    this.#mesh = new SkinnedMesh(made.near, figureMaterial(made.texture, look, made.relief));
    this.#mesh.castShadow = true;
    this.#mesh.receiveShadow = true;
    // Wide enough for any leap, so that it never vanishes at the edge of the view.
    this.#mesh.boundingSphere = new Sphere(new Vector3(0, 0.7, 0), 2);
    this.#body.add(this.#mesh);
    this.#mesh.bind(this.#skeleton, new Matrix4());
    this.#write();
    blendStances(this.#now, this.#to, this.#to, 0);
    Object.assign(this.#extra, this.#extraTo);
    this.update(0);
  }

  get coarse(): boolean {
    return this.#mesh.geometry === this.#made.far;
  }

  set coarse(coarse: boolean) {
    this.#mesh.geometry = coarse ? this.#made.far : this.#made.near;
  }

  get triangles(): number {
    return (this.#mesh.geometry.index?.count ?? 0) / 3;
  }

  do(deed: Deed, options: DeedOptions = {}): Timing {
    this.#options = {
      variant: variantOf(deed, options),
      from: options.from ?? 0,
      force: options.force ?? 0.5,
    };
    if (deed === 'dead' || deed === 'downed') this.#goLimp(options.already === true);
    else this.#doll?.stop();
    this.#begin(scrattlingDeed(deed));
    return this.#doing.timing;
  }

  update(seconds: number): void {
    this.#time += seconds;
    this.#age += seconds;
    this.#stride = (this.#stride + cadence(this.speed / this.#scale) * seconds) % 1;
    const { then, timing } = this.#doing;
    if (then && this.#age >= timing.lasts) this.#begin(scrattlingDeed(then));
    this.#blend = Math.min(1, this.#blend + seconds / this.#doing.blend);
    this.#write();
    const t = this.#blend * this.#blend * (3 - 2 * this.#blend);
    blendStances(this.#now, this.#from, this.#to, t);
    for (const key of Object.keys(this.#extra) as (keyof Extra)[]) {
      this.#extra[key] = this.#extraFrom[key] + (this.#extraTo[key] - this.#extraFrom[key]) * t;
    }
    const { aside, lift, leap, turn } = this.#extra;
    if (this.#limp) {
      this.#body.position.set(0, 0, 0);
      this.#body.rotation.set(0, 0, 0);
    } else {
      this.#body.position.set(aside, lift, leap).multiplyScalar(this.#scale);
      this.#body.rotation.y = turn;
    }
    this.#solver.solve(this.#now, { L: 'empty', R: this.#slinger ? 'blade' : 'empty' });
    if (this.#doll?.shows) {
      this.#doll.update(seconds, this.#ground(), this.#scale);
      this.#doll.apply(this.#solver);
    }
    this.#follow(seconds);
    if (!this.#limp) this.#level();
  }

  /** Whether nothing holds its body up. */
  get #limp(): boolean {
    return this.#doll?.limp === true;
  }

  /** Lets go of the body, wherever it is. */
  #goLimp(already: boolean): void {
    if (this.#limp) return;
    this.#doll ??= new Ragdoll(this.#made.rig, LIMP);
    const { position, quaternion } = this.#body;
    const at = position.clone().divideScalar(this.#scale);
    const { from, force } = this.#options;
    this.#doll.start(
      this.#solver,
      { from, force, self: this.#self },
      new Matrix4().compose(at, quaternion, new Vector3(1, 1, 1)),
    );
    if (already) this.#doll.settle(this.#ground(), this.#scale);
  }

  #ground(): (x: number, z: number) => number {
    return groundUnder(this.group, this.heightAt, this.#scale);
  }

  dispose(): void {
    this.#made.near.dispose();
    this.#made.far.dispose();
    this.#made.texture.dispose();
    this.#made.relief?.dispose();
    const { material } = this.#mesh;
    for (const each of Array.isArray(material) ? material : [material]) each.dispose();
    this.#skeleton.dispose();
  }

  #begin(doing: ScrattlingDeed): void {
    // From wherever the body is now, even halfway through another blend.
    blendStances(this.#from, this.#now, this.#now, 0);
    Object.assign(this.#extraFrom, this.#extra);
    // A whole turn is no turn.
    this.#extraFrom.turn -= Math.round(this.#extraFrom.turn / (Math.PI * 2)) * Math.PI * 2;
    this.#doing = doing;
    this.#age = 0;
    this.#blend = 0;
  }

  /** Writes what it is doing into the stance it is on its way to. */
  #write(): void {
    Object.assign(this.#extraTo, createExtra());
    this.#doing.write(this.#to, this.#extraTo, {
      ...this.#options,
      age: this.#age,
      time: this.#time,
      stride: this.#stride,
      speed: this.speed / this.#scale,
      self: this.#self,
      slinger: this.#slinger,
    });
    const beat = this.#time / 2.7 + this.#self * 5;
    if ((beat % 1) * 2.7 < 0.1) this.#to.lids = 1;
  }

  /** What hangs on it: jaw, ears, rags, and sling. */
  #follow(seconds: number): void {
    const solver = this.#solver;
    solver.bend('beard', Q.setFromEuler(E.set(this.#extra.jaw, 0, 0)));

    const loose = this.#loose;
    const high = this.#extra.lift + this.#now.hips.y;
    const rises = seconds > 0 ? Math.max(-6, Math.min(6, (high - loose.high) / seconds)) : 0;
    loose.high = high;
    const steps = Math.ceil(seconds / 0.01);
    for (let i = 0; i < steps; i++) {
      const dt = seconds / steps;
      const push = (this.speed * SPRING.speed + rises * SPRING.bob * 6) * SPRING.stiff;
      loose.speed += (push - loose.at * SPRING.stiff - loose.speed * SPRING.damped) * dt;
      loose.at = Math.max(-SPRING.most, Math.min(SPRING.most, loose.at + loose.speed * dt));
    }
    for (const side of SIDES) {
      const s = sign(side);
      const back = this.#extra.ears * LAID.back + loose.at * 0.5;
      const down = this.#extra.ears * LAID.down + loose.at * 0.5;
      solver.bend(`lockA${side}`, Q.setFromEuler(E.set(0, s * back, -s * down)));
    }
    // The flaps hang straight down whatever the hips do, a little behind when it runs.
    P.copy(solver.turn('hips')).invert();
    A.set(0, 1, 0).applyQuaternion(solver.turn('hips'));
    const tilt = this.#limp ? Math.atan2(A.z, A.y) : this.#now.tilt.x;
    for (const [bone, sway] of [
      ['skirtA0', 0.12],
      ['skirtA4', 0.3],
    ] as const) {
      const bowed = Math.max(-0.5, Math.min(1.2, tilt));
      solver.bend(bone, Q.setFromEuler(E.set(-bowed * 0.8 + loose.at * sway * 2 + sway, 0, 0)));
    }
    if (this.#slinger) this.#swing(seconds);
  }

  /** Hangs the sling from the right hand, and points it the way it is swung. */
  #swing(seconds: number): void {
    const solver = this.#solver;
    const { slingX, slingY, slingZ, stone } = this.#extra;
    A.set(slingX, slingY, slingZ).normalize();
    if (seconds > 0) this.#cord.lerp(A, 1 - Math.exp(-seconds * CORD));
    else this.#cord.copy(A);
    this.#cord.normalize();
    P.copy(solver.turn('chest')).invert();
    A.copy(solver.place('gripR')).sub(solver.place('chest')).applyQuaternion(P);
    solver.shift(SLING[0], A.x, A.y, A.z);
    solver.aim(SLING[0], Q.setFromUnitVectors(DOWN, this.#cord));
    // The lower half hangs a little behind.
    B.copy(this.#cord).lerp(DOWN, 0.16).normalize();
    solver.aim(SLING[1], Q.setFromUnitVectors(DOWN, B));
    const pebble = this.#made.rig.list[solver.at(SLING[2])];
    pebble?.scale.setScalar(stone > 0.5 ? 1 : 0.0001);
  }

  /** On uneven land, tips the body with the slope under it. */
  #level(): void {
    if (!this.heightAt) return;
    const { x, z } = this.group.position;
    const facing = this.group.rotation.y;
    const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
    const reach = 0.2;
    const ahead =
      this.heightAt(x + sin * reach, z + cos * reach) -
      this.heightAt(x - sin * reach, z - cos * reach);
    this.#body.rotation.x = -Math.atan2(ahead, reach * 2) * 0.7;
  }
}
