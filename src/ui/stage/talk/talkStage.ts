/**
 * Shows a conversation: gathers what the camera needs to know about the two
 * who talk and the place they are in, asks the director (conversation.ts) where to
 * look from, and has the two of them speak, listen, nod, and look at each other.
 *
 * One of the two need not be the player's own hero, and it changes nothing in
 * the game. What is said is in core/scene.ts.
 *
 * Depends on: core/land.ts, core/fights.ts (type), cameraRig.ts, figure/figure.ts,
 * speech.ts (heads that turn), conversation.ts, surroundings.ts, voice.ts.
 */
import type { Thing as Obstacle } from '../../../core/fights';
import type { Land } from '../../../core/land';
import type { CameraRig } from '../cameraRig';
import type { Figure } from '../figure/figure';
import type { Speech } from '../speech';
import { Director, type Light, type Talker, type Thing } from './conversation';
import { thingsAround } from './surroundings';
import { Voice } from './voice';

/** The middle of a face and half the height of a head, for a figure whose scale is 1, in metres. */
const FACE = 1.52;
const HEAD = 0.2;
/** The face of an animal and its head, as shares of its height at the shoulder. */
const MUZZLE = { face: 1.1, head: 0.3 } as const;
/** The radius and height of somebody who stands or walks near. */
const PASSER_BY = { radius: 0.32, high: 1.75 } as const;
/** Seconds between two nods of a listener: at least, and up to this many more. */
const NODS = { every: 3.2, more: 4 } as const;
/** How long a nod takes, in seconds, and how deep it goes, in radians. */
const NOD = { lasts: 0.55, deep: 0.17 } as const;
/** Seconds to change between speaking and listening. */
const TURNS = 0.45;

/** Someone the hero can talk to. Where they are is read every frame. */
export interface Partner {
  readonly x: number;
  readonly z: number;
  /** Their figure, if they are a person. */
  readonly figure?: Figure;
  /** Their height at the shoulder in metres, if they are an animal. */
  readonly tall?: number;
  /** Where they will stand, while they are still on their way. */
  readonly goal?: { readonly x: number; readonly z: number } | undefined;
}

/** What a conversation needs to know each frame. */
export interface TalkMoment {
  readonly seconds: number;
  readonly hero: Partner & { readonly figure: Figure };
  readonly them: Partner;
  /** What is told now, and what tells one passage from the next. */
  readonly text: string;
  readonly passage: string;
  readonly covered: number;
  readonly light: Light | undefined;
  /** Whether the camera may move between the two. If not, it keeps one good view. */
  readonly isLively: boolean;
  /** Everyone else who is near. */
  readonly others: readonly { readonly x: number; readonly z: number }[];
}

/** Someone as they are now, wherever they are going. */
const at = ({ x, z, figure, tall }: Partner): Partner => ({
  x,
  z,
  ...(figure && { figure }),
  ...(tall !== undefined && { tall }),
});

/** Shows one conversation at a time. */
export class TalkStage {
  readonly #land: Land;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #grownNear: (x: number, z: number, reach: number) => readonly Obstacle[];
  #director: Director | undefined;
  #hero: Figure | undefined;
  #them: Partner | undefined;
  /** What does not move, and around which spot it was gathered. */
  #around:
    { readonly things: readonly Thing[]; readonly x: number; readonly z: number } | undefined;
  #voice = new Voice('');
  #passage = '';
  /** Seconds since the passage began, and until and since the listener nods. */
  #told = 0;
  #nod: number = NODS.every;

  constructor(
    land: Land,
    heightAt: (x: number, z: number) => number,
    grownNear: (x: number, z: number, reach: number) => readonly Obstacle[],
  ) {
    this.#land = land;
    this.#heightAt = heightAt;
    this.#grownNear = grownNear;
  }

