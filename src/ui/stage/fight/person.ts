/**
 * A person as an actor in a fight: turns every deed into a pose of a `Figure`,
 * and keeps track of whether they stand or lie, so that nobody jumps from the
 * ground to their feet or the other way round.
 *
 * The movements themselves are in figure/blows.ts, figure/fightMoves.ts, and
 * figure/lying.ts.
 *
 * Depends on: three.js, actor.ts, figure/figure.ts, figure/fightMoves.ts, figure/lying.ts.
 */
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';
import type { Figure, PlayOptions, Pose } from '../figure/figure';
import type { Act } from '../figure/fightMoves';
import type { Form } from '../figure/lying';
import type { Deed, DeedOptions, Timing } from './actor';
import type { FoeActor } from './beast';

/** How a person is made into an actor. */
export interface PersonOptions {
  /**
   * Whether the figure belongs to this actor and is freed with it. Not so for the
   * hero and their company, whose figures live on after the fight.
   */
  readonly owned?: boolean;
}

/** Seconds to blend into a deed. Blows and answers to them begin at once. */
const BLEND = { quick: 0.07, usual: 0.16, settle: 0.3, roll: 0.6 } as const;
/** How long the dead take to fall, and when most of them hits the ground, in seconds. */
const DYING: Timing = { lasts: 1.4, lands: 0.6 };
/** How long a charge takes at least, in seconds; it goes on for as long as there is speed. */
const CHARGE = 0.6;

/** The poses that show deeds which play once. */
const ONCE: Partial<Readonly<Record<Deed, Pose>>> = {
  strike: 'strike',
  'strike-off': 'strikeOff',
  shoot: 'shoot',
  shove: 'shove',
  whirl: 'whirl',
  jump: 'jump',
  drink: 'drink',
  help: 'help',
  cast: 'cast',
  hurt: 'hurt',
  stagger: 'stagger',
  block: 'block',
  parry: 'parry',
  dodge: 'dodge',
};
/** When things happen in the poses that are not made of keys, as a share of how long they take. */
const LANDS: Partial<Readonly<Record<Deed, number>>> = {
  shoot: 0.66,
  shove: 0.42,
  whirl: 0.38,
  cast: 0.5,
};
/** Deeds that answer something and must not wait. */
const AT_ONCE = new Set<Deed>(['hurt', 'stagger', 'block', 'parry', 'dodge']);

/** A flask, in the hand of whoever drinks. */
function makeFlask(): Group {
  const flask = new Group();
  const leather = new MeshStandardMaterial({ color: '#6b4128', roughness: 0.8 });
  const cork = new MeshStandardMaterial({ color: '#c9a868', roughness: 1 });
  const body = new Mesh(new SphereGeometry(0.056, 10, 8).scale(1, 1.2, 0.75), leather);
  const neck = new Mesh(new CylinderGeometry(0.013, 0.019, 0.05, 8), cork);
  // The hand holds it by its lower end.
  body.position.y = 0.06;
  neck.position.y = 0.145;
  flask.add(body, neck);
  for (const part of [body, neck]) part.castShadow = true;
  return flask;
}

/** A person in a fight. */
export class Person implements FoeActor {
  readonly group: Object3D;
  readonly #figure: Figure;
  readonly #owned: boolean;
  /** How they lie, or null while they stand. */
  #form: Form | null = null;
  #dead = false;
  /** What is played when the present movement is over, for deeds that need two. */
  #next: { readonly wait: number; readonly play: () => void } | null = null;
  #charging = 0;
  #flask: Group | null = null;
  #drinks = 0;

  constructor(figure: Figure, { owned = false }: PersonOptions = {}) {
    this.#figure = figure;
    this.#owned = owned;
    this.group = figure.group;
  }

  /** The figure that shows them, for changing what they hold. */
  get figure(): Figure {
    return this.#figure;
  }

  /** Whether they are drawn with fewer points, for when they are far away. */
  get coarse(): boolean {
    return this.#figure.coarse;
  }

  set coarse(coarse: boolean) {
    this.#figure.coarse = coarse;
  }

