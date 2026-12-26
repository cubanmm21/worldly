/**
 * Town plans: how a settlement is laid out. A square in the middle, streets
 * toward every road, houses facing them, buildings that offer something near
 * the square, walls around cities, and fields around villages. A settlement
 * with a fixed layout (layout.ts) brings its own streets, buildings, and
 * camps; the rest is done for it here as for any other.
 *
 * A plan is worked out from the seed whenever it is needed and never saved.
 * How a building looks is up to the stage; this file knows only its place,
 * size, and use. Directions are unit vectors, because angles would need
 * functions that are not exact on every machine.
 *
 * Depends on: dice.ts, rng.ts, interior.ts, roadPaths.ts (types), world.ts
 * (types).
 */
import { Dice } from './dice';
import { isWithin, wallsOf, type Inside } from './interior';
import { seedRng } from './rng';
import type { RoadPath } from './roadPaths';
import type { Settlement, SettlementKind } from './world';

/** How far a settlement's streets reach, in metres. */
export const TOWN_RADIUS: Readonly<Record<SettlementKind, number>> = {
  village: 46,
  town: 74,
  city: 112,
};
/** The radius of the square in the middle. */
const SQUARE_RADIUS: Readonly<Record<SettlementKind, number>> = { village: 9, town: 13, city: 17 };
/** The most houses each size has, besides the buildings that offer something. */
const HOUSES: Readonly<Record<SettlementKind, number>> = { village: 11, town: 34, city: 78 };
/** Streets besides those that become roads. */
const EXTRA_STREETS: Readonly<Record<SettlementKind, number>> = { village: 1, town: 3, city: 5 };
/** Half the width of a street, in metres. */
const STREET_HALF_WIDTH = 2.4;
/** Clear ground kept between buildings. */
const GAP = 1.1;
/** Beyond the levelled ground of a fixed layout: the lowest that a field or thing may lie, how
 * uneven a field may be, and the room both keep from roads, in metres. */
const OUTSKIRTS = { lowest: 0.8, uneven: 8, road: 3.2 } as const;
/** Length of one straight piece of city wall. */
const WALL_PIECE = 7;
/** Half the width of the gap left in a wall for a road. */
const GATE_HALF_WIDTH = 4.5;

/** What a building is used for. */
export const BUILDING_USES = [
  'house',
  'inn',
  'smith',
  'healer',
  'shrine',
  'hall',
  'store',
  'alchemist',
  'chapter',
  'barn',
  'stable',
  // Trades.
  'baker',
  'brewer',
  'tailor',
  'carpenter',
  'butcher',
  'tanner',
  // Of a farming town.
  'granary',
  'silo',
  'windmill',
  'watchtower',
  'shed',
  'cellar',
  'wall',
  'tower',
] as const;
/** What a building is used for. */
export type BuildingUse = (typeof BUILDING_USES)[number];

/** The buildings each size of settlement has besides houses, most central first. */
const PUBLIC: Readonly<Record<SettlementKind, readonly BuildingUse[]>> = {
  village: ['inn', 'shrine'],
  town: ['inn', 'hall', 'shrine', 'smith', 'healer', 'store'],
  city: ['hall', 'inn', 'shrine', 'smith', 'healer', 'store', 'inn', 'store'],
};
/** The size of each kind of building: width along the street, depth, and floors. */
const SIZES: Readonly<
  Record<
    'inn' | 'smith' | 'healer' | 'shrine' | 'hall' | 'store' | 'alchemist',
    readonly [number, number, number]
  >
> = {
  inn: [12, 9, 2],
  smith: [9, 7, 1],
  healer: [8, 7, 2],
  shrine: [7, 11, 1],
  hall: [14, 10, 2],
  store: [9, 8, 2],
  alchemist: [8, 7, 2],
};

/** Something with four walls. Nobody can walk through it. */
export interface Building {
  /** Unique within its settlement. */
  readonly id: string;
  readonly use: BuildingUse;
  /** The middle of its floor. */
  readonly x: number;
  readonly z: number;
  /** The way its door faces, as a unit vector. */
  readonly faceX: number;
  readonly faceZ: number;
  /** Its size along the street, and away from it. */
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  /** A number from 0 to 999 for the stage to vary its looks by. */
  readonly variety: number;
  /** For walls and towers of poor towns: how far they have come down, 0 hardly, 1 almost gone. */
  readonly worn?: number;
  /** What a clerk chalks on its door, once he has been round. */
  readonly chalk?: number;
  /** Its rooms, if one can walk into it. */
  readonly inside?: Inside;
}

