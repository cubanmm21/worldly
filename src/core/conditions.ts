/**
 * Conditions: what must be true for a scene to be drawn or a choice to be
 * offered. They are data, written in scene files. A list of conditions holds
 * when every one of them does.
 *
 * They are asked about whoever is acting: the one who leads the conversation,
 * who may be any member of the party (docs/design/coop.md).
 *
 * To add a condition: add it to `simpleConditions`, then handle it in `holds`
 * (TypeScript reports an error until it is handled).
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts, culture.ts, world.ts,
 * time.ts, deviceLog.ts, gear.ts, guardLog.ts, keepsakes.ts, party.ts, places.ts, questLog.ts, said.ts; state.ts and content.ts (types).
 */
import {
  attributeSchema,
  ATTRIBUTE_INFO,
  lookup,
  SKILL_INFO,
  skillSchema,
  type Character,
} from './character';
import type { GameContent } from './content';
import { terrainSchema } from './culture';
import { deviceIs, isSolved } from './deviceLog';
import { idSchema } from './ids';
import { has } from './gear';
import { areBeaten, isDead } from './guardLog';
import { countOf } from './keepsakes';
import { COMPANION_STATES, companionIs, hasRoom, bestAt, speakerOf, thoseWith } from './party';
import { areaSchema, isAt, PLACE_STATES, placeState } from './places';
import { ENDINGS, questState } from './questLog';
import { saidKeySchema, whoSaid } from './said';
import { tagged, z } from './schema';
import type { GameState } from './state';
import { clockAt, SEASONS } from './time';
import { countryOf, regionOf, settlementById, SETTLEMENT_KINDS } from './world';

/** Every condition except the ones that combine others. */
const simpleConditions = [
  z.strictObject({ flag: idSchema.describe('This flag has been set by an effect.') }),
  z.strictObject({
    skill: z
      .strictObject({ id: skillSchema, min: z.int().min(1).max(10) })
      .describe('The speaker, or someone with them, has at least this rank.'),
  }),
  z.strictObject({
    attribute: z
      .strictObject({ id: attributeSchema, min: z.int().min(1).max(10) })
      .describe('The speaker, or someone with them, has at least this much.'),
  }),
  z.strictObject({ trait: idSchema.describe('The speaker has this trait.') }),
  z.strictObject({ class: idSchema.describe('The speaker has this class.') }),
  z.strictObject({ background: idSchema.describe('The speaker has this background.') }),
  z.strictObject({ culture: idSchema.describe('The speaker comes from this culture.') }),
  z.strictObject({ race: idSchema.describe('The speaker is of this race.') }),
  z.strictObject({ localCulture: idSchema.describe('This is the culture of the country here.') }),
  z.strictObject({
    placeKind: z
      .array(z.enum(SETTLEMENT_KINDS))
      .min(1)
      .describe('The current (or last) settlement is one of these sizes.'),
  }),
  z.strictObject({
    terrain: z.array(terrainSchema).min(1).describe('The land here is one of these.'),
  }),
  z.strictObject({ port: z.boolean().describe('Whether ships sail from this settlement.') }),
  z.strictObject({ inRealm: z.boolean().describe('Whether this is the Realm.') }),
  z.strictObject({ time: z.enum(['day', 'night']).describe('It is day, or it is night.') }),
  z.strictObject({ season: z.array(z.enum(SEASONS)).min(1).describe('It is one of these.') }),
  z.strictObject({
    speaker: idSchema.describe('This member of the party is speaking; "player" is the hero.'),
  }),
  z.strictObject({
    said: saidKeySchema.describe(
      'Someone made this choice, which is marked "once": "<scene>/<passage>/<choice>".',
    ),
    by: z
      .enum(['speaker', 'another'])
      .optional()
      .describe('Only if it was the one speaking now, or only if it was someone else.'),
  }),
  z.strictObject({
    heard: idSchema.describe('This scene has begun before. Always true inside the scene itself.'),
  }),
  z.strictObject({ used: idSchema.describe('Someone has used this point.') }),
  z.strictObject({
    near: areaSchema.describe('The party is at this place, or anywhere in the settlement or site.'),
    within: z
      .number()
      .min(1)
      .max(400)
      .optional()
      .describe('How near, in metres. For one spot, 10 if left out.'),
  }),
  z.strictObject({
    hours: z
      .strictObject({ from: z.int().min(0).max(23), until: z.int().min(0).max(23) })
      .describe('The hour of the day is between these. May go past midnight.'),
  }),
  z.strictObject({ beaten: idSchema.describe('These guards were beaten.') }),
  z.strictObject({
    place: idSchema.describe('A settlement or site, by its ID.'),
    is: z.enum(PLACE_STATES).describe('It is like this now.'),
  }),
  z.strictObject({
    device: idSchema.describe('A device of devices.json.'),
    is: idSchema.describe('It is in this state now.'),
  }),
  z.strictObject({ solved: idSchema.describe('This puzzle was solved.') }),
  z.strictObject({
    chapter: idSchema.describe('The story is in this chapter.'),
    orLater: z.literal(true).optional().describe('Or in any after it.'),
  }),
  z
    .strictObject({
      count: idSchema.describe('A counter, with one or both of the two below.'),
      atLeast: z.int().min(0).optional(),
      atMost: z.int().min(0).optional(),
    })
    .refine((c) => (c.atLeast ?? c.atMost) !== undefined, 'Say "atLeast", "atMost", or both.'),
  z.strictObject({
    companion: idSchema.describe('A companion, by their ID.'),
    is: z
      .enum(COMPANION_STATES)
      .describe('They are with the party, were with it and are away, or died with it.'),
  }),
  z.strictObject({
    partyRoom: z.boolean().describe('Whether another companion can join.'),
  }),
  z.strictObject({
    dead: idSchema.describe('This resident died, in a fight against the party or beside it.'),
  }),
  z.strictObject({ has: idSchema.describe('The party has this gear, worn or in the pack.') }),
  z.strictObject({ evidence: idSchema.describe('This piece of evidence is in the ledger.') }),
  z.strictObject({ read: idSchema.describe('This paper was read.') }),
  z
    .strictObject({
      quest: idSchema.describe('A quest, with one of the three below.'),
      is: z
        .enum(['unknown', 'under-way', ...ENDINGS])
        .optional()
        .describe('"unknown" before it began.'),
      stage: idSchema.optional().describe('It is under way and at this stage now.'),
      reached: idSchema.optional().describe('It has come to this stage, now or earlier.'),
    })
    .refine(
      ({ is, stage, reached }) => [is, stage, reached].filter((v) => v !== undefined).length === 1,
      'Say one of "is", "stage", or "reached".',
    ),
  z.strictObject({ silver: z.int().min(1).describe('The party has at least this much money.') }),
  z.strictObject({ day: z.int().min(1).describe('At least this many days have passed.') }),
] as const;

