/**
 * Remarks: short words above someone's head. The hero murmurs a thought,
 * townsfolk mutter, answer each other, and greet whoever greets them. They are
 * data (src/content/data/remarks.json) and change nothing in the game. The
 * design is in docs/design/narrative.md.
 *
 * Townsfolk and what animals are up to exist only on the stage, so the stage
 * says who is near (`Around`). Which remark is said, by whom, and when is
 * decided here, from the seed.
 *
 * Remarks draw from dice of their own, so that turning them down or off never
 * changes what else happens in a world.
 *
 * To add a moment: add it to `REMARK_MOMENTS` and to `happenings`. To add a
 * sight: add it to `SIGHTS` and to `sightsInTown` or `sightsInTheWild`.
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts, conditions.ts, dice.ts,
 * rng.ts, land.ts, party.ts, posts.ts, sites.ts, text.ts, time.ts, world.ts; content.ts, state.ts
 * and turn.ts (types).
 */
import { maxHealth, PLAYER_ID, type Character } from './character';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { Dice } from './dice';
import { idSchema } from './ids';
import { clearFog } from './fog';
import { landOf, type Land } from './land';
import { partyMembers, playerOf } from './party';
import { POST_VOICES, voiceOf } from './posts';
import { seedRng } from './rng';
import { z } from './schema';
import { isNoticeable, siteLineId, type PlacedSite } from './sites';
import type { GameState } from './state';
import { fillText } from './text';
import { clockAt, DAWN, DAY, NIGHTFALL } from './time';
import type { Turn } from './turn';
import { countryOf, settlementById, type Settlement } from './world';

/** How often people speak unasked. "Off" is not here: then nobody asks core at all. */
export const PACES = ['fewer', 'normal'] as const;
/** How often people speak unasked. */
export type Pace = (typeof PACES)[number];

/**
 * The least time between two remarks, in minutes of the game's clock spent
 * playing; 90 of them are a real minute. `event` is for something that
 * happened, `quiet` for when nothing did. `company` holds instead of `event`
 * while people of the story who have something to say are near: on the march
 * there are eight who talk, and a stretch of the way takes about two minutes.
 */
const PAUSE: Readonly<Record<Pace, { event: number; quiet: number; company: number }>> = {
  normal: { event: 135, quiet: 240, company: 30 },
  fewer: { event: 420, quiet: 720, company: 120 },
};
/** A pause lasts up to this many percent longer, so nobody speaks like a clock. */
const PAUSE_VARIES = 60;
/** Hours before the same words are said again. Twelve days are over three hours of play. */
const REST = 12 * DAY;
/** Hours before someone greets with the same words again, if there are others. */
const GREETING_REST = DAY;
/** Hours before the same thing is worth a remark again. */
const NOTICED_REST = { place: REST, land: 2 * DAY, animal: DAY, hurt: DAY, hour: DAY / 2 } as const;
/** Minutes for which reaching a place is still news. */
const NEWS = 90;
/** Hours away after which a place is "seen again". */
const AWAY = 12;
/** The part of full health at which someone counts as hurt. */
const HURT = 0.5;
/** How near townsfolk and animals must be to the hero, in metres. */
const EARSHOT = 12;
/** How near two townsfolk must be to each other to talk. */
const TOGETHER = 3.5;
/**
 * How near two people of the story must be for one to answer the other: on the
 * march they walk apart. Both must be in earshot of the hero, too.
 */
const NAMED_TOGETHER = 14;
/** How near things in a settlement are when they catch the eye, and how far off one begins. */
const NOTICE_THING = 20;
const NOTICE_TOWN = 70;
/** How much land around a settlement is seen along with it, in metres. */
const SEEN_AROUND = 25;
/** Spots looked at ahead of someone in the wild, in metres. */
const AHEAD = [10, 20, 30, 45, 60] as const;
/** The least of a thing's direction that must lie ahead: 0.35 is about 70 degrees to either side. */
const IN_VIEW = 0.35;
/** The sea is this far past the coast; a river is this deep, and this far inland. In metres. */
const AT_SEA = -5;
const RIVER = { depth: 0.3, inland: 80 } as const;
/** How many times likelier a line is for each thing about the speaker that it asks for. */
const OWN_VOICE = 2;

