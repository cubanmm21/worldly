/**
 * A goblin in a fight: its body (goblinBody.ts) on the skeleton people
 * have, bent by what it does (goblinDeeds.ts). Its ears and rags lag
 * behind it, and a stone-thrower's sling hangs from its hand.
 *
 * Depends on: three.js, core/fight/foes.ts (type), actor.ts, beast.ts (type),
 * goblinBody.ts, goblinDeeds.ts, goblinGear.ts, figure (figure: its material; poses,
 * skeleton, solve, stance), look.ts, random.ts, work.ts.
 */
import {
  Box3,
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
  type Material,
} from 'three';
import type { Foe } from '../../../core/fight/foes';
import { figureMaterial } from '../figure/figure';
import { PERSON_LIMP } from '../figure/personLimp';
import { cadence } from '../figure/poses';
import { SIDES, sign, type Side } from '../figure/skeleton';
import { Solver } from '../figure/solve';
import { blendStances, createStance } from '../figure/stance';
import type { Look } from '../look';
import { hash } from '../random';
import { groundUnder, Ragdoll, type Limp } from '../ragdoll';
import type { Work } from '../work';
import type { Deed, DeedOptions, Timing } from './actor';
import type { FoeActor } from './beast';
import { goblinLooks, goblinRig, sculptGoblin, SLING } from './goblinBody';
import { BOTH_HANDS, DRUM, rankOf, REACHES, type Rank } from './goblinGear';
import { createExtra, goblinDeed, variantOf, type Extra, type GoblinDeed } from './goblinDeeds';

/** Seconds after a body came to rest in which its ears, and what it held, settle too. */
const SETTLED = 0.6;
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
/** Hips tilted back further than this mean that it lies on its back, in radians. */
const ON_ITS_BACK = -0.9;
/** How long the drum takes to roll away from whoever falls, in seconds. */
const ROLLS = 0.35;
/** How quickly the cord of the sling follows the way it is swung, per second. */
const CORD = 30;

/** A sculpted goblin: its shapes and its paint, which several can share. */
export interface GoblinMould {
  readonly rank: Rank;
  readonly near: BufferGeometry;
  readonly far: BufferGeometry;
  readonly texture: DataTexture;
  readonly relief: DataTexture | null;
  readonly material: Material;
}

/** Sculpts a goblin bit by bit. Its rank is told by the weapon of its body. This is what takes long. */
export function* mouldGoblin(foe: Foe, seed: number, look: Look): Work<GoblinMould> {
  const rank = rankOf(foe.natural);
  const looks = goblinLooks(seed, rank);
  const rig = goblinRig();
  const sculpt = yield* sculptGoblin(rig, looks);
  yield;
  const { geometry, texture, relief, packed } = yield* sculpt.finishSlowly();
  yield;
  const coarse = yield* sculptGoblin(rig, looks, COARSE);
  yield;
  const material = figureMaterial(texture, look, relief);
  return { rank, near: geometry, far: coarse.shape(packed), texture, relief, material };
}

/** Frees a mould, once no goblin uses it any more. */
export function breakMould({ near, far, texture, relief, material }: GoblinMould): void {
  for (const each of [near, far, texture, relief, material]) each?.dispose();
}

/**
 * A goblin from a mould, at once. `seed` says how tall it is and how it moves. Whoever
 * made the mould breaks it in the end, unless the goblin `owns` it.
 */
export function castGoblin(mould: GoblinMould, foe: Foe, seed: number, owns = false): Goblin {
  const scale = (foe.height / CROUCHED) * (1 + (hash(seed, 21) - 0.5) * 2 * VARIES);
  return new Goblin(mould, { scale, self: hash(seed, 22), owns });
}

/** Makes a goblin bit by bit, with a body that is like no other. */
export function* raiseGoblin(foe: Foe, seed: number, look: Look): Work<Goblin> {
  return castGoblin(yield* mouldGoblin(foe, seed, look), foe, seed, true);
}

/** Used again and again, so that moving leaves nothing behind to clean up. */
const [E, Q, P] = [new Euler(0, 0, 0, 'YXZ'), new Quaternion(), new Quaternion()];
const M = new Matrix4();
const C = new Quaternion();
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

/** A goblin. */
export class Goblin implements FoeActor {
  readonly group = new Group();
  speed = 0;
  heightAt: ((x: number, z: number) => number) | null = null;

  /** Its body, which may be thrown off its place while the group stays there. */
  readonly #body = new Group();
  readonly #mould: GoblinMould;
  readonly #owns: boolean;
  readonly #rig = goblinRig();
  readonly #mesh: SkinnedMesh;
  readonly #skeleton: Skeleton;
  readonly #solver: Solver;
  readonly #self: number;
  readonly #scale: number;
  readonly #rank: Rank;
  readonly #holds: Readonly<Record<Side, 'empty' | 'blade'>>;

  #doing: GoblinDeed;
  #options: Required<Omit<DeedOptions, 'already'>> = { variant: 0, from: 0, force: 0.5 };
  #age = 0;
  /** Seconds since its body came to rest, or 0. */
  #rested = 0;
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
  /** How far the drum has rolled off, 0 to 1. */
  #rolled = 0;

