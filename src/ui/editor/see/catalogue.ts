/**
 * The catalogue: every asset of the game in one list, made from the game's own
 * tables. A new helmet, foe, or track is here as soon as the game has it.
 * A new *kind* of asset needs one entry in `KINDS`.
 *
 * Depends on: content (gameData.ts, assets.ts), core (names of looks, buildings,
 * and fixtures), and the tables of the stage, the music, and the signs of a fight.
 */
import { manifest } from '../../../content/assets';
import { gameData } from '../../../content/gameData';
import {
  appearanceSchema,
  BEARDS,
  EARS,
  FACE_VARIATIONS,
  HAIR_STYLES,
} from '../../../core/appearance';
import { BUILDING_USES, FIXTURE_KINDS } from '../../../core/townPlan';
import { MARK_PATHS } from '../../fight/markPaths';
import { TRACKS } from '../../music.svelte';
import { DOG_POSES } from '../../stage/animal/dogPoses';
import { DEEDS } from '../../stage/fight/actor';
import { PIECES } from '../../stage/figure/pieces';
import { REGALIA_HELD } from '../../stage/figure/pieces/regalia';
import { SOLDIERS_HELD } from '../../stage/figure/pieces/soldiers';
import { SHIELDS, WEAPONS } from '../../stage/figure/pieces/weapons';
import { POSES } from '../../stage/figure/poses';
import { LAYERS } from '../../stage/groundTextures';
import { SMALL_PLANTS } from '../../stage/nature/grassSprites';
import { SPECIES } from '../../stage/nature/species';
import { BANNER_NAMES, SIGN_NAMES } from '../../stage/town/emblems';
import { CROPS } from '../../stage/town/fields';
import { SKINS } from '../../stage/town/skins';

/** One asset. */
export interface Asset {
  /** What marks know it by: kind and name, such as "weapon/arming-sword". */
  readonly id: string;
  readonly kind: KindId;
  /** The name its own table has it under, such as "armingSword". */
  readonly key: string;
  readonly name: string;
  /** What the game's data says about it, if anything. */
  readonly about: string;
  /** For buildings: the culture that builds it so. */
  readonly culture?: string;
}

/** What a kind gives for each of its assets. */
interface Source {
  readonly key: string;
  readonly name?: string;
  readonly about?: string;
  readonly culture?: string;
}

/** A kind of asset. */
interface Kind {
  readonly group: string;
  readonly name: string;
  readonly list: () => readonly Source[];
}

/** Writes "armingSword" or "map.serpent" as "arming-sword" and "map-serpent". */
export const slugOf = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase();

