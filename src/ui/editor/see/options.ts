/**
 * What can be chosen for each kind of asset: who wears it, how a figure moves,
 * which style a building has. What was picked once stays picked for every
 * asset that offers it, so that forty pieces can be seen on the same person.
 *
 * Depends on: catalogue.ts, content/gameData.ts, core (names of looks), and the
 * tables of the stage (poses, deeds, pieces, species).
 */
import { gameData } from '../../../content/gameData';
import { BUILDS } from '../../../core/appearance';
import { DOG_POSES } from '../../stage/animal/dogPoses';
import { DEEDS } from '../../stage/fight/actor';
import { PIECES } from '../../stage/figure/pieces';
import { SHIELDS, WEAPONS } from '../../stage/figure/pieces/weapons';
import { POSES } from '../../stage/figure/poses';
import { SPECIES, type SpeciesId } from '../../stage/nature/species';
import { slugOf, wordsOf, type Asset, type KindId } from './catalogue';

/** One thing to choose from. */
interface Choice {
  readonly value: string;
  readonly label: string;
}

/** Something that can be chosen for an asset. */
export interface Option {
  readonly id: OptionId;
  readonly label: string;
  readonly choices: readonly Choice[];
  /** What it is until something is picked. */
  readonly usual: string;
}

/** Everything that can be chosen for some asset. */
export type OptionId =
  | 'shown'
  | 'wearer'
  | 'movement'
  | 'deed'
  | 'dogPose'
  | 'way'
  | 'from'
  | 'force'
  | 'pace'
  | 'holding'
  | 'foe'
  | 'dog'
  | 'culture'
  | 'race'
  | 'form'
  | 'build'
  | 'hat'
  | 'which'
  | 'style'
  | 'floors'
  | 'shape'
  | 'tone'
  | 'size'
  | 'tint'
  | 'detail';

/** What was picked, by option. */
export type Picks = Readonly<Partial<Record<OptionId, string>>>;

const words = (list: readonly string[]): Choice[] =>
  list.map((value) => ({ value, label: wordsOf(value) }));
const named = (table: Readonly<Record<string, { id: string; name: string }>>): Choice[] =>
  Object.values(table).map(({ id, name }) => ({ value: id, label: name }));
const numbers = (count: number): Choice[] =>
  Array.from({ length: count }, (_, i) => ({ value: String(i), label: String(i + 1) }));

/** An option; the first choice is the usual one unless another is given. */
const option = (
  id: OptionId,
  label: string,
  choices: readonly Choice[],
  usual = choices[0]?.value ?? '',
): Option => ({ id, label, choices, usual });

const CLASSES = named(gameData.classes);
const FROM_DATA = { value: 'own', label: 'As in the data' };
const NOBODY = { value: 'none', label: 'Nothing else' };

const BODY = [
  option('form', 'Body', [
    { value: 'own', label: 'By chance' },
    { value: 'broad', label: 'Broad (male)' },
    { value: 'curved', label: 'Curved (female)' },
  ]),
  option('build', 'Build', [{ value: 'own', label: 'By chance' }, ...words(BUILDS)]),
  option('race', 'Race', named(gameData.races), 'human'),
];
const MOVEMENT = option('movement', 'Movement', words(POSES), 'stand');
const WHICH = option('which', 'Another one', numbers(8));
const DETAIL = option('detail', 'Detail', [
  { value: 'near', label: 'Seen from nearby' },
  { value: 'far', label: 'Seen from afar' },
]);
const CULTURE = option('culture', 'Homeland', named(gameData.cultures), 'aldermark');
const STYLE = option('style', 'Style', named(gameData.cultures), 'aldermark');

/** Movements that go somewhere, so that a speed makes sense. */
const GOING = new Set(['walk', 'run', 'charge']);
/** Movements that can be done in more than one way. */
const MANY_WAYS = new Set(['strike', 'strike-off', 'hurt', 'block', 'parry', 'dodge', 'stagger']);
/** Movements that answer a blow, which came from somewhere. */
const ANSWERS = new Set(['hurt', 'stagger', 'dodge', 'fall', 'downed', 'dead']);

