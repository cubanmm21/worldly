/**
 * What goblins have with them when they do not fight: a ladle in the pot, a
 * bone to gnaw, and the sack that the warchief carries out of her shelter. The
 * things are few and small, and those of one kind share their shape.
 *
 * Depends on: three.js, core/tableaux.ts (types), fight/goblin.ts, goblinDoings.ts
 * (where the pot is), look.ts.
 */
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { CreatureDoing } from '../../../core/tableaux';
import type { Goblin } from '../fight/goblin';
import { dress, type Look } from '../look';
import { POT, stirred, type CampClock } from './goblinDoings';

/** How far the ladle reaches past the upper hand, and from that hand into the stew, in metres. */
const LADLE = { over: 0.2, long: 0.72 } as const;
/** How fast a sack falls faster, and how it leaves the hand, in metres and seconds. */
const FALLS = 9.8;
const THROWN = 0.7;
/** How far over it lies in the end, in radians, and how fast it turns about until then. */
const LIES = 1.5;
const SPINS = 1.6;
/** How big the sack is, next to one that people fill. */
const SACK = 0.62;
/** Where the sack hangs while she carries it, from the hand at her shoulder, in metres. */
const ON_BACK = [0.07, -0.33, -0.34] as const;

interface Part {
  readonly geometry: BufferGeometry;
  readonly colour: string;
}

/** Everything of one kind, made once for each look. It stays, for it is little. */
const KINDS = {
  ladle: (): Part[] => [
    {
      geometry: new CylinderGeometry(0.012, 0.015, LADLE.long + LADLE.over, 6).translate(
        0,
        (LADLE.over - LADLE.long) / 2,
        0,
      ),
      colour: '#7a5a38',
    },
    { geometry: new SphereGeometry(0.05, 8, 6).translate(0, -LADLE.long, 0), colour: '#54402c' },
  ],
  bone: (): Part[] => [
    {
      geometry: new CylinderGeometry(0.011, 0.014, 0.2, 6).rotateZ(Math.PI / 2),
      colour: '#d9ccaa',
    },
    ...[-1, 1].flatMap((s) =>
      [-1, 1].map((k) => ({
        geometry: new SphereGeometry(0.018, 6, 5).translate(s * 0.105, k * 0.012, 0),
        colour: '#e2d6b8',
      })),
    ),
    // What is left on it.
    {
      geometry: new SphereGeometry(0.036, 7, 6).scale(1.5, 0.9, 0.9).translate(0.015, 0.004, 0),
      colour: '#7c3d28',
    },
  ],
  sack: (): Part[] => [
    {
      geometry: new LatheGeometry(
        [
          [0.001, 0],
          [0.27, 0.01],
          [0.35, 0.13],
          [0.34, 0.52],
          [0.24, 0.72],
          [0.08, 0.82],
          [0.15, 0.93],
          [0.001, 0.9],
        ].map(([x = 0, y = 0]) => new Vector2(x, y)),
        10,
      ).scale(SACK, SACK, SACK * 0.78),
      colour: '#cdb98e',
    },
    {
      geometry: new CylinderGeometry(0.1, 0.1, 0.045, 8)
        .translate(0, 0.82, 0)
        .scale(SACK, SACK, SACK * 0.85),
      colour: '#7a6238',
    },
    // The ear of wheat of Ashfield, on both sides.
    ...[-1, 1].flatMap((side) =>
      [
        [0, 0.33, 0.03, 0.34, 0],
        ...[0.32, 0.4, 0.48].flatMap((y) => [
          [-0.05, y, 0.03, 0.11, 0.7],
          [0.05, y, 0.03, 0.11, -0.7],
        ]),
      ].map(([x = 0, y = 0, wide = 0, high = 0, lean = 0]) => ({
        geometry: new BoxGeometry(wide, high, 0.02)
          .rotateZ(lean)
          .translate(x, y, side * 0.348)
          .scale(SACK, SACK, SACK * 0.78),
        colour: '#5a2a20',
      })),
    ),
  ],
} satisfies Record<string, () => Part[]>;
type Kind = keyof typeof KINDS;

const made = new WeakMap<Look, Map<Kind, readonly Mesh[]>>();

