/**
 * Wayfinding: a way on foot from one spot to another around walls, water, and
 * steep ground, for clicking to walk. It searches a one-metre grid, then
 * straightens the way so nobody walks in zigzags.
 *
 * Depends on: land.ts; heap.ts.
 */
import { Heap } from './heap';
import type { Land } from './land';

/** A spot on the ground, in metres. */
export interface Step {
  readonly x: number;
  readonly z: number;
}

/** What a search needs to know of the land: `Land`, or the field of a fight. */
export type Walkable = Pick<Land, 'canWalk'>;

/** The most grid squares looked at before giving up. */
const MAX_SEARCHED = 9000;
/** The grid squares looked at between two pauses of `seekWay`. */
const AT_ONCE = 60;
/** Side of a grid square, in metres. */
const SQUARE = 1;

/**
 * Finds a way to a spot, or as near to it as can be reached. The result
 * leaves out the start; it is empty if there is nowhere closer to go.
 * `blocked` adds obstacles that core does not know, such as tree trunks.
 */
export function findWay(
  land: Walkable,
  from: Step,
  to: Step,
  blocked?: (x: number, z: number) => boolean,
): Step[] {
  const search = seekWay(land, from, to, blocked);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

/**
 * The same as `findWay`, but pausing often, for those who can wait a few
 * frames for an answer. A long search takes many times longer than a frame.
 */
export function* seekWay(
  land: Walkable,
  from: Step,
  to: Step,
  blocked: (x: number, z: number) => boolean = () => false,
): Generator<void, Step[], void> {
  const clear = (a: Step, b: Step): boolean => {
    if (!land.canWalk(a.x, a.z, b.x, b.z)) return false;
    const steps = Math.ceil(Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2) / 0.4);
    for (let i = 1; i <= steps; i++) {
      if (blocked(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    }
    return true;
  };
  if (clear(from, to)) return [to];

  interface Node extends Step {
    readonly gx: number;
    readonly gz: number;
    readonly cost: number;
    readonly previous: Node | undefined;
  }
  const remaining = (x: number, z: number): number => Math.sqrt((x - to.x) ** 2 + (z - to.z) ** 2);
  const open = new Heap<Node>((n) => n.cost + remaining(n.x, n.z) * 1.05);
  const best = new Map<number, number>();
  const start: Node = { ...from, gx: 0, gz: 0, cost: 0, previous: undefined };
  open.push(start);
  let closest = start;

  for (let searched = 0; searched < MAX_SEARCHED; searched++) {
    if (searched % AT_ONCE === AT_ONCE - 1) yield;
    const node = open.pop();
    if (!node) break;
    if (remaining(node.x, node.z) < remaining(closest.x, closest.z)) closest = node;
    if (remaining(node.x, node.z) < SQUARE) break;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const gx = node.gx + dx;
        const gz = node.gz + dz;
        const cost = node.cost + (dx !== 0 && dz !== 0 ? 1.41421356 : 1) * SQUARE;
        const key = (gz + 2048) * 4096 + gx + 2048;
        if (cost >= (best.get(key) ?? Infinity)) continue;
        const next = { x: from.x + gx * SQUARE, z: from.z + gz * SQUARE };
        if (!clear(node, next)) continue;
        best.set(key, cost);
        open.push({ ...next, gx, gz, cost, previous: node });
      }
    }
  }

  const way: Step[] = [];
  for (let n: Node | undefined = closest; n?.previous; n = n.previous) way.push({ x: n.x, z: n.z });
  way.reverse();
  const last = way[way.length - 1];
  if (last && clear(last, to)) way.push(to);
  return straightened(from, way, clear);
}

/** Skips every step that a straight line can pass by. */
export function straightened(
  from: Step,
  way: readonly Step[],
  clear: (a: Step, b: Step) => boolean,
): Step[] {
  const result: Step[] = [];
  let at = from;
  let i = 0;
  while (i < way.length) {
    let far = i;
    while (far + 1 < way.length && clear(at, way[far + 1] as Step)) far += 1;
    // Safe: `far` never passes the last step.
    at = way[far] as Step;
    result.push(at);
    i = far + 1;
  }
  return result;
}
