/**
 * Pushing: where someone ends up who is shoved, thrown back, or carried along,
 * and what they hit, fall off, or fall into on the way. `predictPush` only
 * looks, so the player can be shown the result before choosing, and enemies can
 * weigh it up; `push` makes it happen.
 *
 * Depends on: land.ts (steepness); field.ts, fight.ts, wounds.ts of this folder.
 */
import { MAX_SLOPE } from '../land';
import type { Obstacle } from './events';
import { apart, footing, isDeep, type Spot } from './field';
import { fighterOf, type Bout, type Fighter, type Fray } from './fight';
import { gain, harm } from './wounds';

/** How finely a push is followed, in metres. */
const STEP = 0.25;
/** The farthest a fall carries someone sideways, in metres. */
const LONGEST_TUMBLE = 8;
/** Falls up to this many metres do no harm. */
const SAFE_FALL = 1;
/** Damage for each metre fallen beyond that. */
const FALL_DAMAGE = 3;
/** Whoever falls this far, in metres, lands lying down. */
const FALL_PRONE = 2;
/** Damage for running into something, and for each metre of the push that was left. */
const COLLISION_DAMAGE = 2;
/** See `COLLISION_DAMAGE`. */
const COLLISION_PER_METRE = 2;
/** How far around a landing place is searched for room, in metres. */
const ROOM = [0.75, 1.5, 2.25, 3] as const;

/** Where a push leads. */
export interface PushResult {
  /** The way along the ground until the end or the edge, with the start first. */
  readonly way: readonly Spot[];
  /** Where they come to rest. */
  readonly end: Spot;
  readonly fall: { readonly from: Spot; readonly at: Spot; readonly height: number } | undefined;
  readonly collision: { readonly at: Spot; readonly into: Obstacle } | undefined;
  /** Whether they end in water too deep to stand in. */
  readonly splash: boolean;
  /** What the fall and the collision do to them. */
  readonly fallDamage: number;
  readonly collisionDamage: number;
}

/** What a fall does. */
export function fallDamage(height: number): number {
  return Math.max(0, Math.round((height - SAFE_FALL) * FALL_DAMAGE));
}

/** Works out where a push leads. `ignoring` are people it passes, such as whoever pushes. */
export function predictPush(
  bout: Bout,
  target: Fighter,
  direction: Spot,
  metres: number,
  ignoring: readonly string[] = [],
): PushResult {
  const { field, fight } = bout;
  let at: Spot = { x: target.x, z: target.z };
  let height = footing(field, at.x, at.z);
  let edge: { spot: Spot; height: number } | undefined;
  let collision: PushResult['collision'];
  let left = metres;
  let tumbled = 0;
  while (edge ? tumbled < LONGEST_TUMBLE : left > 1e-9) {
    const step = edge ? STEP : Math.min(STEP, left);
    const next = { x: at.x + direction.x * step, z: at.z + direction.z * step };
    if (!field.holds(next.x, next.z)) break;
    const below = footing(field, next.x, next.z);
    const drop = height - below;
    // Someone who has gone over an edge falls until the ground is walkable again.
    if (edge && drop <= MAX_SLOPE * step) {
      break;
    }
    const thing = field.standsAt(next.x, next.z);
    if (thing?.solid) {
      collision = { at, into: { kind: 'thing', thing: thing.kind, name: thing.name } };
      break;
    }
    const inWay = fight.fighters.find(
      (f) =>
        f.id !== target.id &&
        f.state === 'standing' &&
        !ignoring.includes(f.id) &&
        apart(f, next) < f.radius + target.radius &&
        apart(f, next) < apart(f, at) &&
        Math.abs(footing(field, f.x, f.z) - below) < f.height,
    );
    if (inWay) {
      collision = { at, into: { kind: 'fighter', id: inWay.id } };
      break;
    }
    if (-drop > MAX_SLOPE * step) {
      collision = { at, into: { kind: 'slope' } };
      break;
    }
    if (!edge && drop > MAX_SLOPE * step) edge = { spot: at, height };
    if (edge) tumbled += step;
    else left -= step;
    at = next;
    height = below;
  }
  const start = { x: target.x, z: target.z };
  const splash = isDeep(field, at);
  const fell = edge ? edge.height - height : 0;
  const end = collision || !edge ? at : roomNear(bout, target, at);
  return {
    way: edge ? [start, edge.spot] : [start, at],
    end,
    fall: edge ? { from: edge.spot, at: end, height: fell } : undefined,
    collision,
    splash,
    fallDamage: edge && !splash ? fallDamage(fell) : 0,
    collisionDamage: collision ? COLLISION_DAMAGE + Math.round(left * COLLISION_PER_METRE) : 0,
  };
}

/** The spot itself if nobody stands there, or the nearest one beside it with room. */
export function roomNear(bout: Bout, who: Fighter, spot: Spot): Spot {
  const others = bout.fight.fighters.filter((f) => f.id !== who.id && f.state === 'standing');
  const fits = (s: Spot): boolean =>
    bout.field.holds(s.x, s.z) &&
    !bout.field.standsAt(s.x, s.z)?.solid &&
    others.every((f) => apart(f, s) >= f.radius + who.radius);
  if (fits(spot)) return { x: spot.x, z: spot.z };
  const height = footing(bout.field, spot.x, spot.z);
  for (const metres of ROOM) {
    for (const dx of [0, -1, 1]) {
      for (const dz of [0, -1, 1]) {
        const beside = { x: spot.x + dx * metres, z: spot.z + dz * metres };
        if (Math.abs(footing(bout.field, beside.x, beside.z) - height) > 1) continue;
        if ((dx !== 0 || dz !== 0) && fits(beside)) return beside;
      }
    }
  }
  return { x: spot.x, z: spot.z };
}

/** What a push does to its target altogether. */
export function pushDamage(result: PushResult): number {
  return result.fallDamage + result.collisionDamage;
}

/** Pushes someone, with everything that comes of it. */
export function push(
  fray: Fray,
  target: Fighter,
  by: Fighter,
  direction: Spot,
  metres: number,
): PushResult {
  const result = predictPush(fray, target, direction, metres, [by.id]);
  const [start, stop] = [result.way[0], result.way[result.way.length - 1]];
  if (start && stop && apart(start, stop) > 0) {
    fray.events.push({
      type: 'pushed',
      who: target.id,
      by: by.id,
      way: [...result.way],
    });
  }
  target.x = result.end.x;
  target.z = result.end.z;
  if (result.fall) {
    fray.events.push({ type: 'fell', who: target.id, ...result.fall });
  }
  if (result.splash) {
    fray.events.push({ type: 'splashed', who: target.id, at: { ...result.end } });
  } else if (result.fall && result.fallDamage > 0) {
    harm(fray, target, result.fallDamage, 'fall', by.id);
  }
  if (result.fall && result.fall.height >= FALL_PRONE && !result.splash) {
    gain(fray, target, 'prone', 1);
  }
  if (result.collision) {
    const { into } = result.collision;
    fray.events.push({ type: 'collided', who: target.id, ...result.collision });
    harm(fray, target, result.collisionDamage, 'collision', by.id);
    if (into.kind === 'fighter') {
      harm(fray, fighterOf(fray.fight, into.id), result.collisionDamage, 'collision', by.id);
    }
  }
  return result;
}
