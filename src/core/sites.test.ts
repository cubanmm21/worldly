/**
 * Tests for what is made by hand in the template world: settlements with a
 * layout of their own, sites, caves, ways, and the edge. They hold for whatever
 * is in the data, so whoever adds a place learns here what is wrong with it.
 *
 * Depends on: vitest, caves.ts, edge.ts, land.ts, sites.ts, and the real game
 * data (testFixtures.ts).
 */
import { describe, expect, it } from 'vitest';
import { edgeInTheWay } from './edge';
import { distanceToEdge, isInside } from './geometry';
import { TEMPLATE_SEED } from './handwork';
import { firstLayout, Land, landOf, WADING_DEPTH, worldFor } from './land';
import { applyAction } from './reducer';
import { pointedOut } from './remarks';
import { hearOf, isOnMap, type PlacedSite } from './sites';
import { createGame, gameStateSchema, type GameState } from './state';
import { newTestGame, testCharacter, testContent } from './testFixtures';
import type { Spot } from './townPlan';

const content = testContent;
const game = createGame({ seed: TEMPLATE_SEED, luck: 'a test', character: testCharacter }, content);
const land = landOf(game);
const sites = land.sites.all;
const layouts = Object.values(content.layouts);
const apart = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
/** The way to one of `n` spots spaced around a square, one metre long. */
const onRing = (i: number, n: number): Spot => {
  const [side, t] = [Math.floor((i * 4) / n), ((i * 8) / n) % 2];
  const [x, z] = [
    [t - 1, -1],
    [1, t - 1],
    [1 - t, 1],
    [-1, 1 - t],
  ][side] as [number, number];
  const long = Math.sqrt(x * x + z * z);
  return { x: x / long, z: z / long };
};

/** The settlements near the first village, to choose an ID from. */
const nearby = (): string =>
  land.towns
    .map((t) => ({ t, away: apart(t, land.home) }))
    .filter(({ away }) => away < 1500)
    .sort((a, b) => a.away - b.away)
    .map(({ t }) => {
      const at = land.offMap(t).map(Math.round).join(', ');
      return `${t.settlement.id} (${t.settlement.kind}) at [${at}]`;
    })
    .join('; ');

/** Every spot that can be walked to from another, a metre apart, within some metres of it. */
function reachable(from: Spot, within: number): Set<string> {
  const found = new Set(['0:0']);
  const open: [number, number][] = [[0, 0]];
  for (let next = open.pop(); next; next = open.pop()) {
    const [i, j] = next;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const key = `${i + a}:${j + b}`;
      if (found.has(key) || (i + a) ** 2 + (j + b) ** 2 > within ** 2) continue;
      const [x, z] = [from.x + i, from.z + j];
      if (!land.canWalk(x, z, x + a, z + b)) continue;
      found.add(key);
      open.push([i + a, j + b]);
    }
  }
  return found;
}
/** Whether a spot is within a step or so of those that can be walked to. */
const isReached = (found: Set<string>, from: Spot, to: Spot): boolean => {
  const [i, j] = [Math.round(to.x - from.x), Math.round(to.z - from.z)];
  return [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => found.has(`${i + a}:${j + b}`)));
};

describe('settlements with a layout of their own', () => {
  it('are there in the template world', () => {
    const missing = layouts
      .filter((l) => l.home !== 'start' && !land.towns.some((t) => t.settlement.id === l.home))
      .map((l) => `The layout "${l.id}" is for "${l.home}", which the template world lacks.`);
    expect(missing, `Settlements near the first village: ${nearby()}`).toEqual([]);
  });

  it('bear their own names, and stand as their layouts say', () => {
    for (const l of layouts.filter((one) => one.home !== 'start')) {
      const town = land.towns.find((t) => t.settlement.id === l.home);
      if (!town) continue;
      expect(town.settlement.name).toBe(l.name);
      const plan = land.planOf(l.home);
      expect(plan.buildings).toHaveLength(l.buildings.length);
      for (const b of plan.buildings) expect(apart(b, town), l.id).toBeLessThan(l.reach);
      // Its map has the same north as that of the first village.
      const [first] = l.buildings;
      const [there] = plan.buildings;
      if (!first || !there) throw new Error('A layout has at least one building.');
      const [east, north] = land.offMap(town);
      const [atEast, atNorth] = land.offMap(there);
      expect(atEast).toBeCloseTo(east + first.at[0], 6);
      expect(atNorth).toBeCloseTo(north + first.at[1], 6);
    }
  });

  it('are left out of other worlds, as are the sites, the ways, and the edge', () => {
    const other = newTestGame('another world');
    const there = landOf(other);
    expect([there.sites.all, there.ways]).toEqual([[], []]);
    expect(there.towns.filter((t) => t.isFixed)).toHaveLength(1);
    const far = { x: 100, z: 100 };
    expect(edgeInTheWay(other, content, other.position, far)).toBeUndefined();
  });
});

