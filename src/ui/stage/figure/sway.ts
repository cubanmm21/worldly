/**
 * Cloth, hair, and gear that move by themselves. Cloaks, hair, beards,
 * necklaces, and whatever hangs from the belt or the back are springs (see
 * springs.ts); this file says where each hangs, how it feels, and what it
 * must stay clear of. Skirts are pushed aside by the legs and swing back.
 *
 * Everything happens in the space of the figure, so moving or turning the
 * whole figure can never tear the cloth. Trailing comes from its speed.
 *
 * Depends on: three.js, skeleton.ts, solve.ts, springs.ts.
 */
import { Quaternion, Vector3 } from 'three';
import {
  CLOAK_COLUMNS,
  CLOAK_LINK,
  CLOAK_ROWS,
  JOINT,
  SIDES,
  sign,
  SKIRT_COLUMNS,
  SKIRT_RING,
  skirtAngle,
  type BoneName,
} from './skeleton';
import type { Solver } from './solve';
import { capsule, FALL, Strand, trunk, type Collider, type Feel } from './springs';

/** Skirts swing out to a leg at once, and settle back this quickly, per second. */
const SETTLE = 8;
/** How hard rushing air pushes, for each metre per second, and wind, for each unit of it. */
const RUSH = 1.6;
const WIND = 1.5;
/** How hard things are thrown sideways by turning, for each radian per second. */
const THROWN = 1.8;
/** The share of its owner's speeding up and slowing down that a loose thing feels, and the most. */
const LAG = 0.35;
const MOST_LAG = 12;

/** How each kind of loose thing behaves. See docs/design/performance.md. */
const FEELS = {
  cloak: { drag: 5.5, pull: 22, gravity: 1, air: 1, limits: [0.6, 0.6, 0.7] },
  hair: { drag: 5, pull: 75, gravity: 0.7, air: 0.9, limits: [0.4, 0.5, 0.6] },
  lock: { drag: 7, pull: 150, gravity: 0.5, air: 0.6, limits: [0.22, 0.4] },
  beard: { drag: 7, pull: 200, gravity: 0.3, air: 0.5, limits: [0.3] },
  necklace: { drag: 5, pull: 120, gravity: 0.8, air: 0.35, limits: [0.4] },
  belt: { drag: 5, pull: 110, gravity: 0.6, air: 0.5, limits: [0.42] },
  pack: { drag: 9, pull: 600, gravity: 0.4, air: 0.5, limits: [0.09] },
} as const satisfies Record<string, Feel>;

/** How much of someone's loose things move: none of them, only cloaks, or everything. */
export type Loose = 'none' | 'cloak' | 'all';

/** Something hanging: its bones, what it hangs from, and what it stays clear of. */
interface Hanging {
  readonly bones: readonly BoneName[];
  /** Hangs from this bone, which also gives its pose. */
  readonly from: BoneName;
  /** Its pose turns this far with the chest instead, from 0 to 1. */
  readonly calm: number;
  readonly strand: Strand;
  readonly colliders: readonly Collider[];
}

/** What is worn that decides how loose things hang. */
export interface Drape {
  /** How thick the clothes are, without a cloak, in metres. */
  readonly bulk: number;
  /** How thick the cloak is on the back, in metres, if there is one. */
  readonly cloak: number | null;
  /** How far skirts spread behind for each metre below the hips. */
  readonly flare: number;
  /** Half the width and depth of the chest, in metres. */
  readonly chest: { readonly x: number; readonly front: number; readonly back: number };
  /** The bones of things that are worn at all; others are not worked out. */
  readonly worn: ReadonlySet<BoneName>;
}

/** What moves the cloth this moment. */
export interface Air {
  readonly seconds: number;
  readonly time: number;
  /** Speed over the ground, in metres a second. */
  readonly speed: number;
  /** How fast the figure is turning, in radians a second. */
  readonly turning: number;
  /** The wind, seen from the figure: to its left, and forwards. */
  readonly wind: { readonly x: number; readonly z: number };
}

const V = new Vector3();
const W = new Vector3();
const BACK = new Vector3();
const Q = new Quaternion();
const R = new Quaternion();
const FORCE = new Vector3();
/** How far behind the hips a cloak and long hair must stay at least, in metres. */
const BEHIND = 0.13;
/** How far above level a knee lifts a skirt at most, and how far below level its hem stays, in radians. */
const LIFTED = 0.25;
const HANGS = 0.4;
/** The same lift for somebody low on the ground with the knees drawn up, hips below this height, and how far out cloth under them spreads, in radians and metres. */
const DRAWN_UP = 0.62;
const LOW = 0.5;
const SPREAD = 0.7;
/** How far from an arm's bones cloth stays, in metres. */
const ARM = 0.062;

