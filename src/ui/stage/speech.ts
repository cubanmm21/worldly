/**
 * Speech: the bubble above whoever is saying a few words, for as long as it
 * takes to read them, and their head turning to what they speak of. What is
 * said, by whom, and when is decided by core/remarks.ts.
 *
 * The head is turned from outside, after the figure has moved, through the
 * `head` socket that figures offer. Once figures can look at things by
 * themselves (M1-15), `turnHead` gives way to that.
 *
 * Depends on: three.js, figure/figure.ts (type), labels.ts.
 */
import { Quaternion, Vector3 } from 'three';
import type { Figure } from './figure/figure';
import { between, type Label } from './labels';

/** Someone who can speak. `x` and `z` are read every frame. */
export interface Speaker {
  readonly figure: Figure;
  readonly x: number;
  readonly z: number;
}

/** A spot on the ground, in metres. With a height, heads turn up or down to it as well. */
interface Spot {
  readonly x: number;
  readonly z: number;
  readonly y?: number;
}

/** Somebody in a dialogue, what they look at, and how far their head is bent in a nod, in radians. */
export interface Attention {
  readonly who: Speaker;
  readonly about: Spot;
  readonly nod: number;
}

/** Words waiting to be shown. */
interface Line {
  readonly who: Speaker;
  readonly text: string;
  /** What to look at meanwhile. Read every frame, since it may move. */
  readonly about?: Spot;
  /** Seconds it stays beyond what reading it takes. */
  readonly longer?: number;
}

/** Seconds a bubble stays: some to notice it, and some for each word. The least there is of both. */
const NOTICING = 2;
const PER_WORD = 0.33;
const LEAST = 3.5;
/** Seconds it takes to appear, and to fade away. */
const APPEARS = 0.25;
const FADES = 0.7;
/** Seconds between a line and its answer. */
const BREATH = 0.35;
/** The height of the camera up to which words are shown, as far as people can be made out. */
const SEEN_UP_TO = 90;
/** Metres between the top of a usual head and the tip of the bubble, for hats. */
const CLEAR = 0.3;
/** The usual height of a figure whose scale is 1, in metres. */
const USUAL_HEIGHT = 1.75;
/** How far a head turns to either side, in radians, and past what angle it does not try. */
const MOST_TURN = 0.95;
const TOO_FAR = 2;
/** How far it turns up or down, and how high the eyes of a usual figure are, in metres. */
const MOST_TILT = 0.5;
const EYES = 1.52;
/** How quickly heads turn, per second. */
const TURNING = 5;

const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);
const TILT = new Quaternion();
const TURN = new Quaternion();

/** Seconds that words need to be read. */
export function readingTime(text: string): number {
  return Math.max(LEAST, NOTICING + text.split(/\s+/).length * PER_WORD);
}

/** A head on its way to look at something, or back. */
interface Turning {
  /** How far it is turned now, in radians. */
  angle: number;
  /** The same downward. */
  tilt: number;
  /** How the pose held the head, and what was made of it. */
  readonly posed: Quaternion;
  readonly set: Quaternion;
}

/** Shows what people say, one bubble at a time. */
export class Speech {
  #waiting: Line[] = [];
  #now: Line | undefined;
  /** Seconds since the bubble appeared. Below 0 it is still to come. */
  #age = 0;
  #label: Label | undefined;
  readonly #heads = new Map<Figure, Turning & { who: Speaker }>();
  /** Who looks at what for as long as a dialogue lasts. */
  #attending: readonly Attention[] = [];

  /** Says lines one after the other, in place of anything being said. */
  say(...lines: readonly Line[]): void {
    this.#waiting = [...lines];
    this.#next(0);
  }

  /** Stops everyone at once, such as when a dialogue begins. */
  hush(): void {
    this.#quiet();
    this.#waiting = [];
    this.#now = undefined;
    this.#label = undefined;
  }

  /** Has people look at each other's faces, wherever those go, until called again. */
  attend(people: readonly Attention[]): void {
    this.#attending = people;
  }

  /** The bubble, if anyone is speaking. A new one for every line. */
  get label(): Label | undefined {
    return this.#label;
  }

