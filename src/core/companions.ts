/**
 * Companions: handcrafted people who join the party and leave it as the story
 * goes on. Each is a resident (residents.ts) with a character behind the face:
 * a class, attributes, and skills. While they are with the party they walk and
 * fight with it, and can be talked to anywhere. How to write one is in
 * docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, attributes.ts, character.ts,
 * conditions.ts, gear.ts, party.ts, turn.ts; content.ts and state.ts (types).
 */
import { attributeSchema, SKILLS, skillSchema } from './attributes';
import { lookup, MAX_LEVEL, MAX_RANK, maxHealth, type Character } from './character';
import { conditionSchema } from './conditions';
import type { GameContent } from './content';
import { takeAllOff } from './gear';
import { idSchema, nameSchema } from './ids';
import { companionIs, hasRoom, partyMembers } from './party';
import { z } from './schema';
import type { GameState } from './state';
import { notice, type Turn } from './turn';

/** Hours away after which someone comes back whole. */
const RESTED_AFTER = 8;

/** Schema for one companion. */
export const companionSchema = z
  .strictObject({
    id: idSchema.describe('The resident they are, from residents.json.'),
    givenName: nameSchema.describe('What others call them.'),
    familyName: nameSchema,
    cultureId: idSchema.describe('Their homeland.'),
    raceId: idSchema,
    classId: idSchema,
    backgroundId: idSchema,
    traits: z.array(idSchema).min(1).max(6),
    level: z.int().min(1).max(MAX_LEVEL),
    attributes: z
      .record(attributeSchema, z.int().min(1).max(MAX_RANK))
      .describe('All six. 3 is usual, and a new hero has six points more in all.'),
    skills: z
      .partialRecord(skillSchema, z.int().min(1).max(MAX_RANK))
      .describe('Skill ranks. Those left out are 0.'),
    scenes: z
      .array(
        z.strictObject({
          when: z.array(conditionSchema).min(1).optional(),
          sceneId: idSchema,
        }),
      )
      .describe(
        'What begins when someone talks to them while they are with the party: the first that fits.',
      ),
  })
  .describe('Someone who can join the party. They look and dress as the resident does.');
/** Someone who can join the party. */
export type Companion = z.infer<typeof companionSchema>;

/** The character that a companion begins as. */
export function characterOf(content: GameContent, companion: Companion): Character {
  const { id, givenName, familyName, cultureId, raceId, classId, backgroundId } = companion;
  const { name, appearance } = lookup(content.residents, id, 'resident');
  const { level, traits, attributes, skills } = companion;
  const character: Character = {
    id,
    name,
    givenName,
    familyName,
    cultureId,
    raceId,
    classId,
    backgroundId,
    appearance,
    traits: [...traits],
    attributes: { ...attributes },
    // Safe: built from every skill.
    skills: Object.fromEntries(
      SKILLS.map((s) => [s, { rank: skills[s] ?? 0, progress: 0 }]),
    ) as Character['skills'],
    level,
    xp: 0,
    health: 1,
    injuries: [],
    worn: {},
  };
  character.health = maxHealth(character);
  return character;
}

/** Has a companion join the party, if there is room. Whoever was away comes back as they left. */
export function join(turn: Turn, companionId: string): void {
  const { state, content } = turn;
  const companion = lookup(content.companions, companionId, 'companion');
  if (state.party.includes(companionId) || companionIs(state, companionId, 'dead')) return;
  if (!hasRoom(state)) {
    notice(turn, `There is no room for ${companion.givenName}: the party is full.`);
    return;
  }
  const known = state.companions[companionId];
  const character = (state.characters[companionId] ??= characterOf(content, companion));
  if (known && state.hour - (known.left ?? state.hour) >= RESTED_AFTER) {
    character.health = maxHealth(character);
  }
  state.companions[companionId] = { joined: known?.joined ?? state.hour, left: null, died: null };
  state.party.push(companionId);
  notice(turn, `${companion.givenName} joins you.`);
}

/** Has a companion leave the party. What they were given to wear stays with it. */
export function leave(turn: Turn, companionId: string): void {
  const { state } = turn;
  const character = partyMembers(state).find((m) => m.id === companionId);
  if (!character || !state.companions[companionId]) return;
  part(state, character);
  state.companions[companionId].left = state.hour;
  notice(turn, `${character.givenName} leaves you.`);
}

/** A member of the party has died. */
export function mourn(turn: Turn, character: Character): void {
  const { state } = turn;
  part(state, character);
  const known = state.companions[character.id];
  if (known) known.died = state.hour;
  notice(turn, `${character.name} is dead.`);
}

function part(state: GameState, character: Character): void {
  takeAllOff(state, character);
  state.party = state.party.filter((id) => id !== character.id);
}
