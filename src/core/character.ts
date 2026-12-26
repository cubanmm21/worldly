/**
 * Characters: attributes, skills, classes, backgrounds, and traits; making a
 * character; skill tests; and growth. The rules are in
 * docs/design/characters.md. The player and every recruit use this model.
 *
 * Class, background, and trait data is in src/content/data/, validated with
 * the schemas here and passed in, because core never imports content.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts, appearance.ts,
 * attributes.ts, culture.ts, race.ts.
 */
import { appearanceSchema, OUTFIT_SLOTS, type Appearance } from './appearance';
import {
  attributeSchema,
  ATTRIBUTES,
  SKILL_INFO,
  SKILLS,
  skillSchema,
  type Attribute,
  type Skill,
} from './attributes';
import { fullName } from './culture';
import type { Injury } from './fight/injuries';
import type { Culture } from './culture';
import type { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import type { Race } from './race';
import { z } from './schema';

export * from './attributes';

/** The highest an attribute or skill can go. */
export const MAX_RANK = 10;
/** Every attribute starts here. */
export const BASE_ATTRIBUTE = 3;
/** Points a new character spends on attributes. */
export const CREATION_POINTS = 6;
/** The highest an attribute can be raised with creation points. */
export const MAX_CREATION_ATTRIBUTE = 6;
/** The longest a first or family name may be. */
export const MAX_NAME_PART = 24;
/** How many traits a character has. */
export const TRAIT_COUNT = 2;
/** The highest level. */
export const MAX_LEVEL = 20;

/** The ID of the player's own character. */
export const PLAYER_ID = 'player';

const rank = z.int().min(0).max(MAX_RANK);
const text = z.string().min(1).max(600);

/**
 * The tiers of classes, from the one everyone starts as to the rarest.
 */
export const CLASS_TIERS = ['first', 'base', 'advanced', 'regional'] as const;

/** Schema for one class. */
export const classSchema = z
  .strictObject({
    id: idSchema.describe('Unique class ID, e.g. "samurai".'),
    name: nameSchema.describe('Name shown to the player.'),
    tier: z
      .enum(CLASS_TIERS)
      .describe('Everyone starts in the one first class; the others are learned later.'),
    from: z
      .array(idSchema)
      .min(1)
      .max(2)
      .optional()
      .describe('The classes that must be practised first. Left out for first and base classes.'),
    cultureId: idSchema
      .optional()
      .describe('For a regional class: the culture whose masters teach it.'),
    description: text.describe('A sentence or two for the character creation screen.'),
    mainAttribute: attributeSchema.describe(
      'Starts one higher, and grows with every second level.',
    ),
    secondAttribute: attributeSchema
      .optional()
      .describe('Also useful to it, when a class is recommended.'),
    starter: z
      .literal(true)
      .optional()
      .describe("The Adventurers' Company offers it to a Wanderer who joins."),
    skills: z
      .partialRecord(skillSchema, z.int().min(1).max(4))
      .describe('Skill ranks the class starts with.'),
  })
  .describe('What a character fights as and is known for.');
/** What a character fights as and is known for. */
export type CharacterClass = z.infer<typeof classSchema>;

/** Schema for one background. */
export const backgroundSchema = z
  .strictObject({
    id: idSchema.describe('Unique background ID, e.g. "miller".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: text.describe('A sentence or two, written to the player ("You...").'),
    skills: z
      .partialRecord(skillSchema, z.int().min(1).max(3))
      .describe('Skill ranks added to those from the class.'),
    silver: z.int().min(0).max(500).describe('Money the character starts with.'),
    errand: text.describe(
      'Why they are on the road to the first village, said as the game starts. Written to the player; may use {placeholders}.',
    ),
    seal: text.describe(
      "What the seal on the courier's letter means to them, as a sentence or two in the courier scene. May use {placeholders}.",
    ),
  })
  .describe('What a character did before the story began.');
/** What a character did before the story began. */
export type Background = z.infer<typeof backgroundSchema>;

/** Schema for one trait. */
export const traitSchema = z
  .strictObject({
    id: idSchema.describe('Unique trait ID, e.g. "brave".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: text.describe('One sentence.'),
    opposite: idSchema
      .optional()
      .describe('The trait that contradicts this one. No one has both, and the two clash.'),
    skills: z
      .partialRecord(skillSchema, z.int().min(-2).max(2))
      .describe('Bonuses and penalties to skill tests.'),
  })
  .describe('A word of personality.');
/** A word of personality. */
export type Trait = z.infer<typeof traitSchema>;

/** Schema for a character, as stored in a save. */
export const characterSchema = z.strictObject({
  id: idSchema,
  name: nameSchema.describe('The full name, in the order of the homeland.'),
  givenName: nameSchema,
  familyName: nameSchema,
  cultureId: idSchema.describe('The homeland.'),
  raceId: idSchema,
  classId: idSchema,
  backgroundId: idSchema,
  appearance: appearanceSchema,
  traits: z.array(idSchema).max(6),
  attributes: z.record(attributeSchema, z.int().min(1).max(MAX_RANK)),
  skills: z.record(
    skillSchema,
    z.strictObject({
      rank,
      progress: z.int().min(0).max(100).describe('Progress toward the next rank.'),
    }),
  ),
  level: z.int().min(1).max(MAX_LEVEL),
  xp: z.int().min(0).describe('Experience toward the next level.'),
  health: z.int().min(0).describe('Current health. At 0 the character is down.'),
  injuries: z
    .array(
      z.strictObject({
        id: idSchema,
        hoursLeft: z.int().min(1).max(3000).describe('Hours until it has healed, untreated.'),
        treated: z.boolean().describe('Whether it has been cleaned and bound.'),
      }),
    )
    .max(40)
    .default([])
    .describe('What going down in fights has left.'),
  worn: z
    .partialRecord(z.enum(OUTFIT_SLOTS), idSchema)
    .default({})
    .describe('The gear they were given and wear, by where it is worn.'),
});
/** A person: the player, or someone they meet. */
export type Character = z.infer<typeof characterSchema>;

/** The game data the rules for characters need. */
export interface CharacterData {
  readonly classes: Readonly<Record<string, CharacterClass>>;
  readonly backgrounds: Readonly<Record<string, Background>>;
  readonly traits: Readonly<Record<string, Trait>>;
  readonly cultures: Readonly<Record<string, Culture>>;
  readonly races: Readonly<Record<string, Race>>;
  readonly injuries: Readonly<Record<string, Injury>>;
}

/** What is needed to make a character. */
export interface CharacterChoices {
  readonly id: string;
  readonly givenName: string;
  readonly familyName: string;
  readonly cultureId: string;
  readonly raceId: string;
  readonly classId: string;
  readonly backgroundId: string;
  readonly appearance: Appearance;
  readonly traits: readonly string[];
  /** Points added to each attribute, on top of `BASE_ATTRIBUTE`. */
  readonly points: Readonly<Record<Attribute, number>>;
}

/** Looks up a content entry. Throws if it does not exist. */
export function lookup<T>(table: Readonly<Record<string, T>>, id: string, what: string): T {
  const found = Object.hasOwn(table, id) ? table[id] : undefined;
  if (found === undefined) throw new Error(`Unknown ${what} "${id}".`);
  return found;
}

/** The class every character starts in. */
export function firstClass(data: Pick<CharacterData, 'classes'>): CharacterClass {
  const found = Object.values(data.classes).find((c) => c.tier === 'first');
  if (!found) throw new Error('There is no first class.');
  return found;
}

/** The classes the Adventurers' Company offers a Wanderer. */
export function starterClasses(data: Pick<CharacterData, 'classes'>): CharacterClass[] {
  return Object.values(data.classes).filter((c) => c.starter);
}

/** How many attribute points a new character of a race can spend. */
export function creationPoints(race: Race): number {
  return CREATION_POINTS + race.extraPoints;
}

/**
 * The starter class that best suits someone's strengths, given what they have
 * above the usual in each attribute. Undefined while several suit equally.
 */
export function recommendedClass(
  data: Pick<CharacterData, 'classes'>,
  strengths: Readonly<Record<Attribute, number>>,
): CharacterClass | undefined {
  const ranked = starterClasses(data)
    .map((c) => ({
      c,
      score:
        2 * strengths[c.mainAttribute] + (c.secondAttribute ? strengths[c.secondAttribute] : 0),
    }))
    .sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  return best && best.score > (next?.score ?? 0) ? best.c : undefined;
}

/** What a race and spent points put above the usual in each attribute. */
export function strengthsOf(
  race: Race,
  points: Readonly<Record<Attribute, number>>,
): Record<Attribute, number> {
  return Object.fromEntries(
    ATTRIBUTES.map((a) => [a, points[a] + (race.attributes[a] ?? 0)]),
  ) as Record<Attribute, number>; // Safe: built from every attribute.
}

/**
 * Takes up a base class for the first time, leaving the first class behind.
 * What was learned as a Wanderer stays. Changes the character.
 */
export function takeFirstCalling(
  data: Pick<CharacterData, 'classes'>,
  character: Character,
  classId: string,
): void {
  const calling = lookup(data.classes, classId, 'class');
  if (character.classId !== firstClass(data).id || calling.tier !== 'base') {
    throw new RangeError('Only a Wanderer can take up a first calling, and only a base class.');
  }
  const healthBefore = maxHealth(character);
  character.classId = classId;
  character.attributes[calling.mainAttribute] = Math.min(
    MAX_RANK,
    character.attributes[calling.mainAttribute] + 1,
  );
  for (const s of SKILLS) {
    character.skills[s].rank = Math.min(
      MAX_RANK,
      character.skills[s].rank + (calling.skills[s] ?? 0),
    );
  }
  character.health += maxHealth(character) - healthBefore;
}

/**
 * The first problem with a set of character choices, as a sentence for the
 * player, or undefined if they follow the rules.
 */
export function problemWithChoices(
  data: CharacterData,
  choices: CharacterChoices,
): string | undefined {
  const spent = ATTRIBUTES.reduce((sum, a) => sum + choices.points[a], 0);
  if (ATTRIBUTES.some((a) => choices.points[a] < 0)) return 'Attributes cannot be lowered.';
  const race = lookup(data.races, choices.raceId, 'race');
  if (race.cultureId !== undefined && race.cultureId !== choices.cultureId) {
    return `The ${race.name} do not live in that homeland.`;
  }
  const points = creationPoints(race);
  if (spent !== points) return `Spend exactly ${points} attribute points.`;
  if (ATTRIBUTES.some((a) => BASE_ATTRIBUTE + choices.points[a] > MAX_CREATION_ATTRIBUTE)) {
    return `No attribute can start above ${MAX_CREATION_ATTRIBUTE}.`;
  }
  if (new Set(choices.traits).size !== TRAIT_COUNT || choices.traits.length !== TRAIT_COUNT) {
    return `Choose ${TRAIT_COUNT} different traits.`;
  }
  const traits = choices.traits.map((id) => lookup(data.traits, id, 'trait'));
  if (traits.some((t) => t.opposite !== undefined && choices.traits.includes(t.opposite))) {
    return 'Those two traits contradict each other.';
  }
  if (choices.classId !== firstClass(data).id) return 'Everyone starts as a Wanderer.';
  lookup(data.backgrounds, choices.backgroundId, 'background');
  for (const [name, what] of [
    [choices.givenName, 'a first name'],
    [choices.familyName, 'a family name'],
  ] as const) {
    if (name.trim() === '') return `Choose ${what}.`;
    if (name.trim().length > MAX_NAME_PART) {
      return `Each name may be at most ${MAX_NAME_PART} characters long.`;
    }
  }
  return undefined;
}

/**
 * The attributes, skill ranks, and health that choices lead to, also while
 * some are not made yet.
 */
export function startingNumbers(
  data: CharacterData,
  choices: Pick<CharacterChoices, 'classId' | 'raceId' | 'points'> & { backgroundId?: string },
): { attributes: Record<Attribute, number>; ranks: Record<Skill, number>; health: number } {
  const characterClass = lookup(data.classes, choices.classId, 'class');
  const race = lookup(data.races, choices.raceId, 'race');
  const background = data.backgrounds[choices.backgroundId ?? ''];
  const attributes = Object.fromEntries(
    ATTRIBUTES.map((a) => [
      a,
      BASE_ATTRIBUTE +
        choices.points[a] +
        (race.attributes[a] ?? 0) +
        (a === characterClass.mainAttribute ? 1 : 0),
    ]),
  ) as Record<Attribute, number>; // Safe: built from every attribute.
  const ranks = Object.fromEntries(
    SKILLS.map((s) => [
      s,
      (characterClass.skills[s] ?? 0) + (background?.skills[s] ?? 0) + (race.skills[s] ?? 0),
    ]),
  ) as Record<Skill, number>; // Safe: built from every skill.
  return { attributes, ranks, health: maxHealth({ attributes, level: 1 }) };
}

/** Makes a level 1 character. Throws a RangeError if the choices break a rule. */
export function createCharacter(data: CharacterData, choices: CharacterChoices): Character {
  const problem = problemWithChoices(data, choices);
  if (problem !== undefined) throw new RangeError(problem);
  const culture = lookup(data.cultures, choices.cultureId, 'culture');
  const givenName = choices.givenName.trim();
  const familyName = choices.familyName.trim();

  const { attributes, ranks } = startingNumbers(data, choices);
  const skills = Object.fromEntries(
    SKILLS.map((s) => [s, { rank: ranks[s], progress: 0 }]),
  ) as Character['skills']; // Safe: built from every skill.

  const character: Character = {
    id: choices.id,
    name: fullName(culture, givenName, familyName),
    givenName,
    familyName,
    cultureId: choices.cultureId,
    raceId: choices.raceId,
    classId: choices.classId,
    backgroundId: choices.backgroundId,
    appearance: choices.appearance,
    traits: [...choices.traits],
    attributes,
    skills,
    level: 1,
    xp: 0,
    health: 1,
    injuries: [],
    worn: {},
  };
  character.health = maxHealth(character);
  return character;
}

/** Spends creation points at random, leaning toward a class's main attribute. */
export function randomPoints(
  dice: Dice,
  mainAttribute: Attribute,
  total = CREATION_POINTS,
): Record<Attribute, number> {
  const points: Record<Attribute, number> = {
    might: 0,
    grace: 0,
    grit: 0,
    wits: 0,
    will: 0,
    charm: 0,
  };
  for (let left = total; left > 0;) {
    const attribute = dice.weighted(ATTRIBUTES, (a) => (a === mainAttribute ? 3 : 1));
    if (BASE_ATTRIBUTE + points[attribute] < MAX_CREATION_ATTRIBUTE) {
      points[attribute] += 1;
      left -= 1;
    }
  }
  return points;
}

/** Picks `TRAIT_COUNT` different traits at random that do not contradict each other. */
export function randomTraits(dice: Dice, data: CharacterData): string[] {
  const picked: string[] = [];
  for (const trait of dice.shuffle(Object.values(data.traits))) {
    if (picked.length === TRAIT_COUNT) break;
    if (trait.opposite === undefined || !picked.includes(trait.opposite)) picked.push(trait.id);
  }
  return picked;
}

/** The most health a character can have. */
export function maxHealth(character: Pick<Character, 'attributes' | 'level'>): number {
  return 16 + 4 * character.attributes.grit + 4 * (character.level - 1);
}

/** What a character adds to the d20 in a test of a skill: rank, attribute, traits, and injuries. */
export function skillBonus(data: CharacterData, character: Character, skill: Skill): number {
  const fromTraits = character.traits.reduce(
    (sum, id) => sum + (lookup(data.traits, id, 'trait').skills[skill] ?? 0),
    0,
  );
  const fromInjuries = character.injuries.reduce(
    (sum, { id }) => sum + (lookup(data.injuries, id, 'injury').skills[skill] ?? 0),
    0,
  );
  const { rank } = character.skills[skill];
  return rank + character.attributes[SKILL_INFO[skill].attribute] + fromTraits + fromInjuries;
}

/**
 * The chance, in percent, that d20 + `bonus` reaches `difficulty`. A natural
 * 1 always fails and a natural 20 always succeeds, so it runs from 5 to 95.
 */
export function chanceOfSuccess(bonus: number, difficulty: number): number {
  const winningFaces = 21 - (difficulty - bonus);
  return Math.max(1, Math.min(19, winningFaces)) * 5;
}

/** Rolls d20 + `bonus` against `difficulty`, with the odds of `chanceOfSuccess`. */
export function rollTest(dice: Dice, bonus: number, difficulty: number): boolean {
  const roll = dice.int(1, 20);
  if (roll === 1) return false;
  return roll === 20 || roll + bonus >= difficulty;
}

/** Progress a skill needs to go up from `currentRank`. */
export function progressForRank(currentRank: number): number {
  return (currentRank + 1) * 4;
}

/**
 * Adds progress to a skill, raising its rank when it is full. Changes the
 * character. Returns true if the rank went up.
 */
export function practise(character: Character, skill: Skill, amount: number): boolean {
  const entry = character.skills[skill];
  if (entry.rank >= MAX_RANK) return false;
  entry.progress += amount;
  const needed = progressForRank(entry.rank);
  if (entry.progress < needed) return false;
  entry.progress -= needed;
  entry.rank += 1;
  return true;
}

/** Experience needed to go up from `level`. */
export function xpForLevel(level: number): number {
  return level * 100;
}

/**
 * Adds experience, raising the level as often as it allows. Each level adds
 * its health at once; every second level raises the class's main attribute.
 * Changes the character. Returns how many levels were gained.
 */
export function gainXp(data: CharacterData, character: Character, amount: number): number {
  const before = character.level;
  character.xp += amount;
  while (character.level < MAX_LEVEL && character.xp >= xpForLevel(character.level)) {
    const healthBefore = maxHealth(character);
    character.xp -= xpForLevel(character.level);
    character.level += 1;
    if (character.level % 2 === 0) {
      const { mainAttribute } = lookup(data.classes, character.classId, 'class');
      character.attributes[mainAttribute] = Math.min(
        MAX_RANK,
        character.attributes[mainAttribute] + 1,
      );
    }
    character.health += maxHealth(character) - healthBefore;
  }
  return character.level - before;
}