/** The kinds of small things standing about. */
export const FIXTURE_KINDS = [
  'well',
  'stall',
  'lamp',
  'barrels',
  'cart',
  'woodpile',
  'board',
  'trough',
  'fence',
  'gate',
  // Of fields and yards.
  'hedge',
  'ditch',
  'scarecrow',
  'haystack',
  'stooks',
  'washing-line',
  'coop',
  'sty',
  'beehives',
  'garden',
  'bench',
  'signpost',
  'gravestones',
  // Of trades.
  'hides',
  'sawhorse',
  'vats',
  'closed-notice',
  // Indoors.
  'elder-table',
  'hearth',
  'kitchen-table',
  'shelves',
  'desk',
  'chair',
  'bed',
  'dresser',
  // Of the elder's great room.
  'harvest-garland',
  'hall-hanging',
  'harvest-crown',
  'name-board',
  'trestle-table',
  'harvest-prizes',
  'chest',
  'candle-stand',
  'elder-seat',
  'rushes',
  // An army's things.
  'tent',
  'bell-tent',
  'pavilion',
  'fly',
  'standard',
  'horse-line',
  'cook-fire',
  'brazier',
  'stores',
  'rack',
  'pell',
  'table',
  'map-table',
  'barrier',
  'stakes',
  'seal',
  // Of a hidden camp.
  'drystone',
  'lean-to',
  'bedrolls',
  // Of the Rooks' Hollow.
  'shelter-frame',
  'shelter-hides',
  'shelter-canvas',
  'shelter-burnt',
  'spit-fire',
  'fire-high',
  'fire-low',
  'washing',
  'goat-pen',
  'goats',
  'tree-floor',
  'crow-stake',
  'scraps',
  'midden',
  'ash-stain',
  'scorch',
  'marked-sacks',
  'tool-bundle',
  'blue-wheel',
  'weapon-heap',
  'war-drum',
  'crow-banner',
  'loot-heap',
  'spoils',
  'timber-deck',
  'chief-shelter',
  'store-frame',
  'store-roof',
  'store-fallen',
  'mouth-props',
  'fat-lamp',
  'sleepers',
  'tally-stone',
  'still-pool',
  'blank-door',
  'feather-rows',
  'cave-shelf',
  'seven-graves',
  'seven-cairn',
  'seven-cloaks',
  // Of Stowbridge and Kingstead.
  'bridge-side',
  'bare-stall',
  'grain-scales',
  'old-gate',
  'boarded',
  'pond',
  'fish-rack',
  'boat',
  'goat',
  'empty-peg',
  'new-turf',
  'bucket',
  // Of the open land and its roads.
  'wagon',
  'milestone',
  'wayside-shrine',
  'standing-stone',
  'fallen-stone',
  'turnip-lantern',
  'barrow-door',
  'broken-tower',
  'coin-well',
  'rowing-boat',
  'charcoal-stack',
  'drowned-posts',
  'plank-walk',
  'charred-tree',
  'shut-gate',
  'barred-way',
  'herb-beds',
  // Of the wood.
  'cairn',
  'blaze',
  'turf',
  'rope-line',
  'tied-branch',
  'sacking-scrap',
  'prints',
  'boot-prints',
  'wheel-scrapes',
  'hat-fire',
  'buried-embers',
  'tailboard',
  'fallen-giant',
  'den',
  'flat-stone',
  'log-seat',
  'brace',
  'goat-stake',
  'cold-hearth',
  'bone-cord',
  'rim-grass',
] as const;
/** The kinds of small things standing about. */
export type FixtureKind = (typeof FIXTURE_KINDS)[number];

/** A small thing standing in a settlement. */
export interface Fixture {
  readonly kind: FixtureKind;
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
  readonly variety: number;
  /** The building it was left beside by chance, by ID. */
  readonly beside?: string;
}

/** What can stand on a field when that is not left to chance. */
export const FIELD_CROPS = [
  'wheat',
  'barley',
  'cabbage',
  'beans',
  'stubble',
  'fallow',
  'pasture',
] as const;
/** What can stand on a field. */
export type FieldCrop = (typeof FIELD_CROPS)[number];

/** A tilled field. People can walk through it. */
export interface Field {
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
  readonly width: number;
  readonly depth: number;
  readonly variety: number;
  /** What stands on it. Left to the culture and to chance if left out. */
  readonly crop?: FieldCrop;
  /** Whether nothing fences it in: it lies open, or something else stands around it. */
  readonly isOpen?: boolean;
  /** Burnt patches, in the field's own frame: x along its front, z toward it. */
  readonly scorched?: readonly (Spot & { readonly radius: number })[];
}

/** A free spot kept for someone who stands there, and the way they face. */
export interface NamedSpot extends Spot {
  readonly id: string;
  readonly faceX: number;
  readonly faceZ: number;
}

/** A camp by a settlement: tents and what belongs to them, on ground of its own. */
export interface Camp extends Box {
  readonly id: string;
  /** Whether it lies far off, where nobody is meant to find it. */
  readonly isHidden: boolean;
  /** Trodden ways, as lines of points. */
  readonly lanes: readonly (readonly Spot[])[];
  /** Ground trodden bare. */
  readonly yards: readonly Box[];
  readonly fixtures: readonly Fixture[];
  readonly spots: readonly NamedSpot[];
}