describe.each(sites.map((s) => [s.site.id, s] as const))('the site %s', (_, placed) => {
  const { site, plan, reach } = placed;

  it('has everything within its reach', () => {
    const things = [...plan.buildings, ...plan.fixtures, ...plan.fields, ...plan.spots];
    const outside = things.filter((t) => apart(t, placed) > reach);
    expect(outside.map((t) => land.offMap(t).map(Math.round))).toEqual([]);
  });

  it('keeps clear of other sites and of settlements', () => {
    const others = [
      ...sites
        .filter((s) => s !== placed)
        .map(({ x, z, reach, site }) => ({ x, z, reach, name: site.id })),
      // Of a settlement, what stands in it counts. The crest overlooks Ashfield, so its foot
      // may lie on the village's outer, empty ground.
      ...land.towns.flatMap(({ settlement }) => {
        const { buildings, camps, spots } = land.planOf(settlement.id);
        const about = [
          ...buildings.map((b) => ({ x: b.x, z: b.z, reach: (b.width + b.depth) / 2 })),
          ...camps.map((c) => ({ x: c.x, z: c.z, reach: (c.width + c.depth) / 2 })),
          ...spots.map(({ x, z }) => ({ x, z, reach: 1 })),
        ];
        return about.map((b) => ({ ...b, name: settlement.name }));
      }),
    ];
    const touching = others.filter((o) => apart(o, placed) < reach + o.reach);
    expect(touching.map((o) => o.name)).toEqual([]);
  });

  it('can be walked to and from, and so can each of its spots and rooms', () => {
    const [start] = plan.spots;
    const from = start ?? placed;
    expect(land.canStand(from.x, from.z), 'the first spot, or the middle').toBe(true);
    const found = reachable(from, reach * 2 + 25);
    const isOut = [...found].some((key) => {
      const [i = 0, j = 0] = key.split(':').map(Number);
      return apart({ x: from.x + i, z: from.z + j }, placed) > reach + 10;
    });
    expect(isOut, 'the way out').toBe(true);
    const rooms = (site.cave?.rooms ?? []).map((r) => ({ id: r.id, ...land.onMap(r.at) }));
    // Something may stand in the very middle of a room, so beside it is enough.
    const near = (to: Spot): boolean =>
      isReached(found, from, to) ||
      [0, 1, 2, 3].some((i) => {
        const { x, z } = onRing(i, 4);
        return isReached(found, from, { x: to.x + x * 2.5, z: to.z + z * 2.5 });
      });
    const lost = [
      ...plan.spots.filter((to) => !isReached(found, from, to)),
      ...rooms.filter((to) => !near(to)),
    ];
    expect(lost.map((to) => to.id)).toEqual([]);
  });
});

describe('a cave', () => {
  const [cave] = sites.filter((s) => s.cave);
  const [room] = cave?.site.cave?.rooms ?? [];
  if (!cave || !room) throw new Error('The template world needs a cave to test with.');
  const middle = land.onMap(room.at);

  it('is dark under its roof, with the hill over it', () => {
    const roof = land.roofAt(middle.x, middle.z);
    expect(roof?.site).toBe(cave);
    expect(roof?.dark).toBeGreaterThan(0.5);
    const floor = land.heightAt(middle.x, middle.z);
    expect(roof?.floor).toBeCloseTo(floor, 1);
    expect(roof?.ceiling).toBeGreaterThan(floor + 2);
    expect(land.coverAt(middle.x, middle.z)).toBeGreaterThan(roof?.ceiling ?? Infinity);
  });

  it('cannot be entered through its walls, nor its roof walked on', () => {
    // Out from the middle of the first room in many directions, until past the rock.
    let walls = 0;
    for (let i = 0; i < 32; i++) {
      const way = onRing(i, 32);
      const out = (far: number): Spot => ({ x: middle.x + way.x * far, z: middle.z + way.z * far });
      let far = 0;
      while (far < 40 && land.roofAt(out(far).x, out(far).z)) far += 0.25;
      const beyond = out(far + 0.4);
      if (land.canStand(beyond.x, beyond.z)) continue;
      walls += 1;
      const [from, to] = [out(far + 3), out(Math.max(0, far - 1.5))];
      expect(land.canWalk(from.x, from.z, to.x, to.z)).toBe(false);
    }
    expect(walls).toBeGreaterThan(16);
  });
});

