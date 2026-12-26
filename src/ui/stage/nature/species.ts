/**
 * The species table: every kind of tree, bush, rock, and fallen wood, with
 * the paintings it wears, its shapes, and its colours. To add a species, add
 * an entry here and say where it grows in `habitats.ts`.
 *
 * Depends on: atlas.ts, model.ts, treeSprites.ts, treeShapes.ts,
 * rockShapes.ts.
 */
import { Atlas, type Sprite } from './atlas';
import type { Model } from './model';
import { shapeBoulder, shapeCrag, shapeLog } from './rockShapes';
import {
  growBare,
  growColumn,
  growCrown,
  growPalm,
  growSpire,
  type Crown,
  type Spire,
} from './treeShapes';
import {
  bark,
  CELL,
  cluster,
  curtain,
  frond,
  needleSpray,
  needleTufts,
  rings,
  stone,
  type Shades,
} from './treeSprites';

/** A colour its leaves are multiplied by, and how common it is. */
type Tone = readonly [red: number, green: number, blue: number, share: number];

/** One kind of plant or rock. */
export interface Species {
  /** Paints its sprites and builds its shapes, all in metres. */
  readonly make: (atlas: Atlas, seed: number) => Model[];
  /** Radius that cannot be walked through, for a plant of size 1. 0 if none. */
  readonly solid: number;
  /** The smallest and largest size, as a multiple of the shapes as made. */
  readonly size: readonly [number, number];
  readonly tones: readonly Tone[];
}

const PLAIN: readonly Tone[] = [[1, 1, 1, 1]];

const OAK_BARK: Shades = ['#2c2119', '#46362a', '#5f4b39', '#7a6349', '#93805f'];
const GREY_BARK: Shades = ['#35302b', '#4d463e', '#676054', '#827a6a', '#9c9481'];

/** Makes the shapes of a species that share sprites. */
function shapes<T>(
  options: readonly T[],
  seed: number,
  grow: (seed: number, o: T) => Model,
): Model[] {
  return options.map((o, i) => grow(seed * 100 + i, o));
}

/** The greens, golds, and reds of broadleaf trees through a slow autumn. */
const BROADLEAF_TONES: readonly Tone[] = [
  [1, 1, 1, 5],
  [0.82, 0.95, 0.9, 3],
  [1.18, 1.04, 0.84, 3],
  [1.04, 1.08, 0.82, 2],
  [1.95, 1.08, 0.62, 0.5],
  [2.1, 0.8, 0.55, 0.28],
];

const OAK: Crown = {
  height: 10.5,
  clear: 2.9,
  spread: 4.9,
  trunk: 0.42,
  masses: 9,
  massSize: 2.3,
  flat: 0.78,
  cards: 21,
  cardSize: 2.2,
  lean: 0.5,
};

const SPRUCE: Spire = {
  height: 13.5,
  clear: 1,
  spread: 2.9,
  trunk: 0.27,
  whorls: 21,
  sprays: 8,
  droop: 0.55,
  ragged: 0.25,
};