/** A tree, bush, or rock that was put in its place by hand. */
export interface HandPlant extends Spot {
  /** One of the stage's species. */
  readonly species: string;
  /** North on the map it was put on, as a unit vector. `turn` is measured from it. */
  readonly faceX: number;
  readonly faceZ: number;
  /** In degrees, clockwise as seen on the map. */
  readonly turn: number;
  /** 1 is the usual size of its kind. */
  readonly size: number;
  /** A number from 0 to 999 that chooses its shape and colour. */
  readonly variety: number;
}

/** What a settlement with a fixed layout brings with it, already in its place. */
export interface FixedPlan {
  readonly id: string;
  readonly radius: number;
  readonly squareRadius: number;
  /** How far its levelled ground reaches. */
  readonly reach: number;
  /** Whose houses stand here, if that is the same in every world. */
  readonly cultureId?: string | undefined;
  readonly streets: readonly (readonly Spot[])[];
  /** Ground trodden bare, besides that of camps. */
  readonly yards: readonly Box[];
  readonly buildings: readonly Building[];
  readonly fixtures: readonly Fixture[];
  readonly fields: readonly Field[];
  readonly spots: readonly NamedSpot[];
  readonly camps: readonly Camp[];
  /** The buildings, by ID, that nothing is left lying beside by chance. */
  readonly bare: readonly string[];
  readonly plants: readonly HandPlant[];
  /** Ground where nothing taller than grass grows by itself. */
  readonly cleared: readonly (Spot & { readonly radius: number })[];
}

/** The layout of one settlement. */
export interface TownPlan {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Below 0 for a site, which has none. */
  readonly squareRadius: number;
  /** Whose houses stand here, if that is the same in every world. Else those of the country. */
  readonly cultureId?: string | undefined;
  /** Whether it was laid out by hand. Then its buildings look as their `variety` says, wherever they are. */
  readonly isFixed: boolean;
  /** Streets that do not lead on to a road, as lines of points. */
  readonly streets: readonly (readonly { readonly x: number; readonly z: number }[])[];
  readonly buildings: readonly Building[];
  /** Ground trodden bare, besides that of camps. */
  readonly yards: readonly Box[];
  readonly fixtures: readonly Fixture[];
  readonly fields: readonly Field[];
  /** Spots kept for people who belong to a fixed layout. */
  readonly spots: readonly NamedSpot[];
  readonly camps: readonly Camp[];
  /** Trees, bushes, and rocks that were put in their place by hand. */
  readonly plants: readonly HandPlant[];
  /** Ground where nothing taller than grass grows by itself. */
  readonly cleared: readonly (Spot & { readonly radius: number })[];
  /** Whether a wall or a solid thing stands at a spot. */
  blocks(x: number, z: number): boolean;
  /** The same once its camps are gone. Undefined if it has none. */
  readonly blocksOnceStruck?: ((x: number, z: number) => boolean) | undefined;
  /** Whether a spot lies under a roof: on the footprint of a building, walls or not. */
  covers(x: number, z: number): boolean;
}

