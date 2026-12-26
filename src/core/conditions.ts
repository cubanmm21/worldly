/**
 * Conditions: what must be true for a scene to be drawn or a choice to be
 * offered. They are data, written in scene files. A list of conditions holds
 * when every one of them does.
 *
 * To add a condition: add it to `simpleConditions`, then handle it in `holds`
 * (TypeScript reports an error until it is handled).
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts, culture.ts, world.ts,
 * time.ts, party.ts; state.ts and content.ts (types).
 */
import { attributeSchema, ATTRIBUTE_INFO, lookup, SKILL_INFO, skillSchema } from './character';
import type { GameContent } from './content';
import { terrainSchema } from './culture';
import { idSchema } from './ids';
import { bestAt, partyMembers, playerOf } from './party';
import { z } from './schema';
import type { GameState } from './state';
import { clockAt, SEASONS } from './time';
import { countryOf, regionOf, settlementById, SETTLEMENT_KINDS } from './world';

/** Every condition except the ones that combine others. */
const simpleConditions = [
  z.strictObject({ flag: idSchema.describe('This flag has been set by an effect.') }),
  z.strictObject({
    skill: z
      .strictObject({ id: skillSchema, min: z.int().min(1).max(10) })
      .describe('Someone in the party has at least this rank.'),
  }),
  z.strictObject({
    attribute: z
      .strictObject({ id: attributeSchema, min: z.int().min(1).max(10) })
      .describe('Someone in the party has at least this much.'),
  }),
  z.strictObject({ trait: idSchema.describe('The player has this trait.') }),
  z.strictObject({ class: idSchema.describe('Someone in the party has this class.') }),
  z.strictObject({ background: idSchema.describe('The player has this background.') }),
  z.strictObject({ culture: idSchema.describe('The player comes from this culture.') }),
  z.strictObject({ race: idSchema.describe('The player is of this race.') }),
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
  z.strictObject({ silver: z.int().min(1).describe('The player has at least this much money.') }),
  z.strictObject({ day: z.int().min(1).describe('At least this many days have passed.') }),
] as const;

const simpleCondition = z.union(simpleConditions);

/** Schema for one condition. */
export const conditionSchema = z.union([
  ...simpleConditions,
  z.strictObject({ not: simpleCondition.describe('The condition inside does not hold.') }),
  z.strictObject({ any: z.array(simpleCondition).min(2).describe('At least one of these holds.') }),
]);

/** One condition. */
export type Condition = z.infer<typeof conditionSchema>;

/** True if a condition holds in the current state of the game. */
export function holds(condition: Condition, state: GameState, content: GameContent): boolean {
  if ('not' in condition) return !holds(condition.not, state, content);
  if ('any' in condition) return condition.any.some((c) => holds(c, state, content));
  if ('flag' in condition) return Object.hasOwn(state.flags, condition.flag);
  if ('skill' in condition) {
    return bestAt(state, content, condition.skill.id).rank >= condition.skill.min;
  }
  if ('attribute' in condition) {
    const { id, min } = condition.attribute;
    return partyMembers(state).some((c) => c.attributes[id] >= min);
  }
  if ('trait' in condition) return playerOf(state).traits.includes(condition.trait);
  if ('class' in condition) return partyMembers(state).some((c) => c.classId === condition.class);
  if ('background' in condition) return playerOf(state).backgroundId === condition.background;
  if ('culture' in condition) return playerOf(state).cultureId === condition.culture;
  if ('race' in condition) return playerOf(state).raceId === condition.race;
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
): boolean {
  return (conditions ?? []).every((c) => holds(c, state, content));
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
