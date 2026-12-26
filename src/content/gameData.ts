/**
 * Loads the game data files in src/content/data/ and checks them, once, at
 * startup: every file against its schema, then the links between them (such
 * as a class naming a culture). Loading this module throws if anything is
 * wrong. The same checks run in CI (gameData.test.ts).
 *
 * To add a kind of data: write its schema in core, add it to `tables`, and
 * run `npm run generate` to make its JSON Schema.
 *
 * Depends on: core schemas; the JSON files in data/; scenes.ts.
 */
import { backgroundSchema, classSchema, traitSchema } from '../core/character';
import { bandKindSchema } from '../core/bands';
import type { GameContent } from '../core/content';
import type { Condition } from '../core/conditions';
import { columnSchema } from '../core/column';
import { cultureSchema, TERRAINS } from '../core/culture';
import { remarkSchema, type Remark } from '../core/remarks';
import { abilitySchema } from '../core/fight/abilities';
import { foeSchema } from '../core/fight/foes';
import { armourSchema, FISTS, weaponSchema } from '../core/fight/gear';
import { injurySchema } from '../core/fight/injuries';
import { raceSchema } from '../core/race';
import { animalSchema } from '../core/animals';
import { firstLayout, useLayouts } from '../core/land';
import { applyHandwork, handworkSchema } from '../core/handwork';
import { layoutSchema, type Layout } from '../core/layout';
import { lookSchema } from '../core/looks';
import { postSchema, spotIdsOf } from '../core/posts';
import { residentSchema } from '../core/residents';
import { z } from '../core/schema';
import { idSchema } from '../core/ids';
import { unknownPlaceholders } from '../core/text';
import { SETTLEMENT_KINDS, placeTextSchema } from '../core/world';
import abilities from './data/abilities.json';
import armour from './data/armour.json';
import bands from './data/bands.json';
import backgrounds from './data/backgrounds.json';
import classes from './data/classes.json';
import columns from './data/columns.json';
import cultures from './data/cultures.json';
import hints from './data/hints.json';
import opening from './data/opening.json';
import handwork from './data/handwork.json';
import layouts from './data/layouts.json';
import foes from './data/foes.json';
import injuries from './data/injuries.json';
import looks from './data/looks.json';
import places from './data/places.json';
import posts from './data/posts.json';
import races from './data/races.json';
import remarks from './data/remarks.json';
import animals from './data/animals.json';
import residents from './data/residents.json';
import traits from './data/traits.json';
import weapons from './data/weapons.json';
import { scenes } from './scenes';

/** Schema for a line that the interface shows by itself. */
const lineSchema = z
  .strictObject({
    id: idSchema.describe('Unique line ID. For a hint, the thing it teaches.'),
    text: z.string().min(1).max(160).describe('What is shown. May use {placeholders}.'),
  })
  .describe('One line of words that no person says.');

/** The most words of a remark nobody asked for (docs/design/narrative.md). */
const MOST_WORDS = 10;

/** One kind of data: the schema of an entry, and the contents of its file. */
interface Table {
  readonly entry: z.ZodType<{ id: string }>;
  readonly file: unknown;
}

/** Every data file, by name. The file data/<name>.json holds a list called <name>. */
export const tables = {
  abilities: { entry: abilitySchema, file: abilities },
  animals: { entry: animalSchema, file: animals },
  armour: { entry: armourSchema, file: armour },
  bands: { entry: bandKindSchema, file: bands },
  backgrounds: { entry: backgroundSchema, file: backgrounds },
  classes: { entry: classSchema, file: classes },
  columns: { entry: columnSchema, file: columns },
  cultures: { entry: cultureSchema, file: cultures },
  hints: { entry: lineSchema, file: hints },
  opening: { entry: lineSchema, file: opening },
  handwork: { entry: handworkSchema, file: handwork },
  layouts: { entry: layoutSchema, file: layouts },
  looks: { entry: lookSchema, file: looks },
  foes: { entry: foeSchema, file: foes },
  injuries: { entry: injurySchema, file: injuries },
  places: { entry: placeTextSchema, file: places },
  posts: { entry: postSchema, file: posts },
  races: { entry: raceSchema, file: races },
  remarks: { entry: remarkSchema, file: remarks },
  residents: { entry: residentSchema, file: residents },
  traits: { entry: traitSchema, file: traits },
  weapons: { entry: weaponSchema, file: weapons },
} satisfies Record<string, Table>;

