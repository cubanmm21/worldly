/**
 * The state of a fight: plain data, checked by a schema, so that a game can be
 * saved in the middle of one. Also the questions every rule asks about it.
 *
 * Only `act` (acting.ts) and `beginFight` (turns.ts) make a new state; nobody
 * changes one in place from outside.
 *
 * Depends on: schema.ts (Zod), ids.ts, attributes.ts, dice.ts (type), the data
 * schemas, conditions.ts, and field.ts of this folder; events.ts (type).
 */
import { ATTRIBUTES, SKILLS } from '../attributes';
import type { Dice } from '../dice';
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';
import type { Ability } from './abilities';
import { CONDITIONS, type ConditionId } from './conditions';
import { battleStateSchema, type Battle } from './battleData';
import type { FightEvent } from './events';
import { apart, type Battlefield, type Spot } from './field';
import type { Foe } from './foes';
import { bareGround, groundSchema } from './ground';
import type { PropKind } from './props';
import { gripSchema, mainWeapon, offWeapon, type GearData, type Grip, type Weapon } from './gear';
import { causeSchema, type Injury } from './injuries';

/** The two sides of a fight. */
export const SIDES = ['party', 'foes'] as const;
/** A side of a fight. */
export type Side = (typeof SIDES)[number];

/** How many of their own turns someone lies bleeding before they die. */
export const BLEED_TURNS = 3;
/** The most fighters in one fight. */
export const MAX_FIGHTERS = 60;

const uint32 = z.int().min(0).max(0xffff_ffff);
const number = z.int().min(-20).max(60);
const spotSchema = z.strictObject({ x: z.number(), z: z.number() });

/** A record with one entry for each of a list of keys. */
function each<K extends string, V extends z.ZodType>(
  keys: readonly K[],
  value: V,
): z.ZodObject<Record<K, V>, z.core.$strict> {
  // Safe: built from every key.
  return z.strictObject(Object.fromEntries(keys.map((k) => [k, value])) as Record<K, V>);
}

/** Schema for someone in a fight. */
export const fighterSchema = z.strictObject({
  id: idSchema.describe('A character of the game, or a made-up id for an enemy.'),
  name: nameSchema,
  side: z.enum(SIDES),
  foeId: idSchema.nullable().describe('The kind of enemy, or null for a character.'),
  hero: z.boolean().describe('The player: may rise once when going down alone.'),
  ally: z
    .boolean()
    .default(false)
    .describe('On the side of the party, but decides for themselves, as enemies do.'),
  proper: z
    .boolean()
    .default(false)
    .describe('Whether their name is their own, not that of a kind.'),
  kept: z
    .boolean()
    .default(false)
    .describe('Someone of a story whom chance cannot kill: they go down, but do not bleed out.'),
  beast: z.boolean().describe('Dies at once instead of being downed.'),
  x: z.number(),
  z: z.number(),
  faceX: z.number().describe('The way they face, as a unit vector. No rule asks; the stage does.'),
  faceZ: z.number(),
  height: z.number().min(0.1).max(10),
  radius: z.number().min(0.1).max(3),
  attributes: each(ATTRIBUTES, z.int().min(1).max(20)),
  bonuses: each(SKILLS, number).describe('Rank, attribute, and traits together.'),
  maxHealth: z.int().min(1).max(1000),
  health: z.int().min(0).max(1000),
  armour: z.int().min(0).max(40),
  weight: z.number().min(0).max(200).describe('Kilograms of armour worn.'),
  speed: z.number().min(0).max(40).describe('Metres of movement each turn.'),
  grips: z.array(gripSchema).min(1).max(6).describe('The ways to hold what they carry.'),
  grip: z.int().min(0).describe('Which of the grips is in their hands now.'),
  stamina: z.int().min(0).max(60),
  maxStamina: z.int().min(0).max(60),
  abilities: z.array(idSchema).max(20),
  bandages: z.int().min(0).max(99),
  draughts: z.int().min(0).max(99).describe('Healing draughts.'),
  movement: z.number().min(0).max(200).describe('Metres left this turn.'),
  action: z.boolean().describe('Whether this turn still has its action.'),
  quick: z.boolean().describe('Whether this turn still has its quick action.'),
  reaction: z.boolean().describe('Whether they can still strike someone who leaves their reach.'),
  conditions: z
    .array(z.strictObject({ id: z.enum(CONDITIONS), turns: z.int().min(1).max(99) }))
    .max(CONDITIONS.length)
    .describe('What holds for them, and for how many more of their own turns.'),
  state: z.enum(['standing', 'downed', 'dead', 'yielded', 'escaped']),
  bleedTurns: z.int().min(0).max(BLEED_TURNS).describe('Turns left before a downed one dies.'),
  steadied: z.boolean().describe('Whether a downed one has stopped bleeding out.'),
  rose: z.boolean().describe('Whether the hero has already risen in this fight.'),
  lastHurt: causeSchema.nullable().describe('What hurt them last.'),
});
/** Someone in a fight. */
export type Fighter = z.infer<typeof fighterSchema>;

/** How a fight can end, as the party sees it. */
export const ENDINGS = ['won', 'lost', 'fled', 'yielded', 'parted'] as const;

const knownSchema = z
  .array(z.strictObject({ id: idSchema, x: z.number(), z: z.number() }))
  .max(MAX_FIGHTERS);

