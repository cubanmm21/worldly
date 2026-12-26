/**
 * Bandits: people like anyone, with a hard life on their faces. What they
 * wear and hold is in the data (foes.json); here each gets a face, a body, and
 * a people of their own, worn-out colours, and the odd thing that was somebody
 * else's.
 *
 * Depends on: core (appearance, dice, race, rng, fight/foes), races.json.
 */
import races from '../../../content/data/races.json';
import {
  emptyOutfit,
  randomAppearance,
  type Appearance,
  type Outfit,
  type OutfitSlot,
  type Worn,
} from '../../../core/appearance';
import { Dice } from '../../../core/dice';
import type { Foe } from '../../../core/fight/foes';
import { randomRace, raceSchema, type Race } from '../../../core/race';
import { seedRng } from '../../../core/rng';

/** Bandits come from everywhere, most of them from nearby. */
const HOMES = ['aldermark', 'aldermark', 'skerrin', 'valdoro', 'oruun', 'qasiri', 'kaihara'];
/** Hair nobody has cut, or cut with a knife. */
const HAIR = {
  broad: ['shaggy', 'shaggy', 'long', 'bald', 'shavedSides', 'cropped', 'ponytail'],
  curved: ['shaggy', 'shavedSides', 'long', 'ponytail', 'braid', 'cropped'],
} as const;
const BEARDS = ['stubble', 'stubble', 'full', 'short', 'braided', 'moustache'] as const;
const MARKS = ['scar', 'scar', 'scar', 'lines', 'lines', 'paint', 'none'] as const;

/** What a kind of bandit is like: the bodies it has, and what may be added to what the data gives. */
interface Kind {
  readonly builds: readonly Appearance['build'][];
  readonly form?: Appearance['form'];
  /** Things some of them also have. None may be a weapon or armour, which would count in a fight. */
  readonly spoils: readonly (Partial<Readonly<Record<OutfitSlot, Worn>>> | null)[];
}
const ROUGH: Kind = { builds: ['average'], spoils: [null] };
const KINDS: Readonly<Record<string, Kind>> = {
  bandit: {
    builds: ['average', 'sturdy', 'sturdy', 'heavy'],
    spoils: [
      { neck: { piece: 'beads', colours: ['#cfc4a4', '#7a2f28'] } },
      { back: { piece: 'satchel', colours: ['#5a4634', '#7a2f28'] } },
      null,
    ],
  },
  'bandit-spearman': {
    builds: ['average', 'average', 'sturdy'],
    spoils: [null, { belt2: { piece: 'pouch', colours: ['#5a4634', '#858c94'] } }],
  },
  'bandit-archer': {
    builds: ['slight', 'slight', 'average'],
    spoils: [null, { belt2: { piece: 'pouch', colours: ['#5a4634', '#858c94'] } }],
  },
  'bandit-captain': { builds: ['sturdy', 'heavy'], form: 'broad', spoils: [null] },
};

/** Cloth that was once dyed: what a tunic may have become. */
const FADED = ['#6b5a48', '#5e4a42', '#57564a', '#6e4e3c', '#4e4a4c', '#746146'] as const;

/** Every people, by id. */
const PEOPLES: Readonly<Record<string, Race>> = Object.fromEntries(
  races.races.map((entry) => [entry.id, raceSchema.parse(entry)]),
);

/** Skin that has slept outdoors: darker and duller by a share. */
function weathered(hex: string, much: number): string {
  const part = (i: number, to: number): string => {
    const was = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(was + (to - was) * much)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(0, 110)}${part(1, 78)}${part(2, 58)}`;
}

/** What a bandit looks like and wears, the same every time for a seed. */
export function outlaw(foe: Foe, seed: string | number): { person: Appearance; outfit: Outfit } {
  const dice = new Dice(seedRng(`outlaw ${foe.id} ${seed}`));
  const kind = KINDS[foe.id] ?? ROUGH;
  const home = dice.pick(HOMES);
  const found = randomAppearance(dice, home, randomRace(dice, PEOPLES, home).looks);
  const form = kind.form ?? found.form;
  const person: Appearance = {
    ...found,
    form,
    build: dice.pick(kind.builds),
    skin: weathered(found.skin, 0.1 + dice.int(0, 14) / 100),
    hair: { ...found.hair, style: dice.pick(HAIR[form]) },
    beard: form === 'broad' && dice.chance(80) ? dice.pick(BEARDS) : 'none',
    face: { ...found.face, mark: dice.pick(MARKS) },
  };
  const outfit: Outfit = { ...emptyOutfit(), ...foe.outfit, ...(dice.pick(kind.spoils) ?? {}) };
  // The captain's colours are the captain's own; everyone else wears what is left of theirs.
  if (outfit.body && !foe.leader) {
    outfit.body = {
      ...outfit.body,
      colours: [dice.pick(FADED), ...outfit.body.colours.slice(1)],
    };
  }
  return { person, outfit };
}
