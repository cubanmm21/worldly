/**
 * What a goat gets up to: it grazes, chews, looks about, lies down and gets up
 * again, takes a step or two, and looks at whoever comes near. A kid hops for
 * no reason. By night most of them lie and sleep. All of it is for the eye
 * only, and nothing here changes the game.
 *
 * It sets a `Stance` (goatPose.ts) and moves the goat around its own place, by
 * no more than `ROAMS`, because that place is what one bumps into.
 *
 * Depends on: goatPose.ts, random.ts.
 */
import { sequence } from '../random';
import { atEase, type Stance } from './goatPose';

/** How far from its place a goat goes, in metres, and how far it turns from the way it was put, in radians. */
export const ROAMS = 0.38;
const TURNS = 1.15;
/** How fast it walks, in metres a second, and turns, in radians a second. */
const PACE = 0.34;
const TURNING = 0.9;
/** How near someone must be for it to look up, and to keep looking, in metres. */
const NOTICES = 8;
const STARES = 2.6;
/** The farthest it turns its head, in radians. */
const HEAD_TURN = 1.75;
/** Above this much night they settle down. */
const DARK = 0.6;
/** How quickly parts of the body ease to where they are wanted, per second. */
const EASE = { neck: 3.2, turn: 4.5, lie: 1.25, ears: 11, rest: 6 } as const;
/** Chews a second, and bites a second while grazing. */
const CHEWS = 1.45;
const BITES = 1.1;
/** A hop of a kid: how high, in metres for one of full size, and how long, in seconds. */
const HOP = { high: 0.34, takes: 0.42 } as const;

/** What it is doing. */
export type GoatDeed = 'graze' | 'chew' | 'look' | 'lie' | 'step' | 'hop' | 'shake';

/** What a goat is like. */
export interface GoatNature {
  readonly seed: number;
  readonly kid: boolean;
  /** Whether it is lying when it is first seen. */
  readonly lies?: boolean;
  /** How far from its place it may go, in metres, if less than others: something else is near. */
  readonly roams?: number;
}

/** What it can tell of the world around it. */
export interface GoatSenses {
  /** How far away whoever is nearest is, in metres, and in which direction, as an angle in the world. */
  readonly away: number;
  readonly toward: number;
  /** 0 by day, 1 at night. */
  readonly night: number;
}

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

/** The mind of one goat. Its place is the middle of its own little world. */
export class GoatMind {
  readonly stance: Stance = atEase();
  /** Where it is, from its place, in metres. */
  x = 0;
  z = 0;
  /** The way it faces, in the world. */
  facing: number;
  /** How far off the ground it is in a hop, in metres for one of full size. */
  air = 0;
  readonly #home: number;
  readonly #kid: boolean;
  readonly #roams: number;
  readonly #roll: () => number;
  #deed: GoatDeed;
  /** Seconds left of it, and since it began. */
  #left: number;
  #since = 0;
  #clock: number;
  #goal = { x: 0, z: 0, facing: 0 };
  /** Whom it looks at: seconds left, and seconds until it cares again. */
  #looks = 0;
  #bored = 0;
  #flick = { left: 1, right: 2, atL: 9, atR: 9 };
  #blink = 1;
  #wagging = 0;
  #idle = 0;

  constructor(facing: number, { seed, kid, lies = false, roams = ROAMS }: GoatNature) {
    this.#roams = Math.min(ROAMS, roams);
    this.facing = this.#home = facing;
    this.#kid = kid;
    this.#roll = sequence(seed * 131 + 17);
    this.#clock = this.#roll() * 40;
    this.#deed = lies ? 'lie' : this.#roll() < 0.6 ? 'graze' : 'chew';
    this.#left = this.#roll() * 14 + 1;
    this.#goal.facing = facing;
    // It has been at it for a while when it is first seen.
    const { stance } = this;
    if (lies) stance.lieFront = stance.lieHind = 1;
    if (this.#deed === 'graze') stance.neck = 1;
  }

  /** What it is doing now. */
  get deed(): GoatDeed {
    return this.#deed;
  }

  /** Lives for some seconds. */
  update(seconds: number, senses: GoatSenses): void {
    this.#clock += seconds;
    this.#left -= seconds;
    this.#since += seconds;
    this.#notice(seconds, senses);
    if (this.#left <= 0) this.#choose(senses);
    this.#move(seconds);
    this.#hold(seconds, senses);
  }

  /** Whether somebody near is worth a look. */
  #notice(seconds: number, { away, night }: GoatSenses): void {
    this.#looks = Math.max(0, this.#looks - seconds);
    this.#bored = Math.max(0, this.#bored - seconds);
    if (night > DARK && away > STARES) return;
    if (away < STARES) this.#looks = Math.max(this.#looks, 0.8);
    else if (away < NOTICES && this.#bored === 0) {
      this.#looks = 2 + this.#roll() * 3.5;
      this.#bored = this.#looks + 5 + this.#roll() * 12;
    }
  }

  #begin(deed: GoatDeed, seconds: number): void {
    this.#deed = deed;
    this.#left = seconds;
    this.#since = 0;
  }