/** What else can be chosen for a movement. */
function aboutMovement(key: string): Option[] {
  const name = slugOf(key);
  return [
    ...(MANY_WAYS.has(name) ? [option('way', 'Way of doing it', numbers(6))] : []),
    ...(ANSWERS.has(name)
      ? [
          option('from', 'Struck from', [
            { value: '0', label: 'The front' },
            { value: '90', label: 'Its left' },
            { value: '180', label: 'Behind' },
            { value: '270', label: 'Its right' },
          ]),
          option(
            'force',
            'How hard',
            [
              { value: '0.15', label: 'A scratch' },
              { value: '0.5', label: 'A hit' },
              { value: '1', label: 'A critical hit' },
            ],
            '0.5',
          ),
        ]
      : []),
    ...(GOING.has(name)
      ? [
          option(
            'pace',
            'Pace',
            [
              { value: '0.6', label: 'Slow' },
              { value: '1', label: 'Usual' },
              { value: '1.5', label: 'Fast' },
            ],
            '1',
          ),
        ]
      : []),
  ];
}

/** Gear that is so small, or so simple, that it is best seen by itself first. */
const ALONE = new Set<KindId>(['weapon', 'shield', 'carried', 'belt', 'neck', 'ring']);
/** Gear that is not covered by anything if nothing else is worn. */
const BARE = new Set<KindId>(['body', 'legs', 'feet', 'hands', 'neck', 'ring', 'belt']);

/** What can be chosen for a piece of gear. */
function gear(asset: Asset, picks: Picks): Option[] {
  const shown = option(
    'shown',
    'Shown',
    [
      { value: 'worn', label: ALONE.has(asset.kind) ? 'Held or worn' : 'Worn' },
      { value: 'alone', label: 'By itself' },
    ],
    ALONE.has(asset.kind) ? 'alone' : 'worn',
  );
  if (pickOf(shown, picks) === 'alone') return [shown, DETAIL];
  const wearer = option(
    'wearer',
    'Together with',
    [NOBODY, ...CLASSES],
    BARE.has(asset.kind) ? 'none' : 'wanderer',
  );
  const about = aboutMovement(pickOf(MOVEMENT, picks));
  return [shown, wearer, ...BODY, MOVEMENT, ...about, DETAIL];
}

/** The foes of one kind of body. */
const foesOf = (kind: 'beast' | 'creature'): Choice[] =>
  named(gameData.foes).filter(({ value }) => gameData.foes[value]?.kind === kind);

