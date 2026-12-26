/**
 * The camera of a conversation: where to look from, and when to look from
 * elsewhere. It is worked out anew each time, because people talk anywhere.
 *
 * Many places are tried on both sides of the two who talk: behind either
 * shoulder, from the side, near and far, low and a little higher. Each is moved
 * until both heads fit into the part of the picture that the words leave free,
 * and then judged by what stands in the way, what the camera would stand in, and
 * the light. The camera stays on one side of the line between the two for the
 * whole conversation, as in films, so that nobody seems to swap places.
 *
 * Pure: it knows neither the stage nor the game, only places and sizes, and any
 * two people can be talking. Everything is in metres and radians.
 *
 * Depends on: nothing.
 */

/** A spot in the world. */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Someone who takes part. */
export interface Talker {
  readonly x: number;
  readonly z: number;
  /** The heights of the ground under them and of the middle of their face. */
  readonly ground: number;
  readonly face: number;
  /** Half the height of their head. */
  readonly head: number;
}

/** Something the camera may not stand in or look through: round, or a box that faces a way. */
export interface Thing {
  readonly x: number;
  readonly z: number;
  /** From which height to which it reaches. */
  readonly low: number;
  readonly high: number;
  /** `hard` never comes between. The others only count against a place: people move on, leaves open up. */
  readonly kind: 'hard' | 'person' | 'leaves';
  /** Its radius, if it is round. */
  readonly radius?: number;
  readonly box?: {
    readonly faceX: number;
    readonly faceZ: number;
    readonly width: number;
    readonly depth: number;
  };
}

/** Where the light comes from. */
export interface Light extends Point {
  /** How much it blinds whoever looks into it, from 0 to 1. */
  readonly glare: number;
}

/** Who a picture is of: the one the hero talks to, or the hero. */
export type Subject = 'them' | 'hero';

/** What is known when a place is chosen. */
export interface Setting {
  readonly hero: Talker;
  readonly them: Talker;
  readonly things: readonly Thing[];
  readonly groundAt: (x: number, z: number) => number;
  /** The way to the light, as a vector of length 1. */
  readonly light?: Light | undefined;
  /** The part of the picture's height that the words cover, from the bottom. */
  readonly covered: number;
  /** The width of the picture for its height. */
  readonly aspect: number;
}

/** A view: what the camera looks at, and from where around it. */
export interface Shot {
  readonly aim: Point;
  /** The compass direction the camera looks from, how far above, and how far away. */
  readonly yaw: number;
  readonly tilt: number;
  readonly distance: number;
}

/** A place that was tried: which side of the line, how far around, and what came of it. */
interface Tried {
  readonly shot: Shot;
  readonly side: number;
  readonly round: number;
  readonly cost: number;
}

/** The height of the picture, for each metre of distance, from its middle to its edge: the camera's narrow lens. */
const HALF_LENS = Math.tan((28 * Math.PI) / 360);
/**
 * How far around from behind the hero's back the camera may stand, for a picture of either, the best
 * first. 0 is exactly behind them. The last is for a street so narrow that nothing else fits.
 */
const ROUND: Readonly<Record<Subject, readonly number[]>> = {
  them: [0.48, 0.62, 0.8, 1.05, 1.35, 0.34],
  hero: [2.6, 2.45, 2.25, 2, 2.8],
};
/** How far above, and how many times farther away than need be. */
const TILTS = [0.07, 0.15, 0.3, 0.5] as const;
const WIDER = [1, 1.35] as const;
/** How high a face may be at most, as a share of the picture: of whoever it is of, and of the other. */
const LARGEST = { shown: 0.16, other: 0.24 } as const;
/** The farthest that still counts as a conversation. */
const MOST_AWAY = 10;
/** The parts of the free picture's width and height that the two may fill. */
const FILLS = { wide: 0.72, high: 0.9 } as const;
/** How much of the body shows under the face of whoever the picture is of, in halves of a head. */
const CHEST = 2.6;
/** Room above a face for hair and hats, in halves of a head. */
const HAT = 1.45;
/** Room kept between the camera and things, and at which it no longer matters. */
const CLEAR = 0.5;
const ROOMY = 1.3;
/** What counts against a place. Below 1 is taste; from `BAD` on, the view is not worth going to. */
const COSTS = {
  /** For each step around, up, and away from the first and best. */
  round: 0.16,
  tilt: 0.35,
  wider: 0.5,
  /** Somebody walks between; leaves hang between; the camera stands among leaves. */
  person: 3,
  leaves: 0.8,
  among: 1.4,
  /** The camera nearly touches something. */
  tight: 0.7,
  /** The other of the two is out of sight; the chest is hidden. */
  other: 2.5,
  chest: 0.5,
  /** The sun shines into the lens; the face is lit from behind. */
  glare: 2.2,
  dark: 0.9,
  /** Half a turn of the camera away from where it is. */
  turn: 0.5,
} as const;
const BAD = 5;
/** What may count against a view for it to be worth leaving a good one, only to see the other of the two. */
const WORTH = 1.5;

