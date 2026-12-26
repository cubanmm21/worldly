/**
 * Cloth, hair, and charms that move by themselves. Cloaks and long hair are
 * chains of points that fall, trail behind, and settle. Skirts are pushed
 * aside by the legs and swing back.
 *
 * Everything happens in the space of the figure, so moving or turning the
 * whole figure can never tear the cloth. Trailing comes from its speed.
 *
 * Depends on: three.js, skeleton.ts, solve.ts.
 */
import { Quaternion, Vector3 } from 'three';
import {
  CLOAK_COLUMNS,
  CLOAK_LINK,
  CLOAK_ROWS,
  JOINT,
  SIDES,
  SKIRT_COLUMNS,
  SKIRT_RING,
  skirtAngle,
  type BoneName,
} from './skeleton';
import type { Solver } from './solve';

/** How hard things fall, in metres per second squared. Less than real, for a softer swing. */
const FALL = 7.5;
/** How strongly moving air pushes cloth back, for each metre per second. */
const DRAG = 1.6;
/** The part of its speed cloth keeps each second. */
const KEEP = 0.045;
/** Skirts swing out to a leg at once, and settle back this quickly, per second. */
const SETTLE = 8;

/** A hanging chain of bones. */
interface Chain {
  readonly bones: readonly BoneName[];
  readonly parent: BoneName;
  readonly link: number;
  readonly points: readonly Vector3[];
  readonly before: readonly Vector3[];
  /** How far behind the middle of the body it must stay. */
  readonly behind: number;
  /** Follows its parent's own "down" this strongly, from 0 to 1. */
  readonly stiff: number;
  readonly salt: number;
  /** How much further back it must stay for each metre below the hips, clear of skirts. */
  readonly slope: number;
}

/** What moves the cloth this moment. */
export interface Air {
  readonly seconds: number;
  readonly time: number;
  /** Speed over the ground, in metres a second. */
  readonly speed: number;
  /** How fast the figure is turning, in radians a second. */
  readonly turning: number;
}

const DOWN = new Vector3(0, -1, 0);
const V = new Vector3();
const W = new Vector3();
const BACK = new Vector3();
const Q = new Quaternion();
const R = new Quaternion();

/** Moves the cloth, hair, and charms of one figure. */
export class Sway {
  readonly #chains: readonly Chain[];
  readonly #skirt = Array.from({ length: SKIRT_COLUMNS }, () => ({ high: 0, low: 0 }));
  /** How far everything hanging leans, and how fast that changes. */
  readonly #lean = new Vector3();
  readonly #leaning = new Vector3();
  readonly #hips = new Vector3();
  /** The way the hips face, and how fast they spin, in radians a second. */
  #heading = 0;
  #spin = 0;
  #fresh = true;