/** Moves the cloth, hair, and gear of one figure. */
export class Sway {
  readonly #hanging: readonly Hanging[];
  readonly #cloaks: readonly Hanging[];
  readonly #solver: Solver;
  readonly #skirt = Array.from({ length: SKIRT_COLUMNS }, () => ({ high: 0, low: 0 }));
  /** How far skirts lean, and how fast that changes. */
  readonly #lean = new Vector3();
  readonly #leaning = new Vector3();
  readonly #hips = new Vector3();
  /** The way out from the back, and how far the heels reach that way. Worked out every frame. */
  readonly #out = new Vector3();
  #heels = 0;
  /** How far a skirt stands off by its own cut, as an angle. */
  readonly #flare: number;
  /** The way the hips face, and how fast they spin, in radians a second. */
  #heading = 0;
  #spin = 0;
  #speed = 0;
  #fresh = true;

  /** `bind` gives where each bone is when nothing moves. */
  constructor(solver: Solver, bind: (name: BoneName) => Vector3, drape: Drape) {
    this.#solver = solver;
    const { bulk, cloak, flare, chest, worn } = drape;
    this.#flare = Math.atan(flare);
    const hang = (
      bones: readonly BoneName[],
      from: BoneName,
      end: Vector3,
      feel: Feel,
      colliders: readonly Collider[],
      calm = 0,
    ): Hanging[] => {
      if (!bones.some((bone) => worn.has(bone))) return [];
      const at = bones.map(bind);
      const links = at.map((start, i) => (at[i + 1] ?? start.clone().add(end)).clone().sub(start));
      return [{ bones, from, calm, colliders, strand: new Strand(links, feel) }];
    };
    const deep = bulk + (cloak ?? 0);
    const arms = SIDES.flatMap((side) => [
      capsule(solver.place(`upperArm${side}`), solver.place(`foreArm${side}`), ARM),
      capsule(solver.place(`foreArm${side}`), solver.place(`hand${side}`), ARM),
    ]);
    const body = (off: number): Collider =>
      trunk(solver.place('chest'), solver.turn('chest'), {
        x: chest.x + off,
        front: chest.front + off,
        back: chest.back + off,
        top: 0.2,
      });

    this.#cloaks =
      cloak === null
        ? []
        : Array.from({ length: CLOAK_COLUMNS }, (_, c) =>
            hang(
              Array.from({ length: CLOAK_ROWS }, (_row, r) => `cloak${c}${r}`),
              'chest',
              new Vector3(0, -CLOAK_LINK, 0),
              FEELS.cloak,
              [...arms, this.#behind(BEHIND, flare)],
            ),
          ).flat();
    this.#hanging = [
      ...hang(['hair1', 'hair2', 'hair3'], 'head', new Vector3(0, -0.14, 0), FEELS.hair, [
        this.#behind(BEHIND + deep, 0),
      ]),
      ...SIDES.flatMap((side) =>
        hang(
          [`lockA${side}`, `lockB${side}`],
          'head',
          new Vector3(sign(side) * -0.018, -0.22, 0.045),
          FEELS.lock,
          [body(bulk + 0.03)],
          0.6,
        ),
      ),
      ...hang(
        ['beard'],
        'head',
        new Vector3(0, -0.13, 0.015),
        FEELS.beard,
        [body(bulk + 0.015)],
        0.3,
      ),
      ...hang(['necklace'], 'chest', new Vector3(0, -0.1, 0.05), FEELS.necklace, [body(bulk)]),
      ...hang(['back'], 'chest', new Vector3(0, -0.2, -0.04), FEELS.pack, []),
      ...['belt1', 'belt2', 'belt3'].flatMap((hook) =>
        hang([hook], hook, new Vector3(0, -0.12, 0), FEELS.belt, []),
      ),
    ];
  }

  /**
   * Keeps things behind the back, and lower down behind the heels, whichever
   * way the hips face. `slope` is how much further for each metre below them.
   */
  #behind(least: number, slope: number): Collider {
    const hips = this.#solver.place('hips');
    const out = this.#out;
    return (point) => {
      if (hips.y < 0.3) return false;
      const low = Math.max(0, Math.min(1, (0.75 - point.y) / 0.6));
      const wall = Math.max(least + Math.max(0, hips.y - point.y) * slope, this.#heels * low);
      const deep = (point.x - hips.x) * out.x + (point.z - hips.z) * out.z;
      if (deep >= wall) return false;
      point.addScaledVector(out, wall - deep);
      return true;
    };
  }

