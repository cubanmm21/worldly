/**
 * Lets a body go limp: from the pose it is in, it falls as its weight and the last
 * blow make it, and comes to rest on the ground. Any skeleton can have it. What
 * differs between bodies is a list (`Limp`): a few heavy points on the bones, what
 * keeps them together, and how far each joint gives.
 *
 * The points move by Verlet steps, and are then put right a few times each step
 * ("position based dynamics", Jakobsen 2001): rods keep their length, joints stay
 * within their reach, and nothing sinks into the ground. The bones follow the points.
 * Everything is in the space of the skeleton, in metres and seconds.
 *
 * Depends on: three.js, figure/skeleton.ts, figure/solve.ts.
 */
import { Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';
import type { BoneName, Rig } from './figure/skeleton';
import type { Solver } from './figure/solve';

type Triple = readonly [number, number, number];

/** A heavy point on a bone. */
export interface LimpPoint {
  readonly bone: BoneName;
  /** Its place on the bone. */
  readonly at?: Triple;
  /** How thick the body is around it, which is how high it rests above the ground. */
  readonly thick: number;
  readonly mass: number;
}

/** How a bone follows the points. Bones are listed parents first. */
export type LimpBone =
  /** Its points lie wide enough apart to say all about how it is turned: two lines between groups of them. */
  | {
      readonly bone: BoneName;
      readonly lines: readonly [Line, Line];
      /** Whether it comes off its parent, like a sword from a hand. */
      readonly loose?: boolean;
    }
  /** It points from one to the other, and turns with its parent otherwise. */
  | {
      readonly bone: BoneName;
      readonly from: string;
      readonly to: string;
      /** The end of the next bone: the joint between them bends about X, so this bone turns to allow it. */
      readonly bends?: { readonly end: string; readonly way: 1 | -1 };
    };
/** From the middle of some points to the middle of others. */
export type Line = readonly [from: readonly string[], to: readonly string[]];

/** What a body is made of when it is limp. */
export interface Limp {
  readonly points: Readonly<Record<string, LimpPoint>>;
  readonly bones: readonly LimpBone[];
  /** Points that keep their distance. */
  readonly rods: readonly (readonly [string, string])[];
  /** Points that may come only so close, or so far apart, as a share of their distance at rest. */
  readonly reach: readonly {
    readonly between: readonly [string, string];
    readonly least?: number;
    readonly most?: number;
  }[];
  /** Points that keep out of each other, in metres. */
  readonly apart: readonly (readonly [string, string, number])[];
  /** Joints that lean at most so far from a way, given in the space of a bone with `lines`, in radians. */
  readonly cones: readonly {
    readonly bone: BoneName;
    readonly from: string;
    readonly to: string;
    readonly way: Triple;
    readonly most: number;
  }[];
  /** Knees and elbows: three points, and whether the joint goes ahead (1) or behind (-1) as `bone` sees it. */
  readonly hinges: readonly {
    readonly bone: BoneName;
    readonly joint: readonly [string, string, string];
    readonly way: 1 | -1;
  }[];
  /** Points that muscles still hold apart for a moment, and for how long, in seconds. */
  readonly tone: readonly (readonly [string, string, number])[];
  /** Points a blow pushes, and how much of it each takes. */
  readonly struck: Readonly<Record<string, number>>;
  /** What tips it onto its side, for those with four legs: speeds away from that side, in metres a second. */
  readonly tips?: Readonly<Record<string, number>>;
}

/** The last blow. */
export interface LastBlow {
  /** Where it came from, as the one struck sees it, in radians: 0 is the front, positive is the left. */
  readonly from: number;
  /** How hard, 0 to 1. */
  readonly force: number;
  /** A number of their own, 0 to 1, so that no two fall alike. */
  readonly self: number;
}

/** How hard a limp body falls, in metres per second squared. */
const GRAVITY = 9.8;
/** The length of one step, in seconds, and how often everything is put right in it. */
const STEP = 1 / 90;
const ROUNDS = 7;
/** The most steps in one frame. After a longer gap it only falls a little slower. */
const MOST_STEPS = 9;
/** The share of its speed a point loses in a second in the air, and in one step on the ground. */
const DRAG = 0.9;
/** How much more once it is down, and when that begins and is whole, in seconds, so that nobody rolls on and on. */
const CALM = { much: 6, from: 0.5, to: 1.1 };
const GRIP = 0.3;
/** The speed a blow gives, at least and for its force, and how much of it goes up, in metres a second. */
const PUSH = { least: 0.7, force: 2.6, up: 0.35, aside: 0.45 };
/** The fastest a point can go, in metres a second. */
const FASTEST = 7;
/** How long somebody takes to gather themselves before they move again, in seconds. */
const GATHERS = 0.45;
/** Slower than this for so long, it rests, and is not worked out any more. */
const REST = { speed: 0.05, seconds: 0.35, latest: 5 };
/** How strongly joints are put right each round. */
const FIRM = 0.6;
/**
 * How much of what puts a joint right gives it no speed. Without this, joints at
 * their limit work like springs, and throw a body back into the air.
 */
const DEAD = 0.85;
/** How strongly muscles still hold at first. */
const TONE = 0.35;
/** From this bend on, in radians, a hinge turns the bone above it. */
const BENT = { from: 0.12, to: 0.45 };
/** Room between the ground and a body lying on it, so that they do not flicker. */
const SKIN = 0.004;

const UP = new Vector3(0, 1, 0);
const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const D = new Vector3();
const N = new Vector3();
const Q = new Quaternion();
const R = new Quaternion();
const M = new Matrix4();

interface Rod {
  readonly a: number;
  readonly b: number;
  readonly least: number;
  readonly most: number;
  readonly firm: number;
}
interface Frame {
  readonly lines: readonly (readonly [readonly number[], readonly number[]])[];
  /** How the two lines lie on the bone at rest, turned back. */
  readonly rest: Quaternion;
  /** What the pose it began in differs from that. */
  readonly off: Quaternion;
  readonly turn: Quaternion;
}

/** The ground of the world, in the space of something that stands on it, shown `size` times life. */
export function groundUnder(
  group: Object3D,
  heightAt: ((x: number, z: number) => number) | null,
  size = 1,
): (x: number, z: number) => number {
  if (!heightAt) return () => 0;
  const { position, rotation } = group;
  const [sin, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
  return (x, z) =>
    (heightAt(position.x + (x * cos + z * sin) * size, position.z + (z * cos - x * sin) * size) -
      position.y) /
    size;
}

/** A body that can go limp. */
export class Ragdoll {
  readonly #limp: Limp;
  readonly #rig: Rig;
  readonly #names: readonly string[];
  readonly #thick: readonly number[];
  readonly #light: readonly number[];
  readonly #rods: readonly Rod[];
  readonly #frames = new Map<BoneName, Frame>();
  /** Where the points are, and were a step ago. */
  readonly #now: Vector3[];
  readonly #was: Vector3[];
  /** How each bone was turned on its parent when it began. */
  readonly #local = new Map<BoneName, Quaternion>();
  /** Where bones that come loose belong. */
  readonly #homes = new Map<Bone, Vector3>();
  #tone: { a: number; b: number; far: number; lasts: number }[] = [];
  #age = 0;
  #left = 0;
  #still = 0;
  #state: 'off' | 'falling' | 'resting' | 'leaving' = 'off';
  /** How each bone lay when the body came back to life, and where those that move were. */
  #lay: {
    readonly bone: BoneName;
    readonly turn: Quaternion;
    readonly at: Vector3 | null;
    readonly home: Vector3 | null;
  }[] = [];

  constructor(rig: Rig, limp: Limp) {
    this.#limp = limp;
    this.#rig = rig;
    this.#names = Object.keys(limp.points);
    const points = Object.values(limp.points);
    this.#thick = points.map(({ thick }) => thick);
    this.#light = points.map(({ mass }) => 1 / mass);
    const rest = points.map(({ bone, at = [0, 0, 0] }) =>
      new Vector3(...at).applyMatrix4(this.#bind(bone)),
    );
    this.#now = rest.map((point) => point.clone());
    this.#was = rest.map((point) => point.clone());
    const far = (a: number, b: number): number =>
      (rest[a] as Vector3).distanceTo(rest[b] as Vector3);
    const pair = ([a, b]: readonly [string, string]): { a: number; b: number } => ({
      a: this.#at(a),
      b: this.#at(b),
    });
    this.#rods = [
      ...limp.reach.map(({ between, least = 0, most = Infinity }) => {
        const { a, b } = pair(between);
        const length = far(a, b);
        return { a, b, least: least * length, most: most * length, firm: FIRM };
      }),
      ...limp.apart.map(([a, b, least]) => ({
        ...pair([a, b]),
        least,
        most: Infinity,
        firm: FIRM,
      })),
      // Last, because these count most.
      ...limp.rods.map((rod) => {
        const { a, b } = pair(rod);
        const length = far(a, b);
        return { a, b, least: length, most: length, firm: 1 };
      }),
    ];
    for (const bone of limp.bones) {
      if (!('lines' in bone)) continue;
      const lines = bone.lines.map(
        ([from, to]) =>
          [from.map((name) => this.#at(name)), to.map((name) => this.#at(name))] as const,
      );
      const frame: Frame = {
        lines,
        rest: new Quaternion(),
        off: new Quaternion(),
        turn: new Quaternion(),
      };
      this.#frames.set(bone.bone, frame);
      Q.setFromRotationMatrix(M.extractRotation(this.#bind(bone.bone)));
      this.#lie(frame, R);
      frame.rest.copy(R).invert().multiply(Q);
    }
  }

  /** Whether the body is limp now. */
  get limp(): boolean {
    return this.#state === 'falling' || this.#state === 'resting';
  }

  /** Whether it still has a say in how the bones are: also for a moment after it was limp. */
  get shows(): boolean {
    return this.#state !== 'off';
  }

  /** Whether it has come to rest. */
  get resting(): boolean {
    return this.#state === 'resting';
  }

  /** Where one of its points is, for measuring. */
  point(name: string): Vector3 {
    return this.#now[this.#at(name)] as Vector3;
  }

  /**
   * Lets go, from the pose the bones are in. `moved` is where the skeleton was put
   * by the pose, if it was, in the space the body falls in.
   */
  start(solver: Solver, { from, force, self }: LastBlow, moved?: Matrix4): void {
    this.#state = 'falling';
    this.#age = this.#left = this.#still = 0;
    const turned = new Quaternion();
    if (moved) turned.setFromRotationMatrix(M.extractRotation(moved));
    Object.values(this.#limp.points).forEach(({ bone, at = [0, 0, 0] }, i) => {
      const now = this.#now[i] as Vector3;
      now
        .set(...at)
        .applyQuaternion(solver.turn(bone))
        .add(solver.place(bone));
      if (moved) now.applyMatrix4(moved);
    });
    for (const { bone } of this.#limp.bones) {
      const i = solver.at(bone);
      const own = (this.#rig.list[i] as Bone).quaternion;
      this.#local.set(bone, own.clone());
      const frame = this.#frames.get(bone);
      if (!frame) continue;
      const node = this.#rig.list[i] as Bone;
      if (!this.#homes.has(node)) this.#homes.set(node, node.position.clone());
      frame.off.identity();
      this.#turn(frame);
      Q.copy(turned).multiply(solver.turn(bone));
      frame.off.copy(frame.turn).invert().multiply(Q);
      frame.turn.copy(Q);
    }
    this.#tone = this.#limp.tone.map(([a, b, lasts], i) => {
      const pair = { a: this.#at(a), b: this.#at(b) };
      const far = (this.#now[pair.a] as Vector3).distanceTo(this.#now[pair.b] as Vector3);
      // One side gives way before the other.
      const own = (self * 7.3 + i * 0.5) % 1;
      return { ...pair, far, lasts: lasts * (0.35 + own * 1.1) };
    });
    // Pushed away from the blow, and always a little to one side: nobody falls quite straight.
    const speed = PUSH.least + PUSH.force * force;
    const aside = (self < 0.5 ? -1 : 1) * PUSH.aside * (0.5 + Math.abs(self - 0.5));
    const push = A.set(
      -Math.sin(from) + aside * Math.cos(from),
      PUSH.up * force,
      -Math.cos(from) - aside * Math.sin(from),
    ).multiplyScalar(speed * STEP);
    // Away from the side that was hit, or either way.
    const side = Math.abs(Math.sin(from)) > 0.35 ? -Math.sign(Math.sin(from)) : self < 0.5 ? -1 : 1;
    this.#names.forEach((name, i) => {
      const share = this.#limp.struck[name] ?? 0;
      const was = (this.#was[i] as Vector3).copy(this.#now[i] as Vector3);
      was.addScaledVector(push, -share);
      was.x -= side * (this.#limp.tips?.[name] ?? 0) * STEP;
    });
  }

  /** The body is held by its pose again, and gathers itself for a moment first. */
  stop(): void {
    if (!this.limp) return;
    this.#state = 'leaving';
    this.#age = 0;
    this.#lay = this.#limp.bones.map((part, i) => {
      const bone = this.#rig.list[this.#rig.index[part.bone] ?? 0] as Bone;
      const isLoose = 'loose' in part && part.loose === true;
      return {
        bone: part.bone,
        turn: bone.quaternion.clone(),
        at: i === 0 || isLoose ? bone.position.clone() : null,
        home: isLoose ? (this.#homes.get(bone) ?? null) : null,
      };
    });
    for (const [bone, home] of this.#homes) bone.position.copy(home);
  }

  /**
   * Moves it on. `ground` is the height of the ground in the space of the skeleton,
   * and `size` how much larger than life that space is shown.
   */
  update(seconds: number, ground: (x: number, z: number) => number, size = 1): void {
    if (this.#state === 'leaving') {
      this.#age += seconds;
      if (this.#age >= GATHERS) {
        this.#state = 'off';
        for (const [bone, home] of this.#homes) bone.position.copy(home);
      }
    }
    if (this.#state !== 'falling') return;
    this.#left += seconds;
    let steps = 0;
    while (this.#left >= STEP) {
      this.#left -= STEP;
      if (++steps > MOST_STEPS) {
        this.#left = 0;
        break;
      }
      if (this.#step(ground, size)) return;
    }
  }

  /** Falls to the end at once, for someone who has been lying there. */
  settle(ground: (x: number, z: number) => number, size = 1): void {
    while (this.#state === 'falling') this.#step(ground, size);
  }

  /** Turns the bones to where the points are. */
  apply(solver: Solver): void {
    if (this.#state === 'off') return;
    if (this.#state === 'leaving') {
      this.#gather(solver);
      return;
    }
    for (const frame of this.#frames.values()) this.#turn(frame);
    const root = this.#limp.bones[0];
    for (const part of this.#limp.bones) {
      const frame = this.#frames.get(part.bone);
      if (frame) {
        if (part === root) {
          solver.bend(part.bone, frame.turn);
          this.#hang(solver, part.bone);
        } else {
          solver.aim(part.bone, frame.turn);
          if ('loose' in part && part.loose) this.#hang(solver, part.bone);
        }
        continue;
      }
      if ('lines' in part) continue;
      // As it hung on its parent when it began, and from there the shortest way to its point.
      solver.bend(part.bone, this.#local.get(part.bone) ?? Q.identity());
      const [a, b] = [this.point(part.from), this.point(part.to)];
      const { at = [0, 0, 0] } = this.#limp.points[part.to] as LimpPoint;
      const own = this.#reach(part, at, A);
      const turn = Q.copy(solver.turn(part.bone));
      own.applyQuaternion(turn).normalize();
      const aim = B.copy(b).sub(a).normalize();
      turn.premultiply(R.setFromUnitVectors(own, aim));
      if (part.bends) this.#twist(turn, aim, b, part.bends);
      solver.aim(part.bone, turn);
    }
  }

  /** From how it lay to what its pose says by now. */
  #gather(solver: Solver): void {
    const t = Math.min(1, this.#age / GATHERS);
    const share = t * t * (3 - 2 * t);
    for (const { bone, turn, at, home } of this.#lay) {
      const own = this.#rig.list[solver.at(bone)] as Bone;
      if (at) {
        // Poses move the hips, but not what is held: that goes back to where it belongs.
        const to = A.copy(at).lerp(home ?? own.position, share);
        solver.shift(bone, to.x, to.y, to.z);
      }
      solver.bend(bone, Q.copy(turn).slerp(own.quaternion, share));
    }
  }

  /** From the point a bone begins at to the one it aims for, on the bone at rest. */
  #reach(part: { bone: BoneName; from: string; to: string }, at: Triple, out: Vector3): Vector3 {
    const { bone, at: start = [0, 0, 0] } = this.#limp.points[part.from] as LimpPoint;
    const to = this.#limp.points[part.to] as LimpPoint;
    M.copy(this.#bind(part.bone)).invert();
    out.set(...at).applyMatrix4(this.#bind(to.bone));
    C.set(...start).applyMatrix4(this.#bind(bone));
    return out.applyMatrix4(M).sub(C.applyMatrix4(M));
  }

  /** Turns a bone about itself, so that the joint at its end bends the way it is made to. */
  #twist(
    turn: Quaternion,
    aim: Vector3,
    b: Vector3,
    { end, way }: { end: string; way: 1 | -1 },
  ): void {
    const lower = C.copy(this.point(end)).sub(b).normalize();
    const across = N.crossVectors(aim, lower).multiplyScalar(way);
    const bent = Math.asin(Math.min(1, across.length()));
    if (bent < BENT.from) return;
    across.normalize();
    const side = D.set(1, 0, 0).applyQuaternion(turn);
    side.addScaledVector(aim, -side.dot(aim)).normalize();
    const angle = Math.atan2(C.crossVectors(side, across).dot(aim), side.dot(across));
    const share = Math.min(1, (bent - BENT.from) / (BENT.to - BENT.from));
    turn.premultiply(R.setFromAxisAngle(aim, angle * share));
  }

  /** Puts the root, or a bone that came loose, where its own points are. */
  #hang(solver: Solver, name: BoneName): void {
    const frame = this.#frames.get(name) as Frame;
    const own = [...new Set(frame.lines.flat(2))];
    M.copy(this.#bind(name)).invert();
    const at = D.set(0, 0, 0);
    for (const i of own) {
      const { bone, at: spot = [0, 0, 0] } = this.#limp.points[this.#names[i] ?? ''] as LimpPoint;
      A.set(...spot)
        .applyMatrix4(this.#bind(bone))
        .applyMatrix4(M)
        .applyQuaternion(frame.turn);
      at.add(this.#now[i] as Vector3).sub(A);
    }
    at.divideScalar(own.length);
    const up = this.#rig.parents[solver.at(name)] ?? -1;
    if (up >= 0) {
      at.sub(solver.places[up] as Vector3);
      at.applyQuaternion(Q.copy(solver.turns[up] as Quaternion).invert());
    }
    solver.shift(name, at.x, at.y, at.z);
  }

  /** One step. Returns whether it has come to rest. */
  #step(ground: (x: number, z: number) => number, size: number): boolean {
    this.#age += STEP;
    const calm = Math.max(0, Math.min(1, (this.#age - CALM.from) / (CALM.to - CALM.from)));
    const keep = Math.exp(-(DRAG + CALM.much * calm) * STEP);
    const fall = (GRAVITY / size) * STEP * STEP;
    const most = (FASTEST / size) * STEP;
    this.#now.forEach((now, i) => {
      const was = this.#was[i] as Vector3;
      A.copy(now).sub(was).multiplyScalar(keep).clampLength(0, most);
      was.copy(now);
      now.add(A);
      now.y -= fall;
    });
    for (let round = 0; round < ROUNDS; round++) {
      for (const { a, b, far, lasts } of this.#tone) {
        const held = TONE * (1 - this.#age / lasts);
        if (held > 0) this.#keep(a, b, far, far, held / 2);
      }
      this.#lean();
      for (const { a, b, least, most: longest, firm } of this.#rods) {
        this.#keep(a, b, least, longest, firm);
      }
      this.#now.forEach((now, i) => {
        const least = ground(now.x, now.z) + (this.#thick[i] ?? 0) + SKIN;
        if (now.y < least) now.y = least;
      });
    }
    let fastest = 0;
    this.#now.forEach((now, i) => {
      const was = this.#was[i] as Vector3;
      if (now.y <= ground(now.x, now.z) + (this.#thick[i] ?? 0) + SKIN * 1.5) {
        // It drags over the ground, and does not bounce.
        was.x += (now.x - was.x) * GRIP;
        was.z += (now.z - was.z) * GRIP;
        if (now.y > was.y) was.y = now.y;
      }
      fastest = Math.max(fastest, now.distanceTo(was) / STEP);
    });
    this.#still = fastest * size < REST.speed ? this.#still + STEP : 0;
    if (this.#still > REST.seconds || this.#age > REST.latest) this.#state = 'resting';
    return this.#state === 'resting';
  }

  /** Keeps two points no closer and no further than they should be. */
  #keep(a: number, b: number, least: number, most: number, firm: number): void {
    const [from, to] = [this.#now[a] as Vector3, this.#now[b] as Vector3];
    const line = A.copy(to).sub(from);
    const far = line.length();
    if ((far >= least && far <= most) || far < 1e-6) return;
    const wrong = far < least ? far - least : far - most;
    const [one, other] = [this.#light[a] ?? 1, this.#light[b] ?? 1];
    line.multiplyScalar((wrong * firm) / (far * (one + other)));
    from.addScaledVector(line, one);
    to.addScaledVector(line, -other);
    if (firm >= 1) return;
    this.#was[a]?.addScaledVector(line, one * DEAD);
    this.#was[b]?.addScaledVector(line, -other * DEAD);
  }

  /** Brings joints back within what they allow. */
  #lean(): void {
    for (const frame of this.#frames.values()) this.#turn(frame);
    for (const { bone, from, to, way, most } of this.#limp.cones) {
      const { turn } = this.#frames.get(bone) as Frame;
      const [a, b] = [this.point(from), this.point(to)];
      const line = A.copy(b).sub(a);
      const far = line.length();
      line.divideScalar(far || 1);
      const middle = B.set(...way)
        .normalize()
        .applyQuaternion(turn);
      const cos = line.dot(middle);
      if (cos >= Math.cos(most)) continue;
      const out = line.addScaledVector(middle, -cos);
      if (out.lengthSq() < 1e-8) continue;
      out.normalize().multiplyScalar(Math.sin(most)).addScaledVector(middle, Math.cos(most));
      out.multiplyScalar(far).add(a).sub(b);
      this.#shift(from, to, out);
    }
    for (const { bone, joint, way } of this.#limp.hinges) {
      const { turn } = this.#frames.get(bone) as Frame;
      const [top, middle, end] = joint.map((name) => this.point(name)) as [
        Vector3,
        Vector3,
        Vector3,
      ];
      const line = A.copy(end).sub(top).normalize();
      const ahead = B.crossVectors(line, C.set(1, 0, 0).applyQuaternion(turn));
      // With the limb straight out to the side, either way is as good.
      const sure = ahead.length();
      if (sure < 0.25) continue;
      ahead.multiplyScalar(way / sure);
      const out = C.copy(middle).sub(top).dot(ahead);
      if (out >= 0) continue;
      ahead.multiplyScalar(-out * FIRM * sure);
      for (const [point, name, share] of [
        [middle, joint[1], 0.5],
        [top, joint[0], -0.25],
        [end, joint[2], -0.25],
      ] as const) {
        point.addScaledVector(ahead, share);
        this.#was[this.#at(name)]?.addScaledVector(ahead, share * DEAD);
      }
    }
  }

  /** Moves two points against each other. */
  #shift(from: string, to: string, by: Vector3): void {
    const [a, b] = [this.#at(from), this.#at(to)];
    const [one, other] = [this.#light[a] ?? 1, this.#light[b] ?? 1];
    const share = (FIRM * 0.5) / (one + other);
    for (const [i, much] of [
      [b, other * share],
      [a, -one * share],
    ] as const) {
      this.#now[i]?.addScaledVector(by, much);
      this.#was[i]?.addScaledVector(by, much * DEAD);
    }
  }

  /** Works out how a bone is turned from its lines. */
  #turn(frame: Frame): void {
    this.#lie(frame, frame.turn);
    frame.turn.multiply(frame.rest).multiply(frame.off);
  }

  /** The turn of the two lines themselves. */
  #lie({ lines }: Frame, out: Quaternion): void {
    const [first, second] = lines;
    if (!first || !second) return;
    const x = this.#line(first, A).normalize();
    const y = this.#line(second, B);
    y.addScaledVector(x, -y.dot(x));
    // Never without a second line, even when the body is folded flat.
    if (y.lengthSq() < 1e-8) y.copy(UP).addScaledVector(x, -x.y);
    y.normalize();
    out.setFromRotationMatrix(M.makeBasis(x, y, C.crossVectors(x, y)));
  }

  #line([from, to]: readonly [readonly number[], readonly number[]], out: Vector3): Vector3 {
    out.set(0, 0, 0);
    for (const i of to) out.addScaledVector(this.#now[i] as Vector3, 1 / to.length);
    for (const i of from) out.addScaledVector(this.#now[i] as Vector3, -1 / from.length);
    return out;
  }

  #at(name: string): number {
    const i = this.#names.indexOf(name);
    if (i < 0) throw new Error(`A limp body has no point called "${name}".`);
    return i;
  }

  #bind(bone: BoneName): Matrix4 {
    const bind = this.#rig.bind[this.#rig.index[bone] ?? -1];
    if (!bind) throw new Error(`A limp body has no bone called "${bone}".`);
    return bind;
  }
}