/** Who can say a remark, besides a resident by their ID. */
export const REMARK_SPEAKERS = ['hero', 'companion', 'folk', ...POST_VOICES] as const;
/** When a remark can be said. */
export const REMARK_MOMENTS = [
  'greeted',
  'new-land',
  'new-place',
  'old-place',
  'hurt',
  'dog',
  'sight',
  'site',
  'edge',
  'nightfall',
  'morning',
  'chat',
  'quiet',
] as const;
type Moment = (typeof REMARK_MOMENTS)[number];

/** Things that can come into view. */
export const SIGHTS = [
  'village',
  'town',
  'city',
  'inn',
  'shrine',
  'smith',
  'healer',
  'store',
  'alchemist',
  'hall',
  'well',
  'board',
  'stall',
  'field',
  'bridge',
  'river',
  'sea',
  'forest',
  'mountains',
  'marsh',
] as const;
type Sight = (typeof SIGHTS)[number];
/** Kinds of land that are a sight of their own when they begin. */
const LAND_SIGHTS = ['forest', 'mountains', 'marsh'] as const;

/** What an animal can be seen doing. */
export const DOINGS = ['stand', 'walk', 'run', 'sit', 'lie', 'sniff', 'bow', 'petted'] as const;
/** What an animal can be seen doing. */
export type Doing = (typeof DOINGS)[number];

const hourOfDay = z.int().min(0).max(23);
const words = z.string().min(1).max(90);

/** Schema for one remark. */
export const remarkSchema = z
  .strictObject({
    id: idSchema.describe('Unique remark ID.'),
    text: words.describe(
      'The words, about ten at most unless it is a greeting. May use {placeholders}.',
    ),
    answer: words
      .optional()
      .describe('For "chat": what the other person says back, about ten words at most.'),
    by: z
      .array(z.union([z.enum(REMARK_SPEAKERS), idSchema]))
      .min(1)
      .describe(
        'Who can say it: "hero" to themselves, a "companion" who is with them, "folk", the people of a settlement, a "soldier", a "scout", or a resident by their ID, such as "calt".',
      ),
    to: idSchema
      .optional()
      .describe('For "chat" of a resident: who answers, by the ID of that resident.'),
    moment: z
      .enum(REMARK_MOMENTS)
      .describe(
        'When it fits. "greeted": the player greets them. "new-land", "new-place", "old-place": just arrived in a country or settlement never seen, or one seen long ago. "hurt": the hero has lost half their health. "dog": a dog is near. "sight": something comes into view. "site", "edge": made from the lines in sites.json and region.json; do not write them here. "nightfall", "morning": the hour has just come. "chat": two people stand together. "quiet": nothing has happened for a while.',
      ),
    sight: z.enum(SIGHTS).optional().describe('For "sight": what has come into view.'),
    dog: z
      .strictObject({
        id: idSchema.optional().describe('Only about this animal. Left out for any.'),
        doing: z
          .array(z.enum(DOINGS))
          .min(1)
          .optional()
          .describe('Only while it does one of these.'),
      })
      .optional()
      .describe('For "dog": which one, doing what.'),
    where: z
      .enum(['town', 'wild'])
      .optional()
      .describe('Only in a settlement, or only outside one. Left out for anywhere.'),
    from: hourOfDay.optional().describe('The first hour of the day it suits. Needs "until".'),
    until: hourOfDay
      .optional()
      .describe('The hour from which it no longer suits. May be past midnight. Needs "from".'),
    when: z
      .array(conditionSchema)
      .min(1)
      .optional()
      .describe('Every condition must hold. They are about the world and the player.'),
    who: z
      .strictObject({
        companion: idSchema.optional().describe('Only this companion.'),
        resident: idSchema
          .optional()
          .describe(
            'Only this resident, in answer to a greeting. Whoever has lines of their own that fit says no others.',
          ),
        background: idSchema.optional().describe('They have this background.'),
        class: idSchema.optional().describe('They have this class.'),
        race: idSchema.optional().describe('They are of this race.'),
        trait: idSchema.optional().describe('They have this trait.'),
      })
      .optional()
      .describe('Only someone like this says it. For the hero, companions, and residents.'),
  })
  .describe('A short line in a bubble above a head.');
/** A short line in a bubble above a head. */
export type Remark = z.infer<typeof remarkSchema>;

const spotSchema = z.strictObject({ x: z.number(), z: z.number() });
/** A spot in the world, in metres. */
type Spot = z.infer<typeof spotSchema>;