/** Where the camera of a view stands. */
export function cameraOf({ aim, yaw, tilt, distance }: Shot): Point {
  const flat = Math.cos(tilt) * distance;
  return {
    x: aim.x + Math.sin(yaw) * flat,
    y: aim.y + Math.sin(tilt) * distance,
    z: aim.z + Math.cos(yaw) * flat,
  };
}

/** The shortest way from one direction to another. */
export const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smoothly from 0 to 1 between two moments. */
const ease = (t: number, from = 0, to = 1): number => {
  const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return p * p * (3 - 2 * p);
};

/**
 * The view part of the way from one to another, `t` from 0 to 1. Coming closer, it
 * draws near first and sinks afterwards, and the other way round going back, so that
 * it passes over roofs and not through them.
 */
export function between(a: Shot, b: Shot, t: number): Shot {
  const closer = b.distance < a.distance;
  const [near, sink] = closer ? [ease(t, 0, 0.8), ease(t, 0.15)] : [ease(t, 0.15), ease(t, 0, 0.8)];
  const even = ease(t);
  return {
    aim: {
      x: mix(a.aim.x, b.aim.x, even),
      y: mix(a.aim.y, b.aim.y, even),
      z: mix(a.aim.z, b.aim.z, even),
    },
    yaw: a.yaw + turnTo(a.yaw, b.yaw) * even,
    tilt: mix(a.tilt, b.tilt, sink),
    distance: Math.exp(mix(Math.log(a.distance), Math.log(b.distance), near)),
  };
}

/** Where a spot is on the picture of a view: right and up from its middle, in halves of its height, and how deep. */
export function onPicture({ aim, yaw, tilt, distance }: Shot, at: Point): Point {
  const [x, y, z] = [at.x - aim.x, at.y - aim.y, at.z - aim.z];
  const [sin, cos, up, flat] = [Math.sin(yaw), Math.cos(yaw), Math.sin(tilt), Math.cos(tilt)];
  const deep = distance - (x * sin * flat + y * up + z * cos * flat);
  const scale = 1 / (Math.max(0.1, deep) * HALF_LENS);
  return {
    x: (x * cos - z * sin) * scale,
    y: (y * flat - (x * sin + z * cos) * up) * scale,
    z: deep,
  };
}

/** The part of a line that lies over a thing, from 0 to 1, or nothing. */
function over(thing: Thing, from: Point, to: Point, margin: number): [number, number] | undefined {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const [x, z] = [from.x - thing.x, from.z - thing.z];
  if (thing.box) {
    const { faceX, faceZ, width, depth } = thing.box;
    let [start, end] = [0, 1];
    for (const [at, way, half] of [
      [x * faceX + z * faceZ, dx * faceX + dz * faceZ, depth / 2 + margin],
      [z * faceX - x * faceZ, dz * faceX - dx * faceZ, width / 2 + margin],
    ] as const) {
      if (Math.abs(way) < 1e-9) {
        if (Math.abs(at) > half) return undefined;
        continue;
      }
      const [a, b] = [(-half - at) / way, (half - at) / way];
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
    }
    return start <= end ? [start, end] : undefined;
  }
  const radius = (thing.radius ?? 0) + margin;
  const a = dx * dx + dz * dz;
  const b = x * dx + z * dz;
  const c = x * x + z * z - radius * radius;
  if (a < 1e-9) return c <= 0 ? [0, 1] : undefined;
  const root = b * b - a * c;
  if (root < 0) return undefined;
  const [start, end] = [(-b - Math.sqrt(root)) / a, (-b + Math.sqrt(root)) / a];
  return start <= 1 && end >= 0 ? [Math.max(0, start), Math.min(1, end)] : undefined;
}

