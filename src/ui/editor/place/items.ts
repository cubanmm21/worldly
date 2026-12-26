/**
 * What there is to pick in the World room: every building, thing, field,
 * camp, plant, and cleared circle of a layout with its handwork, each with
 * the way back to where it came from. Also what they are called, how large
 * they are, and what stands in the way of what.
 *
 * Places are on the map the item belongs to: that of the village, or for the
 * things of a camp, that of the camp. `inWorld` turns them into the world's.
 *
 * Depends on: core (handwork, layout, townPlan).
 */
import type { Handwork, Target } from '../../../core/handwork';
import { isSameTarget } from '../../../core/handwork';
import { nameAt, offMap, onMap, varietyOf, type Frame, type Layout } from '../../../core/layout';
import {
  overlap,
  reaches,
  SOLID_SIZES,
  type BuildingUse,
  type FixtureKind,
  type Box,
  type NamedSpot,
  type Spot,
} from '../../../core/townPlan';

/** A place, or a way, on a map: [east, north]. */
export type At = [number, number];

/** The lists of the handwork that hold what is new. */
export type OwnList = 'buildings' | 'fields' | 'things' | 'plants' | 'cleared';

/** Where an item comes from: the layout, the handwork's own lists, or chance. */
export type Ref =
  | { readonly target: Target }
  | { readonly own: OwnList; readonly index: number }
  | { readonly grown: At };

/** Something that can be picked. */
export interface Item {
  readonly ref: Ref;
  readonly kind: 'building' | 'thing' | 'field' | 'camp' | 'plant' | 'clearing';
  /** Its use, kind, or species, or its ID if it is a camp. */
  readonly what: string;
  /** The ID of a building of the layout. */
  readonly id?: string;
  readonly at: At;
  readonly faces: At;
  readonly variety: number;
  /** The camp whose map it is on, if not that of the village. */
  readonly camp?: string;
  /** Width and depth, in metres. */
  readonly size: At;
  readonly floors?: number;
  /** For plants: how large, where 1 is usual. */
  readonly scale?: number;
  readonly scorched?: Layout['fields'][number]['scorched'];
  /** How the layout has it, for what comes from there. */
  readonly first?: { readonly at: At; readonly faces: At; readonly variety: number };
}

/** What chance left beside a building, on the map of the village. */
export interface Clutter {
  readonly beside: string;
  readonly kind: FixtureKind;
  readonly at: At;
  readonly faces: At;
  readonly variety: number;
}

/** The maps that items are on: that of the village, and of each camp by its ID. */
export interface Maps {
  readonly village: Frame;
  readonly camps: ReadonlyMap<string, Frame>;
}

/** The ground covered by things that can be walked over or past, as [width, depth]. */
const LOOSE_SIZES: Readonly<Partial<Record<FixtureKind, At>>> = {
  lamp: [0.6, 0.6],
  gate: [3.6, 0.5],
  ditch: [4, 1.4],
  scarecrow: [1.2, 0.6],
  stooks: [2.6, 1.6],
  garden: [4.6, 3.4],
  gravestones: [3, 1.4],
  'closed-notice': [0.8, 0.3],
  chair: [0.6, 0.6],
  fence: [2.4, 0.4],
  fly: [4, 3],
  seal: [2, 0.6],
  bedrolls: [2.4, 2],
  boarded: [2, 0.3],
  'empty-peg': [0.4, 0.4],
  'new-turf': [3.6, 3.6],
  bucket: [0.5, 0.5],
  'old-gate': [7, 0.5],
};
/** How high things are, in metres, for clicking them. */
const HEIGHTS: Readonly<Partial<Record<FixtureKind, number>>> = {
  well: 2.6,
  stall: 2.6,
  lamp: 3,
  board: 2,
  tent: 2,
  'bell-tent': 3.4,
  pavilion: 4.6,
  fly: 2.6,
  standard: 5,
  'lean-to': 2,
  bedrolls: 0.4,
  ditch: 0.4,
  scarecrow: 2.2,
  haystack: 2.8,
  'washing-line': 2,
  garden: 0.6,
  signpost: 2.4,
  hides: 2,
  'bare-stall': 2.5,
  'grain-scales': 2.9,
  boarded: 2.2,
  pond: 0.4,
  'fish-rack': 2,
  'empty-peg': 0.4,
  'new-turf': 0.2,
  bucket: 0.4,
  'old-gate': 3.6,
};
const USUAL_HEIGHT = 1.3;
/** The same for buildings: each floor, and the roof. */
const FLOOR_HEIGHT = 2.9;
const ROOF_HEIGHT = 2.6;
const HIGH: Readonly<Partial<Record<BuildingUse, number>>> = {
  barn: 7.5,
  granary: 12,
  silo: 12,
  windmill: 14,
  watchtower: 13,
  cellar: 1.6,
  shed: 4,
  tower: 12,
  wall: 6,
};