/** The schema of a whole data file: its entries under the file's own name. */
export function fileSchema(name: string, entry: z.ZodType): z.ZodType {
  return z.strictObject({
    $schema: z.string().optional().describe("Path to this file's JSON Schema, for editors."),
    [name]: z.array(entry).min(1).describe('Every entry. Each ID may appear once.'),
  });
}

/**
 * Checks one data file and returns its entries by ID. Throws with a readable
 * message if the file does not match its schema or repeats an ID.
 */
export function loadTable<T extends { id: string }>(
  name: string,
  entry: z.ZodType<T>,
  file: unknown,
): Readonly<Record<string, T>> {
  const parsed = fileSchema(name, entry).safeParse(file);
  if (!parsed.success) {
    throw new Error(
      `src/content/data/${name}.json has problems:\n${z.prettifyError(parsed.error)}`,
    );
  }
  // Safe: the schema just checked that this list exists and holds valid entries.
  const entries = (parsed.data as Record<string, T[]>)[name] as T[];
  const byId: Record<string, T> = {};
  for (const item of entries) {
    if (Object.hasOwn(byId, item.id)) {
      throw new Error(`src/content/data/${name}.json has two entries with the ID "${item.id}".`);
    }
    byId[item.id] = item;
  }
  return byId;
}

