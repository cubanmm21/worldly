/**
 * Loads the game data files in src/content/data/ and checks them, once, at
 * startup: every file against its schema, then the links between them (such
 * as a class naming a culture). Loading this module throws if anything is
 * wrong. The same checks run in CI (gameData.test.ts).
 *
 * To add a kind of data: write its schema in core, add it to `tables`, and
 * run `npm run generate` to make its JSON Schema.
 *
 * Depends on: core schemas; the JSON files in data/; scenes.ts, storyChecks.ts.
 */
import { backgroundSchema, classSchema, traitSchema } from '../core/character';
import { bandKindSchema } from '../core/bands';
import type { GameContent } from '../core/content';
import { columnSchema } from '../core/column';
import { cultureSchema, TERRAINS } from '../core/culture';
import { fireSchema } from '../core/blaze';
import { regionSchema, type Region } from '../core/region';
import { remarkSchema, type Remark } from '../core/remarks';
import { abilitySchema } from '../core/fight/abilities';
import { battleProblems, battleSchema, namedIn } from '../core/fight/battleData';
import { foeSchema } from '../core/fight/foes';
import { armourSchema, FISTS, weaponSchema } from '../core/fight/gear';
import { injurySchema } from '../core/fight/injuries';
import { propSchema } from '../core/fight/props';
import { companionSchema } from '../core/companions';
import { gearSchema } from '../core/gear';
import { guardSchema } from '../core/guards';
import { counterSchema, evidenceSchema, paperSchema } from '../core/keepsakes';
import { dressingSchema } from '../core/dressing';
import { chapterSchema, cueSchema } from '../core/story';
import { deviceSchema, puzzleSchema } from '../core/devices';
import { pointSchema } from '../core/points';
import { questSchema } from '../core/quests';
import { raceSchema } from '../core/race';
import { animalSchema } from '../core/animals';
import { edgeLineId } from '../core/edge';
import { firstLayout, useHandmade } from '../core/land';
import { applyHandwork, handworkSchema } from '../core/handwork';
import { layoutSchema, type Layout } from '../core/layout';
import { lookSchema } from '../core/looks';
import { postSchema, spotIdsOf } from '../core/posts';
import { escortSchema } from '../core/escorts';
import { tableauProblems, tableauSchema } from '../core/tableaux';
import { dressed, residentSchema } from '../core/residents';
import { siteLineId, siteSchema, type Site } from '../core/sites';
import { z } from '../core/schema';
import { idSchema } from '../core/ids';
import { unknownPlaceholders } from '../core/text';
import { SETTLEMENT_KINDS, placeTextSchema } from '../core/world';
import abilities from './data/abilities.json';
import armour from './data/armour.json';
import battles from './data/battles.json';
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
import props from './data/props.json';
import chapters from './data/chapters.json';
import counters from './data/counters.json';
import cues from './data/cues.json';
import dressings from './data/dressings.json';
import evidence from './data/evidence.json';
import fires from './data/fires.json';
import guards from './data/guards.json';
import papers from './data/papers.json';
import companions from './data/companions.json';
import gear from './data/gear.json';
import devices from './data/devices.json';
import points from './data/points.json';
import puzzles from './data/puzzles.json';
import quests from './data/quests.json';
import posts from './data/posts.json';
import races from './data/races.json';
import region from './data/region.json';
import remarks from './data/remarks.json';
import animals from './data/animals.json';
import escorts from './data/escorts.json';
import tableaux from './data/tableaux.json';
import residents from './data/residents.json';
import sites from './data/sites.json';
import traits from './data/traits.json';
import weapons from './data/weapons.json';
import { scenes } from './scenes';
import { storyProblems } from './storyChecks';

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
  /** Whether a game without any is still a game. */
  readonly mayBeEmpty?: true;
}