const NO_STEP: At = [0, 0];

/** How near two things may come, and how near a way, a field, or someone's spot. As in layout.test.ts. */
const GAPS = { thing: 0.1, way: 0.9, field: 0.5, fields: 1.1, fieldWay: 2, spot: 0 } as const;
/** Pieces of these may touch each other. */
const JOINED: readonly string[] = [
  'drystone',
  'stakes',
  'hedge',
  'ditch',
  'fence',
  'wall',
  'tower',
];

/** The ground a thing covers, as [width, depth]. */
export function sizeOfThing(kind: FixtureKind): At {
  const [width, depth] = SOLID_SIZES[kind] ?? LOOSE_SIZES[kind] ?? [1, 1];
  return [width, depth];
}

/** How high an item is, in metres. Plants and flat things have none of their own. */
export function heightOf({ kind, what, floors = 1 }: Item): number {
  if (kind === 'building') {
    return HIGH[what as BuildingUse] ?? floors * FLOOR_HEIGHT + ROOF_HEIGHT;
  }
  return kind === 'thing' ? (HEIGHTS[what as FixtureKind] ?? USUAL_HEIGHT) : 0;
}

/** Whether two refs are to the same item. */
export function isSameRef(a: Ref, b: Ref): boolean {
  if ('target' in a) return 'target' in b && isSameTarget(a.target, b.target);
  if ('own' in a) return 'own' in b && a.own === b.own && a.index === b.index;
  return 'grown' in b && a.grown[0] === b.grown[0] && a.grown[1] === b.grown[1];
}