/** Problems with links between data files, as readable sentences. */
export function brokenLinks(data: GameContent): string[] {
  const problems: string[] = [];
  /** Records a problem unless `table` has an entry `id`. */
  const need = (table: Readonly<Record<string, unknown>>, id: string, where: string): void => {
    if (!Object.hasOwn(table, id)) problems.push(`${where} names "${id}", which does not exist.`);
  };
  for (const c of Object.values(data.cultures)) {
    for (const name of Object.values(c.rulerTitles ?? {}).flat()) {
      if (!c.givenNames.includes(name)) {
        problems.push(`Culture "${c.id}" gives a ruler's title to "${name}", who is not named.`);
      }
    }
  }
  for (const c of Object.values(data.classes)) {
    const where = `Class "${c.id}"`;
    if (c.cultureId !== undefined) need(data.cultures, c.cultureId, where);
    for (const id of c.from ?? []) need(data.classes, id, where);
    if ((c.tier === 'first' || c.tier === 'base') !== (c.from === undefined)) {
      problems.push(
        `${where} must name the classes it grows from, unless it is a first or base class.`,
      );
    }
    if ((c.tier === 'regional') !== (c.cultureId !== undefined)) {
      problems.push(`${where} must name a culture if it is regional, and only then.`);
    }
  }
  for (const t of Object.values(data.traits)) {
    if (t.opposite === undefined) continue;
    need(data.traits, t.opposite, `Trait "${t.id}"`);
    if (data.traits[t.opposite]?.opposite !== t.id) {
      problems.push(`Trait "${t.id}" and its opposite "${t.opposite}" must name each other.`);
    }
  }
  for (const r of Object.values(data.races)) {
    if (r.cultureId !== undefined) need(data.cultures, r.cultureId, `Race "${r.id}"`);
  }
  /** Records problems with what conditions name. */
  const checkConditions = (conditions: readonly Condition[], where: string): void => {
    for (const c of conditions.flatMap(simpleOnes)) {
      if ('trait' in c) need(data.traits, c.trait, where);
      if ('class' in c) need(data.classes, c.class, where);
      if ('background' in c) need(data.backgrounds, c.background, where);
      if ('culture' in c) need(data.cultures, c.culture, where);
      if ('race' in c) need(data.races, c.race, where);
      if ('localCulture' in c) need(data.cultures, c.localCulture, where);
    }
  };
  for (const r of Object.values(data.remarks)) {
    const where = `Remark "${r.id}"`;
    checkConditions(r.when ?? [], where);
    if (r.who?.trait !== undefined) need(data.traits, r.who.trait, where);
    if (r.who?.class !== undefined) need(data.classes, r.who.class, where);
    if (r.who?.background !== undefined) need(data.backgrounds, r.who.background, where);
    if (r.who?.race !== undefined) need(data.races, r.who.race, where);
    if (r.dog?.id !== undefined) need(data.animals, r.dog.id, where);
    problems.push(...remarkProblems(r).map((problem) => `${where} ${problem}`));
  }
  for (const r of Object.values(data.residents)) {
    need(data.scenes, r.sceneId, `Resident "${r.id}"`);
  }
  for (const p of Object.values(data.posts)) {
    const where = `Post "${p.id}"`;
    for (const id of p.looks) need(data.looks, id, where);
    for (const { when, day, evening, night } of p.stays) {
      checkConditions(when ?? [], where);
      for (const duty of [day, evening ?? day, night ?? day]) {
        const spots: readonly { settlement?: string | undefined; spot?: string | undefined }[] =
          duty.patrol ?? [duty];
        for (const { settlement, spot } of spots) {
          if (settlement === undefined || spot === undefined) continue;
          need(data.layouts, settlement, where);
          const layout = data.layouts[settlement];
          if (layout && !spotIdsOf(layout).includes(spot)) {
            problems.push(
              `${where} names the spot "${spot}", which "${settlement}" does not have.`,
            );
          }
        }
      }
    }
  }
  for (const c of Object.values(data.columns)) {
    const where = `Column "${c.id}"`;
    need(data.layouts, c.settlement, where);
    for (const id of c.ranks.flatMap((r) => r.looks)) need(data.looks, id, where);
    checkConditions([...(c.when ?? []), ...(c.halts ?? []), ...(c.disperses ?? [])], where);
    if (c.until >= c.from) problems.push(`${where} must begin farther out than it halts.`);
  }
  for (const a of Object.values(data.animals)) {
    need(data.scenes, a.sceneId, `Animal "${a.id}"`);
    for (const id of a.people) need(data.residents, id, `Animal "${a.id}"`);
  }
  for (const a of Object.values(data.abilities)) need(data.classes, a.classId, `Ability "${a.id}"`);
  for (const b of Object.values(data.bands)) {
    for (const { foeId } of b.foes) need(data.foes, foeId, `Band "${b.id}"`);
  }
  need(data.weapons, FISTS, 'Whoever has no weapon');
  for (const f of Object.values(data.foes)) {
    const where = `Foe "${f.id}"`;
    if (f.natural !== null) need(data.weapons, f.natural, where);
    if (f.outfit.mainHand) need(data.weapons, f.outfit.mainHand.piece, where);
    if (f.outfit.offHand) need({ ...data.weapons, ...data.armour }, f.outfit.offHand.piece, where);
  }
  for (const kind of SETTLEMENT_KINDS) {
    for (const terrain of TERRAINS) need(data.places, `${kind}-${terrain}`, 'The place list');
  }
  for (const scene of Object.values(data.scenes)) {
    const where = `Scene "${scene.id}"`;
    checkConditions(
      [
        ...(scene.event?.when ?? []),
        ...Object.values(scene.passages).flatMap((p) => p.choices.flatMap((c) => c.when ?? [])),
      ],
      where,
    );
  }
  return problems;
}

