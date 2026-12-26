/**
 * What tests ask of every settlement laid out by hand: whether anything stands
 * in anything else or in a way, and where one can walk to from a spot. Used by
 * layout.test.ts (Ashfield) and neighbours.test.ts (Stowbridge and Kingstead).
 *
 * Depends on: interior.ts, land.ts (types), townPlan.ts.
 */
import { wallsOf } from './interior';
import type { Land } from './land';
import { overlap, reaches, SOLID_SIZES, type Box, type Spot, type TownPlan } from './townPlan';

/** The distance between two spots. */
export const apart = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

/** Every named place of a plan, with a name for messages. */
function solidsOf(plan: TownPlan): (Box & { name: string })[] {
  const fixtures = [
    ...plan.fixtures.map((f) => ({ ...f, where: 'village' })),
    ...plan.camps.flatMap((c) => c.fixtures.map((f) => ({ ...f, where: c.id }))),
  ];
  return [
    // What stands in a room may stand under its roof, but not in its walls.
    ...plan.buildings.flatMap(({ inside, ...b }) =>
      inside
        ? wallsOf({ ...b, inside }).map((wall) => ({ ...wall, name: `a wall of ${b.id}` }))
        : [{ ...b, name: b.id }],
    ),
    ...fixtures.flatMap((f) => {
      const size = SOLID_SIZES[f.kind];
      if (!size) return [];
      const home = plan.camps.find((c) => c.id === f.where) ?? plan;
      const at = `${(f.x - home.x).toFixed(1)}, ${(f.z - home.z).toFixed(1)}`;
      return [{ ...f, width: size[0], depth: size[1], name: `${f.where} ${f.kind} (${at})` }];
    }),
  ];
}

/** What is put together from pieces, or meets at a corner. */
const JOINED = ['drystone', 'stakes', 'hedge', 'ditch', 'a wall of'];

/** What stands in, or on the edge of, something else. */
export function clashes(plan: TownPlan, roads: readonly (readonly Spot[])[]): string[] {
  const found: string[] = [];
  const solids = solidsOf(plan);
  solids.forEach((a, i) => {
    for (const b of solids.slice(i + 1)) {
      // Pieces of one wall, or of one row of stakes or hedges, may touch.
      const touching = JOINED.some((kind) => a.name.includes(kind) && b.name.includes(kind));
      // Furniture stands against the wall, in the hand's breadth where nobody can walk.
      const room = [a, b].some((one) => one.name.startsWith('a wall of')) ? -0.1 : 0.1;
      if (!touching && overlap(a, b, room)) found.push(`${a.name} / ${b.name}`);
    }
    for (const way of [...roads, ...plan.streets, ...plan.camps.flatMap((c) => c.lanes)]) {
      if (way.some((p) => reaches(a, p, 0.9))) found.push(`${a.name} / a way`);
    }
    for (const f of plan.fields) if (overlap(a, f, 0.5)) found.push(`${a.name} / a field`);
  });
  plan.fields.forEach((f, i) => {
    for (const other of plan.fields.slice(i + 1)) if (overlap(f, other)) found.push('two fields');
    for (const c of plan.camps) if (overlap(f, c, 0)) found.push(`a field / ${c.id}`);
    for (const way of [...roads, ...plan.streets]) {
      if (way.some((p) => reaches(f, p, 2))) found.push(`field ${i} / a way`);
    }
  });
  return [...new Set(found)];
}

/** Everywhere that can be walked to from a spot, as a test for others. */
export function flood(land: Land, from: Spot, within: number, middle: Spot): (p: Spot) => boolean {
  const key = (i: number, j: number): number => (j + 1024) * 4096 + i + 1024;
  const seen = new Set([key(0, 0)]);
  const open: [number, number][] = [[0, 0]];
  const at = (i: number, j: number): Spot => ({ x: from.x + i, z: from.z + j });
  for (let next = open.pop(); next; next = open.pop()) {
    const [i, j] = next;
    const here = at(i, j);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const k = key(i + di, j + dj);
      const there = at(i + di, j + dj);
      if (seen.has(k) || apart(there, middle) > within) continue;
      if (!land.canWalk(here.x, here.z, there.x, there.z)) continue;
      seen.add(k);
      open.push([i + di, j + dj]);
    }
  }
  return (p) => {
    const [i, j] = [Math.round(p.x - from.x), Math.round(p.z - from.z)];
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const q = at(i + di, j + dj);
        if (seen.has(key(i + di, j + dj)) && land.canWalk(q.x, q.z, p.x, p.z)) return true;
      }
    }
    return false;
  };
}