  constructor(
    mould: GoblinMould,
    own: { readonly scale: number; readonly self: number; readonly owns: boolean },
  ) {
    const { rank } = mould;
    this.#mould = mould;
    this.#owns = own.owns;
    this.#self = own.self;
    this.#scale = own.scale;
    this.#rank = rank;
    this.#doing = goblinDeed('ready', rank);
    const reach = REACHES[rank];
    const held = reach && { up: reach[0], down: reach[1], box: new Box3() };
    // The sling is held as a blade is, though it hangs from bones of its own.
    this.#holds = {
      L: BOTH_HANDS.has(rank) ? 'blade' : 'empty',
      R: held || rank === 'slinger' ? 'blade' : 'empty',
    };
    this.#stride = own.self;
    const rig = this.#rig;
    this.#body.scale.setScalar(own.scale);
    this.group.add(this.#body);
    this.#body.add(rig.list[0] as Bone);
    this.#skeleton = new Skeleton(
      [...rig.list],
      rig.bind.map((matrix: Matrix4) => matrix.clone().invert()),
    );
    this.#solver = new Solver(rig);
    if (held) this.#solver.held = { L: held, R: held };
    this.#mesh = new SkinnedMesh(mould.near, mould.material);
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
    return this.#mesh.geometry === this.#mould.far;
  }

  set coarse(coarse: boolean) {
    this.#mesh.geometry = coarse ? this.#mould.far : this.#mould.near;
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
    this.#begin(goblinDeed(deed, this.#rank));
    return this.#doing.timing;
  }

  /** Has it do something that no fight asks for (cast/goblinDoings.ts), until told otherwise. */
  keep(doing: GoblinDeed): void {
    this.#doll?.stop();
    this.#begin(doing);
  }

  /** How big it is next to the figure that stances are written for. */
  get scale(): number {
    return this.#scale;
  }

  /** Where the middle of a closed hand is, in the space of the group. */
  handAt(side: Side, out: Vector3): Vector3 {
    const { position, quaternion, scale } = this.#body;
    return out
      .copy(this.#solver.place(`grip${side}`))
      .multiply(scale)
      .applyQuaternion(quaternion)
      .add(position);
  }

  update(seconds: number): void {
    // A body that has come to rest stays as it is: late in a battle most of them do.
    this.#rested = this.#doll?.resting ? this.#rested + seconds : 0;
    if (this.#rested > SETTLED) return;
    this.#time += seconds;
    this.#age += seconds;
    this.#stride = (this.#stride + cadence(this.speed / this.#scale) * seconds) % 1;
    const { then, timing } = this.#doing;
    if (then && this.#age >= timing.lasts) this.#begin(goblinDeed(then, this.#rank));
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
    this.#solver.solve(this.#now, this.#holds);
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
    this.#doll ??= new Ragdoll(this.#rig, LIMP);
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
    if (this.#owns) breakMould(this.#mould);
    this.#skeleton.dispose();
  }

  #begin(doing: GoblinDeed): void {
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
      rank: this.#rank,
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
    if (this.#rank === 'slinger') this.#swing(seconds);
    if (this.#rank === 'drum') this.#roll(seconds);
    if (this.#limp || this.#now.tilt.x < ON_ITS_BACK) this.#drop();
  }

  /** The drum hangs from the hips, and rolls aside and comes to rest upright when nobody holds it up. */
  #roll(seconds: number): void {
    const solver = this.#solver;
    const down = this.#limp || this.#now.tilt.x < ON_ITS_BACK;
    const gone = this.#rolled + (down ? seconds : -seconds) / ROLLS;
    this.#rolled = Math.max(0, Math.min(1, gone));
    const t = this.#rolled * this.#rolled * (3 - 2 * this.#rolled);
    const hips = solver.place('hips');
    P.copy(solver.turn('hips'));
    // From where it hangs to where it comes to rest.
    Q.setFromEuler(E.set(DRUM.lean, 0.7, 0));
    const [x, z] = [hips.x + DRUM.aside, hips.z + 0.1];
    A.set(...DRUM.middle)
      .applyQuaternion(P)
      .add(hips);
    A.lerp(B.set(x, this.#ground()(x, z) + DRUM.half + 0.02, z), t);
    C.copy(P).slerp(Q, t);
    A.sub(B.set(...DRUM.middle).applyQuaternion(C));
    A.sub(hips).applyQuaternion(P.invert());
    solver.shift(DRUM.bone, A.x, A.y, A.z);
    solver.aim(DRUM.bone, C);
  }

  /** What a limp hand held lies flat beside it, rather than in the ground. */
  #drop(): void {
    const solver = this.#solver;
    for (const side of SIDES) {
      if (this.#holds[side] === 'empty') continue;
      A.set(0, 1, 0)
        .applyQuaternion(solver.turn(`grip${side}`))
        .setY(0);
      if (A.lengthSq() < 1e-4) A.set(0, 0, 1);
      A.normalize();
      // Its flat side up: across the way it points is the ground.
      B.set(-A.z, 0, A.x);
      M.makeBasis(DOWN, A, B);
      solver.aim(`grip${side}`, Q.setFromRotationMatrix(M));
    }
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
    const pebble = this.#rig.list[solver.at(SLING[2])];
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
