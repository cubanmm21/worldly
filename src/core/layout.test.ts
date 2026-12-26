/**
 * Tests for layout.ts and for how land.ts and townPlan.ts use it: Ashfield is
 * the same village in every world, everything in it can be reached on foot
 * from the road in, and nothing stands in anything else.
 *
 * Depends on: vitest, layout.ts, land.ts, townPlan.ts, wayfinding.ts, and the
 * real game data (testFixtures.ts).
 */
import { describe, expect, it } from 'vitest';
import { drawnLayouts } from '../content/gameData';
import { firstLayout, Land, landOf, outwardFrom, roadInto, WAY_IN } from './land';
import { wallsOf } from './interior';
import { frameToward, onMap, placeLayout, type Frame } from './layout';
import { testCharacter, testContent } from './testFixtures';
import {
  corners,
  doorOf,
  overlap,
  planTown,
  reaches,
  SOLID_SIZES,
  type Box,
  type Spot,
  type TownPlan,
} from './townPlan';
import { createGame } from './state';
import { findWay } from './wayfinding';
import { generateWorld } from './worldgen';

// The layout as drawn. What the owner changes by hand may overlap and stand in a way: the editor
// says so, and it is their decision.
const layout = firstLayout(drawnLayouts);
const cultures = Object.values(testContent.cultures);
const SEEDS = Array.from({ length: 20 }, (_, i) => `ashfield-${i}`);

