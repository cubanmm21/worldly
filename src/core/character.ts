/**
 * Characters: attributes, skills, classes, backgrounds, and traits; making a
 * character; skill tests; and growth. The rules are in
 * docs/design/characters.md. The player and every recruit use this model.
 *
 * Class, background, and trait data is in src/content/data/, validated with
 * the schemas here and passed in, because core never imports content.
 *
 * Depends on: schema.ts (Zod), ids.ts, dice.ts, appearance.ts.
 */
import { appearanceSchema, type Appearance } from './appearance';
import type { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import { z } from './schema';

/** The six attributes. */
export const ATTRIBUTES = ['might', 'grace', 'grit', 'wits', 'will', 'charm'] as const;
/** An attribute ID. */
export type Attribute = (typeof ATTRIBUTES)[number];
/** Schema for an attribute ID. */
export const attributeSchema = z.enum(ATTRIBUTES);

/** What each attribute is called and covers, for the screens. */
export const ATTRIBUTE_INFO: Readonly<Record<Attribute, { name: string; about: string }>> = {
  might: { name: 'Might', about: 'Strength of arm. Heavy blows and heavy loads.' },
  grace: { name: 'Grace', about: 'Quickness and balance. Aim, speed, and soft steps.' },
  grit: { name: 'Grit', about: 'Toughness. Health, and enduring the road.' },
  wits: { name: 'Wits', about: 'A sharp mind. Healing, learning, and noticing.' },
  will: { name: 'Will', about: 'Resolve. Courage, and holding up under strain.' },
  charm: { name: 'Charm', about: 'Presence. Persuading, bargaining, and leading.' },
};

/** The eight skills. */
export const SKILLS = [
  'melee',
  'archery',
  'athletics',
  'stealth',
  'survival',
  'medicine',
  'persuasion',
  'lore',
] as const;
/** A skill ID. */
export type Skill = (typeof SKILLS)[number];
/** Schema for a skill ID. */
export const skillSchema = z.enum(SKILLS);

/** What each skill is called and covers, and the attribute added to its tests. */
export const SKILL_INFO: Readonly<
  Record<Skill, { name: string; attribute: Attribute; about: string }>
> = {
  melee: { name: 'Melee', attribute: 'might', about: 'Fighting hand to hand.' },
  archery: { name: 'Archery', attribute: 'grace', about: 'Bows, crossbows, and throwing.' },
  athletics: { name: 'Athletics', attribute: 'might', about: 'Climbing, swimming, running.' },
  stealth: { name: 'Stealth', attribute: 'grace', about: 'Hiding, sneaking, light fingers.' },
  survival: { name: 'Survival', attribute: 'grit', about: 'Foraging, tracking, and weather.' },
  medicine: { name: 'Medicine', attribute: 'wits', about: 'Treating wounds and sickness.' },
  persuasion: { name: 'Persuasion', attribute: 'charm', about: 'Talking people round.' },
  lore: { name: 'Lore', attribute: 'wits', about: 'Letters, law, history, and faith.' },
};

/** The highest an attribute or skill can go. */
export const MAX_RANK = 10;
/** Every attribute starts here. */
export const BASE_ATTRIBUTE = 3;
/** Points a new character spends on attributes. */
export const CREATION_POINTS = 6;
/** The highest an attribute can be raised with creation points. */
export const MAX_CREATION_ATTRIBUTE = 6;
/** How many traits a character has. */
export const TRAIT_COUNT = 2;
/** The highest level. */
export const MAX_LEVEL = 20;

/** The ID of the player's own character. */
export const PLAYER_ID = 'player';

const rank = z.int().min(0).max(MAX_RANK);
const text = z.string().min(1).max(600);

/** The tiers of classes, from the ones anyone can start as to the rarest. */
export const CLASS_TIERS = ['base', 'advanced', 'regional'] as const;

/** Schema for one class. */
export const classSchema = z
  .strictObject({
    id: idSchema.describe('Unique class ID, e.g. "samurai".'),
    name: nameSchema.describe('Name shown to the player.'),
    tier: z
      .enum(CLASS_TIERS)
      .describe('Base classes can be started as; advanced and regional ones are learned later.'),
    from: z
      .array(idSchema)
      .min(1)
      .max(2)
      .optional()
      .describe('The classes that must be practised first. Left out for base classes.'),
    cultureId: idSchema
      .optional()
      .describe('For a regional class: the culture whose masters teach it.'),
    description: text.describe('A sentence or two for the character creation screen.'),
    mainAttribute: attributeSchema.describe(
      'Starts one higher, and grows with every second level.',
    ),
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
  name: nameSchema,
  cultureId: idSchema.describe('The homeland.'),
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
});
/** A person: the player, or someone they meet. */
export type Character = z.infer<typeof characterSchema>;

/** The class, background, and trait data the rules need. */
export interface CharacterData {
  readonly classes: Readonly<Record<string, CharacterClass>>;
  readonly backgrounds: Readonly<Record<string, Background>>;
  readonly traits: Readonly<Record<string, Trait>>;
}

/** What is needed to make a character. */
export interface CharacterChoices {
  readonly id: string;
  readonly name: string;
  readonly cultureId: string;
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

/** The classes a new character can start as. The others are learned in the world. */
export function startingClasses(data: CharacterData): CharacterClass[] {
  return Object.values(data.classes).filter((c) => c.tier === 'base');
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
  if (spent !== CREATION_POINTS) return `Spend exactly ${CREATION_POINTS} attribute points.`;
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
  if (!startingClasses(data).some((c) => c.id === choices.classId)) {
    return 'That class must be learned from a master.';
  }
  lookup(data.backgrounds, choices.backgroundId, 'background');
  return undefined;
}

/** Makes a level 1 character. Throws a RangeError if the choices break a rule. */
export function createCharacter(data: CharacterData, choices: CharacterChoices): Character {
  const problem = problemWithChoices(data, choices);
  if (problem !== undefined) throw new RangeError(problem);
  const characterClass = lookup(data.classes, choices.classId, 'class');
  const background = lookup(data.backgrounds, choices.backgroundId, 'background');

  const attributes = Object.fromEntries(
    ATTRIBUTES.map((a) => [
      a,
      BASE_ATTRIBUTE + choices.points[a] + (a === characterClass.mainAttribute ? 1 : 0),
    ]),
  ) as Record<Attribute, number>; // Safe: built from every attribute.
  const skills = Object.fromEntries(
    SKILLS.map((s) => [
      s,
      { rank: (characterClass.skills[s] ?? 0) + (background.skills[s] ?? 0), progress: 0 },
    ]),
  ) as Character['skills']; // Safe: built from every skill.

  const character: Character = {
    id: choices.id,
    name: choices.name,
    cultureId: choices.cultureId,
    classId: choices.classId,
    backgroundId: choices.backgroundId,
    appearance: choices.appearance,
    traits: [...choices.traits],
    attributes,
    skills,
    level: 1,
    xp: 0,
    health: 1,
  };
  character.health = maxHealth(character);
  return character;
}

/** Spends creation points at random, leaning toward a class's main attribute. */
export function randomPoints(dice: Dice, mainAttribute: Attribute): Record<Attribute, number> {
  const points: Record<Attribute, number> = {
    might: 0,
    grace: 0,
    grit: 0,
    wits: 0,
    will: 0,
    charm: 0,
  };
  for (let left = CREATION_POINTS; left > 0;) {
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
export function maxHealth(character: Character): number {
  return 16 + 4 * character.attributes.grit + 4 * (character.level - 1);
}

/** What a character adds to the d20 in a test of a skill: rank, attribute, and traits. */
export function skillBonus(data: CharacterData, character: Character, skill: Skill): number {
  const fromTraits = character.traits.reduce(
    (sum, id) => sum + (lookup(data.traits, id, 'trait').skills[skill] ?? 0),
    0,
  );
  return (
    character.skills[skill].rank + character.attributes[SKILL_INFO[skill].attribute] + fromTraits
  );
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