/** Schema for what the game remembers about remarks. */
export const remarksStateSchema = z
  .strictObject({
    said: z
      .record(idSchema, z.int().min(0))
      .describe('The hour each remark was last said. Old ones are forgotten.'),
    noticed: z
      .record(idSchema, z.int().min(0))
      .describe('The hour each thing was last remarked on, such as "place-4-well".'),
    waited: z.number().min(0).describe('Minutes of the clock played since the last remark.'),
    count: z.int().min(0).describe('How many remarks there have been. Seeds the next one.'),
    arrival: z
      .strictObject({
        moment: z.enum(['new-land', 'new-place', 'old-place']),
        at: z.number().min(0).describe('When, in minutes since the game began.'),
      })
      .nullable()
      .describe('The last arrival worth a word.'),
    latest: z
      .strictObject({
        id: idSchema.describe('The remark.'),
        by: idSchema.describe('Who says it: "player", or a person near them.'),
        to: idSchema.optional().describe('Who answers, if it has an answer.'),
        about: spotSchema.optional().describe('What it points at.'),
      })
      .nullable()
      .describe('The remark said last.'),
  })
  .describe('What the game remembers about remarks.');
/** What the game remembers about remarks. */
export type RemarksState = z.infer<typeof remarksStateSchema>;
/** One remark being said: by whom, to whom, and about what. */
export type Saying = NonNullable<RemarksState['latest']>;

/** Nothing said yet. Also what a save from before there were remarks begins with. */
export function noRemarks(): RemarksState {
  return { said: {}, noticed: {}, waited: 0, count: 0, arrival: null, latest: null };
}

/** What the stage sees around the hero. */
export interface Around {
  /** The way the hero faces, as a unit vector. */
  readonly facing: Spot;
  /** People who are out: townsfolk, soldiers, and residents under their own IDs. */
  readonly people: readonly (Spot & { readonly id: string })[];
  /** Animals that are out. */
  readonly animals: readonly (Spot & { readonly id: string; readonly doing: Doing })[];
}

/** Someone who could speak now. `character` is unknown for townsfolk. */
interface Speaker {
  readonly id: string;
  /** One of `REMARK_SPEAKERS`, or the ID of a resident. */
  readonly kind: string;
  readonly character?: Character;
}

/** Something that could be remarked on now. */
interface Happening {
  readonly moment: Moment;
  readonly speakers: readonly Speaker[];
  /** Its name in `noticed`, and the hours before it counts again. */
  readonly key?: string;
  readonly rest?: number;
  readonly about?: Spot;
  readonly to?: string;
  /** A settlement that is seen for the first time, which is never passed over. */
  readonly first?: boolean;
  /** People of the story are company: they do not wait for as long a quiet as others. */
  readonly company?: boolean;
  /** Which lines of the moment fit, if not all. */
  readonly fits?: (remark: Remark) => boolean;
}

/** Whether enough of the clock has been played since the last remark for anyone to make another. */
export function isRemarkDue(state: GameState, pace: Pace): boolean {
  return !state.scene && !state.journey && state.remarks.waited >= PAUSE[pace].company;
}

/**
 * The remark someone would make now, or undefined for none, which is usual.
 * The same state and surroundings always give the same one.
 */
export function nextRemark(
  state: GameState,
  content: GameContent,
  around: Around,
  pace: Pace,
): Saying | undefined {
  return choose(state, content, around, pace)?.saying;
}

/** Has someone say what they would say now, if anything. */
export function remark(turn: Turn, around: Around, pace: Pace): void {
  const chosen = choose(turn.state, turn.content, around, pace);
  if (!chosen) return;
  if (chosen.key !== undefined) turn.state.remarks.noticed[chosen.key] = turn.state.hour;
  say(turn.state, chosen.saying);
  // Whoever points a settlement out sees all of it, and can find it on the map.
  const seen = pointedOut(turn.state, turn.content)?.settlement;
  const town = seen && landOf(turn.state).towns.find((t) => t.settlement.id === seen.id);
  if (town) clearFog(turn.state.explored, town.x, town.z, town.radius + SEEN_AROUND);
}