/** Writes a key as words: "armingSword" as "Arming sword". */
export function wordsOf(key: string): string {
  const words = slugOf(key).replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const keys = (list: readonly string[]): Source[] => list.map((key) => ({ key }));
const namesIn = (table: object): Source[] => keys(Object.keys(table));

/** Pieces to wear or hold, with what the rules say of them. */
const pieces = (table: object): Source[] =>
  Object.keys(table).map((key) => {
    const weapon = Object.hasOwn(gameData.weapons, key) ? gameData.weapons[key] : undefined;
    const armour = Object.hasOwn(gameData.armour, key) ? gameData.armour[key] : undefined;
    if (weapon) {
      const hands = weapon.hands === 2 ? 'two hands' : 'one hand';
      return {
        key,
        name: weapon.name,
        about: `Power ${weapon.power}, reach ${weapon.reach} m, ${hands}, ${weapon.weight} kg.`,
      };
    }
    if (armour) {
      const holds = armour.defence > 0 ? `Defence ${armour.defence}` : `Armour ${armour.armour}`;
      return { key, name: armour.name, about: `${holds}, ${armour.weight} kg.` };
    }
    return { key };
  });

const variations = Array.from({ length: FACE_VARIATIONS }, (_, i) => ({
  key: String(i),
  name: `No. ${i + 1}`,
}));
const described = (
  table: Readonly<Record<string, { id: string; name: string; description?: string }>>,
): Source[] =>
  Object.values(table).map(({ id, name, description = '' }) => ({
    key: id,
    name,
    about: description,
  }));

/** Species that are stone or fallen wood. They grow in the same table as trees. */
const ROCKS = new Set(['boulder', 'stones', 'crag', 'log']);
const species = (rocks: boolean): Source[] =>
  keys(Object.keys(SPECIES).filter((id) => ROCKS.has(id) === rocks));

const pictures = (models: boolean): Source[] =>
  manifest.assets
    .filter(({ id }) => id.startsWith('model.') === models)
    .map(({ id, description }) => ({
      key: id,
      name: wordsOf(id.replace(/^(model|map|ui|reference)\./, '')),
      about: description,
    }));

/** Every kind of asset, in the order of the list. */
export const KINDS = {
  person: { group: 'People', name: 'Residents', list: () => described(gameData.residents) },
  look: {
    group: 'People',
    name: 'People of the story',
    list: () =>
      Object.values(gameData.looks).map(({ id, note }) => ({
        key: id,
        name: wordsOf(id),
        about: note,
      })),
  },
  class: { group: 'People', name: 'Classes', list: () => described(gameData.classes) },
  folk: { group: 'People', name: 'Townsfolk', list: () => described(gameData.cultures) },
  race: { group: 'People', name: 'Races', list: () => described(gameData.races) },

  hair: { group: 'Faces and hair', name: 'Hair', list: () => keys(HAIR_STYLES) },
  beard: {
    group: 'Faces and hair',
    name: 'Beards',
    list: () => keys(BEARDS.filter((id) => id !== 'none')),
  },
  ears: { group: 'Faces and hair', name: 'Ears', list: () => keys(EARS) },
  eyes: { group: 'Faces and hair', name: 'Eyes', list: () => variations },
  brows: { group: 'Faces and hair', name: 'Brows', list: () => variations },
  nose: { group: 'Faces and hair', name: 'Noses', list: () => variations },
  mouth: { group: 'Faces and hair', name: 'Mouths', list: () => variations },
  'face-mark': {
    group: 'Faces and hair',
    name: 'Marks on faces',
    list: () => keys(appearanceSchema.shape.face.shape.mark.options.filter((id) => id !== 'none')),
  },

  weapon: { group: 'Gear', name: 'Weapons', list: () => pieces(WEAPONS) },
  shield: { group: 'Gear', name: 'Shields', list: () => pieces(SHIELDS) },
  carried: {
    group: 'Gear',
    name: 'Carried things',
    list: () => pieces({ ...REGALIA_HELD, ...SOLDIERS_HELD }),
  },
  head: { group: 'Gear', name: 'Headwear', list: () => pieces(PIECES.head) },
  body: { group: 'Gear', name: 'Clothes', list: () => pieces(PIECES.body) },
  padding: { group: 'Gear', name: 'Padding and mail', list: () => pieces(PIECES.padding) },
  armour: { group: 'Gear', name: 'Armour', list: () => pieces(PIECES.armour) },
  straps: { group: 'Gear', name: 'Straps', list: () => pieces(PIECES.straps) },
  over: { group: 'Gear', name: 'Worn over armour', list: () => pieces(PIECES.over) },
  legs: { group: 'Gear', name: 'Legs', list: () => pieces(PIECES.legs) },
  feet: { group: 'Gear', name: 'Feet', list: () => pieces(PIECES.feet) },
  hands: { group: 'Gear', name: 'Hands', list: () => pieces(PIECES.hands) },
  back: { group: 'Gear', name: 'On the back', list: () => pieces(PIECES.back) },
  belt: { group: 'Gear', name: 'On the belt', list: () => pieces(PIECES.belt1) },
  neck: { group: 'Gear', name: 'Neck', list: () => pieces(PIECES.neck) },
  ring: { group: 'Gear', name: 'Rings', list: () => pieces(PIECES.ring1) },

  foe: { group: 'Creatures', name: 'Enemies', list: () => described(gameData.foes) },
  dog: { group: 'Creatures', name: 'Dogs', list: () => described(gameData.animals) },

  building: {
    group: 'Places',
    name: 'Buildings',
    // Each culture builds each use its own way, so each is an asset of its own.
    list: () =>
      Object.values(gameData.cultures).flatMap((culture) =>
        BUILDING_USES.map((use) => ({
          key: use,
          name: `${wordsOf(use)}, ${culture.name}`,
          culture: culture.id,
        })),
      ),
  },
  thing: { group: 'Places', name: 'Things', list: () => keys(FIXTURE_KINDS) },
  sign: { group: 'Places', name: 'Shop signs', list: () => keys(SIGN_NAMES) },
  banner: { group: 'Places', name: 'Banners', list: () => keys(BANNER_NAMES) },
  crop: { group: 'Places', name: 'Fields', list: () => namesIn(CROPS) },
  surface: { group: 'Places', name: 'Building surfaces', list: () => keys(SKINS) },

  tree: { group: 'Nature', name: 'Trees and bushes', list: () => species(false) },
  rock: { group: 'Nature', name: 'Rocks and logs', list: () => species(true) },
  'small-plant': { group: 'Nature', name: 'Small plants', list: () => namesIn(SMALL_PLANTS) },
  ground: { group: 'Nature', name: 'Ground', list: () => keys(LAYERS) },

  movement: { group: 'Movements', name: 'People', list: () => keys(POSES) },
  'dog-movement': { group: 'Movements', name: 'Dogs', list: () => keys(DOG_POSES) },
  'wolf-movement': { group: 'Movements', name: 'Wolves', list: () => keys(DEEDS) },
  'scrattling-movement': { group: 'Movements', name: 'Scrattlings', list: () => keys(DEEDS) },

  model: { group: 'Files', name: 'Models from Blender', list: () => pictures(true) },
  picture: { group: 'Files', name: 'Pictures', list: () => pictures(false) },
  icon: {
    group: 'Files',
    name: 'Signs of a fight',
    list: () => [
      ...namesIn(MARK_PATHS),
      { key: 'emblem-party', name: 'Emblem of the party' },
      { key: 'emblem-foes', name: 'Emblem of enemies' },
    ],
  },
  music: {
    group: 'Files',
    name: 'Music',
    list: () =>
      Object.entries(TRACKS).map(([key, file]) => ({ key, about: `The file is ${file}.mp3.` })),
  },
} as const satisfies Readonly<Record<string, Kind>>;

/** The name of a kind of asset. */
export type KindId = keyof typeof KINDS;

/** Every kind, as a list. */
export const KIND_IDS = Object.keys(KINDS) as KindId[];

/** The ID of a building, which its culture is part of. */
export const buildingId = (culture: string, use: string): string =>
  `building/${slugOf(`${culture}-${use}`)}`;

/** Every asset of the game, by kind. */
export const CATALOGUE: readonly Asset[] = KIND_IDS.flatMap((kind) => {
  const list: readonly Source[] = KINDS[kind].list();
  return list.map(({ key, name = wordsOf(key), about = '', culture }) => ({
    id: culture === undefined ? `${kind}/${slugOf(key)}` : buildingId(culture, key),
    kind,
    key,
    name,
    about,
    ...(culture === undefined ? {} : { culture }),
  }));
});

/** Every asset, by ID. */
export const ASSETS: ReadonlyMap<string, Asset> = new Map(CATALOGUE.map((a) => [a.id, a]));

/** Whether an asset fits what is searched for: every word must be somewhere in its name or kind. */
export function fits(asset: Asset, search: string): boolean {
  const { group, name } = KINDS[asset.kind];
  const text = `${asset.name} ${asset.key} ${asset.id} ${group} ${name}`.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