/** A point in metres. */
export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Lays out a settlement. The same seed always gives the same plan. */
export function planTown(
  seed: string,
  settlement: Settlement,
  roads: readonly RoadPath[],
  heightAt: (x: number, z: number) => number,
  fixed?: FixedPlan,
): TownPlan {
  if (fixed) return planFixed(settlement, roads, heightAt, fixed);
  const { kind, id } = settlement;
  const dice = new Dice(seedRng(`town:${seed}:${id}`));
  const x = settlement.x * 10;
  const z = settlement.y * 10;
  const radius = TOWN_RADIUS[kind];
  const squareRadius = SQUARE_RADIUS[kind];
  const middle: Spot = { x, z };

  // Roads are the main streets: those that end in the square, and any that
  // only pass through on their way elsewhere.
  const mainStreets = roads.flatMap((r) => {
    const inside = r.points.filter((p) => apart(p, middle) < radius * 1.5);
    if (inside.length < 2) return [];
    const outward = r.to === id ? inside.reverse() : inside;
    return [outward.map(({ x, z }): Spot => ({ x, z }))];
  });
  const streets = sideStreets(dice, middle, radius, mainStreets, EXTRA_STREETS[kind], heightAt);
  const allStreets = [...mainStreets, ...streets];

  const buildings: Building[] = [];
  const addWall = kind === 'city' ? cityWall(middle, radius, mainStreets, heightAt) : [];
  buildings.push(...addWall);

  /** Whether a building can stand somewhere without touching anything. */
  const fits = (b: Building): boolean => {
    if (corners(b, 0).some((c) => heightAt(c.x, c.z) < 1)) return false;
    // The corners can clear a street that the middle of a wall does not, so
    // points along the edges are checked too.
    const edge = outline(b);
    if (edge.some((c) => apart(c, middle) < squareRadius)) return false;
    for (const street of allStreets) {
      for (const p of street) {
        if (Math.abs(p.x - b.x) > 16 || Math.abs(p.z - b.z) > 16) continue;
        if (reaches(b, p, STREET_HALF_WIDTH)) return false;
      }
    }
    const door = doorOf(b);
    return buildings.every(
      (other) =>
        !overlap(b, other) && !reaches(other, door, 0.9) && !reaches(b, doorOf(other), 0.9),
    );
  };

  /** Every place along the streets where a building could face, nearest the square first. */
  const plots = allStreets
    .flatMap((street) =>
      street.flatMap((p, i) => {
        const next = street[i + 1];
        const away = apart(p, middle);
        if (!next || away < squareRadius * 0.8 || away > radius * (kind === 'city' ? 0.9 : 1)) {
          return [];
        }
        const length = apart(p, next) || 1;
        const dx = (next.x - p.x) / length;
        const dz = (next.z - p.z) / length;
        return [
          { p, away, faceX: -dz, faceZ: dx },
          { p, away, faceX: dz, faceZ: -dx },
        ];
      }),
    )
    .sort((a, b) => a.away - b.away);
  // Around the square, buildings face its middle.
  const squarePlots = ring(16).map(({ x: dx, z: dz }) => ({
    p: { x: x + dx * (squareRadius - 1.6), z: z + dz * (squareRadius - 1.6) },
    away: squareRadius,
    faceX: -dx,
    faceZ: -dz,
  }));

  const place = (
    use: BuildingUse,
    size: readonly [number, number, number],
    options: typeof plots,
  ): boolean => {
    const [width, depth, floors] = size;
    for (const plot of options) {
      const back = STREET_HALF_WIDTH + 0.4 + dice.int(0, 12) / 10 + depth / 2;
      const building: Building = {
        id: `${use}-${buildings.length}`,
        use,
        x: plot.p.x - plot.faceX * back,
        z: plot.p.z - plot.faceZ * back,
        faceX: plot.faceX,
        faceZ: plot.faceZ,
        width,
        depth,
        floors,
        variety: dice.int(0, 999),
      };
      if (fits(building)) {
        buildings.push(building);
        return true;
      }
    }
    return false;
  };

  for (const use of PUBLIC[kind]) {
    // Safe: PUBLIC never lists houses or walls, which have no fixed size.
    const size = SIZES[use as keyof typeof SIZES];
    place(use, size, [...dice.shuffle(squarePlots), ...plots]);
  }
  // Houses crowd in near the square and thin out toward the edge.
  const housePlots = [
    ...dice.shuffle(squarePlots),
    ...plots.filter((plot) => dice.chance(plot.away > radius * 0.7 ? 45 : 90)),
  ];
  let houses = 0;
  for (const plot of housePlots) {
    if (houses >= HOUSES[kind]) break;
    const tall = kind !== 'village' && dice.chance(plot.away < radius * 0.5 ? 75 : 35);
    const width = dice.int(55, 85) / 10;
    const depth = dice.int(55, 75) / 10;
    if (place('house', [width, depth, tall ? 2 : 1], [plot])) houses += 1;
  }

  const fixtures = addFixtures(dice, settlement, middle, squareRadius, mainStreets, buildings);
  const fields = kind === 'city' ? [] : addFields(dice, middle, radius, kind, roads, heightAt);

  return finished({
    x,
    z,
    radius,
    squareRadius,
    isFixed: false,
    streets,
    yards: [],
    buildings,
    fixtures,
    fields,
    spots: [],
    camps: [],
    plants: [],
    cleared: [],
  });
}

/** The plan of a settlement with a fixed layout: what it brings, and clutter by its walls. */
function planFixed(
  settlement: Settlement,
  roads: readonly RoadPath[],
  heightAt: (x: number, z: number) => number,
  fixed: FixedPlan,
): TownPlan {
  const { id, reach, streets, buildings, spots, bare, ...rest } = fixed;
  const middle: Spot = { x: settlement.x * 10, z: settlement.y * 10 };
  const nearRoads = roads
    .filter((r) => r.from === settlement.id || r.to === settlement.id)
    .map((r) => r.points.filter((p) => apart(p, middle) < fixed.radius * 1.5));

  // Beyond the levelled ground the land is another in every world. What does not suit it is left out.
  const outer = outerRoads(roads, middle, [...fixed.fields, ...fixed.fixtures]);
  const isDry = (p: Spot): boolean => heightAt(p.x, p.z) > OUTSKIRTS.lowest;
  const suits = (box: Box): boolean => {
    const edge = outline(box);
    if (edge.every((p) => apart(p, middle) < reach)) return true;
    const heights = edge.map((p) => heightAt(p.x, p.z));
    return (
      edge.every(isDry) &&
      Math.max(...heights) - Math.min(...heights) < OUTSKIRTS.uneven &&
      outer.every((p) => !reaches(box, p, OUTSKIRTS.road))
    );
  };
  const fields = fixed.fields.filter(suits);
  const fixtures = fixed.fixtures.filter((f) => {
    const [width, depth] = SOLID_SIZES[f.kind] ?? [1, 1];
    return suits({ ...f, width, depth });
  });

  for (const b of buildings) {
    if (bare.includes(b.id)) continue;
    // Dice of its own, so that a change at one house leaves the others alone.
    const dice = new Dice(seedRng(`clutter:${id}:${b.id}`));
    leaveClutter(dice, b, [...nearRoads, ...streets], buildings, fixtures, spots);
  }
  return finished({
    ...rest,
    ...middle,
    isFixed: true,
    streets,
    buildings,
    spots,
    fields,
    fixtures,
  });
}