/** Everything that can be chosen for an asset, given what is picked already. */
export function optionsOf(asset: Asset, picks: Picks): Option[] {
  const moving = (which: Option): Option[] => [which, ...aboutMovement(pickOf(which, picks))];
  switch (asset.kind) {
    case 'person':
    case 'look':
      return [...moving(MOVEMENT), DETAIL];
    case 'class': {
      const home = gameData.classes[asset.key]?.cultureId ?? 'aldermark';
      return [{ ...CULTURE, usual: home }, WHICH, ...BODY, ...moving(MOVEMENT), DETAIL];
    }
    case 'folk':
      return [WHICH, ...BODY, ...moving(MOVEMENT), DETAIL];
    case 'race': {
      const home = gameData.races[asset.key]?.cultureId ?? 'aldermark';
      const body = BODY.filter(({ id }) => id === 'form');
      return [{ ...CULTURE, usual: home }, WHICH, ...body, ...moving(MOVEMENT), DETAIL];
    }
    case 'hair':
    case 'beard':
    case 'ears':
    case 'eyes':
    case 'brows':
    case 'nose':
    case 'mouth':
    case 'face-mark': {
      const hats = Object.keys(PIECES.head);
      const body = BODY.filter(({ id }) => id === 'form').map((each) => ({
        ...each,
        choices: each.choices.filter(({ value }) => value !== 'own'),
        usual: 'broad',
      }));
      return [
        CULTURE,
        WHICH,
        ...body,
        option('hat', 'On the head', [{ value: 'none', label: 'Nothing' }, ...words(hats)]),
      ];
    }
    case 'weapon':
    case 'shield':
    case 'carried':
    case 'head':
    case 'body':
    case 'padding':
    case 'armour':
    case 'straps':
    case 'over':
    case 'legs':
    case 'feet':
    case 'hands':
    case 'back':
    case 'belt':
    case 'neck':
    case 'ring':
      return gear(asset, picks);
    case 'foe':
      return [...moving(option('deed', 'Movement', words(DEEDS))), WHICH, DETAIL];
    case 'dog':
      return moving(option('dogPose', 'Movement', words(DOG_POSES)));
    case 'building':
      return [
        { ...STYLE, usual: asset.culture ?? STYLE.usual },
        WHICH,
        ...(asset.key === 'house' ? [option('floors', 'Floors', numbers(2))] : []),
      ];
    case 'thing':
      return [STYLE, WHICH];
    case 'crop':
      return [WHICH];
    case 'surface':
      return [
        option('tint', 'Tint', [
          { value: '#ffffff', label: 'None' },
          { value: '#c8ab88', label: 'Wood' },
          { value: '#b8683c', label: 'Tile red' },
          { value: '#e2cfa2', label: 'Plaster' },
          { value: '#6f8a4a', label: 'Green' },
          { value: '#4d6b82', label: 'Blue' },
        ]),
      ];
    case 'tree':
    case 'rock': {
      const { tones } = SPECIES[asset.key as SpeciesId];
      return [
        option('shape', 'Shapes', [
          { value: 'all', label: 'All, side by side' },
          { value: '0', label: 'First' },
          { value: '1', label: 'Second' },
          { value: '2', label: 'Third' },
        ]),
        ...(tones.length > 1
          ? [
              option('tone', 'Colour', [
                { value: 'mixed', label: 'Mixed' },
                ...numbers(tones.length),
              ]),
            ]
          : []),
        option(
          'size',
          'Size',
          [
            { value: 'least', label: 'Smallest' },
            { value: 'usual', label: 'As made' },
            { value: 'most', label: 'Largest' },
          ],
          'usual',
        ),
      ];
    }
    case 'movement':
      return [
        option('wearer', 'Who', CLASSES, 'fighter'),
        option(
          'holding',
          'Holding',
          [
            FROM_DATA,
            { value: 'none', label: 'Nothing' },
            ...words(Object.keys(WEAPONS)),
            ...Object.keys(SHIELDS).map((id) => ({
              value: `armingSword+${id}`,
              label: `Arming sword and ${wordsOf(id).toLowerCase()}`,
            })),
          ],
          asset.key === 'shoot' ? 'bow' : 'own',
        ),
        ...BODY,
        ...aboutMovement(asset.key),
      ];
    case 'dog-movement':
      return [option('dog', 'Dog', named(gameData.animals)), ...aboutMovement(asset.key)];
    case 'wolf-movement':
      return [option('foe', 'Wolf', foesOf('beast')), ...aboutMovement(asset.key)];
    case 'scrattling-movement':
      return [option('foe', 'Scrattling', foesOf('creature')), ...aboutMovement(asset.key)];
    case 'model':
      return [DETAIL];
    case 'sign':
    case 'banner':
    case 'small-plant':
    case 'ground':
    case 'picture':
    case 'icon':
    case 'music':
      return [];
  }
}

/** What is chosen for an option: what was picked, if this one offers it. */
export function pickOf(option: Option, picks: Picks): string {
  const picked = picks[option.id];
  return option.choices.some(({ value }) => value === picked) ? (picked as string) : option.usual;
}

/** What is chosen for everything that an asset offers. */
export function choicesFor(asset: Asset, picks: Picks): Picks {
  return Object.fromEntries(optionsOf(asset, picks).map((o) => [o.id, pickOf(o, picks)]));
}