/** Has the hero, or somebody else, say one of some lines at once, rather one not said lately. */
export function murmur(
  { state, content }: Turn,
  ids: readonly string[],
  by: string = PLAYER_ID,
): void {
  const known = ids.filter((id) => Object.hasOwn(content.remarks, id));
  const fresh = known.filter((id) => isRested(state.remarks.said, id, state, 1));
  const other = known.filter((id) => id !== state.remarks.latest?.id);
  const lines = [fresh, other, known].find((list) => list.length > 0);
  if (lines) say(state, { id: diceFor(state).pick(lines), by });
}

/**
 * Has one of the townsfolk or soldiers answer the player's greeting. They always do,
 * with their own words if they have any.
 */
export function greet(turn: Turn, personId: string): void {
  const { state, content } = turn;
  const all = Object.values(content.remarks).filter(
    (r) =>
      r.moment === 'greeted' &&
      r.by.includes(voiceOf(content, personId) ?? 'folk') &&
      suits(r, state, content),
  );
  const own = all.filter((r) => r.who?.resident === personId);
  const fitting = own.length > 0 ? own : all.filter((r) => r.who === undefined);
  const fresh = fitting.filter((r) => isRested(state.remarks.said, r.id, state, GREETING_REST));
  const lines = fresh.length > 0 ? fresh : fitting;
  if (lines.length > 0) say(state, { id: diceFor(state).pick(lines).id, by: personId });
}

/** Remembers that the party has just come into a settlement. Call it before the visit is noted. */
export function noteArrival(state: GameState, town: Settlement): void {
  const { visited, lastSeen, world } = state;
  const land = countryOf(world, town).id;
  const seen = lastSeen[town.id];
  const moment = !visited.includes(town.id)
    ? // The first place of all is home, not abroad.
      visited.length > 0 &&
      visited.every((id) => countryOf(world, settlementById(world, id)).id !== land)
      ? 'new-land'
      : 'new-place'
    : seen !== undefined && state.hour - seen >= AWAY
      ? 'old-place'
      : undefined;
  if (moment) state.remarks.arrival = { moment, at: minutesOf(state) };
}

/** The words of a remark, ready to show, or undefined if this version does not have it. */
export function wordsOf(
  saying: Saying,
  state: GameState,
  content: GameContent,
): { text: string; answer?: string } | undefined {
  const line = Object.hasOwn(content.remarks, saying.id) ? content.remarks[saying.id] : undefined;
  if (!line) return undefined;
  const text = fillText(line.text, state, content);
  return line.answer === undefined
    ? { text }
    : { text, answer: fillText(line.answer, state, content) };
}

/** What townsfolk say to someone of a race, or with a trait. Shown while making a hero. */
export function greetingTo(
  content: GameContent,
  what: 'race' | 'trait',
  id: string | undefined,
): string | undefined {
  return Object.values(content.remarks).find(
    (r) =>
      r.moment === 'greeted' &&
      r.when?.some((c) =>
        what === 'race' ? 'race' in c && c.race === id : 'trait' in c && c.trait === id,
      ),
  )?.text;
}

/** Writes down that something is said, and forgets what was said and noticed long ago. */
function say(state: GameState, saying: Saying): void {
  const { remarks, hour } = state;
  remarks.said[saying.id] = hour;
  for (const memory of [remarks.said, remarks.noticed]) {
    for (const [id, when] of Object.entries(memory)) if (hour - when >= REST) delete memory[id];
  }
  remarks.latest = saying;
  remarks.waited = 0;
  remarks.count += 1;
}

