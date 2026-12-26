/**
 * The six attributes and eight skills: their IDs and what they are called.
 * On its own so that races, classes, and characters can all use them.
 *
 * Depends on: schema.ts (Zod).
 */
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