/** A name such as "bell-tent" as words: "Bell tent". */
export function words(name: string): string {
  const text = name.replaceAll('-', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What an item is called in the editor. */
export function nameOf({ kind, what, id }: Item): string {
  if (kind === 'clearing') return 'Cleared ground';
  if (kind === 'field') return 'Field';
  if (id === undefined || id === what) return words(what);
  return id.startsWith(`${what}-`) ? words(id) : `${words(what)} (${words(id).toLowerCase()})`;
}

/** The way a plant turned by some degrees looks, and back. */
export const wayOf = (degrees: number): At => [
  Math.sin((degrees * Math.PI) / 180),
  Math.cos((degrees * Math.PI) / 180),
];
/** Degrees clockwise from north, from 0 up to 360. */
export function degreesOf([east, north]: At): number {
  const degrees = (Math.atan2(east, north) * 180) / Math.PI;
  return ((Math.round(degrees * 10) + 3600) % 3600) / 10;
}

/** Everything that can be picked. `clutter` comes from the plan, since chance puts it there. */
export function itemsOf(layout: Layout, work: Handwork, clutter: readonly Clutter[]): Item[] {
  const items: Item[] = [];
  /** Adds something of the layout as the handwork has it, unless it was removed. */
  const add = (target: Target, item: Omit<Item, 'ref' | 'first'>): void => {
    if (work.removed.some((t) => isSameTarget(t, target))) return;
    const { at, faces, variety } = item;
    const move = work.moved.find((m) => isSameTarget(m.target, target));
    items.push({
      ...item,
      ...(move && { at: move.at, faces: move.faces, variety: move.variety ?? variety }),
      ref: { target },
      first: { at, faces, variety },
    });
  };
  const addThings = (list: Layout['things'], camp?: string): void => {
    for (const { kind, at, faces, count = 1, step = NO_STEP, variety } of list) {
      for (let i = 0; i < count; i++) {
        const own: At = [at[0] + step[0] * i, at[1] + step[1] * i];
        const inCamp = camp !== undefined ? { in: camp } : {};
        add(
          { thing: kind, was: [rounded(own[0]), rounded(own[1])], ...inCamp },
          {
            kind: 'thing',
            what: kind,
            at: own,
            faces,
            variety: variety ?? varietyOf(layout.id, nameAt(kind, own)),
            size: sizeOfThing(kind),
            ...(camp !== undefined && { camp }),
          },
        );
      }
    }
  };

  for (const b of layout.buildings) {
    const { id, use: what, at, faces, size, floors } = b;
    const variety = b.variety ?? varietyOf(layout.id, id);
    add({ building: id }, { kind: 'building', what, id, at, faces, variety, size, floors });
  }
  for (const f of layout.fields) {
    const { at, faces, size, scorched } = f;
    const variety = f.variety ?? varietyOf(layout.id, nameAt('field', at));
    add({ field: at }, { kind: 'field', what: 'field', at, faces, variety, size, scorched });
  }
  addThings(layout.things);
  for (const c of layout.camps) {
    const { id, at, faces, size } = c;
    add({ camp: id }, { kind: 'camp', what: id, at, faces, variety: 0, size });
    if (!work.removed.some((t) => 'camp' in t && t.camp === id)) addThings(c.things, id);
  }
  for (const part of [layout.checkpoint, layout.hidden]) {
    if (part) addThings(part.camp.things, part.camp.id);
  }
  for (const { beside, kind, at, faces, variety } of clutter) {
    const size = sizeOfThing(kind);
    items.push({
      ref: { target: { beside } },
      kind: 'thing',
      what: kind,
      at,
      faces,
      variety,
      size,
    });
  }

  work.buildings.forEach((b, index) => {
    const { id, use: what, at, faces, size, floors } = b;
    const variety = b.variety ?? varietyOf(layout.id, id);
    const ref = { own: 'buildings', index } as const;
    items.push({ ref, kind: 'building', what, id, at, faces, variety, size, floors });
  });
  work.fields.forEach(({ at, faces, size, scorched, variety }, index) => {
    const look = variety ?? varietyOf(layout.id, nameAt('field', at));
    const ref = { own: 'fields', index } as const;
    items.push({ ref, kind: 'field', what: 'field', at, faces, variety: look, size, scorched });
  });
  work.things.forEach(({ kind, at, faces, variety }, index) => {
    items.push({
      ref: { own: 'things', index },
      kind: 'thing',
      what: kind,
      at,
      faces,
      variety: variety ?? varietyOf(layout.id, nameAt(kind, at)),
      size: sizeOfThing(kind),
    });
  });
  work.plants.forEach(({ species, at, turn, size, variety }, index) => {
    items.push({
      ref: { own: 'plants', index },
      kind: 'plant',
      what: species,
      at,
      faces: wayOf(turn),
      variety: variety ?? varietyOf(layout.id, nameAt(species, at)),
      size: [1, 1],
      scale: size,
    });
  });
  work.cleared.forEach(({ at, radius }, index) => {
    const size: At = [radius * 2, radius * 2];
    const ref = { own: 'cleared', index } as const;
    items.push({ ref, kind: 'clearing', what: 'clearing', at, faces: [0, 1], variety: 0, size });
  });
  return items;
}

/** Hundredths of a metre are fine enough for any place. */
export const rounded = (n: number): number => Math.round(n * 100) / 100 + 0;

/** The map an item is on. */
export function mapOf(maps: Maps, camp: string | undefined): Frame {
  return (camp !== undefined ? maps.camps.get(camp) : undefined) ?? maps.village;
}

/** Where an item stands in the world, the ground it covers, and the way it faces. */
export function inWorld(
  maps: Maps,
  { camp, at, faces, size }: Pick<Item, 'camp' | 'at' | 'faces' | 'size'>,
): Box {
  const map = mapOf(maps, camp);
  const way = onMap({ ...map, x: 0, z: 0 }, faces);
  const length = Math.hypot(way.x, way.z) || 1;
  return {
    ...onMap(map, at),
    faceX: way.x / length,
    faceZ: way.z / length,
    width: size[0],
    depth: size[1],
  };
}

/** The place and way of something in the world, on a map. */
export function onItsMap(
  map: Frame,
  box: Pick<Box, 'x' | 'z' | 'faceX' | 'faceZ'>,
): { at: At; faces: At } {
  return {
    at: offMap(map, box),
    faces: offMap({ ...map, x: 0, z: 0 }, { x: box.faceX, z: box.faceZ }),
  };
}

/** What else must be known to say what stands in the way. All in the world. */
export interface Ways {
  /** Streets, lanes, and roads, as lines of points. */
  readonly ways: readonly (readonly Spot[])[];
  /** Spots kept for people. */
  readonly spots: readonly NamedSpot[];
}

/** An item with the ground it covers in the world. */
export interface Placed {
  readonly item: Item;
  readonly box: Box;
}

/** Whether nobody can walk through an item. */
const isSolid = ({ kind, what }: Item): boolean =>
  kind === 'building' || (kind === 'thing' && SOLID_SIZES[what as FixtureKind] !== undefined);

/** What is wrong with where an item stands, as sentences. Nothing is forbidden. */
export function troublesOf(one: Placed, all: readonly Placed[], { ways, spots }: Ways): string[] {
  const { item, box } = one;
  const found = new Set<string>();
  const isField = item.kind === 'field';
  if (item.kind === 'camp') {
    // The things in it are measured by themselves. As a whole it only needs open ground.
    for (const { item: other, box: its } of all) {
      if (!overlap(box, its, 0)) continue;
      if (other.kind === 'field') found.add('It lies on a field.');
      if (other.kind === 'building') found.add(`In it stands: ${nameOf(other).toLowerCase()}.`);
    }
    return [...found];
  }
  if (!isField && !isSolid(item)) return [];
  for (const other of all) {
    if (isSameRef(other.item.ref, item.ref)) continue;
    const name = nameOf(other.item).toLowerCase();
    if (isField) {
      if (other.item.kind === 'field' && overlap(box, other.box, GAPS.fields)) {
        found.add('It lies on another field.');
      } else if (isSolid(other.item) && overlap(box, other.box, GAPS.field)) {
        found.add(`On it stands: ${name}.`);
      } else if (other.item.kind === 'camp' && overlap(box, other.box, 0)) {
        found.add('It reaches into a camp.');
      }
      continue;
    }
    if (other.item.kind === 'field' && overlap(box, other.box, GAPS.field)) {
      found.add('It stands on a field.');
    }
    if (!isSolid(other.item)) continue;
    const areJoined = JOINED.includes(item.what) && JOINED.includes(other.item.what);
    if (!areJoined && overlap(box, other.box, GAPS.thing)) found.add(`It touches: ${name}.`);
  }
  const gap = isField ? GAPS.fieldWay : GAPS.way;
  if (ways.some((way) => way.some((p) => reaches(box, p, gap)))) {
    found.add('It blocks a street or path.');
  }
  if (!isField && spots.some((s) => reaches(box, s, GAPS.spot))) {
    found.add('Somebody of the story stands here.');
  }
  return [...found];
}