/** Whether a straight line comes within `margin` of a thing. */
export function meets(thing: Thing, from: Point, to: Point, margin = 0): boolean {
  const part = over(thing, from, to, margin);
  if (!part) return false;
  const [a, b] = part.map((t) => mix(from.y, to.y, t)) as [number, number];
  return Math.max(a, b) >= thing.low - margin && Math.min(a, b) <= thing.high + margin;
}

/** Someone's body, up to the chin, which must not hide the other's face. */
const bodyOf = ({ x, z, ground, face, head }: Talker): Thing => ({
  x,
  z,
  low: ground,
  high: face + head,
  kind: 'person',
  radius: head * 1.25,
});
const faceOf = ({ x, z, face }: Talker): Point => ({ x, y: face, z });

/** Moves a view until both people fit into the free part of the picture. */
function framed(
  { hero, them, covered, aspect }: Setting,
  subject: Subject,
  yaw: number,
  tilt: number,
): Shot {
  const shown = subject === 'hero' ? hero : them;
  const { cos, sin } = Math;
  const free = { wide: aspect * FILLS.wide, high: (1 - covered) * FILLS.high };
  let distance = 6;
  let aim: Point = {
    x: (hero.x + them.x) / 2,
    y: (hero.face + them.face) / 2,
    z: (hero.z + them.z) / 2,
  };
  for (let i = 0; i < 5; i++) {
    const shot = { aim, yaw, tilt, distance };
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const who of [hero, them]) {
      const { head } = who;
      const top = onPicture(shot, { x: who.x, y: who.face + head * HAT, z: who.z });
      const down = who === shown ? CHEST : 1.1;
      const foot = onPicture(shot, { x: who.x, y: who.face - head * down, z: who.z });
      const half = (head * 1.1) / (top.z * HALF_LENS);
      left = Math.min(left, top.x - half);
      right = Math.max(right, top.x + half);
      low = Math.min(low, foot.y);
      high = Math.max(high, top.y);
    }
    // Slide it so that they are in the middle, then go as near or as far as they fill it.
    const [aside, rise] = [
      ((left + right) / 2) * distance * HALF_LENS,
      ((low + high) / 2) * distance * HALF_LENS,
    ];
    aim = {
      x: aim.x + cos(yaw) * aside - sin(yaw) * sin(tilt) * rise,
      y: aim.y + cos(tilt) * rise,
      z: aim.z - sin(yaw) * aside - cos(yaw) * sin(tilt) * rise,
    };
    const fits = distance * Math.max((right - left) / 2 / free.wide, (high - low) / 2 / free.high);
    const least = [hero, them].map((who) => {
      const share = who === shown ? LARGEST.shown : LARGEST.other;
      const { z: deep } = onPicture({ aim, yaw, tilt, distance }, faceOf(who));
      return distance + who.head / (share * HALF_LENS) - deep;
    });
    distance = Math.max(fits, ...least);
  }
  return { aim, yaw, tilt, distance };
}

/** What counts against a view, or infinity if it cannot be used. From `most` on, the exact number does not matter. */
function judge(setting: Setting, subject: Subject, shot: Shot, most = Infinity): number {
  const { hero, them, things, groundAt, light } = setting;
  const [shown, other] = subject === 'hero' ? [hero, them] : [them, hero];
  const camera = cameraOf(shot);
  const [face, second] = [faceOf(shown), faceOf(other)];
  if (shot.distance > MOST_AWAY || camera.y < groundAt(camera.x, camera.z) + CLEAR) return Infinity;
  if (meets(bodyOf(other), camera, face, shown.head * 0.4)) return Infinity;

  let cost = 0;
  const chest = { ...face, y: shown.face - shown.head * CHEST };
  let isOtherHidden = false;
  let isChestHidden = false;
  let tight = 0;
  for (const thing of things) {
    if (thing.kind === 'leaves') {
      if (meets(thing, camera, camera)) cost += COSTS.among;
      else if (meets(thing, camera, face)) cost += COSTS.leaves;
      continue;
    }
    if (meets(thing, camera, camera, CLEAR)) return Infinity;
    if (meets(thing, camera, face, 0.12)) {
      if (thing.kind === 'hard') return Infinity;
      cost += COSTS.person;
    }
    isOtherHidden ||= meets(thing, camera, second, 0.05);
    isChestHidden ||= meets(thing, camera, chest);
    if (meets(thing, camera, camera, ROOMY)) tight = COSTS.tight;
  }
  cost += tight + (isOtherHidden ? COSTS.other : 0) + (isChestHidden ? COSTS.chest : 0);

  if (light) {
    const [x, y, z] = [face.x - camera.x, face.y - camera.y, face.z - camera.z];
    const far = Math.hypot(x, y, z);
    const into = (x * light.x + y * light.y + z * light.z) / far;
    cost += COSTS.glare * light.glare * ease(into, 0.72, 0.97);
    // Seen from where the light is, a face has none of its own shade.
    const flat = Math.hypot(light.x, light.z) * Math.hypot(x, z) || 1;
    cost += COSTS.dark * ease((x * light.x + z * light.z) / flat, -0.5, 1);
  }
  // The height of the ground takes longest to find out, so it comes last, and only if it matters.
  if (cost >= most) return cost;
  for (const to of [face, second]) {
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      const ground = groundAt(mix(camera.x, to.x, t), mix(camera.z, to.z, t));
      if (ground > mix(camera.y, to.y, t) - 0.12) return Infinity;
    }
  }
  return cost;
}

