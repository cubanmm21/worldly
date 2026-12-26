/**
 * Road paths: how each road of the world map winds over the land between its
 * two settlements. Roads avoid steep ground and water, and join roads that
 * are already there.
 *
 * Ways drawn by hand (region.ts) are laid here too, straight along their line.
 *
 * Depends on: heap.ts, noise.ts, world.ts.
 */
import { Heap } from './heap';
import { smoothstep } from './noise';
import { settlementById, type World } from './world';

/** Spacing of the grid that ways are searched on, in metres. */
const STEP = 20;
/** How much climbing one metre in one puts travellers off, against walking on the level. */
const SLOPE_COST = 90;
/** The extra cost of a step over water: bridges are worth a detour. */
const WATER_COST = 5;
/** The extra cost of a step over ground laid out by hand. */
const COVERED_COST = 60;
/** Following an existing road costs only this part of making a new one. */
const REUSE = 0.55;
/** Spacing of the finished path's points, in metres. */
const POINT_GAP = 5;
/** Road surfaces stay at least this far above the water. */
const MIN_HEIGHT = 0.75;
/** How many points on each side are averaged to keep a road from bumping. */
const LEVELLING = 7;
/** The same for a way drawn by hand, which follows the land more closely. */
const WAY_LEVELLING = 2;
/** Land from this low on is the bank of a ford, and from this high on is not, in metres. */
const FORD = [0.6, 2.4] as const;
/** Metres in a map unit. The same as METRES in land.ts, which depends on this file. */
const METRES = 10;

/** How worn a way can be. The generator makes roads and tracks; paths are drawn by hand. */
export const WAY_KINDS = ['road', 'track', 'path'] as const;
/** How worn a way is. */
export type WayKind = (typeof WAY_KINDS)[number];

/** A spot on a road. */
export interface RoadPoint {
  readonly x: number;
  readonly z: number;
  /** The height of the road's surface. */
  readonly height: number;
  /** True where the road crosses water, so needs a bridge. */
  readonly bridge: boolean;
}

/** A way laid over the land. */
export interface Way {
  readonly kind: WayKind;
  readonly points: readonly RoadPoint[];
}

/** The way a road takes from one settlement to another. */
export interface RoadPath extends Way {
  readonly from: string;
  readonly to: string;
  readonly kind: 'road' | 'track';
}

/** The road nearest to a spot. */
export interface RoadHit {
  /** Metres to the middle of the road. */
  readonly distance: number;
  readonly height: number;
  readonly kind: WayKind;
  /** True where the road is a bridge over water. */
  readonly bridge: boolean;
  /** The road's direction here, as a unit vector. */
  readonly dirX: number;
  readonly dirZ: number;
}

/** Ground laid out by hand, which roads enter and leave only by its own ways. */
export interface Approach {
  /**
   * The way after the middle of a settlement until a road is clear of it, toward another
   * settlement. Empty if it was not laid out by hand.
   */
  wayOut(fromId: string, toId: string): readonly Spot[];
  /** Whether a spot lies on such ground, so that roads go around. */
  covers(x: number, z: number): boolean;
}

type HeightAt = (x: number, z: number) => number;

/** Finds the way of every land road. */
export function findRoadPaths(world: World, heightAt: HeightAt, approach?: Approach): RoadPath[] {
  const heights = new Map<number, number>();
  const used = new Set<number>();
  const key = (cx: number, cz: number): number => cz * 4096 + cx;
  const height = (cx: number, cz: number): number => {
    const k = key(cx, cz);
    let h = heights.get(k);
    if (h === undefined) {
      h = heightAt(cx * STEP, cz * STEP);
      heights.set(k, h);
    }
    return h;
  };

  return world.roads.flatMap((road): RoadPath[] => {
    if (road.kind === 'sea') return [];
    const a = settlementById(world, road.from);
    const b = settlementById(world, road.to);
    const out = (at: string, toId: string): readonly Spot[] => approach?.wayOut(at, toId) ?? [];
    // From each middle to where the search begins: only the middle itself, for most.
    const [first, last] = [
      [{ x: a.x * METRES, z: a.y * METRES }, ...out(a.id, b.id)],
      [{ x: b.x * METRES, z: b.y * METRES }, ...out(b.id, a.id)],
    ];
    const cell = (way: readonly Spot[]): [number, number] => {
      // Safe: both ways hold at least the middle.
      const end = way[way.length - 1] as Spot;
      return [Math.round(end.x / STEP), Math.round(end.z / STEP)];
    };
    const cells = search(
      cell(first),
      cell(last),
      height,
      (cx, cz) => used.has(key(cx, cz)),
      (cx, cz) => approach?.covers(cx * STEP, cz * STEP) ?? false,
    );
    for (const [cx, cz] of cells) used.add(key(cx, cz));
    const line = [
      ...first,
      ...cells.slice(1, -1).map(([cx, cz]) => ({ x: cx * STEP, z: cz * STEP })),
      ...last.reverse(),
    ];
    return [
      { from: a.id, to: b.id, kind: road.kind, points: level(evenly(rounded(line)), heightAt) },
    ];
  });
}