  /** Moves the conversation on, before the figures and the camera move. */
  update(moment: TalkMoment, rig: CameraRig, speech: Speech): void {
    const { hero, them, seconds } = moment;
    if (this.#them !== them) {
      this.end(speech);
      this.#hero = hero.figure;
      this.#them = them;
      this.#director = new Director();
    }
    if (this.#passage !== moment.passage) {
      this.#passage = moment.passage;
      this.#voice = new Voice(moment.text);
      this.#told = 0;
    }
    const isHere = them.goal === undefined;
    if (isHere) this.#told += seconds;
    this.#speak(moment, isHere);
    this.#attend(moment, speech);

    const [a, b] = [this.#talker(hero), this.#talker(them)];
    // An animal says nothing, and has the picture to itself.
    const wanted = them.figure && isHere && this.#told > this.#voice.lasts ? 'hero' : 'them';
    const direction = this.#director?.update(
      rig.isTaken ? 0 : seconds,
      {
        hero: a,
        them: b,
        things: [...this.#thingsNear(a, b), ...moment.others.map((o) => this.#passerBy(o))],
        groundAt: this.#heightAt,
        light: moment.light,
        covered: moment.covered,
        aspect: rig.camera.aspect,
      },
      wanted,
      rig.seenFrom,
      !moment.isLively,
    );
    rig.frame(direction, moment.covered);
  }

  /** Everybody goes back to what they were doing. */
  end(speech: Speech): void {
    if (!this.#them) return;
    const { figure } = this.#them;
    if (this.#hero) this.#hero.mouth = undefined;
    if (figure) {
      figure.mouth = undefined;
      if (figure.pose === 'talk') figure.play('stand', { blend: TURNS });
    }
    speech.attend([]);
    this.#them = undefined;
    this.#director = undefined;
    this.#around = undefined;
    this.#passage = '';
  }

  /** Moves the mouth and hands of whoever speaks. */
  #speak({ hero, them }: TalkMoment, isHere: boolean): void {
    const mouth = isHere ? this.#voice.at(this.#told) : undefined;
    hero.figure.mouth = 0;
    const { figure } = them;
    if (!figure || !isHere) return;
    figure.mouth = mouth ?? 0;
    const pose = mouth === undefined ? 'stand' : 'talk';
    if (figure.pose !== pose) figure.play(pose, { blend: TURNS });
  }

  /** Has the two look at each other, and whoever listens nod now and then. */
  #attend({ hero, them, seconds }: TalkMoment, speech: Speech): void {
    this.#nod -= seconds;
    if (this.#nod < -NOD.lasts) this.#nod = NODS.every + ((this.#told * 7.3) % NODS.more);
    const nod = this.#nod < 0 ? Math.sin((-this.#nod / NOD.lasts) * Math.PI) * NOD.deep : 0;
    const isSpeaking = this.#voice.at(this.#told) !== undefined;
    const spot = (who: Partner): { x: number; y: number; z: number } => {
      const { x, z, face } = this.#talker({ ...at(who) });
      return { x, y: face, z };
    };
    speech.attend([
      { who: hero, about: spot(them), nod: isSpeaking ? nod : 0 },
      ...(them.figure
        ? [{ who: { x: them.x, z: them.z, figure: them.figure }, about: spot(hero), nod: 0 }]
        : []),
    ]);
  }

  #talker({ x, z, figure, tall, goal }: Partner): Talker {
    const at = goal ?? { x, z };
    const ground = this.#heightAt(at.x, at.z);
    const size = figure?.group.scale.y ?? 1;
    const [face, head] = figure
      ? [FACE * size, HEAD * size]
      : [(tall ?? 0.5) * MUZZLE.face, (tall ?? 0.5) * MUZZLE.head];
    return { x: at.x, z: at.z, ground, face: ground + face, head };
  }

  #thingsNear(a: Talker, b: Talker): readonly Thing[] {
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    if (!this.#around || Math.hypot(this.#around.x - x, this.#around.z - z) > 1) {
      const things = thingsAround(this.#land, x, z, this.#heightAt, this.#grownNear);
      this.#around = { things, x, z };
    }
    return this.#around.things;
  }

  #passerBy({ x, z }: { readonly x: number; readonly z: number }): Thing {
    const low = this.#heightAt(x, z);
    const { radius, high } = PASSER_BY;
    return { x, z, low, high: low + high, kind: 'person', radius };
  }
}