/** Every point of a road that can touch one of these. */
function outerRoads(
  roads: readonly RoadPath[],
  middle: Spot,
  things: readonly Spot[],
): readonly Spot[] {
  // Nothing on a map is wider than 120 metres, so its middle is within 90 of its corners.
  const far = Math.max(0, ...things.map((t) => apart(t, middle))) + 90;
  return roads.flatMap((r) => r.points.filter((p) => apart(p, middle) < far));
}

/** The side of the squares that solid things are filed by, in metres. */
const FILE = 16;

/** Files boxes by map square, which keeps questions about a spot quick, however big the city. */
function filed(boxes: readonly Box[]): (x: number, z: number) => boolean {
  const squares = new Map<string, Box[]>();
  for (const box of boxes) {
    const reach = (box.width + box.depth) / 2;
    const [fromX, fromZ] = [box.x - reach, box.z - reach].map((v) => Math.floor(v / FILE));
    const [toX, toZ] = [box.x + reach, box.z + reach].map((v) => Math.floor(v / FILE));
    // Safe: a list of two stays a list of two.
    for (let sx = fromX as number; sx <= (toX as number); sx++) {
      for (let sz = fromZ as number; sz <= (toZ as number); sz++) {
        const key = `${sx}:${sz}`;
        const square = squares.get(key);
        if (square) square.push(box);
        else squares.set(key, [box]);
      }
    }
  }
  return (x, z) =>
    squares
      .get(`${Math.floor(x / FILE)}:${Math.floor(z / FILE)}`)
      ?.some((box) => reaches(box, { x, z }, 0)) ?? false;
}

/** Completes a plan with the answers to what stands in the way, and what is under a roof. */
export function finished(plan: Omit<TownPlan, 'blocks' | 'blocksOnceStruck' | 'covers'>): TownPlan {
  const solids = (withCamps: boolean): Box[] => [
    ...plan.buildings.flatMap((b): Box[] =>
      b.inside
        ? wallsOf({ ...b, inside: b.inside })
        : [{ ...b, width: b.width + 0.5, depth: b.depth + 0.5 }],
    ),
    ...[...plan.fixtures, ...(withCamps ? plan.camps.flatMap((c) => c.fixtures) : [])].flatMap(
      (f) => {
        const size = SOLID_SIZES[f.kind];
        return size ? [{ ...f, width: size[0], depth: size[1] }] : [];
      },
    ),
  ];
  return {
    ...plan,
    blocks: filed(solids(true)),
    blocksOnceStruck: plan.camps.length > 0 ? filed(solids(false)) : undefined,
    covers: filed(plan.buildings),
  };
}

/** Whether a small thing stands within a building. */
export const isIndoors = (plan: Pick<TownPlan, 'buildings'>, f: Spot): boolean =>
  plan.buildings.some((b) => b.inside && isWithin(b, f));

