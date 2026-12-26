/**
 * Makes fighters: from a character and what they wear, or from the data of an
 * enemy. From there on both follow the same rules.
 *
 * Depends on: appearance.ts, attributes.ts, character.ts, and abilities.ts,
 * fight.ts, field.ts, gear.ts of this folder.
 */
import { emptyOutfit, type Outfit } from '../appearance';
import { SKILL_INFO, SKILLS, type Skill } from '../attributes';
import { lookup, maxHealth, skillBonus, type Character, type CharacterData } from '../character';
import { abilitiesOf } from './abilities';
import type { Spot } from './field';
import { BLEED_TURNS, type Fighter, type FightContent, type Side } from './fight';
import { armourWorn, gripsOf } from './gear';

/** Metres a person moves in a turn. */
export const WALK_SPEED = 9;
/** Every so many kilograms of armour take a metre off that. */
const WEIGHT_PER_METRE = 12;
/** Nobody is slowed below this. */
const LEAST_SPEED = 4;
/** Stamina before Will is added. */
const BASE_STAMINA = 6;
/** The usual height of a person, in metres, and half their width. */
const PERSON = { height: 1.75, radius: 0.35 } as const;

/** What a character brings into a fight that their record does not say yet. */
export interface Kit {
  readonly outfit: Outfit;
  /** Their rank in their class. */
  readonly rank?: number;
  readonly bandages?: number;
  readonly draughts?: number;
}

/** The parts that every new fighter starts with. */
const FRESH = {
  ally: false,
  kept: false,
  proper: false,
  faceX: 0,
  faceZ: 1,
  grip: 0,
  movement: 0,
  action: false,
  quick: false,
  reaction: true,
  state: 'standing',
  bleedTurns: BLEED_TURNS,
  steadied: false,
  rose: false,
  lastHurt: null,
} as const;

/** How far someone moves in a turn under a load. */
function speedUnder(speed: number, weight: number): number {
  return Math.max(LEAST_SPEED, speed - Math.floor(weight / WEIGHT_PER_METRE));
}

/** A character as a fighter of the party. `hero` is the player's own character. */
export function characterFighter(
  data: CharacterData & FightContent,
  character: Character,
  kit: Kit,
  spot: Spot,
  hero = false,
): Fighter {
  const { armour, weight } = armourWorn(kit.outfit, data);
  // Safe: built from every skill.
  const bonuses = Object.fromEntries(
    SKILLS.map((s) => [s, skillBonus(data, character, s)]),
  ) as Record<Skill, number>;
  const stamina = BASE_STAMINA + character.attributes.will;
  return {
    ...FRESH,
    id: character.id,
    name: character.name,
    side: 'party',
    foeId: null,
    hero,
    beast: false,
    x: spot.x,
    z: spot.z,
    height: (PERSON.height * character.appearance.height) / 100,
    radius: PERSON.radius,
    attributes: { ...character.attributes },
    bonuses,
    maxHealth: maxHealth(character),
    health: Math.max(1, character.health),
    armour,
    weight,
    speed: speedUnder(WALK_SPEED, weight),
    grips: gripsOf(kit.outfit, data),
    stamina,
    maxStamina: stamina,
    abilities: abilitiesOf(data.abilities, character.classId, kit.rank ?? 1).map((a) => a.id),
    bandages: kit.bandages ?? 0,
    draughts: kit.draughts ?? 0,
    conditions: [],
  };
}

/** An enemy of a kind. `id` must be new in the fight. */
export function foeFighter(
  content: FightContent,
  foeId: string,
  id: string,
  spot: Spot,
  side: Side = 'foes',
): Fighter {
  const foe = lookup(content.foes, foeId, 'enemy');
  // Slots that are not named are empty.
  const outfit = { ...emptyOutfit(), ...foe.outfit };
  const { armour, weight } = armourWorn(outfit, content);
  // Safe: built from every skill.
  const bonuses = Object.fromEntries(
    SKILLS.map((s) => [s, (foe.skills[s] ?? 0) + foe.attributes[SKILL_INFO[s].attribute]]),
  ) as Record<Skill, number>;
  const stamina = BASE_STAMINA + foe.attributes.will;
  return {
    ...FRESH,
    id,
    name: foe.name,
    side,
    foeId,
    hero: false,
    beast: foe.kind === 'beast',
    x: spot.x,
    z: spot.z,
    height: foe.height,
    radius: foe.radius,
    attributes: { ...foe.attributes },
    bonuses,
    maxHealth: foe.health,
    health: foe.health,
    armour: armour + foe.hide,
    weight,
    speed: speedUnder(foe.speed, weight),
    grips: foe.natural === null ? gripsOf(outfit, content) : [{ main: foe.natural, off: null }],
    stamina,
    maxStamina: stamina,
    abilities: [...(foe.abilities ?? [])],
    bandages: foe.carries?.bandages ?? 0,
    draughts: foe.carries?.draughts ?? 0,
    conditions: [],
  };
}
