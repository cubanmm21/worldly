/**
 * The world generator: turns a seed into continents, countries, regions,
 * settlements, and roads. The steps follow docs/design/world.md.
 *
 * It uses its own RNG, seeded from the world seed, so changes to anything
 * else in the game never change the world a seed gives. Positions are rounded
 * to whole numbers, and all maths is exact (see geometry.ts).
 *
 * Changing this file changes what every seed gives. Games already started
 * keep their world, because it is stored in the save.
 *
 * Depends on: dice.ts, rng.ts, geometry.ts, culture.ts, world.ts.
 */
import { personName, placeName, type Culture, type Terrain } from './culture';
import { Dice } from './dice';
import {
  centroid,
  coastline,
  distance,
  distanceSquared,
  distanceToEdge,
  gridInside,
  groupByNearest,
  nearest,
  spread,
  spreadEvenly,
  type Point,
} from './geometry';
import { seedRng } from './rng';
import {
  TERRAIN_PACE,
  type Continent,
  type Country,
  type Region,
  type Road,
  type Settlement,
  type World,
} from './world';

/** Where the two continents lie on the map, and how many countries each has. */
const CONTINENTS = [
  { centre: { x: 325, y: 325 }, radiusX: 300, radiusY: 290, countries: 4 },
  { centre: { x: 815, y: 310 }, radiusX: 165, radiusY: 270, countries: 2 },
] as const;

/** Names a continent may have. */
const CONTINENT_NAMES = [
  'Osterra',
  'Veyland',
  'Marrow',
  'Thessaly Reach',
  'Caldrith',
  'Ilvane',
  'Sundermark',
  'Hesperlund',
];

/** Spacing of the grid of points that stands for the land. */
const GRID_STEP = 9;
/** How far settlements keep from the sea. */
const COAST_MARGIN = 9;
/** A town or city this close to the sea has a harbour. */
const PORT_DISTANCE = 42;

/** Hours per map unit on foot along a road; tracks are slower, ships faster. */
const ROAD_PACE = 0.13;
const TRACK_PACE = 0.16;
const SEA_PACE = 0.08;
/** The quickest any sea crossing can be. */
const MIN_SEA_HOURS = 14;

/** Words that end a region's name, by its land. */
const REGION_WORDS: Readonly<Record<Terrain, readonly string[]>> = {
  plains: ['Vale', 'Fields', 'Meads', 'Lowlands'],
  forest: ['Woods', 'Forest', 'Weald', 'Timberland'],
  hills: ['Hills', 'Downs', 'Heights', 'Wolds'],
  mountains: ['Mountains', 'Peaks', 'Crags', 'Spine'],
  marsh: ['Fens', 'Marshes', 'Mire', 'Levels'],
  steppe: ['Steppe', 'Grasslands', 'Heath', 'Expanse'],
};

/** Everything built so far; the steps below add to it. */
interface Builder {
  readonly dice: Dice;
  readonly takenNames: Set<string>;
  readonly continents: Continent[];
  readonly countries: Country[];
  readonly regions: Region[];
  readonly settlements: Settlement[];
  /** How many grid points each country covers, by country ID. */
  readonly sizes: Map<string, number>;
}

/** Generates the world for a seed. There must be at least six cultures. */
export function generateWorld(seed: string, cultures: readonly Culture[]): World {
  const dice = new Dice(seedRng(`world:${seed}`));
  const b: Builder = {
    dice,
    takenNames: new Set(),
    continents: [],
    countries: [],
    regions: [],
    settlements: [],
    sizes: new Map(),
  };

  const shuffledCultures = dice.shuffle(cultures);
  const names = dice.shuffle(CONTINENT_NAMES);
  for (const plan of CONTINENTS) {
    const continent: Continent = {
      id: `continent-${b.continents.length + 1}`,
      name: names[b.continents.length] ?? 'Terra',
      coast: coastline(dice, plan.centre, plan.radiusX, plan.radiusY),
    };
    b.continents.push(continent);
    addCountries(b, continent, shuffledCultures.splice(0, plan.countries));
  }

  const roads = [...b.continents.flatMap((continent) => landRoads(b, continent)), ...seaRoutes(b)];

  // The Realm is the largest country of the first, larger continent.
  const realm = b.countries
    .filter((c) => c.continentId === b.continents[0]?.id)
    .reduce((best, c) => ((b.sizes.get(c.id) ?? 0) > (b.sizes.get(best.id) ?? 0) ? c : best));

  return {
    continents: b.continents,
    countries: b.countries,
    regions: b.regions,
    settlements: b.settlements,
    roads,
    realmId: realm.id,
    startId: startingPlace(b, realm, roads).id,
  };
}