/** The ground each solid fixture covers: width and depth. The rest can be walked past. */
export const SOLID_SIZES: Readonly<Partial<Record<FixtureKind, readonly [number, number]>>> = {
  well: [2.4, 2.4],
  stall: [3.2, 2],
  cart: [2, 3],
  woodpile: [2.4, 1.1],
  board: [1.8, 0.5],
  trough: [2.2, 0.9],
  hedge: [4, 0.9],
  haystack: [2.8, 2.8],
  'washing-line': [0.3, 0.3],
  coop: [2, 1.5],
  sty: [3.6, 3],
  beehives: [2.6, 0.7],
  bench: [1.7, 0.5],
  signpost: [0.3, 0.3],
  hides: [2.6, 0.8],
  sawhorse: [2.4, 1.1],
  vats: [3, 1.6],
  'elder-table': [3.4, 1.5],
  hearth: [2.4, 0.9],
  'kitchen-table': [2.2, 1],
  shelves: [2, 0.5],
  desk: [1.6, 0.8],
  bed: [1.2, 2.1],
  dresser: [1.7, 0.55],
  'name-board': [2.9, 0.2],
  'trestle-table': [2.9, 0.75],
  'harvest-prizes': [2.9, 0.75],
  chest: [1.1, 0.6],
  'candle-stand': [0.4, 0.4],
  'elder-seat': [0.6, 0.55],
  barrels: [1.4, 1.2],
  tent: [2.7, 3.5],
  'bell-tent': [4.6, 4.6],
  pavilion: [9.4, 6.4],
  standard: [0.4, 0.4],
  'horse-line': [6.4, 1.3],
  'cook-fire': [1.8, 1.8],
  brazier: [0.8, 0.8],
  stores: [4.2, 2.4],
  rack: [2.2, 0.8],
  pell: [0.6, 0.6],
  table: [2.2, 1],
  'map-table': [2.4, 1.4],
  barrier: [2.3, 0.7],
  stakes: [3, 0.9],
  drystone: [3.4, 0.8],
  'lean-to': [2.8, 2.1],
  'shelter-frame': [4, 3.2],
  'spit-fire': [2.6, 2.4],
  'goat-pen': [5.6, 4.8],
  'marked-sacks': [2.2, 1.6],
  'blue-wheel': [1.3, 0.7],
  'weapon-heap': [2.2, 1],
  'war-drum': [1.2, 1.2],
  'crow-banner': [0.4, 0.4],
  'loot-heap': [3.8, 2],
  spoils: [1.9, 1.1],
  'chief-shelter': [8.2, 3.1],
  'store-frame': [3.1, 2.4],
  'fat-lamp': [0.5, 0.5],
  'tally-stone': [1.7, 0.4],
  'blank-door': [2.7, 0.8],
  'cave-shelf': [2.7, 0.8],
  midden: [2.2, 1.8],
  'bridge-side': [13.4, 0.8],
  'bare-stall': [3.2, 2],
  'grain-scales': [3.4, 1.6],
  pond: [8, 5.8],
  'fish-rack': [3.6, 1.4],
  boat: [4, 1.7],
  goat: [0.5, 1.1],
  wagon: [2.4, 4],
  milestone: [0.8, 0.6],
  'wayside-shrine': [1.2, 1],
  'standing-stone': [1.2, 0.9],
  'fallen-stone': [2.6, 1.1],
  'barrow-door': [2.6, 1],
  'broken-tower': [5.6, 5.6],
  'coin-well': [2.3, 2.3],
  'rowing-boat': [1.8, 4.6],
  'charcoal-stack': [3.6, 3.6],
  'charred-tree': [0.6, 0.6],
  'shut-gate': [5.4, 0.7],
  'barred-way': [5.4, 0.7],
  'herb-beds': [4, 3.4],
  cairn: [1.5, 1.5],
  blaze: [1, 1],
  'fallen-giant': [11.4, 2.4],
  'flat-stone': [1.7, 1.2],
  'log-seat': [2.2, 0.6],
  brace: [2, 0.4],
};

/** A rectangle on the ground, turned to face a direction. */
export interface Box extends Spot {
  readonly faceX: number;
  readonly faceZ: number;
  readonly width: number;
  readonly depth: number;
}

/** The distance between two spots. */
function apart(a: Spot, b: Spot): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/** Directions evenly around a circle, as unit vectors. `count` must divide by 4. */
function ring(count: number): Spot[] {
  return Array.from({ length: count }, (_, i) => {
    // Walks around a square and pushes each point out to the circle: not
    // perfectly even, but exact.
    const side = Math.floor((4 * i) / count);
    const t = ((4 * i) / count - side) * 2 - 1;
    const [x, z] = (
      [
        [1, t],
        [-t, 1],
        [-1, -t],
        [t, -1],
      ] as const
    )[side as 0 | 1 | 2 | 3];
    const length = Math.sqrt(x * x + z * z);
    return { x: x / length, z: z / length };
  });
}

/** Whether a spot lies on a box, or within `margin` of it. */
export function reaches(box: Box, spot: Spot, margin: number): boolean {
  const dx = spot.x - box.x;
  const dz = spot.z - box.z;
  const forward = dx * box.faceX + dz * box.faceZ;
  const sideways = dx * -box.faceZ + dz * box.faceX;
  return (
    Math.abs(forward) <= box.depth / 2 + margin && Math.abs(sideways) <= box.width / 2 + margin
  );
}

/** The corners of a box, moved out by `margin`. */
export function corners(box: Box, margin: number): Spot[] {
  const w = box.width / 2 + margin;
  const d = box.depth / 2 + margin;
  return (
    [
      [w, d],
      [-w, d],
      [-w, -d],
      [w, -d],
    ] as const
  ).map(([side, forward]) => ({
    x: box.x + box.faceX * forward - box.faceZ * side,
    z: box.z + box.faceZ * forward + box.faceX * side,
  }));
}

/** The corners of a box and the middles of its sides. */
function outline(box: Box): Spot[] {
  const points = corners(box, 0);
  return points.flatMap((p, i) => {
    // Safe: the index wraps around the four corners.
    const q = points[(i + 1) % 4] as Spot;
    return [p, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }];
  });
}

/** The spot in front of a building's door where someone would stand. */
export function doorOf(building: Box): Spot {
  const reach = building.depth / 2 + 0.9;
  return { x: building.x + building.faceX * reach, z: building.z + building.faceZ * reach };
}

/** Whether two boxes come closer than `gap` (the separating axis test). */
export function overlap(a: Box, b: Box, gap = GAP): boolean {
  if (apart(a, b) > (a.width + a.depth + b.width + b.depth) / 2 + gap) return false;
  const ca = corners(a, gap / 2);
  const cb = corners(b, gap / 2);
  return [a, b].every((box) =>
    [
      [box.faceX, box.faceZ],
      [-box.faceZ, box.faceX],
    ].every(([ax = 0, az = 0]) => {
      const along = (p: Spot): number => p.x * ax + p.z * az;
      const pa = ca.map(along);
      const pb = cb.map(along);
      return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
    }),
  );
}