  #choose({ night, away }: GoatSenses): void {
    const roll = this.#roll();
    const more = this.#roll();
    const lying = this.stance.lieHind > 0.5;
    if (night > DARK) {
      this.#begin(roll < 0.88 || lying ? 'lie' : 'chew', 20 + more * 40);
      return;
    }
    if (lying && roll < 0.7) this.#begin('lie', 10 + more * 25);
    else if (this.#kid && roll < 0.2 && away > 1.5)
      this.#begin('hop', HOP.takes * (more < 0.5 ? 1 : 2));
    else if (roll < 0.46) this.#begin('graze', 5 + more * 11);
    else if (roll < 0.66) {
      const angle = this.#roll() * Math.PI * 2;
      const far = Math.sqrt(this.#roll()) * this.#roams;
      this.#goal = {
        x: Math.sin(angle) * far,
        z: Math.cos(angle) * far,
        facing: this.#home + (this.#roll() * 2 - 1) * TURNS,
      };
      // Until it is there, and no longer than that can take.
      this.#begin('step', 7);
    } else if (roll < 0.86) this.#begin('chew', 4 + more * 9);
    else if (roll < 0.92) this.#begin('lie', 18 + more * 30);
    else if (roll < 0.95) this.#begin('shake', 0.9);
    else this.#begin('look', 2 + more * 4);
  }