const apart = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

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
function clashes(plan: TownPlan, roads: readonly (readonly Spot[])[]): string[] {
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
function flood(land: Land, from: Spot, within: number, middle: Spot): (p: Spot) => boolean {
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

describe('the layout of Ashfield', () => {
  const middle = { x: 5000, z: 3000 };
  const settlement = {
    id: 'home',
    name: 'Ashfield',
    kind: 'village',
    regionId: 'r',
    port: false,
    x: 500,
    y: 300,
  } as const;

  it('turns whole with the road in, and nothing overlaps whichever way it comes', () => {
    const ways = Array.from({ length: 24 }, (_, i): Spot => {
      const side = Math.floor(i / 6);
      const t = ((i % 6) / 6) * 200 - 100;
      const [x, z] = [
        [100, t],
        [-t, 100],
        [-100, -t],
        [t, -100],
      ][side] as [number, number];
      return { x: middle.x + x, z: middle.z + z };
    });
    let first: string | undefined;
    for (const toward of ways) {
      const frame = frameToward(middle, toward);
      const road = Array.from({ length: 80 }, (_, i) => {
        const p = onMap(frame, [0, -i * 5]);
        return { ...p, height: 5, bridge: false };
      });
      const hidden: Frame = { ...frame, x: middle.x + 700, z: middle.z };
      const plan = planTown(
        'any',
        settlement,
        [],
        () => 5,
        placeLayout(layout, frame, road, hidden),
      );
      expect(clashes(plan, [])).toEqual([]);
      // Measured along the road and across it, every door is always in the same place.
      const doors = plan.buildings.map((b) => {
        const d = doorOf(b);
        const [dx, dz] = [d.x - middle.x, d.z - middle.z];
        const east = dx * -frame.northZ + dz * frame.northX;
        const north = dx * frame.northX + dz * frame.northZ;
        return `${b.id} ${(east + 0.001).toFixed(1)} ${(north + 0.001).toFixed(1)}`;
      });
      first ??= doors.join();
      expect(doors.join()).toBe(first);
    }
  });

  it('keeps every camp and house within its reach, and every name unique', () => {
    const frame = frameToward(middle, { x: middle.x, z: middle.z + 100 });
    const plan = placeLayout(layout, frame, [], undefined);
    for (const b of plan.buildings) {
      for (const c of corners(b, 0)) expect(apart(c, middle), b.id).toBeLessThan(layout.radius);
    }
    for (const c of plan.camps) {
      for (const p of corners(c, 0)) expect(apart(p, middle), c.id).toBeLessThan(layout.reach);
      const things = c.fixtures.flatMap((f) => corners({ ...f, width: 1, depth: 1 }, 0));
      for (const p of [...things, ...c.spots]) expect(reaches(c, p, 0), c.id).toBe(true);
    }
    const ids = [
      ...plan.buildings,
      ...plan.spots,
      ...plan.camps,
      ...plan.camps.flatMap((c) => c.spots),
    ].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Ashfield in the world', () => {
  it('is the first village of every world, the same for the same seed', () => {
    const world = generateWorld('twice', cultures, layout.name);
    const [a, b] = [new Land('twice', world, layout), new Land('twice', world, layout)];
    const plain = (p: TownPlan): unknown => JSON.parse(JSON.stringify(p));
    expect(plain(a.planOf(world.startId))).toEqual(plain(b.planOf(world.startId)));
    expect(world.settlements.filter((s) => s.name === 'Ashfield').map((s) => s.id)).toEqual([
      world.startId,
    ]);
  }, 60_000);

  it.each(SEEDS)(
    'can be walked all over from the road in: %s',
    (seed) => {
      const game = createGame({ seed, character: testCharacter }, testContent);
      const land = landOf(game);
      const plan = land.planOf(game.world.startId);
      // Where the soldiers' checkpoint is just out of sight.
      const outward = outwardFrom(roadInto(land, game.world.startId), game.world.startId);
      const start = outward.find((p) => apart(p, plan) > WAY_IN) ?? expect.fail('no way in');
      expect(land.canStand(start.x, start.z)).toBe(true);
      const roads = land.roads
        .filter((r) => [r.from, r.to].includes(game.world.startId))
        .map((r) => r.points);

      // The hero begins outside, on a road that keeps clear of other settlements if any does.
      const isClear = (points: readonly Spot[]): boolean =>
        points.every(
          (p) =>
            apart(p, plan) > WAY_IN ||
            land.towns.every((t) => apart(t, plan) < 1 || apart(t, p) >= t.radius + 30),
        );
      const roadIn = roadInto(land, game.world.startId).points;
      expect(roadIn).toBe(roads.find(isClear) ?? roads[0]);
      const stop = plan.camps.find((c) => c.id === 'checkpoint') ?? expect.fail('no checkpoint');
      for (const p of stop.fixtures) expect(apart(p, plan)).toBeLessThan(layout.reach);
      expect(apart(start, plan)).toBeGreaterThan(WAY_IN - 1);

      expect(clashes(plan, roads)).toEqual([]);
      // Roads between other places go around it.
      for (const r of land.roads) {
        if ([r.from, r.to].includes(game.world.startId)) continue;
        const nearest = Math.min(...r.points.map((p) => apart(p, plan)));
        expect(nearest, `${r.from} to ${r.to}`).toBeGreaterThan(layout.reach * 0.95);
      }

      expect(plan.camps.map((c) => c.id)).toEqual([
        'staging-field',
        'north-camp',
        'east-camp',
        'west-camp',
        'checkpoint',
        'cold-camp',
      ]);
      const near = [
        ...plan.buildings.map((b) => ({ id: b.id, ...doorOf(b) })),
        ...plan.spots,
        ...plan.camps.filter((c) => !c.isHidden).flatMap((c) => c.spots),
      ];
      const canReach = flood(land, start, apart(start, plan) + 25, plan);
      expect(near.filter((p) => !canReach(p)).map((p) => p.id)).toEqual([]);

      // Clicking, as far off as can be seen: from the road to the pavilion, on to the inn,
      // and from the square to every camp.
      const inn = plan.buildings.find((b) => b.use === 'inn') ?? expect.fail('no inn');
      const square = { x: plan.x, z: plan.z };
      const camps = plan.camps.filter((c) => !c.isHidden && c.id !== 'checkpoint');
      const firstOf = (c: (typeof camps)[number]): Spot => c.spots[0] as Spot;
      // Safe: the list of camps was checked above.
      const pavilion = firstOf(camps[0] as (typeof camps)[number]);
      const trips: [Spot, Spot][] = [
        [start, pavilion],
        [pavilion, doorOf(inn)],
        ...camps.map((c): [Spot, Spot] => [square, firstOf(c)]),
      ];
      for (const [from, to] of trips) {
        const way = findWay(land, from, { x: to.x, z: to.z });
        expect(way[way.length - 1], `${seed}: ${to.x - plan.x}, ${to.z - plan.z}`).toEqual({
          x: to.x,
          z: to.z,
        });
      }

      const cold = plan.camps.find((c) => c.isHidden) ?? expect.fail('no hidden camp');
      expect(apart(cold, plan)).toBeGreaterThan((layout.hidden?.distance[0] ?? 0) - 1);
      expect(land.townAt(cold.x, cold.z)).toBeUndefined();
      // Straight from the edge of the village, around what is in the way.
      const reached = cold.spots.filter((p) => !canStandNear(land, p));
      expect(reached).toEqual([]);
    },
    60_000,
  );
});

/** Whether a spot can be stood on, and left. */
function canStandNear(land: Land, p: Spot & { faceX: number; faceZ: number }): boolean {
  return land.canStand(p.x, p.z) && land.canWalk(p.x, p.z, p.x + p.faceX, p.z + p.faceZ);
}
