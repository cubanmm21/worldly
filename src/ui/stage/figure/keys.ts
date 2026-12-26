/**
 * Movements written as keys: where some parts of the body are at some moments.
 * Between keys every part runs along its own smooth curve that never swings
 * past a key ("monotone cubic", what animation programs call automatic clamped
 * handles). A hand that passes through a key keeps its speed there, and one that
 * turns back at a key comes to rest: that is what gives a blow its weight.
 *
 * A key names only what matters at that moment. Whatever no key names stays as
 * the stance beneath has it, and everything starts and ends there.
 *
 * Depends on: stance.ts, skeleton.ts.
 */
import { JOINT, type Side } from './skeleton';
import type { Stance } from './stance';

/** Three numbers: a place, a way, or turns around X, Y, and Z. */
export type Triple = readonly [number, number, number];

/** Where an arm is at a key; see ArmStance. */
export interface ArmKey {
  readonly hand?: Triple;
  /** How far the hand is from where the stance beneath has it. */
  readonly shift?: Triple;
  readonly thumb?: Triple;
  readonly elbow?: Triple;
  readonly face?: Triple;
  readonly curl?: number;
  /** How firmly the hand is held to a spot in the space of the figure, and where that is. */
  readonly brace?: number;
  readonly spot?: Triple;
}

/** Where a foot is at a key. */
export interface FootKey {
  /** From where the stance beneath has it: outwards, up, and forward. */
  readonly step?: Triple;
  /** In the space of the figure: outwards, above the ground, and forward. */
  readonly at?: Triple;
  readonly knee?: Triple;
  readonly pitch?: number;
  readonly yaw?: number;
  readonly limp?: number;
}

/** Where some parts of the body are at one moment. */
export interface Key {
  /** Seconds from the beginning. */
  readonly at: number;
  readonly hips?: Triple;
  readonly tilt?: Triple;
  /** Turns the hips to the left, from where the stance beneath has them, in radians. */
  readonly turn?: number;
  readonly twist?: Triple;
  readonly look?: Triple;
  readonly R?: ArmKey;
  readonly L?: ArmKey;
  readonly footR?: FootKey;
  readonly footL?: FootKey;
  readonly join?: number;
  readonly joinAt?: number;
  readonly lids?: number;
  readonly mouth?: number;
  readonly lying?: number;
  readonly gaze?: number;
}

/** One number of a stance. */
interface Channel {
  readonly get: (stance: Stance) => number;
  readonly set: (stance: Stance, value: number) => void;
  /** Whether a stance says anything about it. If not, its curve begins and ends at its own keys. */
  readonly said?: (stance: Stance) => boolean;
}

/** One number of a stance over time. */
interface Track extends Channel {
  readonly times: number[];
  readonly values: number[];
  /** Whether the values are added to the stance beneath. */
  readonly added: boolean;
}

/** A movement that plays once, ready to be played. */
export interface Movement {
  /** When it is over, and when the blow lands or meets, in seconds. */
  readonly lasts: number;
  readonly lands: number;
  readonly tracks: readonly Track[];
}

const AXES = ['x', 'y', 'z'] as const;
const BODY = ['hips', 'tilt', 'twist', 'look'] as const;
const NUMBERS = ['join', 'joinAt', 'lids', 'mouth', 'lying', 'gaze'] as const;
const ARM = ['hand', 'thumb', 'elbow', 'face'] as const;

