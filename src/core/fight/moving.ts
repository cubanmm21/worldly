/**
 * Moving in a fight: where someone can go with the metres they have left, what
 * a way costs, and who gets to strike at them along it.
 *
 * Depends on: heap.ts, wayfinding.ts; field.ts, fight.ts, ground.ts of this folder.
 */
import { Heap } from '../heap';
import { seekWay, straightened } from '../wayfinding';
import { apart, strideCost, type Spot } from './field';
import {
  has,
  isAble,
  otherSide,
  standing,
  weaponOf,
  withinReach,
  type Bout,
  type Fighter,
} from './fight';
import { leadsThroughFire } from './ground';

/** How finely a way is searched for places where someone may strike, in metres. */
const WATCH = 0.25;
/** Forgives rounding when a way costs exactly what is left. */
const SLACK = 1e-6;
/** The eight neighbours of a square, and how far they are. */
const NEIGHBOURS = [-1, 0, 1]
  .flatMap((dx) => [-1, 0, 1].map((dz) => ({ dx, dz })))
  .filter(({ dx, dz }) => dx !== 0 || dz !== 0);

/** A square that can be reached. */
export interface Reached extends Spot {
  /** Metres of movement it takes to get here. */
  readonly cost: number;
  readonly previous: Reached | undefined;
}

/** Everywhere someone can get to with a number of metres, on a grid of one metre. */
export interface Reach {
  readonly start: Spot;
  readonly metres: number;
  /** Every square that can be reached, the nearest first. The first is the start. */
  readonly spots: readonly Reached[];
  /** The square nearest to a spot, if it can be reached. */
  near(spot: Spot): Reached | undefined;
}

/** Whether a body on its way from one spot to another runs into an enemy. Friends step aside. */
function meetsEnemy(enemies: readonly Fighter[], mover: Fighter, from: Spot, to: Spot): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = dx * dx + dz * dz;
  return enemies.some((e) => {
    const t =
      length === 0
        ? 0
        : Math.max(0, Math.min(1, ((e.x - from.x) * dx + (e.z - from.z) * dz) / length));
    const near = (from.x + dx * t - e.x) ** 2 + (from.z + dz * t - e.z) ** 2;
    if (near >= (mover.radius + e.radius) ** 2) return false;
    // Whoever is already too close, after a shove perhaps, can step away.
    return t > 0 || (to.x - e.x) ** 2 + (to.z - e.z) ** 2 <= near;
  });
}

/** Whether nobody else on their feet stands where someone wants to stop. */
export function isFree(bout: Bout, mover: Fighter, spot: Spot): boolean {
  return bout.fight.fighters.every(
    (f) =>
      f.id === mover.id ||
      f.state !== 'standing' ||
      apart(f, spot) >= mover.radius + f.radius - SLACK,
  );
}

/** Whether a straight line can be walked, and what it costs; Infinity if it cannot. */
export function lineCost(bout: Bout, mover: Fighter, from: Spot, to: Spot): number {
  if (meetsEnemy(standing(bout.fight, otherSide(mover.side)), mover, from, to)) return Infinity;
  return strideCost(bout.field, from, to);
}

