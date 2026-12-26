/**
 * Figures for the model gallery (gallery.html), for development only:
 * - ?show=figures: every class, and townsfolk in front of them.
 * - ?show=figure&class=knight&pose=ready: one figure. Any slot can be
 *   changed, for example &head=greatHelm&mainHand=mace, or left empty with
 *   &head=none. &pose=all shows every pose side by side. &culture=, &folk=1 (townsfolk), and &seed= choose who it is,
 *   and &beard=goatee and &hair=long give them another beard and other hair.
 *   &mouth=0,0.5,1 shows one for each mouth, side by side: shut, a little open, and wide.
 * - ?show=fit&wear=robe,samurai: a base garment or a class's layers in each row, on bodies of every build.
 *   &wear=none shows the bodies in their shirts, and &face= turns everyone.
 * - ?show=deed&class=knight&deed=strike&variant=1&at=0.3: somebody in a fight, doing
 *   something (fight/actor.ts), stopped after that many seconds. &at=strip shows a film
 *   strip of ten moments, or as many as &frames= says, with the moment it lands marked by a
 *   dark tile; &until=1.2 ends it there. Any slot can be changed as above, and &form=curved
 *   and &build= too. &from=90 and &force=1 say where a blow came from, in degrees, and how
 *   hard it was. &after=fall does another thing first. &face= turns everyone.
 * - ?show=looks&who=vane,hest: people of src/content/data/looks.json side by side, each standing
 *   in their own manner, or in &pose=walk. &far=1 shows them as from afar, and &face= turns everyone.
 * - ?show=walk: one figure of each culture, walking or running on the spot.
 *
 * Depends on: figure.ts, fight/person.ts, core/appearance.ts, core/dice.ts, core/rng.ts.
 */
import { CircleGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import {
  BEARDS,
  BUILDS,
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
import { outfitOf } from '../../../core/looks';
import { seedRng } from '../../../core/rng';
import { DEEDS, type Deed } from '../fight/actor';
import { Person } from '../fight/person';
import { dress, type Look } from '../look';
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

/** Who the address asks for, and what they wear and hold. */
function chosen(query: URLSearchParams): { person: Appearance; outfit: Outfit } {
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
  const form =
    (['broad', 'curved'] as const).find((kind) => kind === query.get('form')) ?? found.form;
  const build = BUILDS.find((kind) => kind === query.get('build')) ?? found.build;
  const person: Appearance = { ...found, form, build, beard, hair: { ...found.hair, style } };
  const outfit: Outfit = {
    ...(folk ? townsfolkOutfit(dice, culture, person.form) : startingOutfit(id, culture)),
  };
  for (const slot of OUTFIT_SLOTS) {
    const piece = query.get(slot);
    if (piece !== null) outfit[slot] = piece === 'none' ? null : { piece, colours: [] };
  }
  return { person, outfit };
}

/** One figure, chosen by the address. */
export function showFigure(look: Look): Promise<Shown> {
  const query = new URLSearchParams(location.search);
  const { person, outfit } = chosen(query);
  // `at=0.45` freezes a pose that far through (or that many seconds in), for looking closely.
  const at = query.get('at');
  const freeze = (figure: Figure, pose: Pose): void => {
    for (let i = 0; i < 90; i++) figure.update(1 / 60);
    figure.play(pose, { loop: true, restart: true, blend: 0.01 });
    const until = Number(at) * (ONCE[pose] ?? 1);
    for (let t = 0; t < until; t += 1 / 60) figure.update(1 / 60);
  };
  const every = query.get('pose') === 'all';
  const inRow = Math.ceil(POSES.length / 3);
  const poses = every ? POSES : [POSES.find((name) => name === query.get('pose')) ?? 'stand'];
  const figures = poses.map((pose, i) => {
    const figure = new Figure(person, outfit, look);
    figure.speed = Number(query.get('speed') ?? 0);
    figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    if (every)
      figure.group.position.set(
        ((i % inRow) - (inRow - 1) / 2) * 1.6,
        0,
        Math.floor(i / inRow) * 2.2 - 2.2,
      );
    if (at === null) figure.play(pose, { loop: true });
    else freeze(figure, pose);
    return figure;
  });
  const mouths = query.get('mouth')?.split(',').map(Number) ?? [];
  for (const [i, mouth] of mouths.entries()) {
    const figure = figures[i] ?? new Figure(person, outfit, look);
    figures[i] = figure;
    figure.mouth = mouth;
    figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    figure.group.position.x = (i - (mouths.length - 1) / 2) * 0.75;
  }
  const shown = show(figures);
  return Promise.resolve(at === null ? shown : { group: shown.group, update: () => undefined });
}

/** People of the story and soldiers, side by side, as they stand about. */
export async function showLooks(look: Look): Promise<Shown> {
  const { gameData } = await import('../../../content/gameData');
  const query = new URLSearchParams(location.search);
  const wanted = query.get('who')?.split(',') ?? Object.keys(gameData.looks);
  const people = wanted.flatMap((id) => gameData.looks[id] ?? []);
  const apart = Number(query.get('apart') ?? 1);
  const figures = people.map((person, i) => {
    const figure = new Figure(person.appearance, outfitOf(person), look);
    figure.speed = Number(query.get('speed') ?? 0);
    figure.coarse = query.has('far');
    figure.group.position.x = (i - (people.length - 1) / 2) * apart;
    figure.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    figure.manner = person.manner ?? 'ease';
    const pose = POSES.find((name) => name === query.get('pose')) ?? 'stand';
    figure.play(pose, { loop: true });
    return figure;
  });
  return show(figures);
}

/** Seconds between two pictures while time is wound on to the moment asked for. */
const FRAME = 1 / 60;

/** Somebody in a fight, stopped at one moment of what they do, or at many side by side. */
export function showDeed(look: Look): Promise<Shown> {
  const query = new URLSearchParams(location.search);
  const { person, outfit } = chosen(query);
  const deed = (name: string, usual: Deed): Deed =>
    DEEDS.find((known) => known === query.get(name)) ?? usual;
  const what = deed('deed', 'strike');
  const options = {
    variant: Number(query.get('variant') ?? 0),
    from: (Number(query.get('from') ?? 0) * Math.PI) / 180,
    force: Number(query.get('force') ?? 0.6),
  };
  const strip = (query.get('at') ?? 'strip') === 'strip';
  const count = strip ? Number(query.get('frames') ?? 10) : 1;
  const apart = Number(query.get('apart') ?? 1.35);
  const group = new Group();
  const mark = dress(new MeshStandardMaterial({ color: '#4a3a2a', roughness: 1 }), look);
  for (let i = 0; i < count; i++) {
    const actor = new Person(new Figure(person, outfit, look), { owned: true });
    actor.speed = Number(query.get('speed') ?? 0);
    actor.do('ready');
    const wind = (seconds: number): void => {
      for (let t = 0; t < seconds; t += FRAME) actor.update(FRAME);
    };
    wind(1);
    if (query.has('after')) wind(actor.do(deed('after', 'ready'), options).lasts + 0.5);
    const { lasts, lands } = actor.do(what, options);
    const until = Number(query.get('until') ?? lasts);
    const at = strip ? (i / Math.max(1, count - 1)) * until : Number(query.get('at'));
    wind(at);
    actor.group.position.x = (i - (count - 1) / 2) * apart;
    actor.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    if (strip && Math.abs(at - lands) <= until / (count - 1) / 2) {
      const spot = new Mesh(new CircleGeometry(0.45, 24).rotateX(-Math.PI / 2), mark);
      spot.position.set(actor.group.position.x, 0.004, 0);
      group.add(spot);
    }
    group.add(actor.group);
  }
  return Promise.resolve({ group, update: () => undefined });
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