  #move(seconds: number): void {
    this.air = 0;
    const { stance } = this;
    if (this.#deed === 'hop') {
      const t = (this.#since / HOP.takes) % 1;
      this.air = HOP.high * 4 * t * (1 - t);
      stance.pitch = Math.sin(t * Math.PI * 2) * -0.22;
      this.facing += Math.sin(t * Math.PI) * seconds * 1.6;
      return;
    }
    stance.pitch *= Math.exp(-seconds * 8);
    // Nobody walks off lying down.
    if (this.#deed !== 'step' || stance.lieFront + stance.lieHind > 0.1) return;
    const [dx, dz] = [this.#goal.x - this.x, this.#goal.z - this.z];
    const left = Math.hypot(dx, dz);
    const ways = left > 0.04 ? Math.atan2(dx, dz) : this.#goal.facing;
    // A place behind it is reached backwards, as goats on ropes do.
    const behind = left > 0.04 && Math.abs(wrap(ways - this.facing)) > 1.9;
    const off = wrap(ways + (behind ? Math.PI : 0) - this.facing);
    this.facing += limit(off, TURNING * seconds);
    if (left > 0.04) {
      const go = Math.min(left, PACE * seconds * Math.max(0, Math.cos(off)) * (behind ? 0.6 : 1));
      this.x += (dx / left) * go;
      this.z += (dz / left) * go;
    } else if (Math.abs(off) < 0.05) this.#left = 0;
  }

  /** Eases every part of the body to what the moment asks of it. */
  #hold(seconds: number, { toward, night }: GoatSenses): void {
    const { stance } = this;
    const deed = this.#deed;
    const clock = this.#clock;
    const ease = (from: number, to: number, rate: number): number =>
      from + (to - from) * (1 - Math.exp(-seconds * rate));
    const looks = this.#looks > 0 || deed === 'look';
    const lies = deed === 'lie';
    // Down on its knees first, then the rest; up again the other way round.
    const front = lies ? 1 : stance.lieHind > 0.35 ? 1 : 0;
    const hind = lies ? (stance.lieFront > 0.55 ? 1 : 0) : 0;
    const glide = (from: number, to: number): number => from + limit(to - from, seconds * EASE.lie);
    stance.lieFront = glide(stance.lieFront, front);
    stance.lieHind = glide(stance.lieHind, hind);

    const asleep = lies && night > DARK && stance.lieHind > 0.9;
    const grazes = deed === 'graze' && !looks;
    stance.neck = ease(
      stance.neck,
      grazes ? 1 : asleep ? 0.42 : looks ? -0.55 : deed === 'step' ? 0.28 : 0.05,
      EASE.neck,
    );
    const view = this.#looks > 0 ? wrap(toward - this.facing) : Math.sin(clock * 0.21) * 0.8;
    const wander = Math.sin(clock * 0.33 + 2) * 0.22;
    const shaken = deed === 'shake' ? Math.sin(clock * 34) * 0.4 * Math.sin(this.#since * 3.4) : 0;
    stance.turn = ease(
      stance.turn,
      looks ? limit(view, HEAD_TURN) : grazes ? wander * 1.6 : wander,
      EASE.turn,
    );
    stance.cock = shaken + (this.#kid && looks ? Math.sin(clock * 0.7) * 0.2 : 0);

    // The jaw goes round to one side as it chews the cud, and tears while it grazes.
    const chews = !asleep && (deed === 'chew' || lies || grazes) && Math.sin(clock * 0.4) > -0.75;
    const round = clock * CHEWS * Math.PI * 2;
    stance.open = ease(stance.open, chews ? 0.38 + 0.38 * Math.sin(round) : 0, 18);
    stance.grind = ease(stance.grind, chews ? Math.cos(round) : 0, 18);
    const bite = grazes ? Math.max(0, Math.sin(clock * BITES * Math.PI * 2)) ** 6 : 0;
    stance.nod = ease(stance.nod, bite * -0.2 + (asleep ? 0.25 : 0), 14);

    this.#ears(seconds, looks, asleep, shaken, ease);
    this.#blink -= seconds;
    if (this.#blink < -0.16) this.#blink = 1.5 + this.#roll() * 5;
    stance.shut = asleep ? ease(stance.shut, 1, 3) : this.#blink < 0 ? 1 : ease(stance.shut, 0, 20);

    this.#wagging -= seconds;
    if (this.#wagging < -3 - this.#idle) {
      this.#wagging = 0.5 + this.#roll() * 0.9;
      this.#idle = this.#roll() * 9;
    }
    const wags = this.#wagging > 0 && !asleep;
    stance.wag = ease(stance.wag, wags ? Math.sin(clock * 27) : 0, 25);
    stance.tail = ease(stance.tail, asleep ? -1 : looks || deed === 'hop' ? 0.6 : 0, EASE.rest);
    // It breathes, and shifts its weight.
    const stands = 1 - stance.lieHind;
    stance.rise = Math.sin(clock * 1.9) * 0.0035;
    stance.roll = Math.sin(clock * 0.37) * 0.018 * stands + stance.lieHind * 0.07;
  }

  #ears(
    seconds: number,
    looks: boolean,
    asleep: boolean,
    shaken: number,
    ease: (from: number, to: number, rate: number) => number,
  ): void {
    const flick = this.#flick;
    flick.atL += seconds;
    flick.atR += seconds;
    if (flick.atL > flick.left) {
      flick.atL = 0;
      flick.left = 1.2 + this.#roll() * (asleep ? 14 : 6);
    }
    if (flick.atR > flick.right) {
      flick.atR = 0;
      flick.right = 1.2 + this.#roll() * (asleep ? 14 : 6);
    }
    // A flick is two quick beats, against a fly.
    const beat = (since: number): number =>
      since < 0.32 ? Math.sin((since / 0.32) * Math.PI * 4) * 0.85 : 0;
    const usual = looks ? 0.95 : asleep ? -0.5 : 0.05;
    const { stance } = this;
    stance.earL = ease(stance.earL, usual + beat(flick.atL) + shaken * 2, EASE.ears * 2);
    stance.earR = ease(stance.earR, usual + beat(flick.atR) - shaken * 2, EASE.ears * 2);
  }
}