const simpleCondition = tagged('a condition', simpleConditions);

/** Schema for one condition. */
export const conditionSchema = tagged('a condition', [
  ...simpleConditions,
  z.strictObject({ not: simpleCondition.describe('The condition inside does not hold.') }),
  z.strictObject({ any: z.array(simpleCondition).min(2).describe('At least one of these holds.') }),
]);

/** One condition. */
export type Condition = z.infer<typeof conditionSchema>;

/** True if a condition holds in the current state of the game, for whoever is acting. */
export function holds(
  condition: Condition,
  state: GameState,
  content: GameContent,
  who: Character = speakerOf(state),
): boolean {
  if ('not' in condition) return !holds(condition.not, state, content, who);
  if ('any' in condition) return condition.any.some((c) => holds(c, state, content, who));
  if ('flag' in condition) return Object.hasOwn(state.flags, condition.flag);
  if ('skill' in condition) {
    return bestAt(state, content, condition.skill.id, who).rank >= condition.skill.min;
  }
  if ('attribute' in condition) {
    const { id, min } = condition.attribute;
    return thoseWith(state, who).some((c) => c.attributes[id] >= min);
  }
  if ('trait' in condition) return who.traits.includes(condition.trait);
  if ('class' in condition) return who.classId === condition.class;
  if ('background' in condition) return who.backgroundId === condition.background;
  if ('culture' in condition) return who.cultureId === condition.culture;
  if ('race' in condition) return who.raceId === condition.race;
  if ('speaker' in condition) return who.id === condition.speaker;
  if ('said' in condition) {
    const said = whoSaid(state, condition.said);
    return (
      said !== undefined && (!condition.by || (condition.by === 'speaker') === (said.by === who.id))
    );
  }
  if ('used' in condition) return Object.hasOwn(state.used, condition.used);
  if ('near' in condition) return isAt(state, content, condition.near, condition.within);
  if ('hours' in condition) {
    const { from, until } = condition.hours;
    const { hour } = clockAt(state.hour);
    return from < until ? hour >= from && hour < until : hour >= from || hour < until;
  }
  if ('quest' in condition) {
    const quest = questState(state, condition.quest);
    if (condition.is !== undefined) {
      return condition.is === (quest ? (quest.ended?.how ?? 'under-way') : 'unknown');
    }
    if (condition.stage !== undefined) {
      return quest?.ended === null && quest.stage === condition.stage;
    }
    return Object.hasOwn(quest?.reached ?? {}, condition.reached ?? '');
  }
  if ('beaten' in condition) return areBeaten(state, condition.beaten);
  if ('device' in condition) return deviceIs(state, content, condition.device, condition.is);
  if ('solved' in condition) return isSolved(state, condition.solved);
  if ('place' in condition) return placeState(state, condition.place) === condition.is;
  if ('chapter' in condition) {
    if (condition.chapter === state.chapter) return true;
    const chapters = Object.keys(content.chapters);
    const [now, asked] = [
      chapters.indexOf(state.chapter ?? ''),
      chapters.indexOf(condition.chapter),
    ];
    return condition.orLater === true && now > asked;
  }
  if ('count' in condition) {
    const count = countOf(state, content, condition.count);
    return count >= (condition.atLeast ?? 0) && count <= (condition.atMost ?? Infinity);
  }
  if ('companion' in condition) return companionIs(state, condition.companion, condition.is);
  if ('partyRoom' in condition) return hasRoom(state) === condition.partyRoom;
  if ('dead' in condition) return isDead(state, content, condition.dead);
  if ('has' in condition) return has(state, condition.has);
  if ('evidence' in condition) return Object.hasOwn(state.evidence, condition.evidence);
  if ('read' in condition) return Object.hasOwn(state.papers, condition.read);
  if ('heard' in condition) return Object.hasOwn(state.sceneHistory, condition.heard);
  if ('silver' in condition) return state.silver >= condition.silver;
  if ('day' in condition) return clockAt(state.hour).day >= condition.day;
  if ('season' in condition) return condition.season.includes(clockAt(state.hour).season);
  if ('time' in condition) return clockAt(state.hour).isNight === (condition.time === 'night');

  const place = settlementById(state.world, state.placeId);
  if ('placeKind' in condition) return condition.placeKind.includes(place.kind);
  if ('port' in condition) return place.port === condition.port;
  if ('terrain' in condition) {
    return condition.terrain.includes(regionOf(state.world, place).terrain);
  }
  const country = countryOf(state.world, place);
  if ('inRealm' in condition) return (country.id === state.world.realmId) === condition.inRealm;
  if ('localCulture' in condition) return country.cultureId === condition.localCulture;
  return unknownCondition(condition);
}