it('sites leave the land beyond them as it was', () => {
  const made = { ...content, sites: {}, region: {} };
  const plain = new Land(TEMPLATE_SEED, game.world, firstLayout(content.layouts), made);
  let compared = 0;
  for (const placed of sites) {
    for (let i = 0; i < 16; i++) {
      const way = onRing(i, 16);
      const [x, z] = [placed.x + way.x * 240, placed.z + way.z * 240];
      if (land.sites.near(x, z) || land.roadAt(x, z) || plain.roadAt(x, z)) continue;
      compared += 1;
      expect(land.coverAt(x, z)).toBe(plain.heightAt(x, z));
    }
  }
  expect(compared).toBeGreaterThan(0);
});

describe.each(land.ways.map((w) => [w.id, w] as const))('the way %s', (_, way) => {
  it('can be walked from end to end, through its fords too', () => {
    const steps = way.points.slice(1).map((to, i) => ({ from: way.points[i] ?? to, to }));
    const stuck = steps.filter(
      ({ from, to }) =>
        !land.canWalk(from.x, from.z, to.x, to.z) || !land.canWalk(to.x, to.z, from.x, from.z),
    );
    expect(stuck.map(({ to }) => land.offMap(to).map(Math.round))).toEqual([]);
    const deep = way.points.filter((p) => land.heightAt(p.x, p.z) < -WADING_DEPTH);
    expect(deep).toEqual([]);
  });

  it('is a road to whoever asks for the nearest one', () => {
    const point = way.points[Math.floor(way.points.length / 2)];
    expect(point && land.roadAt(point.x, point.z)?.distance).toBeLessThan(0.1);
  });
});

/** A game whose hero stands somewhere, in the open. */
const standing = (at: Spot): GameState => ({
  ...game,
  position: { x: at.x, z: at.z },
  inTown: false,
  encounters: [],
  bands: [],
});
/** A spot some metres from a site from which a step can be taken toward it. */
function before(placed: PlacedSite, away: number): { from: Spot; to: Spot } {
  for (let i = 0; i < 64; i++) {
    const way = onRing(i, 64);
    const at = (far: number): Spot => ({ x: placed.x + way.x * far, z: placed.z + way.z * far });
    const [from, to] = [at(away), at(away - 2)];
    if (!land.canStand(from.x, from.z) || !land.canWalk(from.x, from.z, to.x, to.z)) continue;
    if (land.sees(to, placed, 5)) return { from, to };
  }
  throw new Error(`Nobody can see "${placed.site.id}" from ${away} metres.`);
}

describe('finding sites', () => {
  const placed = sites.find((s) => s.site.says.length > 0 && s.site.marked === 'seen');
  if (!placed) throw new Error('A site is needed that the map shows once seen.');
  const { id, seenFrom } = placed.site;
  const { from, to } = before(placed, seenFrom * 0.7);

  it('happens on walking up to them, and the hero says so at once', () => {
    const start = standing(from);
    expect(isOnMap(start, placed.site)).toBe(false);
    const seen = applyAction(start, { type: 'walk', ...to }, content);
    expect(seen.found[id]?.seen).toBe(seen.hour);
    expect(isOnMap(seen, placed.site)).toBe(true);
    const long = apart(from, to);
    const facing = { x: (to.x - from.x) / long, z: (to.z - from.z) / long };
    const around = { facing, people: [], animals: [] };
    const said = applyAction(seen, { type: 'remark', around, pace: 'normal' }, content);
    expect(content.remarks[said.remarks.latest?.id ?? '']?.moment).toBe('site');
    expect(pointedOut(said, content)?.site).toBe(placed);
    // Once is enough.
    const again = applyAction(said, { type: 'remark', around, pace: 'normal' }, content);
    expect(again.remarks.count).toBe(said.remarks.count);
  });

  it('can begin with hearing of them', () => {
    const state = structuredClone(standing(from));
    hearOf(state, content, id);
    expect(state.found[id]).toEqual({ heard: state.hour });
    expect(isOnMap(state, { ...placed.site, marked: 'heard' })).toBe(true);
    expect(isOnMap(state, { ...placed.site, marked: 'seen' })).toBe(false);
    expect(() => {
      hearOf(state, content, 'nowhere');
    }).toThrow('nowhere');
  });
});