/** Tries every place for a picture of someone, on one side of the line or on both, and returns the best. */
function best(
  setting: Setting,
  subject: Subject,
  side: number | undefined,
  now: number,
): Tried | undefined {
  const { hero, them } = setting;
  const back = Math.atan2(hero.x - them.x, hero.z - them.z);
  let found: Tried | undefined;
  for (const which of side === undefined ? [1, -1] : [side]) {
    ROUND[subject].forEach((round, r) => {
      const yaw = back + round * which;
      const turn = (COSTS.turn * Math.abs(turnTo(now, yaw))) / Math.PI;
      TILTS.forEach((tilt, t) => {
        let near: Shot | undefined;
        WIDER.forEach((wider, w) => {
          const taste = turn + r * COSTS.round + t * COSTS.tilt + w * COSTS.wider;
          // What cannot win any more needs no closer look.
          if (taste >= (found?.cost ?? Infinity)) return;
          near ??= framed(setting, subject, yaw, tilt);
          const shot = { ...near, distance: near.distance * wider };
          const cost = taste + judge(setting, subject, shot, (found?.cost ?? BAD) - taste);
          if (cost < (found?.cost ?? BAD)) found = { shot, side: which, round, cost };
        });
      });
    });
  }
  return found;
}

/** The best view of someone who talks, or nothing if there is no good one. `now` is the direction it is seen from now. */
export function choose(
  setting: Setting,
  subject: Subject,
  side?: number,
  now = 0,
): { readonly shot: Shot; readonly side: number } | undefined {
  return best(setting, subject, side, now);
}

/** Whether the camera can move from one view to another without going through anything. */
export function isOpen(setting: Setting, a: Shot, b: Shot): boolean {
  for (let i = 1; i < 10; i++) {
    const at = cameraOf(between(a, b, i / 10));
    if (at.y < setting.groundAt(at.x, at.z) + 0.3) return false;
    if (setting.things.some((t) => t.kind !== 'leaves' && meets(t, at, at, 0.35))) return false;
  }
  return true;
}

/** Seconds a view is kept at least, and between two looks at whether it is still good. */
const HOLDS = 4;
const LOOKS_AGAIN = 0.5;
/** The camera glides to a view this near, in radians around, and cuts to one farther off. */
const GLIDES = 1.75;
/** The slow drift while a view is kept: around and nearer, as a share, each second, and for how many seconds. */
const DRIFT = { round: 0.0045, nearer: 0.0035, lasts: 14 } as const;
/** Somebody who stands elsewhere by this much, or words that cover this much more, need another view. */
const MOVED = 0.35;
const COVERS = 0.025;

/** What the camera should do: the view to be at, and whether it is a new one. */
export interface Direction {
  readonly shot: Shot;
  readonly change: 'none' | 'glide' | 'cut';
}

/** Decides, through one conversation, when the camera looks from where. */
export class Director {
  #now: { readonly shot: Shot; readonly subject: Subject; readonly setting: Setting } | undefined;
  #side: number | undefined;
  /** Seconds the view has been kept, and since it was last looked at. */
  #age = 0;
  #since = 0;
  /** Whether there was nothing good anywhere. It is not tried again until something changes. */
  #gaveUp: Setting | undefined;

