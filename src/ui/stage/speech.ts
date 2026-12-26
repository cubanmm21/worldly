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

/** A spot on the ground, in metres. */
interface Spot {
  readonly x: number;
  readonly z: number;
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
/** How quickly heads turn, per second. */
const TURNING = 5;

const UP = new Vector3(0, 1, 0);
const TURN = new Quaternion();

/** Seconds that words need to be read. */
export function readingTime(text: string): number {
  return Math.max(LEAST, NOTICING + text.split(/\s+/).length * PER_WORD);
}

/** A head on its way to look at something, or back. */
interface Turning {
  /** How far it is turned now, in radians. */
  angle: number;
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
  readonly #heads = new Map<Speaker, Turning>();

  /** Says lines one after the other, in place of anything being said. */
  say(...lines: readonly Line[]): void {
    this.#waiting = [...lines];
    this.#next(0);
  }

  /** Stops everyone at once, such as when a dialogue begins. */
  hush(): void {
    this.#waiting = [];
    this.#now = undefined;
    this.#label = undefined;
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
    if (speaking?.about && !this.#heads.has(speaking.who)) {
      const [posed, set] = [new Quaternion(), new Quaternion()];
      this.#heads.set(speaking.who, { angle: 0, posed, set });
    }
    for (const [who, head] of this.#heads) {
      const about = who === speaking?.who ? speaking.about : undefined;
      turnHead(who, head, about, seconds);
      if (!about && Math.abs(head.angle) < 0.01) this.#heads.delete(who);
    }
  }

  #next(age: number): void {
    const line = this.#waiting.shift();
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

/** Eases a head toward a spot, or back to how the pose holds it. */
function turnHead(who: Speaker, head: Turning, about: Spot | undefined, seconds: number): void {
  const bone = who.figure.sockets.head;
  // The pose sets the head anew each time the figure moves; far off, not every frame.
  if (!bone.quaternion.equals(head.set)) head.posed.copy(bone.quaternion);
  const goal = headAngle(who, who.figure.group.rotation.y, about);
  head.angle += (goal - head.angle) * (1 - Math.exp(-seconds * TURNING));
  bone.quaternion.copy(head.posed).premultiply(TURN.setFromAxisAngle(UP, head.angle));
  head.set.copy(bone.quaternion);
}
