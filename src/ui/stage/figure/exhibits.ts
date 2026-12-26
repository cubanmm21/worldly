/**
 * Figures for the model gallery (gallery.html), for development only:
 * - ?show=figures: every class, and townsfolk in front of them.
 * - ?show=figure&class=knight&pose=ready: one figure. Any slot can be
 *   changed, for example &head=greatHelm&mainHand=mace, or left empty with
 *   &head=none. &pose=all shows every pose side by side. &culture=, &folk=1 (townsfolk), and &seed= choose who it is,
 *   and &beard=goatee and &hair=long give them another beard and other hair.
 * - ?show=fit&wear=robe,samurai: a base garment or a class's layers in each row, on bodies of every build.
 *   &wear=none shows the bodies in their shirts, and &face= turns everyone.
 * - ?show=walk: one figure of each culture, walking or running on the spot.
 *
 * Depends on: figure.ts, core/appearance.ts, core/dice.ts, core/rng.ts.
 */
import { Group } from 'three';
import {
  BEARDS,
  emptyOutfit,
  HAIR_STYLES,
  OUTFIT_LAYERS,
  OUTFIT_SLOTS,
  randomAppearance,
  startingOutfit,
  townsfolkOutfit,
  type Appearance,
  type Outfit,
} from '../../../core/appearance';
import { Dice } from '../../../core/dice';
import { seedRng } from '../../../core/rng';
import type { Look } from '../look';
import { Figure } from './figure';
import { PIECES } from './pieces';
import { ONCE, POSES, type Pose } from './poses';

/** Something for the gallery to show. */
interface Shown {
  readonly group: Group;
  readonly update: (seconds: number) => void;
}

/** Each class with the culture it is shown in. */
const CLASSES = [
  ['fighter', 'aldermark'],
  ['ranger', 'skerrin'],
  ['scholar', 'aldermark'],
  ['cutpurse', 'valdoro'],
  ['physic', 'qasiri'],
  ['minstrel', 'aldermark'],
  ['knight', 'aldermark'],
  ['huskarl', 'skerrin'],
  ['samurai', 'kaihara'],
  ['duellist', 'valdoro'],
  ['faris', 'qasiri'],
  ['keshik', 'oruun'],
] as const;
const ADVANCED = [
  ['guardian', 'aldermark'],
  ['reaver', 'skerrin'],
  ['outrider', 'oruun'],
  ['warden', 'skerrin'],
  ['sage', 'qasiri'],
  ['alchemist', 'valdoro'],
  ['shadow', 'valdoro'],
  ['surgeon', 'aldermark'],
  ['herald', 'valdoro'],
] as const;
const CULTURES = ['aldermark', 'skerrin', 'kaihara', 'valdoro', 'qasiri', 'oruun'] as const;

/** Shows a list of figures that all move. */
function show(figures: readonly Figure[]): Shown {
  const group = new Group();
  for (const figure of figures) group.add(figure.group);
  return {
    group,
    update: (seconds) => {
      for (const figure of figures) figure.update(seconds);
    },
  };
}

/** One person of a class, the same every time. */
function someone(id: string, culture: string, seed = ''): Appearance {
  return randomAppearance(new Dice(seedRng(`gallery ${id} ${culture} ${seed}`)), culture);
}

/** Six townsfolk at the front, then the first and regional classes, then the advanced ones. */
export function showFigures(look: Look): Promise<Shown> {
  const line = (list: readonly (readonly [string, string])[], z: number): Figure[] =>
    list.map(([id, culture], i) => {
      const figure = new Figure(someone(id, culture), startingOutfit(id, culture), look);
      const across = i - (list.length - 1) / 2;
      figure.group.position.set(across * 1, 0, z - Math.abs(across) * 0.06);
      return figure;
    });
  const figures = [...line(CLASSES, 0), ...line(ADVANCED, -1.9)];
  CULTURES.forEach((culture, i) => {
    const dice = new Dice(seedRng(`gallery folk ${culture}`));
    const person = randomAppearance(dice, culture);
    const figure = new Figure(person, townsfolkOutfit(dice, culture, person.form), look);
    figure.group.position.set((i - 2.5) * 1.3, 0, 1.7);
    if (i % 2 === 0) figure.play('talk');
    figures.push(figure);
  });
  return Promise.resolve(show(figures));
}

