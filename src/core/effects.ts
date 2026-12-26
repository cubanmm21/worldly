/**
 * Effects: what a choice or passage changes in the game. They are data,
 * written in scene files, and applied in order. What touches one person, such as
 * a wound, touches whoever is acting: the one who leads the conversation.
 *
 * To add an effect: add it to `effectSchema`, then handle it in `applyEffect`
 * (TypeScript reports an error until it is handled).
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts, party.ts, passTime.ts;
 * turn.ts (the turn being played).
 */
import {
  gainXp,
  lookup,
  maxHealth,
  PLAYER_ID,
  practise,
  SKILL_INFO,
  skillSchema,
  takeFirstCalling,
  type Character,
} from './character';
import { idSchema } from './ids';
import { partyMembers, speakerOf } from './party';
import { passTime } from './passTime';
import { advanceQuest, doneTask, endQuest, ENDINGS, questOf, startQuest } from './questLog';
import { tagged, z } from './schema';
import { notice, type Turn } from './turn';

/** Schema for one effect. */
export const effectSchema = tagged('an effect', [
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
      .describe('Progress in a skill for the speaker.'),
  }),
  z.strictObject({
    health: z
      .int()
      .min(-100)
      .max(100)
      .describe('Heal or hurt the speaker. A scene can never kill: health stops at 1.'),
  }),
  z.strictObject({
    startQuest: idSchema.describe('Begins this quest, unless it began before.'),
  }),
  z.strictObject({
    advanceQuest: idSchema.describe('Moves this quest on, and begins it first if need be.'),
    to: idSchema.describe('The stage. A quest never goes back, so an earlier one does nothing.'),
  }),
  z.strictObject({
    doneTask: idSchema.describe('This optional task is done.'),
    of: idSchema.describe('The quest it belongs to.'),
  }),
  z.strictObject({
    endQuest: idSchema.describe('This quest is over.'),
    as: z.enum(ENDINGS).describe('How. "done" also brings its reward.'),
  }),
  z.strictObject({
    becomeClass: idSchema.describe('The speaker, still a Wanderer, takes up this base class.'),
  }),
  z.strictObject({ hours: z.int().min(1).max(200).describe('Let time pass.') }),
]);

/** One effect. */
export type Effect = z.infer<typeof effectSchema>;

/** Applies a list of effects in order, for whoever is acting. A missing list does nothing. */
export function applyEffects(
  turn: Turn,
  effects: readonly Effect[] | undefined,
  who: Character = speakerOf(turn.state),
): void {
  for (const effect of effects ?? []) applyEffect(turn, effect, who);
}

/** How a notice names someone: the hero is "you". */
const tell = ({ id, givenName }: Character, you: string, they: string): string =>
  id === PLAYER_ID ? `You ${you}` : `${givenName} ${they}`;

/** Applies one effect to the turn's draft state. */
function applyEffect(turn: Turn, effect: Effect, who: Character): void {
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
    const { skill, amount } = effect.practise;
    if (practise(who, skill, amount)) {
      const whose = who.id === PLAYER_ID ? 'Your' : `${who.givenName}'s`;
      notice(turn, `${whose} ${SKILL_INFO[skill].name} is now ${who.skills[skill].rank}.`);
    }
  } else if ('health' in effect) {
    const before = who.health;
    who.health = Math.max(Math.min(1, before), Math.min(maxHealth(who), before + effect.health));
    const change = who.health - before;
    if (change > 0) notice(turn, `${tell(who, 'recover', 'recovers')} ${change} health.`);
    if (change < 0) notice(turn, `${tell(who, 'lose', 'loses')} ${-change} health.`);
  } else if ('becomeClass' in effect) {
    takeFirstCalling(turn.content, who, effect.becomeClass);
    const { name } = lookup(turn.content.classes, effect.becomeClass, 'class');
    notice(turn, `${tell(who, 'are', 'is')} now a ${name}.`);
  } else if ('startQuest' in effect || 'advanceQuest' in effect) {
    const reached =
      'startQuest' in effect
        ? startQuest(turn, effect.startQuest, who.id)
        : advanceQuest(turn, effect.advanceQuest, effect.to, who.id);
    for (const stage of reached) applyEffects(turn, stage.effects, who);
  } else if ('doneTask' in effect) {
    if (!doneTask(turn, effect.of, effect.doneTask)) return;
    const task = questOf(turn.content, effect.of).optional?.find((t) => t.id === effect.doneTask);
    applyEffects(turn, task?.effects, who);
  } else if ('endQuest' in effect) {
    if (!endQuest(turn, effect.endQuest, effect.as) || effect.as !== 'done') return;
    applyEffects(turn, questOf(turn.content, effect.endQuest).reward, who);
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
