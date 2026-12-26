/**
 * Makes people and creatures for the Assets room: whoever is asked for, in
 * what they wear, doing something over and over.
 *
 * Depends on: content/gameData.ts, core (looks, dice, seeds), the stage's figures,
 * foes, and dogs, catalogue.ts, options.ts (what was picked), shown.ts.
 */
import { gameData } from '../../../content/gameData';
import {
  emptyOutfit,
  randomAppearance,
  startingOutfit,
  townsfolkOutfit,
  type Appearance,
  type Outfit,
} from '../../../core/appearance';
import { outfitOf } from '../../../core/looks';
import { Dice } from '../../../core/dice';
import { seedRng } from '../../../core/rng';
import { Dog } from '../../stage/animal/dog';
import { DOG_POSES } from '../../stage/animal/dogPoses';
import { DEEDS, type Actor, type Deed, type DeedOptions } from '../../stage/fight/actor';
import { raiseFoe } from '../../stage/fight/foe';
import { Person } from '../../stage/fight/person';
import { raiseFigure } from '../../stage/figure/figure';
import { PIECES } from '../../stage/figure/pieces';
import { POSES } from '../../stage/figure/poses';
import type { Work } from '../../stage/work';
import { slugOf, type Asset } from './catalogue';
import type { Picks } from './options';
import { boxOf, type Make, type Shown, type Workplace } from './shown';

/** How fast each goes on the spot, in metres a second. */
const SPEEDS: Readonly<Record<string, number>> = { walk: 1.3, run: 3.6, charge: 5 };
/** Movements that go on until something else is done. */
const LASTING = new Set<Deed>(['ready', 'walk', 'run', 'guard', 'yield', 'charge']);
/** Movements that end on the ground. They get up again before the next time. */
const FALLS = new Set<Deed>(['prone', 'downed', 'dead', 'fall']);
/** Seconds between two times, and how long whoever fell lies there. */
const REST = { usual: 0.6, lying: 2.5 } as const;
/** Movements during which somebody stays where they stand, so that the picture can be close. */
const STILL = new Set(['stand', 'talk', 'ready', 'guard', 'use']);

/** The same dice every time, for a name. */
const diceFor = (name: string): Dice => new Dice(seedRng(`editor ${name}`));

/** Someone of a homeland and race, with the body that was picked. */
export function somebody(name: string, picks: Picks, culture = 'aldermark'): Appearance {
  const looks = gameData.races[picks.race ?? 'human']?.looks;
  const person = randomAppearance(diceFor(name), culture, looks);
  const { form, build } = picks;
  return {
    ...person,
    ...(form && form !== 'own' ? { form: form as Appearance['form'] } : {}),
    ...(build && build !== 'own' ? { build: build as Appearance['build'] } : {}),
  };
}

/** Does a deed again and again. */
function repeat(actor: Actor, deed: Deed, options: DeedOptions): (seconds: number) => void {
  const begin = (): number => {
    const { lasts } = actor.do(deed, options);
    if (LASTING.has(deed)) return Infinity;
    return lasts + (FALLS.has(deed) ? REST.lying : REST.usual);
  };
  let left = begin();
  let between = false;
  return (seconds) => {
    actor.update(seconds);
    left -= seconds;
    if (left > 0) return;
    between = !between;
    if (between && FALLS.has(deed)) left = actor.do('ready').lasts + REST.usual;
    else if (between && deed === 'rise') left = actor.do('prone').lasts + REST.usual;
    else {
      between = false;
      left = begin();
    }
  };
}

/** How a deed was asked to be done. */
const howTo = ({ way, from, force }: Picks): DeedOptions => ({
  variant: Number(way ?? 0),
  from: (Number(from ?? 0) * Math.PI) / 180,
  force: Number(force ?? 0.5),
});

/** The speed of a movement at the pace that was picked. */
const speedOf = (movement: string, picks: Picks): number =>
  (SPEEDS[movement] ?? 0) * Number(picks.pace ?? 1);

/** Shows somebody who does something. `box` is what to look at if not all of them. */
export function* showPerson(
  place: Workplace,
  person: Appearance,
  outfit: Outfit,
  picks: Picks,
  view: Pick<Shown, 'box' | 'turn' | 'pitch'> & { readonly isStill?: boolean } = {},
): Work<Shown> {
  const figure = yield* raiseFigure(person, outfit, place.look);
  const actor = place.own(new Person(figure, { owned: true }));
  actor.coarse = picks.detail === 'far';
  const movement = picks.movement ?? 'stand';
  const pose = POSES.find((name) => name === movement) ?? 'stand';
  const deed = DEEDS.find((name) => name === slugOf(movement));
  actor.speed = speedOf(movement, picks);
  let update: (seconds: number) => void;
  if (deed) update = repeat(actor, deed, howTo(picks));
  else {
    figure.play(pose, { loop: true, blend: 0.01 });
    update = (seconds) => {
      actor.update(seconds);
    };
  }
  // Cloth hangs and feet stand before anybody looks.
  if (STILL.has(movement)) for (let i = 0; i < 30; i++) update(1 / 30);
  const size = person.height / 100;
  const room = STILL.has(movement) ? {} : { box: boxOf(0, 1.95 * size, 0.9 * size) };
  const { isStill = false, ...sight } = view;
  const shown = { group: figure.group, turn: 25, pitch: 6, ...room, ...sight };
  return isStill ? shown : { ...shown, update };
}