/** Streets that branch into the gaps between the main ones, bending a little. */
function sideStreets(
  dice: Dice,
  middle: Spot,
  radius: number,
  mainStreets: readonly (readonly Spot[])[],
  count: number,
  heightAt: (x: number, z: number) => number,
): Spot[][] {
  const taken: Spot[] = mainStreets.flatMap((street) => {
    const p = street.find((q) => apart(q, middle) > radius * 0.4);
    const away = p ? apart(p, middle) : 0;
    return p ? [{ x: (p.x - middle.x) / away, z: (p.z - middle.z) / away }] : [];
  });
  const options = dice.shuffle(ring(24));
  const streets: Spot[][] = [];
  for (let i = 0; i < count; i++) {
    // The direction farthest from every street so far.
    const nearestTaken = (d: Spot): number =>
      Math.max(-1, ...taken.map((t) => t.x * d.x + t.z * d.z));
    const direction = options.reduce((a, b) => (nearestTaken(b) < nearestTaken(a) ? b : a));
    taken.push(direction);
    const bend = dice.int(-35, 35) / 100;
    const length = radius * (dice.int(65, 85) / 100);
    const street: Spot[] = [];
    for (let far = 0; far <= length; far += 4) {
      const side = bend * far * (far / length);
      const p = {
        x: middle.x + direction.x * far - direction.z * side,
        z: middle.z + direction.z * far + direction.x * side,
      };
      if (heightAt(p.x, p.z) < 1.2) break;
      street.push(p);
    }
    if (street.length > 3) streets.push(street);
  }
  return streets;
}

/** A wall around a city, with towers, open where roads pass and over water. */
function cityWall(
  middle: Spot,
  radius: number,
  mainStreets: readonly (readonly Spot[])[],
  heightAt: (x: number, z: number) => number,
): Building[] {
  const wallRadius = radius * 1.06;
  // Enough directions that each piece is about WALL_PIECE long.
  const count = Math.round((2 * 3.1416 * wallRadius) / WALL_PIECE / 4) * 4;
  const directions = ring(count);
  const isGate = (p: Spot): boolean =>
    mainStreets.some((s) => s.some((q) => apart(p, q) < GATE_HALF_WIDTH + WALL_PIECE / 2));
  return directions.flatMap((d, i): Building[] => {
    // Safe: the index wraps around the list.
    const e = directions[(i + 1) % count] as Spot;
    const a = { x: middle.x + d.x * wallRadius, z: middle.z + d.z * wallRadius };
    const b = { x: middle.x + e.x * wallRadius, z: middle.z + e.z * wallRadius };
    const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const length = apart(a, b);
    if (heightAt(at.x, at.z) < 0.6 || isGate(at)) return [];
    const face = { faceX: (b.z - a.z) / length, faceZ: -(b.x - a.x) / length };
    const wall: Building = {
      id: `wall-${i}`,
      use: 'wall',
      ...at,
      ...face,
      width: length + 0.3,
      depth: 1.6,
      floors: 2,
      variety: i,
    };
    // Towers stand every few pieces, and on both sides of a gate.
    const previous = directions[(i + count - 1) % count] as Spot;
    const before = {
      x: middle.x + ((previous.x + d.x) / 2) * wallRadius,
      z: middle.z + ((previous.z + d.z) / 2) * wallRadius,
    };
    const f = directions[(i + 2) % count] as Spot;
    const after = {
      x: middle.x + ((e.x + f.x) / 2) * wallRadius,
      z: middle.z + ((e.z + f.z) / 2) * wallRadius,
    };
    const tower = (at: Spot, id: string): Building => ({
      id,
      use: 'tower',
      ...at,
      ...face,
      width: 4.4,
      depth: 4.4,
      floors: 3,
      variety: i,
    });
    if (isGate(before)) return [wall, tower(a, `tower-${i}`)];
    if (isGate(after)) return [wall, tower(b, `tower-${i}`)];
    return i % 9 === 0 ? [wall, tower(a, `tower-${i}`)] : [wall];
  });
}

