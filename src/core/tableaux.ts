/**
 * Tableaux: people whom the story puts somewhere, each doing one thing: the
 * squad around its fire, the officers at the table, survivors along a wall,
 * the dead where they fell. A tableau is data (src/content/data/tableaux.json)
 * and changes nothing in the game; it only says who is to be seen, and how.
 *
 * A resident in a tableau is there instead of where their own "stays" say, and
 * can be talked to as always. Everybody else in one has no name, and can at
 * most be greeted. The dead are never residents: they are given by their look,
 * so that nobody can talk to them.
 *
 * A tableau for a "film" is only there while a picture of a film shows it. The
 * same "id" in the tableaux of two pictures is the same person, who walks from
 * one place to the other.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, places.ts, posts.ts (ways
 * of speaking); content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import { findPlace, placeSchema, type Spot } from './places';
import { z } from './schema';
import type { GameState } from './state';

/** What somebody in a tableau can be doing. */
export const TABLEAU_DOINGS = [
  'stand',
  'talk',
  'work',
  'sit',
  'tend',
  'eat',
  'mend',
  'play',
  'rest',
  'kneel',
  'huddle',
  'carry',
  'sleep',
  'laid',
  'slumped',
  'shielding',
] as const;
/** What somebody in a tableau can be doing. */
export type TableauDoing = (typeof TABLEAU_DOINGS)[number];
/** Those who do these are dead. Nobody can greet them. */
export const DEAD_DOINGS: readonly TableauDoing[] = ['laid', 'slumped', 'shielding'];

/** Ways to speak that somebody without a name can have when greeted. */
const VOICES = ['folk', 'soldier', 'scout'] as const;

const castSchema = z
  .strictObject({
    id: idSchema
      .optional()
      .describe(
        'Who they are, if the same person is in several tableaux. Left out, it is the tableau and a number.',
      ),
    resident: idSchema.optional().describe('A resident, by their ID.'),
    look: idSchema.optional().describe('Or somebody without a name, by their look (looks.json).'),
    folk: idSchema
      .optional()
      .describe('Or one of the townsfolk, made up from this word: the same word, the same person.'),
    child: z.literal(true).optional().describe('For "folk": a child.'),
    place: placeSchema.describe('Where they are, and by "faces" which way they look.'),
    doing: z
      .enum(TABLEAU_DOINGS)
      .optional()
      .describe(
        'What they do there. "stand" in their own manner (if left out), "talk", "work" with their hands. On the ground: "sit", "tend" a fire, "eat", "mend" something, "play" at dice, "rest" against a wall behind them, "kneel", "huddle" as under a shared cloak, "sleep". "carry" a bucket. The dead: "laid" out on the back, "slumped" against a trunk, "shielding" on their knees behind a shield.',
      ),
    voice: z
      .enum(VOICES)
      .optional()
      .describe('Which remarks they answer a greeting with. Left out, nobody can greet them.'),
    pace: z
      .number()
      .min(0.4)
      .max(3)
      .optional()
      .describe('How fast they walk to a new place, in metres a second. 1.4 if left out.'),
    after: z
      .number()
      .min(0)
      .max(20)
      .optional()
      .describe('Seconds until they set out for a new place. At once if left out.'),
  })
  .superRefine((one, context) => {
    const who = [one.resident, one.look, one.folk].filter((w) => w !== undefined).length;
    const message =
      who !== 1
        ? 'Say who it is with one of "resident", "look", or "folk".'
        : one.child && one.folk === undefined
          ? '"child" only goes with "folk".'
          : one.resident !== undefined && one.doing && DEAD_DOINGS.includes(one.doing)
            ? 'The dead are given by their look, or one could talk to them.'
            : one.resident !== undefined && (one.voice ?? one.id) !== undefined
              ? 'A resident has a voice and an ID already.'
              : undefined;
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  })
  .describe('Somebody in the picture.');