/** One of a kind, to be put into the scene. */
function make(kind: Kind, look: Look): Group {
  const shelf = made.get(look) ?? new Map<Kind, readonly Mesh[]>();
  made.set(look, shelf);
  const parts =
    shelf.get(kind) ??
    KINDS[kind]().map(({ geometry, colour }) => {
      const material = new MeshStandardMaterial({
        color: new Color(colour),
        roughness: 0.9,
        side: DoubleSide,
      });
      return new Mesh(geometry, dress(material, look));
    });
  shelf.set(kind, parts);
  const group = new Group();
  for (const { geometry, material } of parts) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

const UP = new Vector3(0, 1, 0);
const [A, B] = [new Vector3(), new Vector3()];

/** The thing that a goblin has in its hands for what it does. */
export class GoblinProp {
  readonly #goblin: Goblin;
  readonly #clock: CampClock;
  readonly #look: Look;
  #doing: CreatureDoing | undefined;
  #thing: Group | undefined;

  constructor(goblin: Goblin, clock: CampClock, look: Look) {
    this.#goblin = goblin;
    this.#clock = clock;
    this.#look = look;
  }

  /** Gives it what it needs for what it does now, or takes it away. */
  hold(doing: CreatureDoing | undefined): void {
    if (doing === this.#doing) return;
    this.#doing = doing;
    this.dispose();
    const kind = doing === 'stir' ? 'ladle' : doing === 'eat' ? 'bone' : undefined;
    if (!kind) return;
    this.#thing = make(kind, this.#look);
    this.#goblin.group.add(this.#thing);
  }

  /** Keeps it in the hands. Call it after the goblin was moved. */
  update(): void {
    const thing = this.#thing;
    if (!thing) return;
    const goblin = this.#goblin;
    goblin.handAt('R', A);
    if (this.#doing === 'stir') {
      thing.position.copy(A);
      const turn = stirred(this.#clock.time);
      B.set(-Math.sin(turn) * POT.round, POT.dips, POT.ahead + Math.cos(turn) * POT.round);
      thing.quaternion.setFromUnitVectors(UP, A.sub(B).normalize());
      return;
    }
    // Between both fists.
    goblin.handAt('L', B);
    thing.position.copy(A).add(B).multiplyScalar(0.5);
    thing.quaternion.setFromUnitVectors(AWAY, B.sub(A).normalize());
  }

  /** Takes it out of the hands. */
  dispose(): void {
    this.#thing?.removeFromParent();
    this.#thing = undefined;
  }
}
const AWAY = new Vector3(1, 0, 0);

/** A sack of grain, over a shoulder, in the air, or where it fell. */
export class Sack {
  readonly group: Group;
  readonly #speed = new Vector3();
  /** Where it comes to rest, once it has been let go of. */
  #floor: number | undefined;
  #lies = false;

  constructor(look: Look) {
    this.group = make('sack', look);
    this.group.visible = false;
  }

  /**
   * Hangs it from the left hand of whoever carries it: `back` is 1 while that hand is at the
   * shoulder and the sack behind it, and 0 once it is swung forward. Call it after they moved.
   */
  carry(goblin: Goblin, back: number): void {
    const { group } = this;
    group.visible = true;
    goblin.handAt('L', A);
    B.set(ON_BACK[0] * back, ON_BACK[1] - (1 - back) * 0.22, ON_BACK[2] * back - 0.02);
    group.position.copy(A.add(B)).applyMatrix4(goblin.group.matrix);
    group.rotation.set(0.35 * back, goblin.group.rotation.y, 0, 'YXZ');
  }

  /** Lets go of it, with a little of the swing. */
  letGo(heightAt: (x: number, z: number) => number): void {
    const { position, rotation } = this.group;
    this.#speed.set(Math.sin(rotation.y), 0.4, Math.cos(rotation.y)).multiplyScalar(THROWN);
    this.#floor = heightAt(position.x, position.z);
  }

  /** Lets it fall on for a frame, and slump onto its side. */
  fall(seconds: number): void {
    if (this.#floor === undefined || this.#lies) return;
    const { position, rotation } = this.group;
    this.#speed.y -= FALLS * seconds;
    position.addScaledVector(this.#speed, seconds);
    const turns = 1 - Math.exp(-seconds * 5);
    rotation.x += (LIES - rotation.x) * turns;
    rotation.y += SPINS * seconds;
    const rests = this.#floor + 0.27 * SACK;
    if (position.y > rests) return;
    position.y = rests;
    this.#speed.set(0, 0, 0);
    this.#lies = rotation.x > LIES - 0.05;
  }

  /** Takes it out of the world. */
  dispose(): void {
    this.group.removeFromParent();
  }
}