/** The cheapest way between two cells: the A* algorithm. */
function search(
  start: readonly [number, number],
  goal: readonly [number, number],
  height: (cx: number, cz: number) => number,
  isUsed: (cx: number, cz: number) => boolean,
  isCovered: (cx: number, cz: number) => boolean,
): [number, number][] {
  interface Node {
    readonly cx: number;
    readonly cz: number;
    readonly cost: number;
    /** Cost so far plus the least it could still take. */
    readonly estimate: number;
    readonly previous: Node | undefined;
  }
  const key = (cx: number, cz: number): number => cz * 4096 + cx;
  const remaining = (cx: number, cz: number): number =>
    Math.sqrt((cx - goal[0]) ** 2 + (cz - goal[1]) ** 2) * REUSE;
  const open = new Heap<Node>((n) => n.estimate);
  const best = new Map<number, number>();
  open.push({
    cx: start[0],
    cz: start[1],
    cost: 0,
    estimate: remaining(...start),
    previous: undefined,
  });

  for (let node = open.pop(); node; node = open.pop()) {
    if (node.cx === goal[0] && node.cz === goal[1]) {
      const way: [number, number][] = [];
      for (let n: Node | undefined = node; n; n = n.previous) way.push([n.cx, n.cz]);
      return way.reverse();
    }
    if ((best.get(key(node.cx, node.cz)) ?? Infinity) < node.cost) continue;
    const from = height(node.cx, node.cz);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const cx = node.cx + dx;
        const cz = node.cz + dz;
        if (cx < 0 || cz < 0 || cx > 4000 || cz > 4000) continue;
        const to = height(cx, cz);
        const length = dx !== 0 && dz !== 0 ? 1.41421356 : 1;
        const slope = (Math.max(0, to) - Math.max(0, from)) / (length * STEP);
        const water = to < 0.2 ? WATER_COST : 0;
        const fresh = length * (1 + slope * slope * SLOPE_COST + water);
        const cost =
          node.cost +
          (isUsed(cx, cz) ? length * REUSE : fresh) +
          (isCovered(cx, cz) ? COVERED_COST : 0);
        const k = key(cx, cz);
        if (cost >= (best.get(k) ?? Infinity)) continue;
        best.set(k, cost);
        open.push({ cx, cz, cost, estimate: cost + remaining(cx, cz), previous: node });
      }
    }
  }
  throw new Error('No way between two settlements.');
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Cuts the corners off a line until it curves (Chaikin's algorithm). */
function rounded(line: readonly Spot[]): Spot[] {
  let points = [...line];
  for (let round = 0; round < 3; round++) {
    const next: Spot[] = [];
    points.forEach((p, i) => {
      const q = points[i + 1];
      if (i === 0) next.push(p);
      if (!q) {
        next.push(p);
        return;
      }
      next.push({ x: p.x * 0.75 + q.x * 0.25, z: p.z * 0.75 + q.z * 0.25 });
      next.push({ x: p.x * 0.25 + q.x * 0.75, z: p.z * 0.25 + q.z * 0.75 });
    });
    points = next;
  }
  return points;
}

/** The same line with its points evenly spaced. */
function evenly(line: readonly Spot[]): Spot[] {
  const first = line[0];
  const last = line[line.length - 1];
  if (!first || !last) return [];
  const result: Spot[] = [first];
  let left = POINT_GAP;
  let at = first;
  for (const next of line.slice(1)) {
    let length = Math.sqrt((next.x - at.x) ** 2 + (next.z - at.z) ** 2);
    while (length >= left && length > 0) {
      at = {
        x: at.x + ((next.x - at.x) * left) / length,
        z: at.z + ((next.z - at.z) * left) / length,
      };
      result.push(at);
      length -= left;
      left = POINT_GAP;
    }
    left -= length;
    at = next;
  }
  result.push(last);
  return result;
}

/** Lays a way drawn by hand over the land. Where it meets water it goes through it. */
export function layWay(line: readonly Spot[], kind: WayKind, heightAt: HeightAt): Way {
  const points = evenly(rounded(line));
  const land = points.map((p) => heightAt(p.x, p.z));
  return {
    kind,
    points: points.map((p, i) => {
      const own = land[i] ?? 0;
      const near = land.slice(Math.max(0, i - WAY_LEVELLING), i + WAY_LEVELLING + 1);
      const even = near.reduce((sum, h) => sum + h, 0) / near.length;
      // By the water it follows the bank down to the ford.
      const dry = smoothstep(...FORD, Math.min(...near));
      return { ...p, height: own + (even - own) * dry, bridge: false };
    }),
  };
}

/** Gives a line heights: those of the land, evened out along the way. */
function level(line: readonly Spot[], heightAt: HeightAt): RoadPoint[] {
  const land = line.map((p) => heightAt(p.x, p.z));
  let heights = land.map((h) => Math.max(MIN_HEIGHT, h));
  for (let round = 0; round < 2; round++) {
    heights = heights.map((own, i) => {
      // The ends stay put, where the road meets a square.
      const reach = Math.min(LEVELLING, i, heights.length - 1 - i);
      if (reach === 0) return own;
      let sum = 0;
      for (let j = i - reach; j <= i + reach; j++) sum += heights[j] ?? own;
      return sum / (2 * reach + 1);
    });
  }
  return line.map((p, i) => ({
    ...p,
    height: heights[i] ?? MIN_HEIGHT,
    bridge: (land[i] ?? 1) < 0.1,
  }));
}

/** One straight piece of a road. */
interface Piece {
  readonly a: RoadPoint;
  readonly b: RoadPoint;
  readonly kind: WayKind;
}

/** Side of a square of the index, in metres. */
const SQUARE = 32;

/** Finds the nearest road quickly, by filing pieces of road under map squares. */
export class RoadIndex {
  readonly #squares = new Map<number, Piece[]>();
  readonly #reach: number;
  readonly #deck: Readonly<Record<WayKind, number>>;

  /**
   * `reach` is how far from a road a spot can be and still find it, and `deck` how
   * far from its middle a bridge carries someone, in metres.
   */
  constructor(roads: readonly Way[], reach: number, deck: Readonly<Record<WayKind, number>>) {
    this.#reach = reach;
    this.#deck = deck;
    for (const { points, kind } of roads) {
      points.forEach((a, i) => {
        const b = points[i + 1];
        if (!b) return;
        const piece = { a, b, kind };
        const left = Math.floor((Math.min(a.x, b.x) - reach) / SQUARE);
        const right = Math.floor((Math.max(a.x, b.x) + reach) / SQUARE);
        const top = Math.floor((Math.min(a.z, b.z) - reach) / SQUARE);
        const bottom = Math.floor((Math.max(a.z, b.z) + reach) / SQUARE);
        for (let sz = top; sz <= bottom; sz++) {
          for (let sx = left; sx <= right; sx++) {
            const key = sz * 4096 + sx;
            const pieces = this.#squares.get(key);
            if (pieces) pieces.push(piece);
            else this.#squares.set(key, [piece]);
          }
        }
      });
    }
  }

  /** The road nearest to a spot, if one is within reach. Whoever is on a bridge is on it, however near another road is. */
  nearest(x: number, z: number): RoadHit | undefined {
    const pieces = this.#squares.get(Math.floor(z / SQUARE) * 4096 + Math.floor(x / SQUARE));
    if (!pieces) return undefined;
    let best = this.#reach * this.#reach;
    let found: Piece | undefined;
    let onBridge = false;
    // Where roads meet at different heights, their surfaces blend: each counts
    // the more the closer it is, so there is no step from one to the other.
    let heights = 0;
    let weights = 0;
    for (const piece of pieces) {
      const { a, b } = piece;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lengthSquared = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared));
      const d = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2;
      const weight = 1 / ((d + 3) * (d + 3));
      heights += (a.height + (b.height - a.height) * t) * weight;
      weights += weight;
      const carries = (a.bridge || b.bridge) && d <= this.#deck[piece.kind] ** 2;
      if (onBridge ? carries && d < best : carries || d < best) {
        [best, found] = [d, piece];
        onBridge = carries;
      }
    }
    if (!found) return undefined;
    const { a, b, kind } = found;
    const length = Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2) || 1;
    return {
      distance: Math.sqrt(best),
      height: heights / weights,
      bridge: a.bridge || b.bridge,
      kind,
      dirX: (b.x - a.x) / length,
      dirZ: (b.z - a.z) / length,
    };
  }
}