/** Decides on the next remark, and what it makes the game remember as noticed. */
function choose(
  state: GameState,
  content: GameContent,
  around: Around,
  pace: Pace,
): { saying: Saying; key?: string } | undefined {
  if (state.scene || state.journey) return undefined;
  const isNews = isNewPlaceAhead(state, around.facing);
  if (!isNews && !isRemarkDue(state, pace)) return undefined;
  const dice = diceFor(state);
  const { noticed } = state.remarks;
  // How long it has been, as if every pause were the usual one.
  const waited = (state.remarks.waited * 100) / (100 + dice.int(0, PAUSE_VARIES));
  const all = happenings(state, content, around);
  const inCompany = all.some(
    ({ company, moment, speakers, fits }) =>
      company &&
      Object.values(content.remarks).some(
        (r) =>
          r.moment === moment &&
          speakers.some(({ kind }) => r.by.includes(kind)) &&
          (fits?.(r) ?? true) &&
          isRested(state.remarks.said, r.id, state, REST) &&
          suits(r, state, content),
      ),
  );
  if (!isNews && waited < PAUSE[pace][inCompany ? 'company' : 'event']) return undefined;
  const now = all.filter(
    ({ moment, key, rest, first, company }) =>
      (!isNews || first) &&
      (!isIdle(moment) || company || waited >= PAUSE[pace].quiet) &&
      (key === undefined || isRested(noticed, key, state, rest ?? REST)),
  );
  // What happened comes before what did not, and arriving somewhere before everything.
  const ranks = [
    now.filter((h) => h.key === undefined && !isIdle(h.moment)),
    now.filter((h) => h.key !== undefined),
    now.filter((h) => h.company),
    now.filter((h) => isIdle(h.moment)),
  ];
  for (const rank of ranks) {
    for (const happening of dice.shuffle(rank)) {
      for (const speaker of dice.shuffle(happening.speakers)) {
        const fitting = Object.values(content.remarks).filter(
          (r) =>
            r.moment === happening.moment &&
            r.by.includes(speaker.kind) &&
            (happening.fits?.(r) ?? true) &&
            isLike(r.who, speaker.character) &&
            suits(r, state, content),
        );
        const fresh = fitting.filter((r) => isRested(state.remarks.said, r.id, state, REST));
        // A new place gets its word, even if every line has been said lately.
        const lines = fresh.length === 0 && happening.first ? fitting : fresh;
        if (lines.length === 0) continue;
        const { id } = dice.weighted(lines, (r) => 1 + OWN_VOICE * Object.keys(r.who ?? {}).length);
        const { about, to, key } = happening;
        return {
          saying: { id, by: speaker.id, ...(to && { to }), ...(about && { about }) },
          ...(key !== undefined && { key }),
        };
      }
    }
  }
  return undefined;
}

/** Everything that could be remarked on now. */
function happenings(state: GameState, content: GameContent, around: Around): Happening[] {
  const player = playerOf(state);
  const hero: Speaker = { id: PLAYER_ID, kind: 'hero', character: player };
  const near = around.people
    .map((person) => ({ ...person, away: apart(person, state.position) }))
    .filter((person) => person.away <= EARSHOT)
    .sort((a, b) => a.away - b.away);
  const isNamed = (id: string): boolean => Object.hasOwn(content.residents, id);
  const closest = near.find((person) => !isNamed(person.id));
  const named = near.filter((person) => isNamed(person.id));
  const party = [
    hero,
    ...partyMembers(state)
      .filter((m) => m.id !== PLAYER_ID)
      .map((character): Speaker => ({ id: character.id, kind: 'companion', character })),
  ];
  const other = (id: string): Speaker => ({ id, kind: voiceOf(content, id) ?? 'folk' });
  const everyone = [...party, ...(closest ? [other(closest.id)] : [])];
  const { hour } = clockAt(state.hour);
  const { arrival } = state.remarks;
  const list: Happening[] = [{ moment: 'quiet', speakers: everyone }];

  // The hero grew up in the first village: nothing about it is new to them, nor they to it.
  const isStranger = state.placeId !== state.world.startId || arrival?.moment === 'old-place';
  if (arrival && isStranger && state.inTown && minutesOf(state) - arrival.at <= NEWS) {
    list.push({ moment: arrival.moment, speakers: everyone });
  }
  if (player.health <= maxHealth(player) * HURT) {
    list.push({ moment: 'hurt', speakers: everyone, key: 'hurt', rest: NOTICED_REST.hurt });
  }
  for (const [moment, from] of [
    ['nightfall', NIGHTFALL],
    ['morning', DAWN],
  ] as const) {
    if (hour === from || hour === from + 1) {
      list.push({ moment, speakers: everyone, key: moment, rest: NOTICED_REST.hour });
    }
  }
  for (const { id, doing, x, z } of around.animals) {
    if (!Object.hasOwn(content.animals, id) || apart({ x, z }, state.position) > EARSHOT) continue;
    list.push({
      moment: 'dog',
      speakers: everyone,
      key: `animal-${id}`,
      rest: NOTICED_REST.animal,
      about: { x, z },
      fits: ({ dog }) =>
        (dog?.id === undefined || dog.id === id) && (dog?.doing?.includes(doing) ?? true),
    });
  }
  for (const { sight, ...rest } of state.inTown
    ? sightsInTown(state, around.facing)
    : sightsInTheWild(state, around.facing)) {
    list.push({ moment: 'sight', speakers: party, fits: (r) => r.sight === sight, ...rest });
  }
  for (const placed of state.inTown ? [] : sitesAhead(state, around.facing)) {
    const { id, says } = placed.site;
    list.push({
      moment: 'site',
      speakers: [hero],
      key: siteKey(id),
      rest: NOTICED_REST.place,
      about: { x: placed.x, z: placed.z },
      first: isNewSite(state, placed),
      fits: (r) => says.some((_, i) => r.id === siteLineId(id, i)),
    });
  }
  // People of the story have lines of their own, and some for each other that nobody else answers.
  for (const a of named) {
    const speakers = [{ id: a.id, kind: a.id }];
    list.push({ moment: 'quiet', speakers, company: true });
    for (const b of named) {
      if (a === b || apart(a, b) > NAMED_TOGETHER) continue;
      const fits = (r: Remark): boolean => r.to === b.id;
      list.push({ moment: 'chat', speakers, to: b.id, company: true, fits });
    }
  }
  const nameless = near.filter((person) => !isNamed(person.id));
  for (const [i, a] of nameless.entries()) {
    const speaker = other(a.id);
    // People talk with their own: soldiers with soldiers.
    const partner = nameless
      .slice(i + 1)
      .find((b) => apart(a, b) <= TOGETHER && other(b.id).kind === speaker.kind);
    if (!partner) continue;
    list.push({ moment: 'chat', speakers: [speaker], to: partner.id });
    break;
  }
  return list;
}

