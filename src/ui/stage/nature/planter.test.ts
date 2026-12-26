/**
 * Tests what is planted by hand: it stands where it was put and blocks the
 * way, nothing grows by chance on cleared ground, and everything else is left
 * as it was. Also that the plants kept in the repository are of species that
 * there are.
 *
 * Depends on: vitest, core (handwork, land, worldgen), planter.ts,
 * species.ts (the table), and the real game data.
 */
import { describe, expect, it } from 'vitest';
import { drawnLayouts, gameData, handworks } from '../../../content/gameData';
import { applyHandwork, noHandwork, TEMPLATE_SEED, type Handwork } from '../../../core/handwork';
import { firstLayout, Land } from '../../../core/land';
import { frameToward, offMap } from '../../../core/layout';
import { generateWorld } from '../../../core/worldgen';
import { Planter, SCRUB_CELL, TREE_CELL, type Planted } from './planter';
import { SPECIES, type ModelSet, type SpeciesId } from './species';

const layout = firstLayout(drawnLayouts);
const world = generateWorld(TEMPLATE_SEED, Object.values(gameData.cultures), layout.name);
/** Four shapes of each species, without painting any. */
const of = Object.fromEntries(
  Object.keys(SPECIES).map((id, i) => [id, { first: i * 4, count: 4 }]),
) as unknown as ModelSet['of'];
const set = { of } as unknown as ModelSet;

const planterWith = (changes: Partial<Handwork>): { planter: Planter; land: Land } => {
  const work = { ...noHandwork(layout.id), ...changes };
  const land = new Land(TEMPLATE_SEED, world, applyHandwork(layout, work).layout);
  return { planter: new Planter(land, () => 'aldermark', set), land };
};
const plain = planterWith({});
const home = plain.land.towns.find((t) => t.settlement.id === world.startId) ?? { x: 0, z: 0 };

/** Everything that grows by chance within some metres of the village. */
const grown = (planter: Planter, reach: number): Planted[] => {
  const found: Planted[] = [];
  for (const [cell, grow] of [
    [TREE_CELL, (i: number, j: number) => planter.tree(i, j)],
    [SCRUB_CELL, (i: number, j: number) => planter.scrub(i, j)],
  ] as const) {
    for (let i = Math.floor((home.x - reach) / cell); i * cell < home.x + reach; i++) {
      for (let j = Math.floor((home.z - reach) / cell); j * cell < home.z + reach; j++) {
        const plant = grow(i, j);
        if (plant) found.push(plant);
      }
    }
  }
  return found;
};

describe('planting by hand', () => {
  const plants: Handwork['plants'] = [
    { species: 'oak', at: [150, 60], turn: 40, size: 1.2, variety: 5 },
    { species: 'bush', at: [152, 66], turn: 0, size: 1, variety: 2 },
  ];
  const { planter, land } = planterWith({ plants });
  const [oak, bush] = land.planOf(world.startId).plants;
  if (!oak || !bush) throw new Error('Both must be in the plan.');

  it('puts a tree where it was put, once, and nobody can walk through it', () => {
    const side = 192;
    const [i, j] = [Math.floor(oak.x / side), Math.floor(oak.z / side)];
    const tiles = [-1, 0, 1].flatMap((a) =>
      [-1, 0, 1].flatMap((b) => planter.handPlantsIn((i + a) * side, (j + b) * side, side, 'tree')),
    );
    expect(tiles).toMatchObject([{ x: oak.x, z: oak.z, model: of.oak.first + 1 }]);
    expect(planter.trunkNear(oak.x + 0.3, oak.z)).toBe(true);
    expect(planter.solidsNear(oak.x, oak.z, 0.1)).toHaveLength(1);
    expect(plain.planter.trunkNear(oak.x + 0.3, oak.z)).toBe(false);
  });

  it('counts a bush as undergrowth, which can be walked through', () => {
    const [x, z] = [Math.floor(bush.x / 96) * 96, Math.floor(bush.z / 96) * 96];
    expect(planter.handPlantsIn(x, z, 96, 'scrub')).toHaveLength(1);
    expect(planter.trunkNear(bush.x, bush.z)).toBe(false);
  });

  it('leaves everything that grows by chance as it was', () => {
    expect(grown(planter, 220)).toEqual(grown(plain.planter, 220));
  });

  it('gives a plant the same shape, size, and side to the village in every world', () => {
    const other = generateWorld('another', Object.values(gameData.cultures), layout.name);
    const next = applyHandwork(layout, { ...noHandwork(layout.id), plants }).layout;
    const there = new Land('another', other, next);
    const [same] = there.planOf(other.startId).plants;
    if (!same) throw new Error('The oak must be there too.');
    const [a, b] = [planter, new Planter(there, () => 'aldermark', set)].map((p, i) =>
      p.plantByHand(i === 0 ? oak : same),
    );
    expect(b).toMatchObject({ model: a?.model, size: a?.size, tint: a?.tint });
    const turn = (p: Planted | undefined, h: typeof oak): number =>
      Math.cos((p?.turn ?? 0) - Math.atan2(h.faceX, h.faceZ));
    expect(turn(b, same)).toBeCloseTo(turn(a, oak), 6);
  });
});

