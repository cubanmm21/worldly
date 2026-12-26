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
 * Creatures can be in one, too: goblins about their camp, seen from its rim.
 * They are enemies of foes.json who have not noticed anybody. They are only to
 * be looked at, never met, and are gone as soon as there is a fight.
 *
 * Depends on: schema.ts (Zod), ids.ts, conditions.ts, layout.ts, places.ts, posts.ts
 * (ways of speaking); content.ts and state.ts (types).
 */
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { idSchema } from './ids';
import { atSchema } from './layout';
import { findExactly, findPlace, placeSchema, type Spot } from './places';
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

/** What a creature in a tableau can be doing. */
export const CREATURE_DOINGS = [
  'stand',
  'watch',
  'talk',
  'scold',
  'stir',
  'drum',
  'dangle',
  'sit',
  'eat',
  'sleep',
  'busy',
  'haul',
] as const;
/** What a creature in a tableau can be doing. */
export type CreatureDoing = (typeof CREATURE_DOINGS)[number];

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

const creatureSchema = z
  .strictObject({
    id: idSchema
      .optional()
      .describe('The same ID in the tableaux of two pictures is the same creature.'),
    foe: idSchema.describe('What it is, by its ID in foes.json. So far goblins only.'),
    place: placeSchema.describe(
      'Where it is, and by "faces" which way it looks. With "at" it is exactly there, even on a log or in a bed.',
    ),
    high: z
      .number()
      .min(-1)
      .max(6)
      .optional()
      .describe('How far above the ground it is, in metres: on a log, or on a floor in a tree.'),
    doing: z
      .enum(CREATURE_DOINGS)
      .describe(
        'What it does there. On its feet: "stand", "watch" as a guard, "talk", "scold" somebody before it, "stir" the pot before it, "drum", "busy" with something at its feet, "haul" a sack there and drop it. On its seat: "sit", "eat", "dangle" its legs over an edge. "sleep" on its back, with its head away from where it faces.',
      ),
    by: z
      .array(atSchema)
      .min(1)
      .max(4)
      .optional()
      .describe('Spots it passes on its way here from another place, as [east, north].'),
    pace: z
      .number()
      .min(0.4)
      .max(4)
      .optional()
      .describe('How fast it goes to a new place, in metres a second. 1.4 if left out.'),
    after: z
      .number()
      .min(0)
      .max(20)
      .optional()
      .describe('Seconds until it takes notice of a new tableau. At once if left out.'),
  })
  .describe('A creature that is only to be looked at.');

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
    people: z.array(castSchema).max(24).default([]).describe('Everybody in it.'),
    creatures: z
      .array(creatureSchema)
      .max(32)
      .default([])
      .describe('Creatures in it. Nobody can greet, fight, or click them.'),
    cloaks: z.array(cloakSchema).min(1).max(8).optional().describe('Cloaks spread over them.'),
  })
  .refine((t) => !(t.film && t.when), 'A tableau for a film needs no "when".')
  .refine((t) => t.people.length + t.creatures.length > 0, 'A tableau needs somebody in it.')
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

/** A creature in a tableau, and where it is to be now. */
export interface CreaturePlace extends Spot {
  readonly id: string;
  readonly creature: Tableau['creatures'][number];
  /** The spots it passes on its way there. */
  readonly by: readonly Pick<Spot, 'x' | 'z'>[];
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

/**
 * Every creature that is in a tableau now. What a film shows of one comes before
 * where it is otherwise. In a fight there are none: it brings its own.
 */
export function creaturePlaces(state: GameState, content: GameContent): CreaturePlace[] {
  if (state.fight !== null || state.battle !== null) return [];
  const known = new Set<string>();
  const now = [...tableauxNow(state, content)];
  return [...now.filter((t) => t.film), ...now.filter((t) => !t.film)].flatMap(
    ({ id: tableauId, creatures }) =>
      creatures.flatMap((creature, i): CreaturePlace[] => {
        const id = creature.id ?? `${tableauId}-${i + 1}`;
        const { place, by = [] } = creature;
        const spot = findExactly(state, content, place);
        if (!spot || known.has(id)) return [];
        known.add(id);
        const { settlement, site } = place;
        const way = by.flatMap((at) => findExactly(state, content, { settlement, site, at }) ?? []);
        return [{ ...spot, id, creature, by: way }];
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
  content: Pick<GameContent, 'tableaux' | 'looks' | 'residents' | 'foes'>,
): string[] {
  const problems: string[] = [];
  const persons = new Map<string, string>();
  const isOther = (person: string, who: string): boolean => {
    const other = (persons.get(person) ?? who) !== who;
    persons.set(person, who);
    return other;
  };
  for (const { id, people, creatures } of Object.values(content.tableaux)) {
    const where = `Tableau "${id}"`;
    for (const { id: person, resident, look, folk } of people) {
      if (resident !== undefined && !Object.hasOwn(content.residents, resident)) {
        problems.push(`${where} names the resident "${resident}", who does not exist.`);
      }
      if (look !== undefined && !Object.hasOwn(content.looks, look)) {
        problems.push(`${where} names the look "${look}", which does not exist.`);
      }
      if (person === undefined) continue;
      if (isOther(person, look ?? folk ?? '')) {
        problems.push(`${where} has "${person}" look like somebody else than another tableau.`);
      }
    }
    for (const { id: creature, foe } of creatures) {
      if (!Object.hasOwn(content.foes, foe) || content.foes[foe]?.kind !== 'creature') {
        problems.push(`${where} names the creature "${foe}", which is no goblin of foes.json.`);
      }
      if (creature !== undefined && isOther(creature, foe)) {
        problems.push(`${where} has "${creature}" be something else than another tableau.`);
      }
    }
  }
  return problems;
}