/** One thing in view, and how it is remembered. */
interface Seen {
  readonly sight: Sight;
  readonly key: string;
  readonly rest: number;
  readonly about: Spot;
  readonly first?: boolean;
}

/** Buildings, things, and fields ahead of someone in a settlement. */
function sightsInTown(state: GameState, facing: Spot): Seen[] {
  const plan = landOf(state).planOf(state.placeId);
  const things = [
    ...plan.buildings.map(({ use, x, z }) => ({ kind: use, x, z })),
    ...plan.fixtures.map(({ kind, x, z }) => ({ kind, x, z })),
    ...plan.fields.map(({ x, z }) => ({ kind: 'field', x, z })),
  ];
  return things.flatMap(({ kind, x, z }) => {
    const sight = SIGHTS.find((s) => s === kind);
    const about = { x, z };
    const inView =
      sight !== undefined &&
      apart(about, state.position) <= NOTICE_THING &&
      isAhead(state.position, facing, about);
    if (!inView) return [];
    return [{ sight, key: `${state.placeId}-${sight}`, rest: NOTICED_REST.place, about }];
  });
}

/** Settlements ahead of someone outside, but for the hero's own. */
function townsAhead(state: GameState, facing: Spot): Land['towns'][number][] {
  const { position, world } = state;
  return landOf(state).towns.filter(
    (t) =>
      t.settlement.id !== world.startId &&
      apart(t, position) <= t.radius + NOTICE_TOWN &&
      isAhead(position, facing, t),
  );
}

/** Whether the hero has neither been to a settlement nor seen it from the road. */
const isUnseen = ({ visited, remarks }: GameState, id: string): boolean =>
  !visited.includes(id) && remarks.noticed[id] === undefined;

/** Whether a settlement comes into view for the first time. That does not wait for a quiet moment. */
const isNewPlaceAhead = (state: GameState, facing: Spot): boolean =>
  !state.inTown &&
  (townsAhead(state, facing).some((t) => isUnseen(state, t.settlement.id)) ||
    sitesAhead(state, facing).some((s) => isNewSite(state, s)));

/** The name of a site in `noticed`. */
const siteKey = (id: string): string => `site-${id}`;

/** Sites in view that the hero has something to say about. */
const sitesAhead = (state: GameState, facing: Spot): PlacedSite[] =>
  landOf(state).sites.all.filter(
    (s) =>
      s.site.says.length > 0 &&
      state.found[s.site.id]?.seen !== undefined &&
      isNoticeable(s, state.position, facing),
  );

/** Whether a site was seen for the first time just now, and nothing was said about it yet. */
const isNewSite = ({ found, remarks, hour }: GameState, { site }: PlacedSite): boolean =>
  remarks.noticed[siteKey(site.id)] === undefined && hour - (found[site.id]?.seen ?? hour) < DAY;