  /**
   * Moves on. `wanted` is who should be seen now, and `yaw` the direction the camera
   * looks from. `isStill` keeps one view. Returns nothing when no view is good.
   */
  update(
    seconds: number,
    setting: Setting,
    wanted: Subject,
    yaw: number,
    isStill = false,
  ): Direction | undefined {
    this.#age += seconds;
    this.#since += seconds;
    const now = this.#now;
    if (!now) {
      if (this.#gaveUp && isAlike(this.#gaveUp, setting) && this.#since < HOLDS) return undefined;
      return this.#begin(setting, yaw);
    }
    const subject = isStill ? 'them' : wanted;
    if (!isAlike(now.setting, setting))
      return this.#go(setting, now.subject) ?? this.#lose(setting);
    const isKept = this.#age < HOLDS;
    if (subject !== now.subject && !isKept) {
      const next = this.#go(setting, subject);
      if (next) return next;
      // There is no good view of them from this side. Stay, and do not ask in every frame.
      this.#age = HOLDS / 2;
    }
    if (this.#since > LOOKS_AGAIN && !isKept && !isStill) {
      this.#since = 0;
      // Somebody has walked in between, or stands there.
      if (judge(setting, now.subject, now.shot) >= COSTS.person) {
        const next = this.#go(setting, now.subject);
        if (next) return next;
      }
    }
    return { shot: isStill ? now.shot : this.#drift(now.shot), change: 'none' };
  }

  #begin(setting: Setting, yaw: number): Direction | undefined {
    // The side with the better pictures of both. Whoever the hero talks to counts for more.
    const sides = [1, -1].flatMap((side) => {
      const [them, hero] = [best(setting, 'them', side, yaw), best(setting, 'hero', side, yaw)];
      return them ? [{ side, them, cost: them.cost + (hero?.cost ?? BAD) * 0.4 }] : [];
    });
    const [a, b] = sides;
    const chosen = a && b ? (a.cost <= b.cost ? a : b) : a;
    if (!chosen) return this.#lose(setting);
    this.#side = chosen.side;
    return this.#keep(setting, 'them', chosen.them.shot, 'glide');
  }

  #go(setting: Setting, subject: Subject): Direction | undefined {
    const from = this.#now && this.#drift(this.#now.shot);
    const next = best(setting, subject, this.#side, from?.yaw ?? 0);
    if (!next || (subject !== this.#now?.subject && next.cost > WORTH)) return undefined;
    const near = from && Math.abs(turnTo(from.yaw, next.shot.yaw)) < GLIDES;
    const change = near && isOpen(setting, from, next.shot) ? 'glide' : 'cut';
    return this.#keep(setting, subject, next.shot, change);
  }

  #keep(setting: Setting, subject: Subject, shot: Shot, change: Direction['change']): Direction {
    this.#now = { shot, subject, setting };
    this.#gaveUp = undefined;
    this.#age = 0;
    this.#since = 0;
    return { shot, change };
  }

  #lose(setting: Setting): undefined {
    this.#now = undefined;
    this.#side = undefined;
    this.#gaveUp = setting;
    this.#since = 0;
  }

  /** The view as it is by now: a little farther around and nearer. */
  #drift(shot: Shot): Shot {
    // It starts and ends gently.
    const { lasts } = DRIFT;
    const time = lasts * (1 - Math.exp(-this.#age / lasts));
    const away = Math.sign(this.#side ?? 1) * (this.#now?.subject === 'hero' ? -1 : 1);
    return {
      ...shot,
      yaw: shot.yaw + away * DRIFT.round * time,
      distance: shot.distance * (1 - DRIFT.nearer * time),
    };
  }
}

/** Whether a view chosen for one setting is right for another: nobody moved, and the words cover as much. */
function isAlike(a: Setting, b: Setting): boolean {
  const near = (p: Talker, q: Talker): boolean =>
    Math.hypot(p.x - q.x, p.z - q.z, p.face - q.face) < MOVED;
  return (
    near(a.hero, b.hero) &&
    near(a.them, b.them) &&
    Math.abs(a.covered - b.covered) < COVERS &&
    Math.abs(a.aspect - b.aspect) < 0.05
  );
}