describe('the edge', () => {
  const [region] = Object.values(content.region);
  if (!region) throw new Error('The game needs a region.');
  const corners = region.ring.map(([x, y]) => ({ x, y }));
  /** Steps across it that nothing else stops. */
  const crossings = region.ring.flatMap(([aEast, aNorth], i) => {
    const [bEast, bNorth] = region.ring[(i + 1) % region.ring.length] ?? [0, 0];
    const long = Math.sqrt((bEast - aEast) ** 2 + (bNorth - aNorth) ** 2);
    const [dx, dy] = [(bNorth - aNorth) / long, -(bEast - aEast) / long];
    return Array.from({ length: 20 }, (_, n) => {
      const t = (n + 0.5) / 20;
      const [east, north] = [aEast + (bEast - aEast) * t, aNorth + (bNorth - aNorth) * t];
      const one = land.onMap([east + dx * 1.5, north + dy * 1.5]);
      const other = land.onMap([east - dx * 1.5, north - dy * 1.5]);
      const isIn = isInside({ x: east + dx, y: north + dy }, corners);
      return isIn ? { from: one, to: other } : { from: other, to: one };
    }).filter(
      ({ from, to }) => land.canStand(from.x, from.z) && land.canWalk(from.x, from.z, to.x, to.z),
    );
  });
  const [crossing] = crossings;
  if (!crossing) throw new Error('Nobody can walk up to the edge anywhere.');
  const { from, to } = crossing;

  it('holds the first village, every layout, and every site', () => {
    const inside = [
      ...sites.map((s) => ({ name: s.site.id, at: s.site.at, reach: s.reach })),
      ...land.towns
        .filter((t) => t.isFixed)
        .map((t) => ({ name: t.settlement.name, at: land.offMap(t), reach: t.reach })),
    ];
    const beyond = inside.filter(({ at: [x, y], reach }) => {
      return !isInside({ x, y }, corners) || distanceToEdge({ x, y }, corners) < reach;
    });
    expect(beyond.map(({ name }) => name)).toEqual([]);
  });

  it('turns the hero back with a word', () => {
    const start = standing(from);
    const turned = applyAction(start, { type: 'walk', x: to.x, z: to.z }, content);
    expect(turned.position).toEqual(start.position);
    expect(content.remarks[turned.remarks.latest?.id ?? '']?.moment).toBe('edge');
    // Pushing on does not make the hero repeat it at every step.
    const again = applyAction(turned, { type: 'walk', x: to.x, z: to.z }, content);
    expect(again.remarks.count).toBe(turned.remarks.count);
  });

  it('holds everywhere, lets whoever is outside come back, and is lifted by its flag', () => {
    for (const c of crossings) {
      expect(edgeInTheWay(game, content, c.from, c.to)).toBe(region);
      expect(edgeInTheWay(game, content, c.to, c.from)).toBeUndefined();
    }
    const free = { ...game, flags: { [region.liftedBy]: 0 } };
    expect(edgeInTheWay(free, content, from, to)).toBeUndefined();
  });

  it('stops journeys by map to what lies beyond it', () => {
    const inside = (id: string): boolean => {
      const [x, y] = land.offMap(land.towns.find((t) => t.settlement.id === id) ?? land.home);
      return isInside({ x, y }, corners);
    };
    const road = game.world.roads.find((r) => r.kind !== 'sea' && inside(r.from) !== inside(r.to));
    if (!road) throw new Error('Some road must lead out of the region.');
    const [here, there] = inside(road.from) ? [road.from, road.to] : [road.to, road.from];
    const town = land.towns.find((t) => t.settlement.id === here) ?? land.home;
    const start = { ...standing(town), inTown: true, placeId: here };
    const stayed = applyAction(start, { type: 'set-out', to: there }, content);
    expect(stayed.journey).toBeNull();
    expect(stayed.hour).toBe(start.hour);
    expect(content.remarks[stayed.remarks.latest?.id ?? '']?.moment).toBe('edge');
  });
});

describe('a new game', () => {
  it('has luck of its own in the same world', () => {
    const luck = 'other luck';
    const other = createGame({ seed: TEMPLATE_SEED, luck, character: testCharacter }, content);
    expect(other.world).toEqual(game.world);
    expect(other.position).toEqual(game.position);
    expect(other.rng).not.toEqual(game.rng);
    expect(worldFor(TEMPLATE_SEED, content)).toEqual(game.world);
  });

  it('loads saves from before there were sites', () => {
    const { found, luck, ...old } = game;
    expect([found, luck]).toEqual([{}, 'a test']);
    const loaded = gameStateSchema.parse(old);
    expect(loaded.found).toEqual({});
    expect(loaded.luck).toBeUndefined();
  });
});