/** What the last remark points out, and the settlement or site it is, if it is one. */
export function pointedOut(
  state: GameState,
  content: GameContent,
): { about: Spot; settlement?: Settlement; site?: PlacedSite } | undefined {
  const { latest } = state.remarks;
  const moment = latest && content.remarks[latest.id]?.moment;
  if (!latest?.about || (moment !== 'sight' && moment !== 'site')) return undefined;
  const { about } = latest;
  if (moment === 'site') {
    const site = landOf(state).sites.all.find((s) => s.x === about.x && s.z === about.z);
    return { about, ...(site && { site }) };
  }
  const town = landOf(state).towns.find((t) => t.x === about.x && t.z === about.z);
  return { about, ...(town && { settlement: town.settlement }) };
}

/** Settlements but the hero's own, water, bridges, and new kinds of land ahead of someone outside. */
function sightsInTheWild(state: GameState, facing: Spot): Seen[] {
  const land = landOf(state);
  const { position } = state;
  const seen = townsAhead(state, facing).map(({ settlement, x, z }): Seen => ({
    sight: settlement.kind,
    key: settlement.id,
    rest: NOTICED_REST.place,
    about: { x, z },
    first: isUnseen(state, settlement.id),
  }));
  const here = land.terrainAt(position.x, position.z);
  for (const far of AHEAD) {
    const about = { x: position.x + facing.x * far, z: position.z + facing.z * far };
    const inland = land.shoreAt(about.x, about.z);
    const terrain = land.terrainAt(about.x, about.z);
    const wet = inland > RIVER.inland && land.bedAt(about.x, about.z) < -RIVER.depth;
    const found: (Sight | undefined)[] = [
      land.roadAt(about.x, about.z)?.bridge ? 'bridge' : undefined,
      inland < AT_SEA ? 'sea' : undefined,
      wet ? 'river' : undefined,
      terrain === here ? undefined : LAND_SIGHTS.find((s) => s === terrain),
    ];
    for (const sight of found) {
      // The nearest of each is the one that is pointed at.
      if (sight && !seen.some((s) => s.sight === sight)) {
        seen.push({ sight, key: sight, rest: NOTICED_REST.land, about });
      }
    }
  }
  return seen;
}

/** Whether a line suits the place, the hour, and the player, whoever says it. */
function suits(line: Remark, state: GameState, content: GameContent): boolean {
  const { from, until, where, when } = line;
  if (where !== undefined && (where === 'town') !== state.inTown) return false;
  if (from !== undefined && until !== undefined) {
    const { hour } = clockAt(state.hour);
    if (!(from < until ? hour >= from && hour < until : hour >= from || hour < until)) return false;
  }
  return allHold(when, state, content);
}

/** Whether a speaker is who a line asks for. Nobody knows who townsfolk are. */
function isLike(who: Remark['who'], character: Character | undefined): boolean {
  if (!who) return true;
  if (!character) return false;
  return (
    who.resident === undefined &&
    (who.companion === undefined || character.id === who.companion) &&
    (who.background === undefined || character.backgroundId === who.background) &&
    (who.class === undefined || character.classId === who.class) &&
    (who.race === undefined || character.raceId === who.race) &&
    (who.trait === undefined || character.traits.includes(who.trait))
  );
}

/** Moments that need no occasion, only a longer pause. */
const isIdle = (moment: Moment): boolean => moment === 'chat' || moment === 'quiet';

/** The dice for the next remark, apart from the dice of the game. */
const diceFor = ({ luck, seed, remarks }: GameState): Dice =>
  new Dice(seedRng(`remark:${luck ?? seed}:${remarks.count}`));

/** Whether something in a memory is long enough ago, or not in it. */
function isRested(
  memory: Readonly<Record<string, number>>,
  id: string,
  state: GameState,
  rest: number,
): boolean {
  const last = Object.hasOwn(memory, id) ? memory[id] : undefined;
  return last === undefined || state.hour - last >= rest;
}

const minutesOf = (state: GameState): number => state.hour * 60 + state.minute;

const apart = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

/** Whether a spot lies ahead of someone, so that they could look at it. */
function isAhead(from: Spot, facing: Spot, spot: Spot): boolean {
  const along = (spot.x - from.x) * facing.x + (spot.z - from.z) * facing.z;
  return along >= IN_VIEW * apart(from, spot);
}