/** Everyone in the lists of people. */
export function peopleMaker({ kind, key }: Asset, picks: Picks): Make {
  const name = `${kind} ${key} ${picks.which ?? 0}`;
  const culture = picks.culture ?? 'aldermark';
  if (kind === 'person') {
    const resident = gameData.residents[key];
    if (!resident) throw new Error(`Nobody is called "${key}".`);
    const outfit = { ...emptyOutfit(), ...resident.outfit };
    return (place) => showPerson(place, resident.appearance, outfit, picks);
  }
  if (kind === 'look') {
    const look = gameData.looks[key];
    if (!look) throw new Error(`There is no look "${key}".`);
    return (place) => showPerson(place, look.appearance, outfitOf(look), picks);
  }
  if (kind === 'class') {
    const person = somebody(name, picks, culture);
    return (place) => showPerson(place, person, startingOutfit(key, culture, person.cloth), picks);
  }
  const home = kind === 'folk' ? key : culture;
  const person = somebody(name, kind === 'race' ? { ...picks, race: key } : picks, home);
  const outfit = townsfolkOutfit(diceFor(`${name} clothes`), home, person.form);
  return (place) => showPerson(place, person, outfit, picks);
}

/** A head with one kind of hair, beard, ear, or feature. */
export function faceMaker({ kind, key }: Asset, picks: Picks): Make {
  const culture = picks.culture ?? 'aldermark';
  const found = somebody(`face ${picks.which ?? 0}`, picks, culture);
  const plain = { ...found, beard: 'none', height: 100, build: 'average' } as const;
  const face = { ...found.face, mark: 'none' } as const;
  const short = { ...found.hair, style: 'cropped' } as const;
  /** Safe below: the catalogue takes these keys from the lists of core. */
  const person = {
    ...plain,
    hair: kind === 'hair' ? { ...found.hair, style: key } : short,
    ...(kind === 'beard' ? { beard: key } : {}),
    ...(kind === 'ears' ? { ears: key } : {}),
    face: {
      ...face,
      ...(kind === 'face-mark' ? { mark: key } : {}),
      ...(['eyes', 'brows', 'nose', 'mouth'].includes(kind) ? { [kind]: Number(key) } : {}),
    },
  } as Appearance;
  const hat = picks.hat && picks.hat !== 'none' ? { piece: picks.hat, colours: [] } : null;
  const outfit = { ...startingOutfit('', culture, person.cloth), head: hat };
  const isLong = kind === 'hair' || hat !== null;
  const box = isLong ? boxOf(1.22, 1.8, 0.24) : boxOf(1.35, 1.7, 0.16);
  // Heads that look about and blink cannot be compared.
  const view = { box, turn: 25, pitch: 3, isStill: true };
  return (place) => showPerson(place, person, outfit, {}, view);
}

/** Somebody who moves, holding what was picked. */
export function movementMaker({ key }: Asset, picks: Picks): Make {
  const wearer = picks.wearer ?? 'fighter';
  const culture = gameData.classes[wearer]?.cultureId ?? 'aldermark';
  const person = somebody(`movement ${wearer}`, picks, culture);
  let outfit = startingOutfit(wearer, culture, person.cloth);
  const { holding = 'own' } = picks;
  if (holding === 'none') outfit = { ...outfit, mainHand: null, offHand: null };
  else if (holding !== 'own') {
    const [main = '', off] = holding.split('+');
    outfit = holds({ ...outfit, mainHand: null, offHand: null }, main);
    if (off) outfit = holds(outfit, off);
  }
  return (place) => showPerson(place, person, outfit, { ...picks, movement: key });
}

/** Puts something into the hand it belongs in: bows and shields are carried in the off hand. */
export function holds(outfit: Outfit, key: string, colours: string[] = []): Outfit {
  const hold = PIECES.mainHand[key]?.hold;
  const worn = { piece: key, colours };
  // Whoever draws a bow needs both hands.
  if (hold === 'bow') return { ...outfit, mainHand: null, offHand: worn };
  return hold === 'shield' ? { ...outfit, offHand: worn } : { ...outfit, mainHand: worn };
}

/** An enemy that does something. */
export function foeMaker(foeId: string, deedName: string, picks: Picks): Make {
  const foe = gameData.foes[foeId];
  const deed = DEEDS.find((name) => name === deedName) ?? 'ready';
  if (!foe) throw new Error(`There is no foe "${foeId}".`);
  return function* (place) {
    const actor = place.own(yield* raiseFoe(foe, foeId, String(picks.which ?? 0), place.look));
    actor.coarse = picks.detail === 'far';
    actor.speed = speedOf(deed, picks);
    const update = repeat(actor, deed, howTo(picks));
    if (STILL.has(deed)) for (let i = 0; i < 30; i++) update(1 / 30);
    const { height } = foe;
    const wide = foe.kind === 'person' ? height * 0.5 : height;
    const room = STILL.has(deed) ? {} : { box: boxOf(0, height * 1.1, wide) };
    return { group: actor.group, turn: 35, pitch: 8, ...room, update };
  };
}

/** A dog that does something. */
export function dogMaker(dogId: string, poseName: string, picks: Picks): Make {
  const animal = gameData.animals[dogId];
  const pose = DOG_POSES.find((name) => name === poseName) ?? 'stand';
  if (!animal) throw new Error(`There is no dog "${dogId}".`);
  return function* (place) {
    yield;
    const dog = place.own(new Dog(animal.looks, place.look, 0.37));
    dog.play(pose);
    dog.speed = (pose === 'run' ? 4 : 0.9) * Number(picks.pace ?? 1);
    dog.joy = 0.3;
    for (let i = 0; i < 30; i++) dog.update(1 / 30);
    return {
      group: dog.group,
      turn: 40,
      pitch: 10,
      update: (seconds) => {
        dog.update(seconds);
      },
    };
  };
}