/** Divides a continent into one country per culture, and fills each in. */
function addCountries(b: Builder, continent: Continent, cultures: readonly Culture[]): void {
  const land = gridInside(continent.coast, GRID_STEP, COAST_MARGIN);
  const sites = spreadEvenly(b.dice, land, cultures.length).map(rounded);
  const areas = groupByNearest(land, sites);

  cultures.forEach((culture, i) => {
    const id = `country-${b.countries.length + 1}`;
    // Safe: `sites` and `areas` have one entry per culture.
    const site = sites[i] as Point;
    const area = areas[i] as Point[];
    b.sizes.set(id, area.length);

    const towns = addRegions(b, id, culture, area);
    const capital = nearest(towns, centroid(area));
    capital.kind = 'city';
    b.countries.push({
      id,
      name: b.dice.pick(culture.countryNames),
      cultureId: culture.id,
      continentId: continent.id,
      capitalId: capital.id,
      ruler: `${culture.rulerTitle} ${personName(b.dice, culture)}`,
      site,
    });
  });

  // Every continent needs a harbour, or it could not be reached.
  const inland = b.settlements.filter(
    (s) => s.kind !== 'village' && continentIdOf(b, s) === continent.id,
  );
  if (!inland.some((s) => s.port)) {
    const closest = inland.reduce((best, s) =>
      distanceToEdge(s, continent.coast) < distanceToEdge(best, continent.coast) ? s : best,
    );
    closest.port = true;
  }
}

/** Divides a country into regions with settlements. Returns each region's town. */
function addRegions(
  b: Builder,
  countryId: string,
  culture: Culture,
  area: readonly Point[],
): Settlement[] {
  const { dice } = b;
  const count = area.length > 380 ? 4 : 3;
  const sites = spreadEvenly(dice, area, count).map(rounded);
  const lands = groupByNearest(area, sites);

  return sites.map((site, i) => {
    const terrain = dice.pick(culture.terrains);
    const region: Region = {
      id: `region-${b.regions.length + 1}`,
      name: `${placeName(dice, culture, b.takenNames)} ${dice.pick(REGION_WORDS[terrain])}`,
      countryId,
      terrain,
      site,
    };
    b.regions.push(region);

    // The town is near the middle; the villages spread out around it.
    const land = lands[i] as Point[];
    const town = nearest(land, site);
    const farEnough = land.filter((p) => distance(p, town) > 26);
    const villages = spread(dice, farEnough.length > 0 ? farEnough : land, dice.int(3, 4));
    const hub = addSettlement(b, culture, region.id, town, dice.chance(25) ? 'city' : 'town');
    for (const village of villages) {
      addSettlement(b, culture, region.id, village, 'village');
    }
    return hub;
  });
}

/** Adds one settlement near a grid point. */
function addSettlement(
  b: Builder,
  culture: Culture,
  regionId: string,
  at: Point,
  kind: Settlement['kind'],
): Settlement {
  // A small nudge hides the grid.
  const point = rounded({ x: at.x + b.dice.int(-3, 3), y: at.y + b.dice.int(-3, 3) });
  const coast = b.continents[b.continents.length - 1]?.coast ?? [];
  const settlement: Settlement = {
    id: `place-${b.settlements.length + 1}`,
    name: placeName(b.dice, culture, b.takenNames),
    kind,
    regionId,
    port: kind !== 'village' && distanceToEdge(point, coast) <= PORT_DISTANCE,
    x: point.x,
    y: point.y,
  };
  b.settlements.push(settlement);
  return settlement;
}