/** What is wrong with one remark beyond its shape, to follow its name in a sentence. */
function remarkProblems(r: Remark): string[] {
  const long = [r.text, r.answer ?? ''].some((t) => t.split(/\s+/).length > MOST_WORDS);
  const unknown = [r.text, r.answer ?? ''].flatMap(unknownPlaceholders);
  return [
    ...(long && r.moment !== 'greeted' ? [`is longer than ${MOST_WORDS} words.`] : []),
    ...unknown.map((name) => `uses the unknown placeholder {${name}}.`),
    ...((r.sight !== undefined) === (r.moment === 'sight')
      ? []
      : ['needs "sight" for sights only.']),
    ...((r.answer !== undefined) === (r.moment === 'chat')
      ? []
      : ['needs "answer" for chat only.']),
    ...(r.dog !== undefined && r.moment !== 'dog' ? ['has "dog" at another moment.'] : []),
    ...((r.from === undefined) === (r.until === undefined)
      ? []
      : ['needs both "from" and "until".']),
    ...(r.who && r.by.includes('folk') ? ['asks who townsfolk are, which nobody knows.'] : []),
  ];
}

/** The conditions inside a condition that combines others, or just itself. */
function simpleOnes(condition: Condition): Condition[] {
  if ('not' in condition) return [condition.not];
  if ('any' in condition) return condition.any;
  return [condition];
}

/** The lines told over the map as a campaign begins, in order. */
export const openingLines = Object.values(loadTable('opening', lineSchema, tables.opening.file));
/** What a new player is taught, in order. The stage tells when each has been done once. */
export const hintLines = Object.values(loadTable('hints', lineSchema, tables.hints.file));

/** The layouts as they were first built, before anything was changed by hand. */
export const drawnLayouts = loadTable('layouts', layoutSchema, tables.layouts.file);
/** What was changed by hand, by the ID of the layout it belongs to. */
export const handworks = loadTable('handwork', handworkSchema, tables.handwork.file);

/** The layouts with everything that was changed by hand. */
function finishedLayouts(): Readonly<Record<string, Layout>> {
  return Object.fromEntries(
    Object.values(drawnLayouts).map((layout) => {
      const own = handworks[layout.id];
      return [layout.id, own ? applyHandwork(layout, own).layout : layout];
    }),
  );
}

/** Loads and checks everything. */
function loadGameData(): GameContent {
  const data: GameContent = {
    abilities: loadTable('abilities', abilitySchema, tables.abilities.file),
    animals: loadTable('animals', animalSchema, tables.animals.file),
    armour: loadTable('armour', armourSchema, tables.armour.file),
    bands: loadTable('bands', bandKindSchema, tables.bands.file),
    backgrounds: loadTable('backgrounds', backgroundSchema, tables.backgrounds.file),
    classes: loadTable('classes', classSchema, tables.classes.file),
    columns: loadTable('columns', columnSchema, tables.columns.file),
    cultures: loadTable('cultures', cultureSchema, tables.cultures.file),
    layouts: finishedLayouts(),
    looks: loadTable('looks', lookSchema, tables.looks.file),
    foes: loadTable('foes', foeSchema, tables.foes.file),
    injuries: loadTable('injuries', injurySchema, tables.injuries.file),
    places: loadTable('places', placeTextSchema, tables.places.file),
    posts: loadTable('posts', postSchema, tables.posts.file),
    races: loadTable('races', raceSchema, tables.races.file),
    remarks: loadTable('remarks', remarkSchema, tables.remarks.file),
    residents: loadTable('residents', residentSchema, tables.residents.file),
    traits: loadTable('traits', traitSchema, tables.traits.file),
    weapons: loadTable('weapons', weaponSchema, tables.weapons.file),
    scenes,
  };
  const problems = brokenLinks(data);
  if (problems.length > 0) {
    throw new Error(`Game data has broken links:\n- ${problems.join('\n- ')}`);
  }
  // Throws if there is none.
  firstLayout(data.layouts);
  useLayouts(data.layouts);
  return data;
}

/** All game data, checked. */
export const gameData: GameContent = loadGameData();