/** Schema for a whole fight. */
export const fightSchema = z
  .strictObject({
    rng: z.tuple([uint32, uint32, uint32, uint32]).readonly().describe('The state of the dice.'),
    centre: spotSchema.describe('The middle of the battlefield.'),
    dark: z.boolean().describe('Whether it is night.'),
    round: z.int().min(1),
    order: z.array(idSchema).min(2).max(MAX_FIGHTERS).describe('Who acts after whom.'),
    turn: z.int().min(0).describe('Whose turn it is, as a place in the order.'),
    fighters: z.array(fighterSchema).min(2).max(MAX_FIGHTERS),
    known: z
      .strictObject({ party: knownSchema, foes: knownSchema })
      .describe('Where each side last saw each of its enemies.'),
    ground: groundSchema
      .default(bareGround)
      .describe('What the fight has changed about its ground.'),
    battle: battleStateSchema
      .nullable()
      .default(null)
      .describe('How far the battle has got that a story tells, or null for any other fight.'),
    quietRounds: z.int().min(0).describe('Rounds since anyone was last hurt.'),
    hurtThisRound: z.boolean(),
    ending: z
      .strictObject({
        kind: z.enum(ENDINGS),
        robbed: z.boolean().describe('Lost to someone who would rather rob than kill.'),
      })
      .nullable()
      .describe('How it ended, or null while it goes on.'),
  })
  .refine(
    (f) =>
      f.turn < f.order.length &&
      new Set(f.order).size === f.order.length &&
      f.order.length === f.fighters.length &&
      f.fighters.every((one) => f.order.includes(one.id) && one.grip < one.grips.length),
    'The order of the fight does not match its fighters.',
  )
  .describe('A fight under way.');
/** A fight under way. */
export type Fight = z.infer<typeof fightSchema>;

/** The game data that fights need. `GameContent` has all of it. */
export interface FightContent extends GearData {
  readonly foes: Readonly<Record<string, Foe>>;
  readonly abilities: Readonly<Record<string, Ability>>;
  readonly injuries: Readonly<Record<string, Injury>>;
  /** Things on a battlefield that a fight can change. */
  readonly props: Readonly<Record<string, PropKind>>;
  /** Fights that a story tells. */
  readonly battles: Readonly<Record<string, Battle>>;
}

/** Everything needed to ask about a fight: its state, the ground, and the data. */
export interface Bout {
  readonly fight: Fight;
  readonly field: Battlefield;
  readonly content: FightContent;
}

/** A bout while an action is worked out: a private copy, the dice, and what has happened. */
export interface Fray extends Bout {
  readonly dice: Dice;
  readonly events: FightEvent[];
}

/** A fighter by id. Throws if there is none. */
export function fighterOf(fight: Fight, id: string): Fighter {
  const found = fight.fighters.find((f) => f.id === id);
  if (!found) throw new Error(`Nobody called "${id}" is in this fight.`);
  return found;
}

/** Whose turn it is. */
export function currentFighter(fight: Fight): Fighter {
  // Safe: the schema keeps `turn` inside the order.
  return fighterOf(fight, fight.order[fight.turn] as string);
}

/** The other side. */
export function otherSide(side: Side): Side {
  return side === 'party' ? 'foes' : 'party';
}

/** Those of a side who are on their feet. */
export function standing(fight: Fight, side: Side): Fighter[] {
  return fight.fighters.filter((f) => f.side === side && f.state === 'standing');
}

/** Whether the player decides for a fighter, rather than a mind. */
export function isPlayed(fighter: Fighter): boolean {
  return fighter.side === 'party' && !fighter.ally;
}

/** Whether a condition holds for a fighter. */
export function has(fighter: Fighter, condition: ConditionId): boolean {
  return fighter.conditions.some((c) => c.id === condition);
}

/** What a fighter has in their hands now. */
export function gripOf(fighter: Fighter): Grip {
  // Safe: the schema keeps `grip` inside the list.
  return fighter.grips[fighter.grip] as Grip;
}

/** The weapon a fighter would strike with. Undefined for an off hand without one. */
export function weaponOf(
  content: GearData,
  fighter: Fighter,
  hand: 'main' | 'off' = 'main',
): Weapon | undefined {
  return hand === 'main'
    ? mainWeapon(gripOf(fighter), content)
    : offWeapon(gripOf(fighter), content);
}

/** Whether a fighter carries fire, and so can be seen at night. */
export function carriesLight(content: GearData, fighter: Fighter): boolean {
  const grip = gripOf(fighter);
  return mainWeapon(grip, content).light || (offWeapon(grip, content)?.light ?? false);
}

/** Whether a fighter could act now if it were their turn. */
export function isAble(fighter: Fighter): boolean {
  return fighter.state === 'standing' && !has(fighter, 'stunned');
}

/** Whether a spot is within a fighter's reach with a weapon. */
export function withinReach(fighter: Spot, weapon: Weapon, target: Spot): boolean {
  return apart(fighter, target) <= weapon.reach + REACH_SLACK;
}
/** Forgives rounding when someone walks exactly into reach. */
const REACH_SLACK = 0.01;

/** The first thing in a loaded fight that this version of the game does not have. */
export function brokenFightReference(fight: Fight, content: FightContent): string | undefined {
  const knows = (table: object, id: string | null): boolean =>
    id === null || Object.hasOwn(table, id);
  for (const f of fight.fighters) {
    if (!knows(content.foes, f.foeId)) return `the enemy "${f.foeId}"`;
    for (const { main, off } of f.grips) {
      if (!knows(content.weapons, main)) return `the weapon "${main}"`;
      if (!knows(content.weapons, off) && !knows(content.armour, off)) return `the gear "${off}"`;
    }
    const ability = f.abilities.find((id) => !knows(content.abilities, id));
    if (ability !== undefined) return `the ability "${ability}"`;
  }
  const prop = fight.ground.props.find((p) => !knows(content.props, p.kind));
  if (prop) return `the thing "${prop.kind}"`;
  if (fight.battle && !knows(content.battles, fight.battle.id)) {
    return `the battle "${fight.battle.id}"`;
  }
  return undefined;
}