describe('taking up what grew by chance', () => {
  it('gives it the same shape and nearly the same colour, so that it does not change', () => {
    for (const plant of grown(plain.planter, 90).slice(0, 60)) {
      const { species, variety } = plain.planter.kindOf(plant);
      const place = { x: plant.x, z: plant.z, faceX: 0, faceZ: 1, turn: 0, size: 1 };
      const again = plain.planter.plantByHand({ ...place, species, variety });
      expect(again?.model).toBe(plant.model);
      const off = plant.tint.map((part, i) => Math.abs(part - (again?.tint[i] ?? 0)));
      expect(Math.max(...off)).toBeLessThan(0.12);
    }
  });
});

describe('clearing ground', () => {
  it('lets nothing grow in the circle, and changes nothing outside it', () => {
    const before = grown(plain.planter, 260);
    const from = before.find((p) => Math.hypot(p.x - home.x, p.z - home.z) > 140);
    const [first] = layout.buildings;
    const [there] = plain.land.planOf(world.startId).buildings;
    if (!from || !first || !there) throw new Error('The village needs a wood and a building.');
    const frame = mapThrough(first.at, there);
    const { planter } = planterWith({ cleared: [{ at: offMap(frame, from), radius: 40 }] });
    const isIn = (p: Planted): boolean => Math.hypot(p.x - from.x, p.z - from.z) < 40;
    expect(before.filter(isIn).length).toBeGreaterThan(0);
    const after = grown(planter, 260);
    expect(after).toEqual(before.filter((p) => !isIn(p)));
  });

  /** The map of the village, found from where it puts one spot: the only frame that fits. */
  function mapThrough(
    at: readonly [number, number],
    spot: { readonly x: number; readonly z: number },
  ): ReturnType<typeof frameToward> {
    const [east, north] = at;
    const [dx, dz] = [spot.x - home.x, spot.z - home.z];
    const long = east * east + north * north;
    const northX = (north * dx + east * dz) / long;
    const northZ = (north * dz - east * dx) / long;
    return { x: home.x, z: home.z, northX, northZ };
  }
});

describe('the plants kept in the repository', () => {
  it('are of species that there are', () => {
    const plants = [
      ...Object.values(drawnLayouts).flatMap((l) => l.plants ?? []),
      ...Object.values(handworks).flatMap((w) => w.plants),
    ];
    const unknown = plants.filter((p) => !Object.hasOwn(SPECIES, p.species));
    expect(unknown).toEqual([]);
    expect((Object.keys(SPECIES) as SpeciesId[]).length).toBeGreaterThan(0);
  });
});