/** Works out everywhere a fighter can get to with the metres they have left, or with others. */
export function reachOf(bout: Bout, mover: Fighter, metres = mover.movement): Reach {
  const enemies = standing(bout.fight, otherSide(mover.side));
  const start: Reached = { x: mover.x, z: mover.z, cost: 0, previous: undefined };
  const keyOf = (spot: Spot): number =>
    (Math.round(spot.z - start.z) + 512) * 1024 + Math.round(spot.x - start.x) + 512;
  const open = new Heap<Reached>((s) => s.cost);
  const best = new Map<number, number>([[keyOf(start), 0]]);
  const done = new Map<number, Reached>();
  open.push(start);
  for (let node = open.pop(); node; node = open.pop()) {
    const key = keyOf(node);
    if (done.has(key)) continue;
    done.set(key, node);
    for (const { dx, dz } of NEIGHBOURS) {
      const next = { x: node.x + dx, z: node.z + dz };
      const nextKey = keyOf(next);
      if (done.has(nextKey)) continue;
      const known = best.get(nextKey) ?? Infinity;
      // Nothing is cheaper than flat ground, so many squares need no closer look.
      const least = node.cost + (dx !== 0 && dz !== 0 ? 1.41421356 : 1);
      if (least >= known || least > metres + SLACK) continue;
      if (meetsEnemy(enemies, mover, node, next)) continue;
      const cost = node.cost + strideCost(bout.field, node, next);
      if (cost >= known || cost > metres + SLACK) continue;
      best.set(nextKey, cost);
      open.push({ ...next, cost, previous: node });
    }
  }
  return { start, metres, spots: [...done.values()], near: (spot) => done.get(keyOf(spot)) };
}

/** Someone who gets to strike at a fighter on their way. */
export interface Opening {
  /** Who strikes. */
  readonly by: string;
  /** Where the mover is then. */
  readonly at: Spot;
  /** How far along the way that is, in metres. */
  readonly along: number;
  /** "leaving" their reach, or running into a "line" that is held, which also stops. */
  readonly why: 'leaving' | 'line';
}

/**
 * Everyone who gets to strike along a way, in order. Those who hold the line
 * strike at whoever comes into their reach or leaves it; others only at whoever
 * leaves, once a round. Nobody does with a bow in hand, blinded, or lying
 * down, and nobody but a held line does at someone who is light on their feet.
 */
export function openingsOn(bout: Bout, mover: Fighter, way: readonly Spot[]): Opening[] {
  const watchers = standing(bout.fight, otherSide(mover.side)).flatMap((enemy) => {
    const weapon = weaponOf(bout.content, enemy);
    const holds = has(enemy, 'holding');
    const strikes = holds || (enemy.reaction && !has(mover, 'nimble'));
    if (!isAble(enemy) || !weapon || weapon.range || !strikes) return [];
    if (has(enemy, 'blinded') || has(enemy, 'prone')) return [];
    return [{ enemy, weapon, holds, inside: withinReach(enemy, weapon, mover), spent: false }];
  });
  const openings: Opening[] = [];
  if (watchers.length === 0) return openings;
  let at: Spot = mover;
  let along = 0;
  for (const corner of way) {
    const length = apart(at, corner);
    const steps = Math.ceil(length / WATCH);
    const from = at;
    for (let i = 1; i <= steps; i++) {
      const next = {
        x: from.x + ((corner.x - from.x) * i) / steps,
        z: from.z + ((corner.z - from.z) * i) / steps,
      };
      for (const w of watchers) {
        const inside = withinReach(w.enemy, w.weapon, next);
        if (inside !== w.inside && !w.spent) {
          // Whoever leaves is struck just before; whoever comes in, just after.
          if (!inside) {
            openings.push({ by: w.enemy.id, at, along, why: w.holds ? 'line' : 'leaving' });
          } else if (w.holds) {
            openings.push({ by: w.enemy.id, at: next, along: along + length / steps, why: 'line' });
          }
          w.spent = !inside || w.holds;
        }
        w.inside = inside;
      }
      at = next;
      along += length / steps;
    }
  }
  return openings;
}

/** A way to somewhere, and what it brings. */
export interface MovePlan {
  /** Why it cannot be done, as a sentence; undefined if it can. */
  readonly problem: string | undefined;
  /** The corners of the way, without the start. */
  readonly way: readonly Spot[];
  /** Metres of movement it takes. */
  readonly cost: number;
  /** Who gets to strike along it. */
  readonly openings: readonly Opening[];
  /** Whether it leads through fire. */
  readonly burns?: boolean;
}