  get triangles(): number {
    return this.#figure.triangles;
  }

  /** The height of the ground, for those who fall on it. */
  get heightAt(): ((x: number, z: number) => number) | null {
    return this.#figure.heightAt;
  }

  set heightAt(heightAt: ((x: number, z: number) => number) | null) {
    this.#figure.heightAt = heightAt;
  }

  get speed(): number {
    return this.#figure.speed;
  }

  set speed(speed: number) {
    this.#figure.speed = speed;
  }

  /**
   * Does something. `lands` is the moment a blow arrives, an arrow leaves, a jump
   * touches down, or a falling body hits the ground. For `block`, `parry`, and
   * `dodge` it is the moment they meet the blow: begin them that much earlier
   * than it lands.
   *
   * `downed`, `dead`, and `prone` fall first if they stand, and every deed for
   * someone who stands gets up first if they lie. `fall` stays down, `yield` keeps
   * the hands up, and `charge` runs on for as long as there is speed.
   */
  do(deed: Deed, options: DeedOptions = {}): Timing {
    this.#next = null;
    this.#charging = 0;
    this.#stopDrinking();
    if (deed === 'prone' || deed === 'fall' || deed === 'downed' || deed === 'dead') {
      return this.#down(deed, options);
    }
    if (this.#form !== null) {
      if (deed === 'hurt' || deed === 'stagger' || deed === 'dodge') return this.#flinch(options);
      const up = this.#rise();
      if (deed === 'ready' || deed === 'rise') return up;
      this.#later(up.lasts, () => {
        this.do(deed, options);
      });
      const after = this.#timingOf(deed, options);
      return { lasts: up.lasts + after.lasts, lands: up.lasts + after.lands };
    }
    return this.#stand(deed, options);
  }

  update(seconds: number): void {
    this.#wait(seconds);
    if (this.#charging > 0) {
      this.#charging -= seconds;
      // It ends when they have arrived, but never before it has been seen.
      if (this.#charging <= 0) {
        if (this.speed > 0) this.#charging = 1e-6;
        else this.#play('ready', { blend: BLEND.usual });
      }
    }
    if (this.#drinks > 0) {
      this.#drinks -= seconds;
      if (this.#drinks <= 0) this.#stopDrinking();
    }
    this.#figure.update(seconds);
  }

  dispose(): void {
    this.#next = null;
    this.#stopDrinking();
    if (this.#owned) this.#figure.dispose();
    else if (this.#form === null) this.#figure.play('stand', { blend: BLEND.settle });
  }

  #play(pose: Pose, options: PlayOptions = {}): void {
    this.#figure.play(pose, options);
  }

  /** Remembers what comes after the present movement. */
  #later(wait: number, play: () => void): void {
    this.#next = { wait, play };
  }

  #wait(seconds: number): void {
    if (!this.#next) return;
    const { wait, play } = this.#next;
    if (wait > seconds) {
      this.#next = { wait: wait - seconds, play };
      return;
    }
    this.#next = null;
    play();
  }

  /** Something done standing. */
  #stand(deed: Deed, options: DeedOptions): Timing {
    switch (deed) {
      case 'ready':
      case 'walk':
      case 'run':
      case 'guard':
        this.#play(deed, { blend: BLEND.usual });
        return { lasts: BLEND.usual, lands: BLEND.usual };
      case 'yield':
        this.#play('yield', { blend: BLEND.roll });
        return { lasts: BLEND.roll, lands: BLEND.roll };
      case 'charge':
        this.#play('charge', { blend: BLEND.usual });
        this.#charging = CHARGE;
        return { lasts: CHARGE, lands: CHARGE };
      case 'rise':
        this.#play('ready', { blend: BLEND.usual });
        return { lasts: BLEND.usual, lands: BLEND.usual };
      default:
    }
    const pose = ONCE[deed] ?? 'ready';
    this.#play(pose, {
      restart: true,
      then: 'ready',
      blend: AT_ONCE.has(deed) ? BLEND.quick : BLEND.usual,
      act: actOf(options),
    });
    if (deed === 'drink') this.#startDrinking();
    return this.#timingOf(deed, options);
  }

  /** When a deed done standing lands and ends. */
  #timingOf(deed: Deed, options: DeedOptions): Timing {
    const pose = ONCE[deed];
    if (!pose) {
      const lasts = deed === 'charge' ? CHARGE : deed === 'yield' ? BLEND.roll : BLEND.usual;
      return { lasts, lands: lasts };
    }
    const { lasts, lands } = this.#figure.timing(pose, actOf(options));
    return { lasts, lands: lands ?? lasts * (LANDS[deed] ?? 0) };
  }

  /** Goes down, or changes how they lie. */
  #down(deed: 'prone' | 'fall' | 'downed' | 'dead', options: DeedOptions): Timing {
    const from = options.from ?? 0;
    if (this.#dead) return { lasts: 0, lands: 0 };
    if (deed === 'dead' || deed === 'downed') {
      this.#dead = deed === 'dead';
      this.#form ??= Math.cos(from) >= 0 ? 'back' : 'front';
      this.#figure.goLimp({ from, force: options.force ?? 0.5 }, this.#dead, options.already);
      return DYING;
    }
    // Struck from the front, one falls on the back.
    const thrown: Form = Math.cos(from) >= 0 ? 'back' : 'front';
    if (this.#form !== null) {
      // Falling again changes nothing for someone who lies.
      const pose = 'prone';
      const blend = BLEND.roll;
      if (this.#figure.pose === 'fall' && (this.#figure.left ?? 0) > 0) {
        // Let the body hit the ground first.
        const left = this.#figure.left ?? 0;
        const act = { form: this.#form };
        this.#later(left, () => {
          this.#play(pose, { blend, act });
        });
        return { lasts: left + blend, lands: left + blend };
      }
      this.#play(pose, { blend, act: { form: this.#form } });
      return { lasts: blend, lands: blend };
    }
    this.#form = thrown;
    const act: Partial<Act> = { ...actOf(options), form: this.#form };
    this.#play('fall', { restart: true, blend: BLEND.quick, act });
    const { lasts, lands } = this.#figure.timing('fall', act);
    return { lasts, lands: lands ?? lasts };
  }

  /** Gets up from however they lie. */
  #rise(): Timing {
    // Limp, they may have rolled over.
    if (this.#figure.limp !== 'no') this.#form = this.#figure.facesUp ? 'back' : 'front';
    const act = { form: this.#form ?? 'back' };
    this.#form = null;
    this.#dead = false;
    this.#play('rise', { restart: true, then: 'ready', blend: BLEND.usual, act });
    const { lasts, lands } = this.#figure.timing('rise', act);
    return { lasts, lands: lands ?? lasts };
  }

  /** Struck while lying: a jolt, and down again. */
  #flinch({ force = 0.5 }: DeedOptions): Timing {
    if (this.#dead) return { lasts: 0, lands: 0 };
    this.#figure.jolt(force);
    return { lasts: 0.4, lands: 0 };
  }

  /** Puts a flask into the hand that drinks. */
  #startDrinking(): void {
    const { main, off } = this.#figure.gear;
    const socket = off !== 'empty' && main === 'empty' ? 'handR' : 'handL';
    this.#flask ??= makeFlask();
    this.#figure.sockets[socket].add(this.#flask);
    this.#drinks = this.#figure.timing('drink').lasts - 0.2;
  }

  #stopDrinking(): void {
    this.#drinks = 0;
    if (!this.#flask) return;
    this.#flask.removeFromParent();
    for (const part of this.#flask.children) {
      if (!(part instanceof Mesh)) continue;
      const { geometry, material } = part as Mesh<CylinderGeometry, MeshStandardMaterial>;
      geometry.dispose();
      material.dispose();
    }
    this.#flask = null;
  }
}

/** What the figure needs to know about how a deed is done. */
function actOf({ variant = 0, from = 0, force = 0.5 }: DeedOptions): Partial<Act> {
  return { variant, from, force: Math.max(0, Math.min(1, force)) };
}
