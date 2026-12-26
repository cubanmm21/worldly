/**
 * Plane geometry for the world generator: points, polygons, and spreading
 * sites over an area.
 *
 * Uses only + - * / and Math.sqrt, which give the same result on every
 * machine. Functions such as Math.sin may differ between browsers and would
 * make the same seed give different worlds (ESLint bans them in core).
 *
 * Depends on: dice.ts.
 */
import type { Dice } from './dice';

/** A position on the world map. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Corners of a coastline polygon. Every step turns by 360 / 40 = 9 degrees. */
const COAST_POINTS = 40;
/** The cosine and sine of 9 degrees, written out because Math.cos is not exact. */
const COS_STEP = 0.9876883405951378;
const SIN_STEP = 0.15643446504023087;
/** How many random radii shape a coastline; the points between them are blended. */
const COAST_LOBES = 10;

/** The square of the distance between two points (cheaper than the distance). */
export function distanceSquared(a: Point, b: Point): number {
  return (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
}

/** The distance between two points. */
export function distance(a: Point, b: Point): number {
  return Math.sqrt(distanceSquared(a, b));
}

/** The average position of a list of points. Throws if the list is empty. */
export function centroid(points: readonly Point[]): Point {
  if (points.length === 0) throw new Error('No points to average.');
  const sum = points.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/** The item closest to `target`. Throws if the list is empty. */
export function nearest<T extends Point>(items: readonly T[], target: Point): T {
  let best: T | undefined;
  for (const item of items) {
    if (!best || distanceSquared(item, target) < distanceSquared(best, target)) best = item;
  }
  if (!best) throw new Error('Nothing to search.');
  return best;
}

/**
 * Makes a rough, rounded coastline: an ellipse whose radius wavers between
 * about 68% and 100% of `radiusX` and `radiusY`.
 */
export function coastline(dice: Dice, centre: Point, radiusX: number, radiusY: number): Point[] {
  const lobes = Array.from({ length: COAST_LOBES }, () => dice.int(72, 98) / 100);
  const points: Point[] = [];
  // (dx, dy) walks around the unit circle, turning 9 degrees each step.
  let dx = 1;
  let dy = 0;
  for (let i = 0; i < COAST_POINTS; i++) {
    const position = (i * COAST_LOBES) / COAST_POINTS;
    const lobe = Math.floor(position);
    const from = lobes[lobe] ?? 1;
    const to = lobes[(lobe + 1) % COAST_LOBES] ?? 1;
    // Smoothstep blends neighbouring radii without corners.
    const t = position - lobe;
    const blend = t * t * (3 - 2 * t);
    const radius = from + (to - from) * blend + dice.int(-4, 2) / 100;
    points.push({
      x: Math.round(centre.x + dx * radius * radiusX),
      y: Math.round(centre.y + dy * radius * radiusY),
    });
    [dx, dy] = [dx * COS_STEP - dy * SIN_STEP, dx * SIN_STEP + dy * COS_STEP];
  }
  return points;
}

/** True if a point lies inside a polygon (the even-odd rule). */
export function isInside(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  let previous = polygon[polygon.length - 1];
  for (const corner of polygon) {
    if (
      previous &&
      corner.y > point.y !== previous.y > point.y &&
      point.x <
        ((previous.x - corner.x) * (point.y - corner.y)) / (previous.y - corner.y) + corner.x
    ) {
      inside = !inside;
    }
    previous = corner;
  }
  return inside;
}

/** The distance from a point to the nearest edge of a polygon. */
export function distanceToEdge(point: Point, polygon: readonly Point[]): number {
  let best = Infinity;
  let a = polygon[polygon.length - 1];
  for (const b of polygon) {
    if (a) {
      const lengthSquared = distanceSquared(a, b);
      // How far along the edge from a to b the closest spot lies, from 0 to 1.
      const along =
        lengthSquared === 0
          ? 0
          : ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / lengthSquared;
      const t = Math.max(0, Math.min(1, along));
      const spot = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      best = Math.min(best, distance(point, spot));
    }
    a = b;
  }
  return best;
}

/** Points on a square grid that lie inside a polygon, at least `margin` from its edge. */
export function gridInside(polygon: readonly Point[], step: number, margin: number): Point[] {
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const points: Point[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += step) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
      const point = { x, y };
      if (isInside(point, polygon) && distanceToEdge(point, polygon) >= margin) {
        points.push(point);
      }
    }
  }
  return points;
}

/** Splits points into groups by the nearest site. Group `i` belongs to site `i`. */
export function groupByNearest(points: readonly Point[], sites: readonly Point[]): Point[][] {
  const groups: Point[][] = sites.map(() => []);
  for (const point of points) {
    let best = 0;
    sites.forEach((site, i) => {
      const current = sites[best];
      if (current && distanceSquared(site, point) < distanceSquared(current, point)) best = i;
    });
    groups[best]?.push(point);
  }
  return groups;
}

/**
 * Picks `count` of the given points, spread apart: each pick is the farthest
 * from the earlier picks out of a handful of random candidates.
 */
export function spread(dice: Dice, points: readonly Point[], count: number): Point[] {
  const picks: Point[] = [];
  while (picks.length < count) {
    let best: Point | undefined;
    let bestGap = -1;
    for (let i = 0; i < 12; i++) {
      const candidate = dice.pick(points);
      const gap = Math.min(...picks.map((p) => distanceSquared(p, candidate)), Infinity);
      if (gap > bestGap) {
        best = candidate;
        bestGap = gap;
      }
    }
    if (!best) throw new Error('No points to spread over.');
    picks.push(best);
  }
  return picks;
}

/**
 * Like `spread`, then moves each site to the middle of the area nearest to it
 * (two rounds of Lloyd's algorithm), so the areas come out similar in size.
 */
export function spreadEvenly(dice: Dice, points: readonly Point[], count: number): Point[] {
  let sites = spread(dice, points, count);
  for (let round = 0; round < 2; round++) {
    const groups = groupByNearest(points, sites);
    sites = sites.map((site, i) => {
      const group = groups[i];
      return group && group.length > 0 ? centroid(group) : site;
    });
  }
  return sites;
}

/**
 * The part of a polygon that is closer to `site` than to any of the `others`
 * (one cell of a Voronoi diagram). Used to draw countries on the map.
 */
export function cellAround(
  site: Point,
  others: readonly Point[],
  polygon: readonly Point[],
): Point[] {
  let cell = [...polygon];
  for (const other of others) {
    // Positive on the site's side of the line halfway between the two.
    const side = (p: Point): number => distanceSquared(p, other) - distanceSquared(p, site);
    const kept: Point[] = [];
    cell.forEach((a, i) => {
      const b = cell[(i + 1) % cell.length];
      if (!b) return;
      const sideA = side(a);
      const sideB = side(b);
      if (sideA >= 0) kept.push(a);
      if (sideA >= 0 !== sideB >= 0) {
        // The edge crosses the line: cut it where the two distances are equal.
        const t = sideA / (sideA - sideB);
        kept.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
    });
    cell = kept;
  }
  return cell;
}