/** Every species, by the name `habitats.ts` uses. */
export const SPECIES = {
  oak: {
    solid: 0.5,
    size: [0.75, 1.25],
    tones: BROADLEAF_TONES,
    make: (atlas, seed) => {
      const shades: Shades = ['#2b3b22', '#3c5229', '#4f6932', '#657f3d', '#82964f'];
      const wear = {
        bark: atlas.add(bark(seed, 'furrowed', OAK_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 190, length: 4.2, width: 2.8 })),
        ),
      };
      return shapes<Crown>(
        [
          OAK,
          { ...OAK, height: 9, spread: 5.8, masses: 10, flat: 0.68, lean: 1, trunk: 0.48 },
          { ...OAK, height: 12, spread: 4.2, clear: 3.6, massSize: 2.2, trunk: 0.36 },
          { ...OAK, height: 7, spread: 3.4, clear: 2, masses: 7, massSize: 1.8, trunk: 0.26 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  beech: {
    solid: 0.42,
    size: [0.8, 1.25],
    tones: BROADLEAF_TONES,
    make: (atlas, seed) => {
      const shades: Shades = ['#304527', '#435c2f', '#587439', '#708b46', '#8fa45b'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 230, length: 3.6, width: 2.1, flat: 0.85 })),
        ),
      };
      const tall: Crown = { ...OAK, height: 13, clear: 3.4, spread: 3.7, masses: 10, massSize: 2 };
      return shapes<Crown>(
        [
          { ...tall, trunk: 0.34 },
          { ...tall, height: 11, spread: 3.2, taper: -0.4, trunk: 0.3 },
          { ...tall, height: 14.5, clear: 5, masses: 9, lean: 0.8, trunk: 0.36 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  birch: {
    solid: 0.25,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 4],
      [1.15, 1.05, 0.8, 3],
      [1.75, 1.2, 0.5, 1.2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#475a2f', '#5f7539', '#7a8f46', '#96a656', '#b3bb6f'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'birch', ['#2b2622', '#6d655c', '#b5ad9e', '#d9d2c2', '#efe9da']),
        ),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 170, length: 2.7, width: 1.9, flat: 0.95 })),
        ),
      };
      const birch: Crown = {
        height: 10.5,
        clear: 3.2,
        spread: 2.1,
        trunk: 0.17,
        masses: 8,
        massSize: 1.35,
        flat: 1.05,
        cards: 13,
        cardSize: 1.65,
        lean: 0.6,
        taper: -0.5,
      };
      return shapes<Crown>(
        [
          birch,
          { ...birch, height: 9, stems: 2, spread: 2.4, lean: 0.3 },
          { ...birch, height: 12, clear: 4.4, lean: 1.1 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  pine: {
    solid: 0.36,
    size: [0.75, 1.2],
    tones: [
      [1, 1, 1, 3],
      [0.9, 1, 1.05, 2],
      [1.15, 1.08, 0.9, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#1d3326', '#2c4a31', '#42643b', '#5f8048', '#84a05c'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'scaly', ['#38281f', '#523729', '#6d4a38', '#876149', '#a0795d']),
        ),
        leaves: [1, 2].map((i) => atlas.add(needleTufts(seed + i, shades))),
      };
      const pine: Crown = {
        height: 12.5,
        clear: 6,
        spread: 3.1,
        trunk: 0.3,
        masses: 7,
        massSize: 1.75,
        flat: 0.58,
        cards: 15,
        cardSize: 1.95,
        lean: 0.9,
      };
      return shapes<Crown>(
        [
          pine,
          { ...pine, height: 14, clear: 7.4, masses: 8, lean: 0.3 },
          { ...pine, height: 9.5, clear: 3.6, spread: 3.5, lean: 1.7 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  spruce: {
    solid: 0.32,
    size: [0.65, 1.25],
    tones: [
      [1, 1, 1, 3],
      [0.85, 0.98, 1.1, 2],
      [1.1, 1.06, 0.92, 1.5],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#182b24', '#254032', '#365a3f', '#4f764a', '#76965a'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'scaly', ['#2b211c', '#44342a', '#5b4738', '#735c48', '#8a7259']),
        ),
        leaves: [1, 2].map((i) => atlas.add(needleSpray(seed + i, shades, '#4a3828'))),
      };
      return shapes<Spire>(
        [
          SPRUCE,
          { ...SPRUCE, height: 16, spread: 3.2, whorls: 24, ragged: 0.4 },
          { ...SPRUCE, height: 9.5, spread: 2.5, whorls: 16, clear: 0.5 },
          { ...SPRUCE, height: 13, clear: 3, spread: 2.4, whorls: 17, ragged: 0.6 },
        ],
        seed,
        (s, o) => growSpire(s, wear, o),
      );
    },
  },
  larch: {
    solid: 0.32,
    size: [0.75, 1.2],
    tones: [
      [1, 1, 1, 3],
      [1.35, 1.08, 0.68, 1.2],
      [1.75, 1.12, 0.58, 0.7],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#3c4c24', '#56692d', '#768a3a', '#9aa94c', '#bfc56a'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'scaly', ['#33241c', '#54392b', '#744f3a', '#93694c', '#ad8763']),
        ),
        leaves: [1, 2].map((i) => atlas.add(needleSpray(seed + i, shades, '#5b412c', 0.72))),
      };
      const larch: Spire = {
        ...SPRUCE,
        height: 13,
        clear: 1.8,
        spread: 2.8,
        droop: 0.2,
        ragged: 0.5,
        whorls: 17,
      };
      return shapes<Spire>(
        [
          larch,
          { ...larch, height: 15, ragged: 0.7, spread: 3.1 },
          { ...larch, height: 9.5, whorls: 13 },
        ],
        seed,
        (s, o) => growSpire(s, wear, o),
      );
    },
  },
  willow: {
    solid: 0.5,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 3],
      [1.15, 1.06, 0.8, 2],
      [0.88, 0.98, 1, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#3a4d2a', '#536a34', '#728842', '#94a556', '#b8c277'];
      const wear = {
        bark: atlas.add(bark(seed, 'furrowed', GREY_BARK)),
        leaves: [
          atlas.add(cluster(seed + 1, { shades, count: 220, length: 4.4, width: 1.4 })),
          atlas.add(curtain(seed + 2, shades, 17)),
        ],
      };
      const willow: Crown = {
        height: 8.2,
        clear: 3.4,
        spread: 4.2,
        trunk: 0.46,
        masses: 7,
        massSize: 2.1,
        flat: 0.72,
        cards: 13,
        cardSize: 2.3,
        lean: 0.9,
        curtain: 3.6,
      };
      return shapes<Crown>(
        [
          willow,
          { ...willow, height: 9.8, curtain: 4.4, lean: 0.4 },
          { ...willow, height: 6.6, spread: 3.7, clear: 2.4, curtain: 2.6, lean: 1.5 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  dead: {
    solid: 0.32,
    size: [0.7, 1.2],
    tones: PLAIN,
    make: (atlas, seed) => {
      const wear = {
        bark: atlas.add(
          bark(seed, 'furrowed', ['#332d29', '#4d463f', '#6c6459', '#8a8172', '#a59c8a']),
        ),
        leaves: [
          atlas.add(
            curtain(seed + 1, ['#4c523a', '#626a49', '#7b825a', '#949a6e', '#acb088'], 9, 0.6),
          ),
        ],
      };
      return shapes(
        [
          { height: 8.5, trunk: 0.34, forks: 3, rags: 9 },
          { height: 6, trunk: 0.28, forks: 2, rags: 4 },
          { height: 10, trunk: 0.36, forks: 3, rags: 0 },
        ],
        seed,
        (s, o) => growBare(s, wear, o),
      );
    },
  },
  thorn: {
    solid: 0.3,
    size: [0.8, 1.25],
    tones: [
      [1, 1, 1, 3],
      [1.15, 1.02, 0.8, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#3f4a26', '#586231', '#747c3e', '#93974f', '#b3b26b'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'furrowed', ['#33271d', '#50402f', '#6b5740', '#877052', '#a08a68']),
        ),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 190, length: 2.3, width: 1.6, flat: 0.7 })),
        ),
      };
      const thorn: Crown = {
        height: 5.8,
        clear: 3.4,
        spread: 4.3,
        trunk: 0.25,
        masses: 9,
        massSize: 1.6,
        flat: 0.4,
        cards: 12,
        cardSize: 1.8,
        lean: 0.7,
        taper: 0.6,
        stems: 2,
      };
      return shapes<Crown>(
        [
          thorn,
          { ...thorn, height: 4.6, clear: 2.4, spread: 3.3, masses: 7, lean: 1.3, stems: 1 },
          { ...thorn, height: 6.6, clear: 4.2, spread: 4.9, masses: 11, stems: 3 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  cherry: {
    solid: 0.34,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 3],
      [1.05, 0.9, 0.95, 2],
      [1.06, 1.1, 1.08, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#a85f74', '#cc8596', '#e5a9b3', '#f3c8cc', '#fbe5e2'];
      const accent: Shades = ['#5b3a34', '#7b5148', '#94604f', '#b57b67', '#c99480'];
      const wear = {
        bark: atlas.add(
          bark(seed, 'smooth', ['#2c1f1d', '#43302b', '#59413a', '#71564b', '#8b7061']),
        ),
        leaves: [1, 2].map((i) =>
          atlas.add(
            cluster(seed + i, {
              shades,
              accent,
              accents: 0.06,
              count: 230,
              length: 2.6,
              width: 2.3,
            }),
          ),
        ),
      };
      const cherry: Crown = {
        height: 6.8,
        clear: 2.1,
        spread: 3.9,
        trunk: 0.3,
        masses: 9,
        massSize: 1.7,
        flat: 0.68,
        cards: 14,
        cardSize: 1.8,
        lean: 0.9,
        taper: 0.3,
      };
      return shapes<Crown>(
        [
          cherry,
          { ...cherry, height: 5.6, spread: 4.4, lean: 1.4 },
          { ...cherry, height: 8, spread: 3.4, lean: 0.5, masses: 10 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  maple: {
    solid: 0.32,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 4],
      [1.15, 1.5, 0.8, 2],
      [0.8, 0.72, 0.8, 1.5],
      [0.62, 2.1, 0.9, 1],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#6b2a20', '#8c3a25', '#a94c2c', '#c26539', '#d58a52'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(
            cluster(seed + i, {
              shades,
              count: 170,
              length: 4.3,
              width: 4,
              form: 'star',
              flat: 0.8,
            }),
          ),
        ),
      };
      const maple: Crown = {
        height: 7.4,
        clear: 2.2,
        spread: 3.7,
        trunk: 0.27,
        masses: 9,
        massSize: 1.65,
        flat: 0.55,
        cards: 14,
        cardSize: 1.8,
        lean: 0.7,
      };
      return shapes<Crown>(
        [
          maple,
          { ...maple, height: 5.8, spread: 4, stems: 2 },
          { ...maple, height: 9, spread: 3.5, masses: 10 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  cypress: {
    solid: 0.32,
    size: [0.75, 1.25],
    tones: [
      [1, 1, 1, 3],
      [1.15, 1.08, 0.9, 1],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#1a2c1e', '#273f28', '#385533', '#4e6e3f', '#6c8a50'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', OAK_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 260, length: 4, width: 1.3 })),
        ),
      };
      return shapes(
        [
          { height: 12, spread: 1.15, trunk: 0.24, cards: 120, cardSize: 1.9 },
          { height: 14.5, spread: 1.05, trunk: 0.24, cards: 135, cardSize: 1.9 },
          { height: 9, spread: 1.3, trunk: 0.22, cards: 95, cardSize: 1.8 },
        ],
        seed,
        (s, o) => growColumn(s, wear, o),
      );
    },
  },
  olive: {
    solid: 0.42,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 3],
      [1.1, 1.05, 0.88, 2],
      [0.9, 0.96, 1.02, 1],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#3b4632', '#555f45', '#737c5b', '#959b76', '#babd9a'];
      const wear = {
        bark: atlas.add(bark(seed, 'furrowed', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 210, length: 3.4, width: 1.2 })),
        ),
      };
      const olive: Crown = {
        height: 5.4,
        clear: 1.7,
        spread: 2.8,
        trunk: 0.38,
        masses: 8,
        massSize: 1.4,
        flat: 0.8,
        cards: 13,
        cardSize: 1.6,
        lean: 0.7,
      };
      return shapes<Crown>(
        [
          olive,
          { ...olive, height: 4.6, spread: 3.1, stems: 2, lean: 0.4 },
          { ...olive, height: 6.2, lean: 1.2, trunk: 0.44 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  palm: {
    solid: 0.28,
    size: [0.8, 1.2],
    tones: [
      [1, 1, 1, 3],
      [1.12, 1.05, 0.85, 1],
    ],
    make: (atlas, seed) => {
      const wear = {
        bark: atlas.add(
          bark(seed, 'ringed', ['#3d2d20', '#5d4730', '#7d6243', '#9c7f59', '#b89b72']),
        ),
        leaves: [
          atlas.add(frond(seed + 1, ['#344a24', '#4b662e', '#69843b', '#8da04e', '#b4bb6e'])),
          atlas.add(curtain(seed + 2, ['#6b3a1c', '#8c5122', '#b06d2a', '#cd8d3a', '#e0ab58'], 14)),
        ],
      };
      return shapes(
        [
          { height: 8.5, trunk: 0.25, fronds: 24, length: 3.6, lean: 1.2 },
          { height: 6, trunk: 0.27, fronds: 22, length: 3.5, lean: 0.5 },
          { height: 10.5, trunk: 0.23, fronds: 22, length: 3.4, lean: 2.4 },
        ],
        seed,
        (s, o) => growPalm(s, wear, o),
      );
    },
  },
  bush: {
    solid: 0,
    size: [0.65, 1.35],
    tones: BROADLEAF_TONES,
    make: (atlas, seed) => {
      const shades: Shades = ['#2c3c23', '#3e532b', '#526b34', '#698040', '#869853'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', OAK_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 200, length: 3.4, width: 2.3 })),
        ),
      };
      const bush: Crown = {
        height: 1.75,
        clear: 0.05,
        spread: 1.25,
        trunk: 0,
        masses: 6,
        massSize: 0.72,
        flat: 0.85,
        cards: 9,
        cardSize: 1.05,
        lean: 0.1,
        taper: -0.4,
      };
      return shapes<Crown>(
        [
          bush,
          { ...bush, height: 1.2, spread: 1.5 },
          { ...bush, height: 2.5, spread: 1.35, masses: 8 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  bramble: {
    solid: 0,
    size: [0.7, 1.3],
    tones: [
      [1, 1, 1, 3],
      [1.2, 1.02, 0.8, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#38402a', '#515a37', '#6d7547', '#8c915b', '#abad78'];
      const accent: Shades = ['#6e3a2c', '#8f4a33', '#a85c3d', '#c0744c', '#d08d62'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(
            cluster(seed + i, {
              shades,
              accent,
              accents: 0.1,
              count: 130,
              length: 2.6,
              width: 1.3,
            }),
          ),
        ),
      };
      const scrub: Crown = {
        height: 1.05,
        clear: 0.05,
        spread: 1.05,
        trunk: 0,
        masses: 5,
        massSize: 0.55,
        flat: 0.8,
        cards: 8,
        cardSize: 0.95,
        lean: 0,
      };
      return shapes<Crown>(
        [scrub, { ...scrub, height: 0.75, spread: 1.3 }, { ...scrub, height: 1.5, spread: 0.9 }],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  boulder: {
    solid: 1.05,
    size: [0.7, 1.7],
    tones: PLAIN,
    make: (atlas, seed) => {
      const sprite = greyStone(atlas, seed);
      return [2.2, 2.6, 1.9].map((size, i) => shapeBoulder(seed * 10 + i, sprite, size, i + 1));
    },
  },
  stones: {
    solid: 0,
    size: [0.5, 1.2],
    tones: PLAIN,
    make: (atlas, seed) => {
      const sprite = greyStone(atlas, seed);
      return [0.6, 0.45, 0.8].map((size, i) => shapeBoulder(seed * 10 + i, sprite, size, 3 + i));
    },
  },
  crag: {
    solid: 2.1,
    size: [0.65, 1.4],
    tones: PLAIN,
    make: (atlas, seed) => {
      const sprite = greyStone(atlas, seed);
      return [7, 9, 5.5].map((height, i) => shapeCrag(seed * 10 + i, sprite, height, 3 + i));
    },
  },
  log: {
    solid: 0,
    size: [0.75, 1.25],
    tones: PLAIN,
    make: (atlas, seed) => {
      const wood = atlas.add(bark(seed, 'furrowed', OAK_BARK));
      const end = atlas.add(rings(seed, ['#4a3423', '#8a6a45', '#a98658', '#c4a271', '#d8bb8a']));
      return [
        shapeLog(seed, wood, end, 4.2, 0.32),
        shapeLog(seed + 1, wood, end, 2.8, 0.26),
        shapeLog(seed + 2, wood, end, 0.55, 0.36, true),
      ];
    },
  },
  // A dark evergreen that keeps its leaves down to the ground.
  holly: {
    solid: 0.4,
    size: [0.7, 1.25],
    tones: [
      [1, 1, 1, 4],
      [0.85, 0.95, 0.95, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#16261c', '#213827', '#2f4d33', '#456845', '#7d9a72'];
      const accent: Shades = ['#5a1410', '#86201a', '#ad2c22', '#c9402f', '#e0694f'];
      const wear = {
        bark: atlas.add(bark(seed, 'smooth', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(
            cluster(seed + i, {
              shades,
              accent,
              accents: 0.07,
              count: 260,
              length: 2.1,
              width: 1.5,
            }),
          ),
        ),
      };
      const holly: Crown = {
        height: 4.4,
        clear: 0.1,
        spread: 1.3,
        trunk: 0.12,
        masses: 8,
        massSize: 0.95,
        flat: 0.95,
        cards: 13,
        cardSize: 1.1,
        lean: 0.1,
        taper: -0.75,
      };
      return shapes<Crown>(
        [holly, { ...holly, height: 3, spread: 1.45 }, { ...holly, height: 5.6, spread: 1.2 }],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  // Crab apple, wild plum, and old pear: low, crooked, and thin of leaf, with no fruit left.
  fruit: {
    solid: 0.3,
    size: [0.85, 1.15],
    tones: [
      [1, 1, 1, 3],
      [1.15, 1.02, 0.8, 2],
      [1.45, 1.08, 0.6, 1],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#3a4a26', '#50632f', '#6b7f3b', '#889a4c', '#a9b468'];
      const wear = {
        bark: atlas.add(bark(seed, 'furrowed', GREY_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 105, length: 2.9, width: 1.9, flat: 0.8 })),
        ),
      };
      const crab: Crown = {
        height: 5,
        clear: 1.5,
        spread: 2.6,
        trunk: 0.2,
        masses: 7,
        massSize: 1.05,
        flat: 0.7,
        cards: 9,
        cardSize: 1.25,
        lean: 0.7,
        stems: 2,
      };
      return shapes<Crown>(
        [
          crab,
          { ...crab, height: 4.2, lean: 1.1 },
          { ...crab, height: 6.6, spread: 2.1, stems: 1 },
        ],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
  // One tree among thousands: many hundred years old, and never left to chance.
  'great-oak': {
    solid: 1.5,
    size: [1, 1],
    tones: [
      [1, 1, 1, 3],
      [1.1, 1.02, 0.82, 2],
    ],
    make: (atlas, seed) => {
      const shades: Shades = ['#28371f', '#394d27', '#4c6430', '#647b3c', '#83944f'];
      const wear = {
        bark: atlas.add(bark(seed, 'furrowed', OAK_BARK)),
        leaves: [1, 2].map((i) =>
          atlas.add(cluster(seed + i, { shades, count: 200, length: 3.6, width: 2.5 })),
        ),
      };
      const great: Crown = {
        ...OAK,
        height: 15,
        clear: 4.4,
        spread: 9.2,
        trunk: 1.15,
        masses: 17,
        massSize: 3,
        flat: 0.66,
        cards: 22,
        cardSize: 2.7,
        lean: 1.2,
        taper: 0.15,
      };
      return shapes<Crown>(
        [great, { ...great, height: 20, clear: 6.5, spread: 8.4, trunk: 1.35 }],
        seed,
        (s, o) => growCrown(s, wear, o),
      );
    },
  },
} as const satisfies Record<string, Species>;

/** The name of a species. */
export type SpeciesId = keyof typeof SPECIES;

/** Paints weathered grey stone with patches of lichen. */
function greyStone(atlas: Atlas, seed: number): Sprite {
  return atlas.add(stone(seed, ['#4b4a48', '#6b6861', '#89857a', '#a5a092', '#c0baa8'], '#a59a5c'));
}

/** Every model of every species, numbered in one list, and their shared sheet. */
export interface ModelSet {
  readonly atlas: Atlas;
  readonly models: readonly Model[];
  /** The number of each species' first model, and how many it has. */
  readonly of: Readonly<Record<SpeciesId, { readonly first: number; readonly count: number }>>;
}

/** Paints and builds every species. Takes a moment. */
export function makeModels(): ModelSet {
  const atlas = new Atlas(8, 8, CELL);
  const models: Model[] = [];
  const of = {} as Record<SpeciesId, { first: number; count: number }>;
  Object.keys(SPECIES).forEach((name, i) => {
    // Safe: the names come from the table itself.
    const id = name as SpeciesId;
    const made = SPECIES[id].make(atlas, i * 17 + 5);
    of[id] = { first: models.length, count: made.length };
    models.push(...made);
  });
  return { atlas, models, of };
}