/** One figure, chosen by the address. */
export function showFigure(look: Look): Promise<Shown> {
  const query = new URLSearchParams(location.search);
  const id = query.get('class') ?? 'knight';
  const culture =
    query.get('culture') ??
    [...CLASSES, ...ADVANCED].find(([name]) => name === id)?.[1] ??
    'aldermark';
  const seed = query.get('seed') ?? '';
  const dice = new Dice(seedRng(`gallery folk ${culture} ${seed}`));
  const folk = query.has('folk');
  const found = folk ? randomAppearance(dice, culture) : someone(id, culture, seed);
  const beard = BEARDS.find((kind) => kind === query.get('beard')) ?? found.beard;
  const style = HAIR_STYLES.find((kind) => kind === query.get('hair')) ?? found.hair.style;
  const person: Appearance = { ...found, beard, hair: { ...found.hair, style } };
  const outfit: Outfit = {
    ...(folk ? townsfolkOutfit(dice, culture, person.form) : startingOutfit(id, culture)),
  };
  for (const slot of OUTFIT_SLOTS) {
    const piece = query.get(slot);
    if (piece !== null) outfit[slot] = piece === 'none' ? null : { piece, colours: [] };
  }
  // `at=0.45` freezes a pose that far through (or that many seconds in), for looking closely.
  const at = query.get('at');
  const freeze = (figure: Figure, pose: Pose): void => {
    for (let i = 0; i < 90; i++) figure.update(1 / 60);
    figure.play(pose, { loop: true, restart: true, blend: 0.01 });
    const until = Number(at) * (ONCE[pose] ?? 1);
    for (let t = 0; t < until; t += 1 / 60) figure.update(1 / 60);
  };
  const every = query.get('pose') === 'all';
  const poses = every ? POSES : [POSES.find((name) => name === query.get('pose')) ?? 'stand'];
  const figures = poses.map((pose, i) => {
    const figure = new Figure(person, outfit, look);
    figure.speed = Number(query.get('speed') ?? 0);
    figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    if (every) figure.group.position.set(((i % 8) - 3.5) * 1.6, 0, i < 8 ? -1.3 : 1.3);
    if (at === null) figure.play(pose, { loop: true });
    else freeze(figure, pose);
    return figure;
  });
  const shown = show(figures);
  return Promise.resolve(at === null ? shown : { group: shown.group, update: () => undefined });
}

/** One figure of each culture walking in front, and running behind. */
export function showWalk(look: Look): Promise<Shown> {
  const query = new URLSearchParams(location.search);
  const pose: Pose[] = ['walk', 'run'];
  const figures = pose.flatMap((name, row) =>
    CULTURES.map((culture, i) => {
      const dice = new Dice(seedRng(`gallery walk ${culture} ${row}`));
      const person = randomAppearance(dice, culture);
      const [id] = CLASSES.find(([, home]) => home === culture && row === 1) ?? ['folk'];
      const outfit =
        id === 'folk' ? townsfolkOutfit(dice, culture, person.form) : startingOutfit(id, culture);
      const figure = new Figure(person, outfit, look);
      figure.group.position.set((i - 2.5) * 1.3, 0, row * -1.8);
      figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
      figure.play(name);
      return figure;
    }),
  );
  return Promise.resolve(show(figures));
}

/** The bodies clothes are tried on: form, build, and height in hundredths. */
const BODIES = [
  ['broad', 'average', 100],
  ['curved', 'average', 97],
  ['curved', 'slight', 94],
  ['curved', 'heavy', 98],
  ['curved', 'sturdy', 114],
  ['curved', 'sturdy', 80],
  ['broad', 'heavy', 80],
] as const;

const CLASSES_AND_ADVANCED = new Set<string>([...CLASSES, ...ADVANCED].map(([id]) => id));

/** What a class wears on body, legs, feet, and hands. */
function layersOfClass(id: string): Partial<Outfit> {
  const culture = [...CLASSES, ...ADVANCED].find(([name]) => name === id)?.[1] ?? 'aldermark';
  const outfit = startingOutfit(id, culture);
  const worn = [...OUTFIT_LAYERS, 'legs', 'feet', 'hands'] as const;
  return Object.fromEntries(worn.map((slot) => [slot, outfit[slot]]));
}

/** Clothes on bodies of every shape, to see that they fit. */
export function showFit(look: Look): Promise<Shown> {
  const query = new URLSearchParams(location.search);
  const pose = POSES.find((name) => name === query.get('pose')) ?? 'stand';
  const wear = (query.get('wear') ?? 'none').split(',');
  const figures = wear.flatMap((piece, row) =>
    BODIES.map(([form, build, height], i) => {
      const person = { ...someone('fit', 'aldermark', String(i)), form, build, height };
      const outfit: Outfit = {
        ...emptyOutfit(),
        ...(CLASSES_AND_ADVANCED.has(piece) ? layersOfClass(piece) : {}),
        ...(piece in PIECES.body ? { body: { piece, colours: [] } } : {}),
      };
      const figure = new Figure(person, outfit, look);
      figure.group.position.set((i - (BODIES.length - 1) / 2) * 0.85, 0, row * -1.6);
      figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
      figure.play(pose, { loop: true });
      return figure;
    }),
  );
  return Promise.resolve(show(figures));
}