  /** Moves everything on by a moment. Call after the body has been solved. */
  update(air: Air, loose: Loose): void {
    this.#skirts(this.#solver, air);
    if (loose !== 'none') this.#hang(air, loose);
    else for (const { strand } of [...this.#cloaks, ...this.#hanging]) strand.settle();
    this.#fresh = false;
  }

  #hang(air: Air, loose: Loose): void {
    const { seconds, speed, time } = air;
    const solver = this.#solver;
    const hips = solver.place('hips');
    this.#out.set(0, 0, -1).applyQuaternion(solver.turn('hips')).setY(0).normalize();
    this.#heels = 0;
    for (const side of SIDES) {
      const foot = V.copy(solver.place(`foot${side}`)).sub(hips);
      this.#heels = Math.max(this.#heels, foot.dot(this.#out) + 0.07);
    }
    const quicker = this.#fresh || seconds <= 0 ? 0 : (speed - this.#speed) / seconds;
    this.#speed = speed;
    const lag = Math.max(-MOST_LAG, Math.min(MOST_LAG, quicker * LAG));

    const swing = (list: readonly Hanging[]): void => {
      list.forEach(({ bones, from, calm, strand, colliders }, i) => {
        // No two things flutter together.
        const flutter = Math.sin(time * (4 + speed) + i * 1.9) * (0.2 + speed * 0.32);
        const gust = 0.6 + 0.4 * Math.sin(time * 1.3 + i * 0.4);
        FORCE.set(
          air.wind.x * WIND * gust - air.turning * THROWN + flutter * 0.4,
          0,
          air.wind.z * WIND * gust - speed * RUSH - lag - flutter * 0.6,
        ).clampLength(0, FALL * 2.4);
        const pose = Q.copy(solver.turn(from));
        if (calm > 0) pose.slerp(solver.turn('chest'), calm);
        const first = bones[0] as BoneName;
        strand.move(seconds, solver.place(first), pose, { force: FORCE }, colliders);
        bones.forEach((bone, k) => {
          solver.aim(bone, strand.turns[k] as Quaternion);
        });
      });
    };
    swing(this.#cloaks);
    if (loose === 'all') swing(this.#hanging);
    else for (const { strand } of this.#hanging) strand.settle();
  }

  /** Swings skirts, pushed by the knees and heels, and holds things on the belt clear of the legs. */
  #skirts(solver: Solver, air: Air): void {
    const seconds = Math.min(air.seconds, 0.1);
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
      // On somebody lying down, cloth above falls onto the legs, and cloth below lies flat.
      const upright = V.set(sin, 0, cos).applyQuaternion(solver.turn('hips')).y;
      const down = V.set(0, -1, 0).applyQuaternion(solver.turn('hips')).y;
      const isLow = down < -0.7 && hips.y < LOW;
      const sitting = lying && isLow;
      const least = sitting ? SPREAD : lying ? -this.#flare * Math.abs(upright) : wave + flung;
      // Cloth hangs: legs may lift it, but its hem never stands up by itself.
      const level = lying ? Math.PI / 2 : Math.atan2(-down, upright);
      const goal = Math.min(
        level + (isLow ? DRAWN_UP : LIFTED),
        Math.max(high, least, lying ? -1 : -0.1),
      );
      const goalLow = Math.min(level - HANGS, Math.max(low, lying ? least : wave * 1.3)) - goal;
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
      // Only the pose: what hangs there swings about it as a spring.
      const out = lying ? 0 : high * 0.75 + 0.16;
      solver.bend(bone, Q.setFromAxisAngle(V.set(-cos, 0, sin), out));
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
      high = Math.max(
        high,
        Math.atan2(kneeOut, Math.max(0.05 - kneeOut * 0.3, top - knee.y - lap)) * near(knee),
      );
      const heel = ankle.x * sin + ankle.z * cos + (cos > 0 ? 0.1 : 0.075);
      const heelOut = heel - Math.max(out + 0.09, hinge + 0.045) - 0.03;
      low = Math.max(
        low,
        Math.atan2(Math.max(0, heelOut), Math.max(0.2, knee.y - ankle.y)) * near(ankle),
      );
    }
    return { high, low };
  }
}