/** Every data file, by name. The file data/<name>.json holds a list called <name>. */
export const tables = {
  abilities: { entry: abilitySchema, file: abilities },
  animals: { entry: animalSchema, file: animals },
  armour: { entry: armourSchema, file: armour },
  battles: { entry: battleSchema, file: battles },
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
  props: { entry: propSchema, file: props },
  chapters: { entry: chapterSchema, file: chapters, mayBeEmpty: true },
  counters: { entry: counterSchema, file: counters, mayBeEmpty: true },
  cues: { entry: cueSchema, file: cues, mayBeEmpty: true },
  dressings: { entry: dressingSchema, file: dressings, mayBeEmpty: true },
  evidence: { entry: evidenceSchema, file: evidence, mayBeEmpty: true },
  fires: { entry: fireSchema, file: fires, mayBeEmpty: true },
  guards: { entry: guardSchema, file: guards, mayBeEmpty: true },
  papers: { entry: paperSchema, file: papers, mayBeEmpty: true },
  companions: { entry: companionSchema, file: companions, mayBeEmpty: true },
  gear: { entry: gearSchema, file: gear, mayBeEmpty: true },
  devices: { entry: deviceSchema, file: devices, mayBeEmpty: true },
  points: { entry: pointSchema, file: points, mayBeEmpty: true },
  puzzles: { entry: puzzleSchema, file: puzzles, mayBeEmpty: true },
  quests: { entry: questSchema, file: quests, mayBeEmpty: true },
  posts: { entry: postSchema, file: posts },
  escorts: { entry: escortSchema, file: escorts, mayBeEmpty: true },
  tableaux: { entry: tableauSchema, file: tableaux, mayBeEmpty: true },
  races: { entry: raceSchema, file: races },
  region: { entry: regionSchema, file: region },
  remarks: { entry: remarkSchema, file: remarks },
  residents: { entry: residentSchema, file: residents },
  sites: { entry: siteSchema, file: sites },
  traits: { entry: traitSchema, file: traits },
  weapons: { entry: weaponSchema, file: weapons },
} satisfies Record<string, Table>;