/** True if every condition in a list holds. A missing list always holds. */
export function allHold(
  conditions: readonly Condition[] | undefined,
  state: GameState,
  content: GameContent,
  who: Character = speakerOf(state),
): boolean {
  return (conditions ?? []).every((c) => holds(c, state, content, who));
}

/**
 * Labels for the conditions that come from who the characters are, such as
 * "Lore 3" or "Samurai". Shown beside a choice they opened, so the player sees
 * that their character mattered. For "any of these", it is the first that holds.
 */
export function conditionLabels(
  conditions: readonly Condition[] | undefined,
  state: GameState,
  content: GameContent,
): string[] {
  return (conditions ?? []).flatMap((c) => {
    if ('any' in c) {
      const holding = c.any.filter((one) => holds(one, state, content));
      return conditionLabels(holding, state, content).slice(0, 1);
    }
    if ('skill' in c) return [`${SKILL_INFO[c.skill.id].name} ${c.skill.min}`];
    if ('attribute' in c) return [`${ATTRIBUTE_INFO[c.attribute.id].name} ${c.attribute.min}`];
    if ('trait' in c) return [lookup(content.traits, c.trait, 'trait').name];
    if ('class' in c) return [lookup(content.classes, c.class, 'class').name];
    if ('background' in c) return [lookup(content.backgrounds, c.background, 'background').name];
    if ('culture' in c) return [lookup(content.cultures, c.culture, 'culture').people];
    if ('silver' in c) return [`${c.silver} silver`];
    return [];
  });
}

/** Makes `holds` exhaustive: TypeScript reports an error here if one is not handled. */
function unknownCondition(condition: never): never {
  throw new Error(`Unknown condition: ${JSON.stringify(condition)}`);
}