const cloakSchema = z
  .strictObject({
    place: placeSchema.describe('The middle of it. It lies along the way that "faces" says.'),
    over: z
      .enum(['one', 'row', 'ground'])
      .describe(
        '"one" lying on their back, a "row" of people huddled side by side, or the bare "ground" for somebody to lie on.',
      ),
    long: z.number().min(0.8).max(12).describe('How long it is: along the one, or along the row.'),
    colour: z
      .string()
      .regex(/^#[0-9a-f]{6}$/)
      .describe('Its colour, such as "#5a1f24".'),
  })
  .describe('A cloak spread over somebody.');

/** Schema for one tableau. */
export const tableauSchema = z
  .strictObject({
    id: idSchema.max(48).describe('Unique tableau ID.'),
    note: z.string().min(1).max(200).describe('What it shows, for writers.'),
    when: z
      .array(conditionSchema)
      .min(1)
      .optional()
      .describe('Only while all of these hold. Always if left out.'),
    film: z
      .literal(true)
      .optional()
      .describe('Only while a film shows it, by the "shows" of its picture.'),
    people: z.array(castSchema).min(1).max(24).describe('Everybody in it.'),
    cloaks: z.array(cloakSchema).min(1).max(8).optional().describe('Cloaks spread over them.'),
  })
  .refine((t) => !(t.film && t.when), 'A tableau for a film needs no "when".')
  .describe('People whom the story puts somewhere, each doing one thing.');
/** People whom the story puts somewhere, each doing one thing. */
export type Tableau = z.infer<typeof tableauSchema>;
type Cast = Tableau['people'][number];

/** Somebody in a tableau, and where they are to be now. */
export interface CastPlace extends Spot {
  readonly id: string;
  readonly cast: Cast;
  readonly doing: TableauDoing;
  /** Whether a film shows them: they are then in the picture wherever the hero is. */
  readonly inFilm: boolean;
}

/** A cloak, and where it lies. */
export interface CloakPlace extends Spot {
  /** The tableau and a number. */
  readonly id: string;
  readonly cloak: NonNullable<Tableau['cloaks']>[number];
}

/** The tableaux that are to be seen now. */
function* tableauxNow(state: GameState, content: GameContent): Generator<Tableau> {
  const shown = state.film[0]?.shows;
  for (const tableau of Object.values(content.tableaux)) {
    if (tableau.film ? tableau.id === shown : allHold(tableau.when, state, content)) yield tableau;
  }
}

/** Everybody without a name who is in a tableau now. Residents are among the residents. */
export function castPlaces(state: GameState, content: GameContent): CastPlace[] {
  const known = new Set<string>();
  return [...tableauxNow(state, content)].flatMap(({ id: tableauId, film, people }) =>
    people.flatMap((cast, i): CastPlace[] => {
      const id = cast.id ?? `${tableauId}-${i + 1}`;
      const spot = findPlace(state, content, cast.place);
      if (cast.resident !== undefined || !spot || known.has(id)) return [];
      known.add(id);
      return [{ ...spot, id, cast, doing: cast.doing ?? 'stand', inFilm: film ?? false }];
    }),
  );
}

/** Every cloak that is spread over somebody now. */
export function cloakPlaces(state: GameState, content: GameContent): CloakPlace[] {
  return [...tableauxNow(state, content)].flatMap(({ id, cloaks = [] }) =>
    cloaks.flatMap((cloak, i): CloakPlace[] => {
      const spot = findPlace(state, content, cloak.place);
      return spot ? [{ ...spot, id: `${id}-cloak-${i + 1}`, cloak }] : [];
    }),
  );
}

/** What the story has a resident do now, and where, if they are in a tableau. */
export function roleOf(
  state: GameState,
  content: GameContent,
  residentId: string,
): { readonly place: Cast['place']; readonly doing: TableauDoing } | undefined {
  for (const { people } of tableauxNow(state, content)) {
    const cast = people.find((p) => p.resident === residentId);
    if (cast) return { place: cast.place, doing: cast.doing ?? 'stand' };
  }
  return undefined;
}

/** Everybody in the tableaux by the ID they have on the stage. */
export function castById(content: Pick<GameContent, 'tableaux'>, id: string): Cast | undefined {
  for (const { id: tableauId, people } of Object.values(content.tableaux)) {
    const cast = people.find((p, i) => (p.id ?? `${tableauId}-${i + 1}`) === id);
    if (cast) return cast;
  }
  return undefined;
}

/** What is wrong with the people of the tableaux, as readable sentences. */
export function tableauProblems(
  content: Pick<GameContent, 'tableaux' | 'looks' | 'residents'>,
): string[] {
  const problems: string[] = [];
  const persons = new Map<string, string>();
  for (const { id, people } of Object.values(content.tableaux)) {
    const where = `Tableau "${id}"`;
    for (const { id: person, resident, look, folk } of people) {
      if (resident !== undefined && !Object.hasOwn(content.residents, resident)) {
        problems.push(`${where} names the resident "${resident}", who does not exist.`);
      }
      if (look !== undefined && !Object.hasOwn(content.looks, look)) {
        problems.push(`${where} names the look "${look}", which does not exist.`);
      }
      if (person === undefined) continue;
      const who = look ?? folk ?? '';
      if ((persons.get(person) ?? who) !== who) {
        problems.push(`${where} has "${person}" look like somebody else than another tableau.`);
      }
      persons.set(person, who);
    }
  }
  return problems;
}