/**
 * Joins the settlements of one continent. Two are joined when no third lies
 * in the circle whose diameter is the line between them (a Gabriel graph).
 * That always connects everything. Some links that are not needed for that
 * are then removed, so the map has detours and dead ends.
 */
function landRoads(b: Builder, continent: Continent): Road[] {
  const places = b.settlements.filter((s) => continentIdOf(b, s) === continent.id);
  const links: { a: Settlement; z: Settlement; length: number }[] = [];
  places.forEach((a, i) => {
    for (const z of places.slice(i + 1)) {
      const middle = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
      const radiusSquared = distanceSquared(a, z) / 4;
      const blocked = places.some(
        (p) => p !== a && p !== z && distanceSquared(p, middle) < radiusSquared,
      );
      if (!blocked) links.push({ a, z, length: distance(a, z) });
    }
  });

  // Kruskal's algorithm: going from the shortest link up, a link is needed if
  // its two ends are not yet connected. `groupOf` names each place's group.
  links.sort((p, q) => p.length - q.length);
  const groupOf = new Map(places.map((p) => [p.id, p.id]));
  const kept = links.filter(({ a, z }) => {
    const from = groupOf.get(a.id);
    const to = groupOf.get(z.id);
    if (from === to) return b.dice.chance(65);
    for (const [id, group] of groupOf) {
      // Safe: every place on the continent is in the map.
      if (group === to) groupOf.set(id, from as string);
    }
    return true;
  });

  return kept.map(({ a, z, length }) => {
    const kind = a.kind === 'village' || z.kind === 'village' ? 'track' : 'road';
    const terrain = (paceAt(b, a) + paceAt(b, z)) / 2;
    const hours = length * (kind === 'road' ? ROAD_PACE : TRACK_PACE) * terrain;
    return { from: a.id, to: z.id, kind, hours: Math.max(2, Math.round(hours)) };
  });
}

/** Joins every port of the second continent to its nearest port on the first. */
function seaRoutes(b: Builder): Road[] {
  const [first, second] = b.continents;
  const ports = b.settlements.filter((s) => s.port);
  const home = ports.filter((s) => continentIdOf(b, s) === first?.id);
  const away = ports.filter((s) => continentIdOf(b, s) === second?.id);
  return away.map((port) => {
    const to = nearest(home, port);
    const hours = Math.max(MIN_SEA_HOURS, Math.round(distance(port, to) * SEA_PACE));
    return { from: port.id, to: to.id, kind: 'sea', hours };
  });
}

/** The story begins by a village of the Realm that lies close to a town. */
function startingPlace(b: Builder, realm: Country, roads: readonly Road[]): Settlement {
  const inRealm = b.settlements.filter((s) => countryIdOf(b, s) === realm.id);
  const towns = new Set(inRealm.filter((s) => s.kind !== 'village').map((s) => s.id));
  const villages = inRealm.filter((s) => s.kind === 'village');
  const besideTown = villages.filter((v) =>
    roads.some((r) => (r.from === v.id && towns.has(r.to)) || (r.to === v.id && towns.has(r.from))),
  );
  return b.dice.pick(besideTown.length > 0 ? besideTown : villages);
}

/** The region of a settlement. */
function regionFor(b: Builder, settlement: Settlement): Region {
  const region = b.regions.find((r) => r.id === settlement.regionId);
  if (!region) throw new Error(`Settlement "${settlement.id}" has no region.`);
  return region;
}

/** The country ID of a settlement. */
function countryIdOf(b: Builder, settlement: Settlement): string {
  return regionFor(b, settlement).countryId;
}

/** The continent ID of a settlement. */
function continentIdOf(b: Builder, settlement: Settlement): string | undefined {
  return b.countries.find((c) => c.id === countryIdOf(b, settlement))?.continentId;
}

/** How slow the land around a settlement is to cross. */
function paceAt(b: Builder, settlement: Settlement): number {
  return TERRAIN_PACE[regionFor(b, settlement).terrain];
}

/** A point with whole-number coordinates. */
function rounded(p: Point): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}
