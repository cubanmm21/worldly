/**
 * Effects: what a choice or passage changes in the game. They are data,
 * written in scene files, and applied in order.
 *
 * To add an effect: add it to `effectSchema`, then handle it in `applyEffect`
 * (TypeScript reports an error until it is handled).
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts, party.ts, passTime.ts;
 * turn.ts (the turn being played).
 */
import {
  gainXp,
  maxHealth,
  practise,
  SKILL_INFO,
  skillSchema,
  takeFirstCalling,
} from './character';
import { idSchema } from './ids';
import { partyMembers, playerOf } from './party';
import { passTime } from './passTime';
import { z } from './schema';
import { notice, type Turn } from './turn';

/** Schema for one effect. */
export const effectSchema = z.union([
  z.strictObject({ setFlag: idSchema.describe('Remember something, for conditions to check.') }),
  z.strictObject({ clearFlag: idSchema.describe('Forget a flag.') }),
  z.strictObject({
    silver: z.int().min(-10000).max(10000).describe('Gain money, or lose it (never below 0).'),
  }),
  z.strictObject({
    xp: z.int().min(1).max(1000).describe('Experience for everyone in the party.'),
  }),
  z.strictObject({
    practise: z
      .strictObject({ skill: skillSchema, amount: z.int().min(1).max(20) })
      .describe('Progress in a skill for the player.'),
  }),
  z.strictObject({
    health: z
      .int()
      .min(-100)
      .max(100)
      .describe('Heal or hurt the player. A scene can never kill: health stops at 1.'),
  }),
  z.strictObject({
    becomeClass: idSchema.describe('The player, still a Wanderer, takes up this base class.'),
  }),
  z.strictObject({ hours: z.int().min(1).max(200).describe('Let time pass.') }),
]);

/** One effect. */
export type Effect = z.infer<typeof effectSchema>;

/** Applies a list of effects in order. A missing list does nothing. */
export function applyEffects(turn: Turn, effects: readonly Effect[] | undefined): void {
  for (const effect of effects ?? []) applyEffect(turn, effect);
}

/** Applies one effect to the turn's draft state. */
function applyEffect(turn: Turn, effect: Effect): void {
  const { state } = turn;
  if ('setFlag' in effect) {
    state.flags[effect.setFlag] = state.hour;
  } else if ('clearFlag' in effect) {
    // Flags are a plain record in the save, so forgetting one removes its key.
    state.flags = Object.fromEntries(
      Object.entries(state.flags).filter(([flag]) => flag !== effect.clearFlag),
    );
  } else if ('silver' in effect) {
    const change = Math.max(effect.silver, -state.silver);
    state.silver += change;
    if (change > 0) notice(turn, `You gain ${change} silver.`);
    if (change < 0) notice(turn, `You lose ${-change} silver.`);
  } else if ('xp' in effect) {
    awardXp(turn, effect.xp);
  } else if ('practise' in effect) {
    const player = playerOf(state);
    const { skill, amount } = effect.practise;
    if (practise(player, skill, amount)) {
      notice(turn, `Your ${SKILL_INFO[skill].name} is now ${player.skills[skill].rank}.`);
    }
  } else if ('health' in effect) {
    const player = playerOf(state);
    const before = player.health;
    player.health = Math.max(
      Math.min(1, before),
      Math.min(maxHealth(player), before + effect.health),
    );
    if (player.health > before) notice(turn, `You recover ${player.health - before} health.`);
    if (player.health < before) notice(turn, `You lose ${before - player.health} health.`);
  } else if ('becomeClass' in effect) {
    takeFirstCalling(turn.content, playerOf(state), effect.becomeClass);
    notice(turn, `You are now a ${turn.content.classes[effect.becomeClass]?.name}.`);
  } else if ('hours' in effect) {
    passTime(turn, effect.hours);
  } else {
    unknownEffect(effect);
  }
}

/** Gives everyone in the party experience, and announces new levels. */
export function awardXp(turn: Turn, amount: number): void {
  for (const member of partyMembers(turn.state)) {
    if (gainXp(turn.content, member, amount) > 0) {
      notice(turn, `${member.name} reaches level ${member.level}.`);
    }
  }
}

/** Makes `applyEffect` exhaustive: TypeScript reports an error here if one is not handled. */
function unknownEffect(effect: never): never {
  throw new Error(`Unknown effect: ${JSON.stringify(effect)}`);
}