  /** Moves the bubble and heads on. Call it after the figures have moved. */
  update(seconds: number): void {
    const line = this.#now;
    if (line && this.#label) {
      this.#age += seconds;
      const { figure } = line.who;
      const { x, y, z } = figure.group.position;
      this.#label.at.set(x, y + USUAL_HEIGHT * figure.group.scale.y + CLEAR, z);
      // Whoever goes indoors takes their words with them, and nobody answers.
      if (!figure.group.visible) this.hush();
      else if (this.#age >= readingTime(line.text) + (line.longer ?? 0)) this.#next(-BREATH);
    }
    const speaking = this.#age >= 0 ? this.#now : undefined;
    const looking = speaking?.about
      ? [...this.#attending, { who: speaking.who, about: speaking.about, nod: 0 }]
      : this.#attending;
    for (const { who } of looking) {
      const head = this.#heads.get(who.figure);
      if (head) head.who = who;
      else {
        const [posed, set] = [new Quaternion(), new Quaternion()];
        this.#heads.set(who.figure, { who, angle: 0, tilt: 0, posed, set });
      }
    }
    for (const [figure, head] of this.#heads) {
      const now = looking.find(({ who }) => who.figure === figure);
      turnHead(head.who, head, now?.about, now?.nod ?? 0, seconds);
      if (!now && Math.abs(head.angle) + Math.abs(head.tilt) < 0.01) this.#heads.delete(figure);
    }
  }

  /** Whoever was speaking stops moving their mouth and hands. */
  #quiet(): void {
    const figure = this.#now?.who.figure;
    if (figure?.pose === 'talk') figure.play('stand', { blend: 0.4 });
  }

  #next(age: number): void {
    const line = this.#waiting.shift();
    this.#quiet();
    this.#now = line;
    this.#age = age;
    this.#label = undefined;
    if (!line) return;
    const { figure } = line.who;
    // Whoever walks goes on walking.
    if (figure.pose === 'stand') figure.play('talk');
    const seen = between(0, SEEN_UP_TO);
    const stays = readingTime(line.text);
    this.#label = {
      at: new Vector3(),
      text: line.text,
      kind: 'speech',
      rank: 0,
      shown: (height) => {
        const share = Math.min(this.#age / APPEARS, (stays - this.#age) / FADES, 1);
        return seen(height) * Math.max(0, share);
      },
    };
  }
}

/** The angle a head should have to look at a spot, in radians to the left of straight ahead. */
export function headAngle(from: Spot, facing: number, about: Spot | undefined): number {
  if (!about) return 0;
  const way = Math.atan2(about.x - from.x, about.z - from.z) - facing;
  const angle = Math.atan2(Math.sin(way), Math.cos(way));
  // Nobody is an owl.
  if (Math.abs(angle) > TOO_FAR) return 0;
  return Math.max(-MOST_TURN, Math.min(MOST_TURN, angle));
}

/** The angle to look up or down at a spot, in radians downward. */
function headTilt({ x, z, figure }: Speaker, about: Spot | undefined): number {
  if (about?.y === undefined) return 0;
  const { position, scale } = figure.group;
  const drop = position.y + EYES * scale.y - about.y;
  const tilt = Math.atan2(drop, Math.hypot(about.x - x, about.z - z));
  return Math.max(-MOST_TILT, Math.min(MOST_TILT, tilt));
}

/** Eases a head toward a spot, or back to how the pose holds it. */
function turnHead(
  who: Speaker,
  head: Turning,
  about: Spot | undefined,
  nod: number,
  seconds: number,
): void {
  const bone = who.figure.sockets.head;
  // The pose sets the head anew each time the figure moves; far off, not every frame.
  if (!bone.quaternion.equals(head.set)) head.posed.copy(bone.quaternion);
  const goal = headAngle(who, who.figure.group.rotation.y, about);
  const ease = 1 - Math.exp(-seconds * TURNING);
  head.angle += (goal - head.angle) * ease;
  head.tilt += (headTilt(who, about) - head.tilt) * ease;
  bone.quaternion
    .copy(head.posed)
    .premultiply(TILT.setFromAxisAngle(ACROSS, head.tilt + nod))
    .premultiply(TURN.setFromAxisAngle(UP, head.angle));
  head.set.copy(bone.quaternion);
}
