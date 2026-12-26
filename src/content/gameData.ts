/**
 * Loads the game data files in src/content/data/ and checks them, once, at
 * startup: every file against its schema, then the links between them (such
 * as a class naming a culture). Loading this module throws if anything is
 * wrong. The same checks run in CI (gameData.test.ts).
 *
 * To add a kind of data: write its schema in core, add it to `tables`, and
 * run `npm run generate` to make its JSON Schema.
 *
 * Depends on: core schemas; the JSON files in data/.
 */
import { backgroundSchema, classSchema, traitSchema } from '../core/character';
import type { GameContent } from '../core/content';
import { cultureSchema } from '../core/culture';
import { z } from '../core/schema';
import backgrounds from './data/backgrounds.json';
import classes from './data/classes.json';
import cultures from './data/cultures.json';
import traits from './data/traits.json';

/** One kind of data: the schema of an entry, and the contents of its file. */
interface Table {
  readonly entry: z.ZodType<{ id: string }>;
  readonly file: unknown;
}

/** Every data file, by name. The file data/<name>.json holds a list called <name>. */
export const tables = {
  backgrounds: { entry: backgroundSchema, file: backgrounds },
  classes: { entry: classSchema, file: classes },
  cultures: { entry: cultureSchema, file: cultures },
  traits: { entry: traitSchema, file: traits },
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
  for (const c of Object.values(data.classes)) {
    if (c.cultureId !== undefined) need(data.cultures, c.cultureId, `Class "${c.id}"`);
  }
  for (const t of Object.values(data.traits)) {
    if (t.opposite === undefined) continue;
    need(data.traits, t.opposite, `Trait "${t.id}"`);
    if (data.traits[t.opposite]?.opposite !== t.id) {
      problems.push(`Trait "${t.id}" and its opposite "${t.opposite}" must name each other.`);
    }
  }
  return problems;
}

/** Loads and checks everything. */
function loadGameData(): GameContent {
  const data: GameContent = {
    backgrounds: loadTable('backgrounds', backgroundSchema, tables.backgrounds.file),
    classes: loadTable('classes', classSchema, tables.classes.file),
    cultures: loadTable('cultures', cultureSchema, tables.cultures.file),
    traits: loadTable('traits', traitSchema, tables.traits.file),
  };
  const problems = brokenLinks(data);
  if (problems.length > 0) {
    throw new Error(`Game data has broken links:\n- ${problems.join('\n- ')}`);
  }
  return data;
}

/** All game data, checked. */
export const gameData: GameContent = loadGameData();