  /**
   * `depth` is how thick clothes and cloak are on the back, in metres, and
   * `flare` how far skirts spread behind for each metre below the hips.
   */
  constructor(depth: number, cloaked: boolean, flare = 0) {
    const chain = (
      bones: readonly BoneName[],
      parent: BoneName,
      link: number,
      behind: number,
      stiff: number,
      salt: number,
    ): Chain => ({
      bones,
      parent,
      link,
      behind,
      stiff,
      salt,
      slope: parent === 'chest' ? flare : 0,
      points: bones.map(() => new Vector3()),
      before: bones.map(() => new Vector3()),
    });
    const cloaks = cloaked
      ? Array.from({ length: CLOAK_COLUMNS }, (_, c) =>
          chain(
            Array.from({ length: CLOAK_ROWS }, (_, r) => `cloak${c}${r}`),
            'chest',
            CLOAK_LINK,
            0.13,
            0.1,
            c,
          ),
        )
      : [];
    this.#chains = [
      ...cloaks,
      chain(['hair1', 'hair2', 'hair3'], 'head', 0.14, 0.13 + depth, 0.25, 7),
    ];
  }

  /** Moves everything on by a moment. Call after the body has been solved. */
  update(solver: Solver, air: Air): void {
    this.#skirts(solver, air);
    const steps = Math.max(1, Math.min(4, Math.ceil(air.seconds * 60)));
    for (const chain of this.#chains) {
      if (this.#fresh) this.#hangStraight(solver, chain);
      for (let i = 0; i < steps; i++) this.#fall(solver, chain, air, air.seconds / steps);
      this.#dressBones(solver, chain);
    }
    this.#fresh = false;
  }

  /** Puts a chain straight down from its first bone. */
  #hangStraight(solver: Solver, chain: Chain): void {
    const spot = V.copy(solver.place(chain.bones[0] as BoneName));
    chain.points.forEach((point, i) => {
      spot.y -= chain.link;
      point.copy(spot);
      chain.before[i]?.copy(spot);
    });
  }

  /** One small step of falling, trailing, and being held together. */
  #fall(solver: Solver, chain: Chain, air: Air, dt: number): void {
    if (dt <= 0) return;
    const keep = Math.pow(KEEP, dt);
    const own = W.copy(DOWN).applyQuaternion(solver.turn(chain.parent));
    const hips = solver.place('hips');
    const back = BACK.set(0, 0, -1).applyQuaternion(solver.turn('hips')).setY(0).normalize();
    const heel = (side: 'L' | 'R'): number => {
      const foot = solver.place(`foot${side}`);
      return (foot.x - hips.x) * back.x + (foot.z - hips.z) * back.z + 0.07;
    };
    const heels = Math.max(heel('L'), heel('R'));
    let above = solver.place(chain.bones[0] as BoneName);
    chain.points.forEach((point, i) => {
      const before = chain.before[i] as Vector3;
      const flutter =
        Math.sin(air.time * (5 + air.speed) + i * 1.3 + chain.salt * 1.7) *
        (0.25 + air.speed * 0.9);
      V.subVectors(point, before).multiplyScalar(keep);
      before.copy(point);
      point.add(V);
      const push = dt * dt;
      point.y += -FALL * push;
      point.z -= (air.speed * DRAG + flutter * 0.6) * push * (1 + i * 0.25);
      point.x += (flutter * 0.35 - air.turning * 1.6 * (i + 1)) * push;
      point.addScaledVector(own, chain.stiff * FALL * push);

      for (let k = 0; k < 2; k++) {
        // Behind the back, and lower down behind the heels, whichever way the hips face.
        if (hips.y > 0.3) {
          const low = Math.max(0, Math.min(1, (0.75 - point.y) / 0.6));
          const wall = Math.max(
            chain.behind + Math.max(0, hips.y - point.y) * chain.slope,
            heels * low,
          );
          const deep = (point.x - hips.x) * back.x + (point.z - hips.z) * back.z;
          if (deep < wall) {
            // Moving the past along too means being pushed adds no speed.
            point.addScaledVector(back, wall - deep);
            before.addScaledVector(back, wall - deep);
            // Pushed back, it still hangs down; it never folds up over itself.
            point.y = Math.min(point.y, above.y - chain.link * 0.4);
          }
        }
        if (point.y < 0.02) point.y = 0.02;
        V.subVectors(point, above).setLength(chain.link);
        point.copy(above).add(V);
      }
      above = point;
    });
  }

  /** Turns a chain's bones to run through its points. */
  #dressBones(solver: Solver, chain: Chain): void {
    const parent = solver.turn(chain.parent);
    const own = W.copy(DOWN).applyQuaternion(parent).clone();
    chain.bones.forEach((bone, i) => {
      const from = i === 0 ? solver.place(bone) : (chain.points[i - 1] as Vector3);
      V.subVectors(chain.points[i] as Vector3, from).normalize();
      solver.aim(bone, Q.setFromUnitVectors(own, V).multiply(parent));
    });
  }

  /** Swings skirts and belt charms, pushed by the knees and heels. */
  #skirts(solver: Solver, air: Air): void {
    const { seconds } = air;
    const hips = solver.place('hips');
    // The body's own movement throws loose things the other way.
    if (this.#fresh) this.#hips.copy(hips);
    const kick =
      seconds > 0
        ? V.subVectors(this.#hips, hips).divideScalar(Math.max(seconds, 0.008))
        : V.set(0, 0, 0);
    kick.y = 0;
    const target = kick.multiplyScalar(0.35).clampLength(0, 0.3);
    target.z -= Math.min(0.32, air.speed * 0.055);
    target.x -= Math.max(-0.2, Math.min(0.2, air.turning * 0.04));
    this.#hips.copy(hips);
    this.#leaning.addScaledVector(W.subVectors(target, this.#lean), 70 * seconds);
    this.#leaning.multiplyScalar(Math.exp(-7 * seconds));
    this.#lean.addScaledVector(this.#leaning, seconds);

    const front = BACK.set(0, 0, 1).applyQuaternion(solver.turn('hips'));
    const heading = Math.atan2(front.x, front.z);
    const swung = heading - this.#heading;
    const rate =
      this.#fresh || seconds <= 0 ? 0 : Math.atan2(Math.sin(swung), Math.cos(swung)) / seconds;
    this.#heading = heading;
    this.#spin += (rate - this.#spin) * (1 - Math.exp(-12 * seconds));
    // Spinning throws the hem outwards all round.
    const flung = Math.min(0.75, Math.abs(this.#spin) * 0.07);

    const back = solver.turn('hips').clone().invert();
    const legs = SIDES.map((side) => ({
      knee: solver.place(`shin${side}`).clone().sub(hips).applyQuaternion(back),
      ankle: solver.place(`foot${side}`).clone().sub(hips).applyQuaternion(back),
    }));
    const lying = hips.y < 0.3;
    this.#skirt.forEach((state, c) => {
      const angle = skirtAngle(c);
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const { high, low } = this.#pushed(legs, sin, cos);
      const wave = lying
        ? 0
        : this.#lean.x * sin + this.#lean.z * cos + Math.sin(air.time * 2.1 + c * 1.7) * 0.012;
      const goal = Math.max(high, wave + flung, lying ? 0 : -0.1);
      const goalLow = lying ? 0 : Math.max(low, wave * 1.3) - goal;
      const settle = 1 - Math.exp(-SETTLE * seconds);
      const swift = this.#fresh ? 1 : 1 - Math.exp(-45 * seconds);
      state.high += (goal - state.high) * (goal > state.high ? swift : settle);
      state.low += (goalLow - state.low) * (goalLow > state.low ? swift : settle);
      V.set(-cos, 0, sin);
      solver.bend(`skirtA${c}`, Q.setFromAxisAngle(V, state.high));
      solver.bend(`skirtB${c}`, R.setFromAxisAngle(V, state.low));
    });
    for (const [bone, angle] of [
      ['belt1', 1.02],
      ['belt2', -1.02],
      ['belt3', 2.35],
    ] as const) {
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const { high } = this.#pushed(legs, sin, cos);
      const jiggle = Math.sin(air.time * 7 + angle * 3) * Math.min(0.1, air.speed * 0.035);
      const out = lying
        ? 0
        : Math.max(high * 0.75, this.#lean.x * sin + this.#lean.z * cos) + jiggle + 0.16;
      const sideways = lying ? 0 : this.#lean.x * cos - this.#lean.z * sin;
      solver.bend(
        bone,
        Q.setFromAxisAngle(V.set(-cos, 0, sin), out).multiply(
          R.setFromAxisAngle(V.set(sin, 0, cos), sideways * 1.4),
        ),
      );
    }
  }

  /** How far the legs push a skirt out at an angle around the body: above and below the knee. */
  #pushed(
    legs: readonly { readonly knee: Vector3; readonly ankle: Vector3 }[],
    sin: number,
    cos: number,
  ): { readonly high: number; readonly low: number } {
    let high = 0;
    let low = 0;
    const hinge = Math.hypot(SKIRT_RING.x * sin, SKIRT_RING.z * cos);
    const top = JOINT.skirt - JOINT.pelvis;
    for (const { knee, ankle } of legs) {
      const near = (p: Vector3): number => {
        const aside = Math.abs(p.x * cos - p.z * sin - (SKIRT_RING.x - SKIRT_RING.z) * sin * cos);
        return Math.max(0, Math.min(1, (0.33 - aside) / 0.15));
      };
      const out = knee.x * sin + knee.z * cos;
      const kneeOut = Math.max(0, out + 0.105 - hinge - 0.04);
      // A raised thigh is thick: the cloth must lie on top of it, not on its bone.
      const raised = Math.max(
        0,
        Math.min(1, (0.05 - (JOINT.hip - JOINT.pelvis) - knee.y) * -4 + 1),
      );
      const lap = 0.1 * raised * Math.min(1, kneeOut * 6);
      high = Math.max(high, Math.atan2(kneeOut, top - knee.y - lap) * near(knee));
      const heel = ankle.x * sin + ankle.z * cos + (cos > 0 ? 0.1 : 0.075);
      const heelOut = heel - Math.max(out + 0.09, hinge + 0.045) - 0.03;
      low = Math.max(
        low,
        Math.atan2(Math.max(0, heelOut), Math.max(0.05, knee.y - ankle.y)) * near(ankle),
      );
    }
    return { high, low };
  }
}
