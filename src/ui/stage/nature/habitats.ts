/**
 * Where things grow: how thickly each kind of land is planted, and with what.
 * These are the numbers to change to make a land greener, barer, or rockier.
 * Besides the kinds of land there are growths chosen by hand for a stretch of
 * it (core/stretches.ts).
 *
 * Depends on: core/culture.ts, core/stretches.ts, core/land.ts (types), species.ts.
 */
import { TERRAINS, type Terrain } from '../../../core/culture';
import type { Ground } from '../../../core/land';
import type { WildGrowth } from '../../../core/stretches';
import type { SpeciesId } from './species';

/** What can grow somewhere: what a kind of land has by itself, or what was chosen by hand. */
export type Growth = Terrain | WildGrowth;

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

/** The planting of each kind of land, and of the growths chosen by hand. */
export const HABITATS: Readonly<Record<Growth, Habitat>> = {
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
  // Grazed or once tilled: open to the sky, with a tree left here and there for shade.
  pasture: {
    wood: 0.1,
    open: 0.007,
    wooded: 0.12,
    scale: 150,
    trees: [
      ['oak', 5],
      ['beech', 1],
      ['fruit', 0.6],
    ],
    rocks: 0.001,
    rockKinds: [['boulder', 1]],
    scrub: 0.012,
    scrubKinds: [
      ['bush', 5],
      ['bramble', 3],
      ['stones', 2],
    ],
  },
  // A dry back of land, too thin for trees: round bushes and bare rock.
  'dry-hill': {
    wood: 0,
    open: 0,
    wooded: 0.1,
    scale: 125,
    trees: [['thorn', 1]],
    rocks: 0.012,
    rockKinds: [['boulder', 1]],
    scrub: 0.03,
    scrubKinds: [
      ['bush', 5],
      ['stones', 4],
      ['bramble', 1],
    ],
  },
  // Where the wood begins: birches and young oaks, with the sun between them.
  'light-wood': {
    wood: 0.5,
    open: 0.16,
    wooded: 0.6,
    scale: 60,
    trees: [
      ['birch', 5],
      ['oak', 3],
      ['beech', 2.5],
      ['fruit', 0.3],
    ],
    rocks: 0.006,
    rockKinds: [['boulder', 1]],
    scrub: 0.07,
    scrubKinds: [
      ['bush', 6],
      ['bramble', 2],
      ['log', 1],
      ['stones', 1],
    ],
  },
  // Tall beeches and oaks that shade the ground, with room to walk under them.
  'high-wood': {
    wood: 0.66,
    open: 0.34,
    wooded: 0.85,
    scale: 80,
    trees: [
      ['beech', 6],
      ['oak', 4],
      ['birch', 1],
      ['spruce', 1],
    ],
    rocks: 0.02,
    rockKinds: [['boulder', 1]],
    scrub: 0.12,
    scrubKinds: [
      ['bush', 4],
      ['bramble', 2],
      ['log', 2.4],
      ['holly', 0.8],
      ['stones', 1],
    ],
  },
  // Nobody has cut here for a long time: thick trunks, fallen ones, and more spruce.
  'old-wood': {
    wood: 0.76,
    open: 0.52,
    wooded: 0.92,
    scale: 80,
    trees: [
      ['spruce', 6],
      ['oak', 4],
      ['beech', 3],
      ['dead', 0.7],
    ],
    rocks: 0.03,
    rockKinds: [['boulder', 1]],
    scrub: 0.17,
    scrubKinds: [
      ['log', 4],
      ['bramble', 3],
      ['bush', 2],
      ['holly', 1.2],
      ['stones', 1.5],
    ],
  },
  // The north of it: close, dim, and mostly spruce, with little green below.
  'dark-wood': {
    wood: 0.86,
    open: 0.66,
    wooded: 0.95,
    scale: 80,
    trees: [
      ['spruce', 9],
      ['dead', 2],
      ['pine', 1.4],
      ['oak', 1],
    ],
    rocks: 0.035,
    rockKinds: [['boulder', 1]],
    scrub: 0.17,
    scrubKinds: [
      ['log', 6],
      ['stones', 2.4],
      ['bramble', 2],
      ['holly', 0.8],
    ],
  },
  // The wet ground along a creek in a wood.
  creek: {
    wood: 0.3,
    open: 0.12,
    wooded: 0.6,
    scale: 60,
    trees: [
      ['willow', 4],
      ['birch', 2],
      ['spruce', 1],
    ],
    rocks: 0.03,
    rockKinds: [['boulder', 1]],
    scrub: 0.16,
    scrubKinds: [
      ['stones', 5],
      ['log', 2],
      ['bush', 2],
    ],
  },
  // Burnt over, not long ago.
  scorched: {
    wood: 0.1,
    open: 0.06,
    wooded: 0.4,
    scale: 60,
    trees: [['dead', 1]],
    rocks: 0.004,
    rockKinds: [['boulder', 1]],
    scrub: 0.05,
    scrubKinds: [
      ['log', 3],
      ['stones', 2],
    ],
  },
};

/** Picks what a spot is planted with, by how much each growth has of it and a number from 0 to 1. */
export function pickGrowth(
  { terrain, wild }: Pick<Ground, 'terrain' | 'wild'>,
  roll: number,
): Growth {
  let left = roll;
  for (const [growth, share] of wild) if ((left -= share) <= 0) return growth;
  // What the growths chosen by hand leave is shared out among the kinds of land.
  const free = 1 - wild.reduce((sum, [, share]) => sum + share, 0);
  return TERRAINS.find((_, t) => (left -= (terrain[t] ?? 0) * free) <= 0) ?? 'plains';
}

/** Goes through every growth of a spot, with how much of it each has. */
export function eachGrowth(
  { terrain, wild }: Pick<Ground, 'terrain' | 'wild'>,
  visit: (growth: Growth, share: number) => void,
): void {
  let free = 1;
  for (const [growth, share] of wild) {
    visit(growth, share);
    free -= share;
  }
  if (free <= 0) return;
  terrain.forEach((weight, t) => {
    const kind = TERRAINS[t];
    if (kind && weight > 0) visit(kind, weight * free);
  });
}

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
