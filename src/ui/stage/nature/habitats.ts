/**
 * Where things grow: how thickly each kind of land is planted, and with what.
 * These are the numbers to change to make a land greener, barer, or rockier.
 *
 * Depends on: core/culture.ts, species.ts.
 */
import type { Terrain } from '../../../core/culture';
import type { SpeciesId } from './species';

/** Species and how common each is beside the others. */
export type Mix = readonly (readonly [species: SpeciesId, share: number])[];

/** How one kind of land is planted. */
export interface Habitat {
  /** The chance of a tree in each 6 m square: inside a wood, and outside one. */
  readonly wood: number;
  readonly open: number;
  /** How much of the land is wooded, from 0 (none) to 1 (all of it). */
  readonly wooded: number;
  /** How far apart woods are, in metres. */
  readonly scale: number;
  readonly trees: Mix;
  /** The chance of a boulder or crag in each 6 m square. */
  readonly rocks: number;
  readonly rockKinds: Mix;
  /** The chance of a bush, log, or stone in each 3 m square. */
  readonly scrub: number;
  readonly scrubKinds: Mix;
}

/** The planting of each kind of land. */
export const HABITATS: Readonly<Record<Terrain, Habitat>> = {
  plains: {
    wood: 0.72,
    open: 0.012,
    wooded: 0.2,
    scale: 150,
    trees: [
      ['oak', 5],
      ['beech', 3],
      ['birch', 2],
    ],
    rocks: 0.002,
    rockKinds: [['boulder', 1]],
    scrub: 0.012,
    scrubKinds: [
      ['bush', 5],
      ['bramble', 3],
      ['stones', 2],
    ],
  },
  forest: {
    wood: 0.6,
    open: 0.05,
    wooded: 0.76,
    scale: 95,
    trees: [
      ['oak', 5],
      ['beech', 5],
      ['spruce', 4],
      ['birch', 2.5],
      ['pine', 1.5],
    ],
    rocks: 0.014,
    rockKinds: [['boulder', 1]],
    scrub: 0.13,
    scrubKinds: [
      ['bush', 6],
      ['bramble', 3],
      ['log', 1],
      ['stones', 1],
    ],
  },
  hills: {
    wood: 0.62,
    open: 0.024,
    wooded: 0.34,
    scale: 125,
    trees: [
      ['oak', 3],
      ['birch', 3],
      ['pine', 3],
      ['beech', 2],
    ],
    rocks: 0.022,
    rockKinds: [
      ['boulder', 7],
      ['crag', 1],
    ],
    scrub: 0.06,
    scrubKinds: [
      ['bush', 3],
      ['bramble', 4],
      ['stones', 4],
    ],
  },
  mountains: {
    wood: 0.7,
    open: 0.05,
    wooded: 0.6,
    scale: 110,
    trees: [
      ['spruce', 6],
      ['pine', 3],
      ['larch', 1],
    ],
    rocks: 0.07,
    rockKinds: [
      ['boulder', 3],
      ['crag', 2],
    ],
    scrub: 0.08,
    scrubKinds: [
      ['stones', 6],
      ['bramble', 3],
    ],
  },
  marsh: {
    wood: 0.42,
    open: 0.035,
    wooded: 0.36,
    scale: 80,
    trees: [
      ['willow', 5],
      ['dead', 3],
      ['birch', 1.5],
    ],
    rocks: 0.002,
    rockKinds: [['boulder', 1]],
    scrub: 0.05,
    scrubKinds: [
      ['bramble', 5],
      ['bush', 2],
      ['log', 1],
    ],
  },
  steppe: {
    wood: 0.16,
    open: 0.004,
    wooded: 0.14,
    scale: 170,
    trees: [['thorn', 1]],
    rocks: 0.005,
    rockKinds: [
      ['boulder', 6],
      ['crag', 1],
    ],
    scrub: 0.035,
    scrubKinds: [
      ['bramble', 7],
      ['stones', 2],
      ['bush', 1],
    ],
  },
};

/** Trees a people plants and lives among, and the lands they grow in. */
export interface HomeTrees {
  /** The share of trees that are these, from 0 to 1. */
  readonly share: number;
  readonly trees: Mix;
  readonly lands: readonly Terrain[];
}

/** The trees of each culture's homeland. Cultures not listed have none of their own. */
export const HOME_TREES: Readonly<Partial<Record<string, HomeTrees>>> = {
  kaihara: {
    share: 0.5,
    trees: [
      ['cherry', 5],
      ['maple', 5],
    ],
    lands: ['plains', 'hills', 'forest'],
  },
  valdoro: {
    share: 0.65,
    trees: [
      ['cypress', 5],
      ['olive', 5],
    ],
    lands: ['plains', 'hills'],
  },
  qasiri: {
    share: 0.6,
    trees: [['palm', 1]],
    lands: ['plains', 'steppe'],
  },
  skerrin: {
    share: 0.35,
    trees: [['larch', 1]],
    lands: ['forest', 'hills', 'mountains'],
  },
  oruun: {
    share: 0.45,
    trees: [['larch', 1]],
    lands: ['plains', 'hills', 'steppe'],
  },
};

/** Trees grow thinner above the first height and not at all above the second, in metres. */
export const TREE_LINE = [48, 75] as const;
/** The same for how steep the ground is, in metres of rise per metre. */
export const TREE_SLOPE = [0.5, 0.8] as const;