/** Turns keys, in order of time, into one curve for each number they name. */
export function movement(lasts: number, lands: number, keys: readonly Key[]): Movement {
  const tracks = new Map<string, Track>();
  const put = (
    name: string,
    at: number,
    value: number | undefined,
    channel: () => Channel,
    added = false,
  ): void => {
    if (value === undefined) return;
    const track = tracks.get(name) ?? { ...channel(), times: [], values: [], added };
    tracks.set(name, track);
    track.times.push(at);
    track.values.push(value);
  };
  const vector = (
    name: string,
    at: number,
    value: Triple | undefined,
    of: (s: Stance) => { x: number; y: number; z: number },
    added = false,
    raise = 0,
    said?: (s: Stance) => boolean,
  ): void => {
    AXES.forEach((axis, i) => {
      const number = value?.[i];
      put(
        `${name}.${axis}`,
        at,
        number === undefined ? undefined : number + (i === 1 ? raise : 0),
        () => ({
          get: (s) => of(s)[axis],
          set: (s, v) => {
            of(s)[axis] = v;
          },
          ...(said ? { said } : {}),
        }),
        added,
      );
    });
  };
  const arm = (side: Side, at: number, key: ArmKey): void => {
    for (const part of ARM) vector(`${side}.${part}`, at, key[part], (s) => s.arms[side][part]);
    vector(`${side}.hand`, at, key.shift, (s) => s.arms[side].hand, true);
    const braced = (s: Stance): boolean => s.arms[side].brace > 0;
    vector(`${side}.spot`, at, key.spot, (s) => s.arms[side].spot, false, 0, braced);
    for (const part of ['curl', 'brace'] as const) {
      put(`${side}.${part}`, at, key[part], () => ({
        get: (s) => s.arms[side][part],
        set: (s, v) => {
          s.arms[side][part] = v;
        },
      }));
    }
  };
  const foot = (side: Side, at: number, key: FootKey): void => {
    vector(`${side}.foot`, at, key.step, (s) => s.legs[side].foot, true);
    vector(`${side}.foot`, at, key.at, (s) => s.legs[side].foot, false, JOINT.ankle);
    vector(`${side}.knee`, at, key.knee, (s) => s.legs[side].knee);
    for (const part of ['pitch', 'yaw', 'limp'] as const) {
      put(`${side}.${part}`, at, key[part], () => ({
        get: (s) => s.legs[side][part],
        set: (s, v) => {
          s.legs[side][part] = v;
        },
      }));
    }
  };
  for (const key of keys) {
    const { at } = key;
    for (const part of BODY) vector(part, at, key[part], (s) => s[part]);
    put(
      'tilt.y',
      at,
      key.turn,
      () => ({
        get: (s) => s.tilt.y,
        set: (s, v) => {
          s.tilt.y = v;
        },
      }),
      true,
    );
    for (const part of NUMBERS) {
      put(part, at, key[part], () => ({
        get: (s) => s[part],
        set: (s, v) => {
          s[part] = v;
        },
      }));
    }
    if (key.R) arm('R', at, key.R);
    if (key.L) arm('L', at, key.L);
    if (key.footR) foot('R', at, key.footR);
    if (key.footL) foot('L', at, key.footL);
  }
  return { lasts, lands, tracks: [...tracks.values()] };
}

/** How steep a curve is at a point between two slopes: level where it turns back. */
function steepness(before: number, after: number, spanBefore: number, spanAfter: number): number {
  if (before * after <= 0) return 0;
  const [a, b] = [2 * spanAfter + spanBefore, spanAfter + 2 * spanBefore];
  return (a + b) / (a / before + b / after);
}

/** The value of a curve through points at a moment. It is level at both ends. */
export function curve(times: readonly number[], values: readonly number[], t: number): number {
  const last = times.length - 1;
  if (t <= (times[0] ?? 0)) return values[0] ?? 0;
  if (t >= (times[last] ?? 0)) return values[last] ?? 0;
  let i = 0;
  while (t >= (times[i + 1] as number)) i++;
  const span = (k: number): number => (times[k + 1] as number) - (times[k] as number);
  const slope = (k: number): number =>
    ((values[k + 1] as number) - (values[k] as number)) / span(k);
  const here = slope(i);
  const from = i === 0 ? 0 : steepness(slope(i - 1), here, span(i - 1), span(i));
  const to = i + 1 === last ? 0 : steepness(here, slope(i + 1), span(i), span(i + 1));
  const wide = span(i);
  const u = (t - (times[i] as number)) / wide;
  const v = 1 - u;
  return (
    (values[i] as number) * (1 + 2 * u) * v * v +
    from * wide * u * v * v +
    (values[i + 1] as number) * u * u * (3 - 2 * u) -
    to * wide * u * u * v
  );
}

/**
 * Plays a movement into `out`. Every part named by a key starts where `start`
 * has it and comes to where `end` has it; both are `out` itself if not given.
 */
export function playKeys(
  out: Stance,
  { lasts, tracks }: Movement,
  age: number,
  start = out,
  end = start,
): void {
  // Whether a stance says something about a number is asked before any is changed.
  const said = tracks.map((track) => [track.said?.(start) ?? true, track.said?.(end) ?? true]);
  for (const [i, track] of tracks.entries()) {
    const { times, values, added, get, set } = track;
    const [base, goal] = [get(start), get(end)];
    const all = added ? values.map((value) => value + base) : [...values];
    const when = [...times];
    if ((when[0] ?? 0) > 0 && said[i]?.[0]) {
      when.unshift(0);
      all.unshift(base);
    }
    if ((when[when.length - 1] ?? 0) < lasts && said[i]?.[1]) {
      when.push(lasts);
      all.push(goal);
    }
    set(out, curve(when, all, age));
  }
}