/** Small things: a well and stalls in the square, lamps along streets, clutter by walls. */
function addFixtures(
  dice: Dice,
  settlement: Settlement,
  middle: Spot,
  squareRadius: number,
  mainStreets: readonly (readonly Spot[])[],
  buildings: readonly Building[],
): Fixture[] {
  const fixtures: Fixture[] = [];
  const free = (p: Spot, margin: number): boolean => isFree(p, margin, buildings, fixtures);
  const add = (kind: FixtureKind, p: Spot, faceX: number, faceZ: number): void => {
    fixtures.push({ kind, x: p.x, z: p.z, faceX, faceZ, variety: dice.int(0, 999) });
  };
  const onStreet = (p: Spot): boolean => isOnStreet(p, mainStreets);

  // The well stands beside the middle, clear of the roads that cross there.
  const around = dice.shuffle(ring(12));
  const wellAt = around
    .map((d) => ({ x: middle.x + d.x * 4.6, z: middle.z + d.z * 4.6 }))
    .find((p) => !onStreet(p) && free(p, 1.3));
  if (wellAt) add('well', wellAt, 0, 1);

  const stalls = { village: 1, town: 5, city: 9 }[settlement.kind];
  let boards = 1;
  let placed = 0;
  for (const d of dice.shuffle(ring(20))) {
    const p = {
      x: middle.x + d.x * (squareRadius - 3.2),
      z: middle.z + d.z * (squareRadius - 3.2),
    };
    if (onStreet(p) || !free(p, 1.7)) continue;
    if (boards > 0) {
      add('board', p, -d.x, -d.z);
      boards -= 1;
    } else if (placed < stalls) {
      add('stall', p, -d.x, -d.z);
      placed += 1;
    }
  }

  if (settlement.kind !== 'village') {
    for (const street of mainStreets) {
      street.forEach((p, i) => {
        const next = street[i + 1];
        const away = apart(p, middle);
        // Every third point is 15 metres apart; lamps alternate sides.
        if (!next || i % 3 !== 0 || away < squareRadius || away > squareRadius * 6) return;
        const length = apart(p, next) || 1;
        const side = i % 2 === 0 ? 2.9 : -2.9;
        const at = {
          x: p.x + (-(next.z - p.z) / length) * side,
          z: p.z + ((next.x - p.x) / length) * side,
        };
        if (free(at, 0.5)) add('lamp', at, 0, 1);
      });
    }
  }

  for (const b of buildings) leaveClutter(dice, b, mainStreets, buildings, fixtures);
  return fixtures;
}

/** Barrels, wood, and carts beside the walls, clear of streets, doors, and `keptFree`. */
function leaveClutter(
  dice: Dice,
  b: Building,
  streets: readonly (readonly Spot[])[],
  buildings: readonly Building[],
  fixtures: Fixture[],
  keptFree: readonly Spot[] = [],
): void {
  const free = (p: Spot, margin: number): boolean =>
    isFree(p, margin, buildings, fixtures) && keptFree.every((k) => apart(k, p) > margin + 1.8);
  const clutter: readonly FixtureKind[] = ['barrels', 'woodpile', 'cart', 'trough', 'barrels'];
  if (b.use === 'wall' || b.use === 'tower' || !dice.chance(45)) return;
  const side = dice.chance(50) ? 1 : -1;
  const reach = b.width / 2 + 1.2;
  const at = {
    x: b.x - b.faceZ * reach * side + b.faceX * b.depth * 0.2,
    z: b.z + b.faceX * reach * side + b.faceZ * b.depth * 0.2,
  };
  if (!free(at, 0.7) || isOnStreet(at, streets)) return;
  fixtures.push({
    kind: dice.pick(clutter),
    ...at,
    faceX: -b.faceZ * side,
    faceZ: b.faceX * side,
    variety: dice.int(0, 999),
    beside: b.id,
  });
}

/** Whether a small thing can stand somewhere, clear of walls, doors, and other things. */
function isFree(
  p: Spot,
  margin: number,
  buildings: readonly Building[],
  fixtures: readonly Fixture[],
): boolean {
  return (
    buildings.every((b) => !reaches(b, p, margin) && apart(doorOf(b), p) > margin + 2.4) &&
    fixtures.every((f) => apart(f, p) > margin + 1.8)
  );
}

/** Whether a spot is on or beside a street. */
function isOnStreet(p: Spot, streets: readonly (readonly Spot[])[]): boolean {
  return streets.some((s) => s.some((q) => apart(p, q) < 3.4));
}

/** Tilled fields just outside a village or town, clear of roads and water. */
function addFields(
  dice: Dice,
  middle: Spot,
  radius: number,
  kind: SettlementKind,
  roads: readonly RoadPath[],
  heightAt: (x: number, z: number) => number,
): Field[] {
  const reach = radius * 2.4;
  const nearby = roads
    .flatMap((r) => r.points)
    .filter((p) => Math.abs(p.x - middle.x) < reach && Math.abs(p.z - middle.z) < reach);
  const fields: Field[] = [];
  const wanted = kind === 'village' ? 7 : 4;
  for (const d of dice.shuffle(ring(24))) {
    if (fields.length >= wanted) break;
    const width = dice.int(16, 26);
    const depth = dice.int(12, 20);
    const away = radius * 1.05 + depth / 2 + dice.int(2, 22);
    const field: Field = {
      x: middle.x + d.x * away,
      z: middle.z + d.z * away,
      faceX: d.x,
      faceZ: d.z,
      width,
      depth,
      variety: dice.int(0, 999),
    };
    const heights = outline(field).map((c) => heightAt(c.x, c.z));
    const level = Math.max(...heights) - Math.min(...heights) < 3 && Math.min(...heights) > 1;
    const clear = nearby.every((p) => !reaches(field, p, 3.5));
    if (level && clear && fields.every((f) => !overlap(f, field))) fields.push(field);
  }
  return fields;
}