/**
 * The best way for a fighter to walk to a spot this turn. Pass a `reach` that
 * was already worked out when asking about many spots, as when hovering.
 */
export function planMove(bout: Bout, mover: Fighter, to: Spot, reach?: Reach): MovePlan {
  const cannot = (problem: string): MovePlan => ({ problem, way: [], cost: 0, openings: [] });
  if (!bout.field.holds(to.x, to.z)) return cannot('That is outside the fight.');
  if (!isFree(bout, mover, to)) return cannot('Someone is standing there.');
  let way: Spot[] = [];
  let cost = lineCost(bout, mover, mover, to);

  // Through the squares around the spot, if that is cheaper than straight ahead.
  // Nothing is cheaper than a straight line over open ground.
  const direct = cost <= apart(mover, to) + SLACK;
  const squares = direct ? undefined : (reach ?? reachOf(bout, mover));
  let last: Reached | undefined;
  for (const { dx, dz } of [{ dx: 0, dz: 0 }, ...NEIGHBOURS]) {
    const node = squares?.near({ x: to.x + dx, z: to.z + dz });
    if (!node || node.cost >= cost - SLACK) continue;
    const total = node.cost + lineCost(bout, mover, node, to);
    if (total < cost - SLACK) [cost, last] = [total, node];
  }
  if (cost === Infinity) return cannot('There is no way there.');
  if (last) {
    const costs = new Map<Spot, number>([[to, cost]]);
    for (let n: Reached | undefined = last; n?.previous; n = n.previous) {
      way.push(n);
      costs.set(n, n.cost);
    }
    way.reverse();
    if (apart(last, to) > SLACK) way.push(to);
    // A straight line may cut corners, but not through a ford that the way goes around.
    way = straightened(mover, way, (a, b) => {
      const known = (costs.get(b) ?? 0) - (costs.get(a) ?? 0);
      return lineCost(bout, mover, a, b) <= known + SLACK;
    });
    let at: Spot = mover;
    cost = 0;
    for (const corner of way) {
      cost += strideCost(bout.field, at, corner);
      at = corner;
    }
  } else {
    way = [to];
  }
  const openings = openingsOn(bout, mover, way);
  if (cost > mover.movement + SLACK) {
    return { problem: 'Too far for this turn.', way, cost, openings };
  }
  const burns = leadsThroughFire(bout.fight.ground, bout.content.props, mover, way);
  return { problem: undefined, way, cost, openings, ...(burns ? { burns } : {}) };
}

/**
 * The farthest spot a fighter can stop at this turn on the way to somewhere
 * more than a turn away, or undefined if no step brings them closer. A long
 * search pauses often, so that it can be spread over several frames.
 */
export function* stepToward(
  bout: Bout,
  mover: Fighter,
  goal: Spot,
  reach: Reach,
): Generator<void, Spot | undefined, void> {
  const way = yield* seekWay(
    {
      canWalk: (ax, az, bx, bz) =>
        strideCost(bout.field, { x: ax, z: az }, { x: bx, z: bz }) < Infinity,
    },
    mover,
    goal,
    (x, z) =>
      bout.fight.fighters.some(
        (f) =>
          f.side !== mover.side &&
          f.state === 'standing' &&
          apart(f, { x, z }) < f.radius + mover.radius &&
          apart(f, goal) > f.radius + mover.radius,
      ),
  );
  let best: Spot | undefined;
  let at: Spot = mover;
  for (const corner of way) {
    const steps = Math.ceil(apart(at, corner) / 0.5);
    for (let i = 1; i <= steps; i++) {
      const node = reach.near({
        x: at.x + ((corner.x - at.x) * i) / steps,
        z: at.z + ((corner.z - at.z) * i) / steps,
      });
      if (!node) return best;
      if (node.previous && isFree(bout, mover, node)) best = { x: node.x, z: node.z };
    }
    at = corner;
  }
  return best;
}
