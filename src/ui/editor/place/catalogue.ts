/**
 * The list of all that can be put down in the World room. It comes from the
 * game's own lists, so whatever is added there is here as well.
 *
 * Depends on: core (layout, townPlan), stage/nature/species.ts, items.ts.
 */
import type { Layout } from '../../../core/layout';
import { BUILDING_USES, FIXTURE_KINDS, type BuildingUse } from '../../../core/townPlan';
import { SPECIES } from '../../stage/nature/species';
import { sizeOfThing, wayOf, words, type At, type Item } from './items';

/** One kind of thing that can be put down. */
export interface Offer {
  /** Unique in the list. */
  readonly id: string;
  readonly name: string;
  readonly item: Item;
}

/** Offers of the same sort, under one heading. */
export interface Shelf {
  readonly name: string;
  readonly offers: readonly Offer[];
}

/** The size of buildings of which the layout has no example: width, depth, floors. */
const SIZES: Readonly<Partial<Record<BuildingUse, readonly [number, number, number]>>> = {
  wall: [7, 1.6, 2],
  tower: [4.4, 4.4, 3],
  silo: [6.4, 6.4, 3],
  windmill: [8.4, 8.4, 1],
  watchtower: [4.6, 4.6, 1],
  shed: [6, 4.6, 1],
  cellar: [4.4, 4.6, 1],
};
const USUAL_SIZE = [8, 7, 1] as const;
const FIELD_SIZE: At = [22, 16];
/** Metres across a new clearing. */
const CLEARING = 12;
/** How different in size plants are that are put down one after another. */
const PLANT_SIZES = [0.8, 1.2] as const;

/** Everything that can be put down. New buildings are as large as the first of their kind in the layout. */
export function shelvesOf(layout: Layout): Shelf[] {
  const blank = {
    ref: { own: 'things', index: -1 },
    at: [0, 0],
    faces: [0, -1],
    variety: 0,
  } as const;
  const offer = (item: Pick<Item, 'kind' | 'what' | 'size'> & Partial<Item>): Offer => ({
    id: `${item.kind}/${item.what}`,
    name: words(item.what),
    item: { ...blank, at: [0, 0], faces: [0, -1], ...item },
  });
  const buildings = BUILDING_USES.map((use) => {
    const like = layout.buildings.find((b) => b.use === use);
    const [width, depth, floors] = like ? [...like.size, like.floors] : (SIZES[use] ?? USUAL_SIZE);
    // Safe: all three lists hold three numbers.
    const size: At = [width, depth];
    return offer({ kind: 'building', what: use, size, floors: floors });
  });
  return [
    {
      name: 'Growing',
      offers: Object.keys(SPECIES).map((id) =>
        offer({ kind: 'plant', what: id, size: [1, 1], scale: 1 }),
      ),
    },
    {
      name: 'Things',
      offers: FIXTURE_KINDS.map((kind) =>
        offer({ kind: 'thing', what: kind, size: sizeOfThing(kind) }),
      ),
    },
    { name: 'Buildings', offers: buildings },
    {
      name: 'Ground',
      offers: [
        offer({ kind: 'field', what: 'field', size: FIELD_SIZE }),
        {
          ...offer({ kind: 'clearing', what: 'clearing', size: [CLEARING, CLEARING] }),
          name: 'Clear away what grows',
        },
      ],
    },
  ];
}

/** The next one of an item to put down: another look, and for plants another size and turn. */
export function another(item: Item, random: () => number): Item {
  const variety = Math.floor(random() * 1000);
  if (item.kind !== 'plant') return { ...item, variety };
  const [least, most] = PLANT_SIZES;
  const scale = Math.round((least + (most - least) * random()) * 100) / 100;
  return { ...item, variety, scale, faces: wayOf(Math.floor(random() * 360)) };
}