/** The schema of a whole data file: its entries under the file's own name. */
export function fileSchema(name: string, entry: z.ZodType, mayBeEmpty = false): z.ZodType {
  return z.strictObject({
    $schema: z.string().optional().describe("Path to this file's JSON Schema, for editors."),
    [name]: z
      .array(entry)
      .min(mayBeEmpty ? 0 : 1)
      .describe('Every entry. Each ID may appear once.'),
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
  mayBeEmpty = false,
): Readonly<Record<string, T>> {
  const parsed = fileSchema(name, entry, mayBeEmpty).safeParse(file);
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
  const drawn = Object.values(data.region).flatMap((r) => r.ways.map((w) => w.id));
  /** Records a problem unless a way with this ID was drawn by hand. */
  const needWay = (id: string, where: string): void => {
    if (!drawn.includes(id)) problems.push(`${where} is on the way "${id}", which does not exist.`);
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
  for (const r of Object.values(data.remarks)) {
    const where = `Remark "${r.id}"`;
    if (r.who?.trait !== undefined) need(data.traits, r.who.trait, where);
    if (r.who?.class !== undefined) need(data.classes, r.who.class, where);
    if (r.who?.background !== undefined) need(data.backgrounds, r.who.background, where);
    if (r.who?.race !== undefined) need(data.races, r.who.race, where);
    if (r.dog?.id !== undefined) need(data.animals, r.dog.id, where);
    problems.push(...remarkProblems(r).map((problem) => `${where} ${problem}`));
  }
  for (const s of Object.values(data.sites)) {
    if (s.culture !== undefined) need(data.cultures, s.culture, `Site "${s.id}"`);
    if (Object.hasOwn(data.layouts, s.id)) problems.push(`Site "${s.id}" has the ID of a layout.`);
    for (const [name, ids] of [
      ['building', s.buildings.map((b) => b.id)],
      ['spot', s.spots.map((spot) => spot.id)],
    ] as const) {
      const twice = ids.find((id, i) => ids.indexOf(id) !== i);
      if (twice !== undefined) problems.push(`Site "${s.id}" has two ${name}s "${twice}".`);
    }
  }
  const homes = Object.values(data.layouts).map((l) => l.home);
  for (const l of Object.values(data.layouts)) {
    if (homes.filter((h) => h === l.home).length > 1) {
      problems.push(`Layout "${l.id}" shares the settlement "${l.home}" with another.`);
    }
    if (l.home === 'start' && !l.streets.some((s) => s.id === 'south')) {
      problems.push(`Layout "${l.id}" needs a street to the south.`);
    }
    if (l.home !== 'start' && l.hidden) {
      problems.push(`Layout "${l.id}" has a hidden camp, which only the first village can have.`);
    }
  }
  for (const f of Object.values(data.fires)) {
    const where = `Fire "${f.id}"`;
    need(data.layouts, f.id, where);
    const buildings = Object.fromEntries(
      (data.layouts[f.id]?.buildings ?? []).map((b) => [b.id, b]),
    );
    for (const id of [...f.spared, ...f.razed, ...f.also.map((a) => a.building)])
      need(buildings, id, where);
    for (const { cue } of f.stages) if (cue !== undefined) need(data.cues, cue, where);
  }
  for (const p of Object.values(data.posts)) {
    const where = `Post "${p.id}"`;
    for (const id of p.looks) need(data.looks, id, where);
    for (const { day, evening, night } of p.stays) {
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
    if (c.settlement !== undefined) need(data.layouts, c.settlement, where);
    if (c.way) needWay(c.way.along, where);
    for (const id of c.ranks.flatMap((r) => r.looks)) need(data.looks, id, where);
    if (c.until >= c.from) problems.push(`${where} must begin farther out than it halts.`);
  }
  for (const e of Object.values(data.escorts)) {
    const where = `Escort "${e.id}"`;
    needWay(e.way.along, where);
    for (const { resident } of e.people) need(data.residents, resident, where);
  }
  problems.push(...tableauProblems(data));
  for (const a of Object.values(data.animals)) {
    need(data.scenes, a.sceneId, `Animal "${a.id}"`);
    for (const id of a.people) need(data.residents, id, `Animal "${a.id}"`);
  }
  for (const a of Object.values(data.abilities)) need(data.classes, a.classId, `Ability "${a.id}"`);
  for (const b of Object.values(data.bands)) {
    for (const { foeId } of b.foes) need(data.foes, foeId, `Band "${b.id}"`);
  }
  for (const r of Object.values(data.region)) {
    for (const h of r.haunts) for (const id of h.bands) need(data.bands, id, `Haunt "${h.id}"`);
  }
  need(data.weapons, FISTS, 'Whoever has no weapon');
  for (const f of Object.values(data.foes)) {
    const where = `Foe "${f.id}"`;
    for (const id of f.abilities ?? []) need(data.abilities, id, where);
    if (f.natural !== null) need(data.weapons, f.natural, where);
    if (f.outfit.mainHand) need(data.weapons, f.outfit.mainHand.piece, where);
    if (f.outfit.offHand) need({ ...data.weapons, ...data.armour }, f.outfit.offHand.piece, where);
  }
  for (const b of Object.values(data.battles)) {
    const where = `Battle "${b.id}"`;
    const named = namedIn(b);
    for (const id of named.foes) need(data.foes, id, where);
    for (const id of named.residents) need(data.residents, id, where);
    for (const id of named.scenes) need(data.scenes, id, where);
    for (const p of b.props) need(data.props, p.kind, where);
    problems.push(...battleProblems(b).map((problem) => `${where} ${problem}`));
  }
  for (const kind of SETTLEMENT_KINDS) {
    for (const terrain of TERRAINS) need(data.places, `${kind}-${terrain}`, 'The place list');
  }
  return [...problems, ...storyProblems(data)];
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
    ...(r.to !== undefined && (r.moment !== 'chat' || r.by.includes(r.to))
      ? ['needs "to" for a chat with somebody else only.']
      : []),
    ...(r.who && r.by.includes('folk') && r.who.resident === undefined
      ? ['asks who townsfolk are, which nobody knows.']
      : []),
    ...(r.who?.resident !== undefined && (r.moment !== 'greeted' || r.by.join() !== 'folk')
      ? ['names a resident, who only answers greetings: it needs "by": ["folk"].']
      : []),
  ];
}

/** The lines told over the map as a campaign begins, in order. */
export const openingLines = Object.values(loadTable('opening', lineSchema, tables.opening.file));
/** What a new player is taught, in order. The stage tells when each has been done once. */
export const hintLines = Object.values(loadTable('hints', lineSchema, tables.hints.file));

/** The layouts as they were first built, before anything was changed by hand. */
export const drawnLayouts = loadTable('layouts', layoutSchema, tables.layouts.file);
/** The sites as they were first built, before anything was changed by hand. */
export const drawnSites = loadTable('sites', siteSchema, tables.sites.file);
/** What was changed by hand, by the ID of the layout or site it belongs to. */
export const handworks = loadTable('handwork', handworkSchema, tables.handwork.file);

/** Layouts or sites with everything that was changed by hand. */
function finished<T extends Layout | Site>(
  drawn: Readonly<Record<string, T>>,
): Readonly<Record<string, T>> {
  return Object.fromEntries(
    Object.values(drawn).map((one) => {
      const own = handworks[one.id];
      return [one.id, own ? applyHandwork(one, own).layout : one];
    }),
  );
}

/** What the hero says about sites, and at the edges of the region, as remarks like any other. */
function placeLines(all: readonly Site[], regions: readonly Region[]): Record<string, Remark> {
  const line = (
    id: string,
    text: string,
    moment: Remark['moment'],
    by = 'hero',
  ): [string, Remark] => [id, { id, text, moment, by: [by] }];
  return Object.fromEntries([
    ...all.flatMap((s) => s.says.map((text, i) => line(siteLineId(s.id, i), text, 'site'))),
    ...regions
      .flatMap((region) => [{ ...region, by: 'hero' }, ...region.closed])
      .flatMap((e) => e.lines.map((text, i) => line(edgeLineId(e.id, i), text, 'edge', e.by))),
  ]);
}

/** Loads and checks everything. */
function loadGameData(): GameContent {
  const allSites = finished(drawnSites);
  const regions = loadTable('region', regionSchema, tables.region.file);
  const allLooks = loadTable('looks', lookSchema, tables.looks.file);
  const data: GameContent = {
    abilities: loadTable('abilities', abilitySchema, tables.abilities.file),
    animals: loadTable('animals', animalSchema, tables.animals.file),
    armour: loadTable('armour', armourSchema, tables.armour.file),
    battles: loadTable('battles', battleSchema, tables.battles.file),
    bands: loadTable('bands', bandKindSchema, tables.bands.file),
    backgrounds: loadTable('backgrounds', backgroundSchema, tables.backgrounds.file),
    classes: loadTable('classes', classSchema, tables.classes.file),
    columns: loadTable('columns', columnSchema, tables.columns.file),
    cultures: loadTable('cultures', cultureSchema, tables.cultures.file),
    layouts: finished(drawnLayouts),
    sites: allSites,
    region: regions,
    foes: loadTable('foes', foeSchema, tables.foes.file),
    injuries: loadTable('injuries', injurySchema, tables.injuries.file),
    places: loadTable('places', placeTextSchema, tables.places.file),
    props: loadTable('props', propSchema, tables.props.file),
    chapters: loadTable('chapters', chapterSchema, tables.chapters.file, true),
    counters: loadTable('counters', counterSchema, tables.counters.file, true),
    cues: loadTable('cues', cueSchema, tables.cues.file, true),
    dressings: loadTable('dressings', dressingSchema, tables.dressings.file, true),
    evidence: loadTable('evidence', evidenceSchema, tables.evidence.file, true),
    fires: loadTable('fires', fireSchema, tables.fires.file, true),
    guards: loadTable('guards', guardSchema, tables.guards.file, true),
    papers: loadTable('papers', paperSchema, tables.papers.file, true),
    companions: loadTable('companions', companionSchema, tables.companions.file, true),
    gear: loadTable('gear', gearSchema, tables.gear.file, true),
    devices: loadTable('devices', deviceSchema, tables.devices.file, true),
    points: loadTable('points', pointSchema, tables.points.file, true),
    puzzles: loadTable('puzzles', puzzleSchema, tables.puzzles.file, true),
    quests: loadTable('quests', questSchema, tables.quests.file, true),
    looks: allLooks,
    posts: loadTable('posts', postSchema, tables.posts.file),
    escorts: loadTable('escorts', escortSchema, tables.escorts.file, true),
    tableaux: loadTable('tableaux', tableauSchema, tables.tableaux.file, true),
    races: loadTable('races', raceSchema, tables.races.file),
    remarks: {
      ...loadTable('remarks', remarkSchema, tables.remarks.file),
      ...placeLines(Object.values(allSites), Object.values(regions)),
    },
    residents: Object.fromEntries(
      Object.values(loadTable('residents', residentSchema, tables.residents.file)).map((r) => [
        r.id,
        dressed(r, allLooks),
      ]),
    ),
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
  useHandmade(data);
  return data;
}

/** All game data, checked. */
export const gameData: GameContent = loadGameData();
