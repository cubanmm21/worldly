/**
 * Effects: what a choice, a passage, a point, or a quest changes in the game.
 * They are data, applied in order by applyEffects.ts. What touches one person,
 * such as a wound, touches whoever is acting: the one who leads the
 * conversation.
 *
 * To add an effect: add it to `effectSchema`, then handle it in applyEffects.ts
 * (TypeScript reports an error until it is handled).
 *
 * Depends on: schema.ts (Zod), ids.ts, attributes.ts, places.ts, questLog.ts.
 */
import { skillSchema } from './attributes';
import { idSchema } from './ids';
import { PLACE_STATES, placeSchema } from './places';
import { ENDINGS } from './questLog';
import { tagged, z } from './schema';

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
  z.strictObject({
    untilHour: z
      .int()
      .min(0)
      .max(23)
      .describe('Let time pass until the clock shows this hour, e.g. 21 for nightfall.'),
  }),
  z.strictObject({
    moveTo: placeSchema.describe('Puts the party at this place, without any time passing.'),
  }),
  z.strictObject({
    hearOf: idSchema.describe('The party is told of this site, so that the map shows it.'),
  }),
  z.strictObject({
    place: idSchema.describe('Changes the state of a settlement or site, by its ID.'),
    becomes: z.enum(PLACE_STATES).describe('How it is from now on.'),
  }),
  z.strictObject({
    device: idSchema.describe('Puts this device of devices.json into another state.'),
    becomes: idSchema.describe('The state. Nothing else happens that its uses would bring.'),
  }),
  z.strictObject({
    fight: idSchema.describe(
      'These guards attack now. Whatever scene is under way goes on after the fight.',
    ),
  }),
  z.strictObject({
    battle: idSchema.describe(
      'This battle of battles.json begins now. If it is not won, it can be called for again, and goes on where it had got to.',
    ),
    way: idSchema.describe('The way it begins.'),
    site: idSchema.describe('Where it is fought: around the middle of this site.'),
  }),
  z.strictObject({
    count: idSchema.describe('Moves this counter.'),
    by: z.int().min(-20).max(20).describe('By how much, up or down. It stays within its limits.'),
  }),
  z.strictObject({
    join: idSchema.describe(
      'This companion joins the party. If it is full, nothing happens: ask for "partyRoom" first.',
    ),
  }),
  z.strictObject({
    leave: idSchema.describe('This companion leaves the party. They can join again.'),
  }),
  z.strictObject({ gear: idSchema.describe('The party gets this. It goes into the pack.') }),
  z.strictObject({
    loseGear: idSchema.describe('It is taken from the party, worn or not.'),
  }),
  z.strictObject({
    bandages: z.int().min(-99).max(99).describe('Bandages to give, or to take if negative.'),
  }),
  z.strictObject({
    draughts: z.int().min(-99).max(99).describe('Draughts to give, or to take if negative.'),
  }),
  z.strictObject({
    evidence: idSchema.describe('This piece of evidence goes into the ledger.'),
  }),
  z.strictObject({
    loseEvidence: idSchema.describe('It is taken out of the ledger again.'),
  }),
  z.strictObject({
    read: idSchema.describe('Opens this paper. It can be read again in the journal.'),
  }),
  z.strictObject({
    film: z
      .string()
      .min(1)
      .max(200)
      .describe('Words between the black bars of a film. Several are shown one after the other.'),
    title: z.string().min(1).max(60).optional().describe('Large words over the picture.'),
    at: placeSchema.optional().describe('What the camera turns to meanwhile.'),
    view: z
      .strictObject({
        from: placeSchema.describe('Where the camera stands.'),
        high: z.number().min(0.3).max(80).describe('How high above the ground there, in metres.'),
        aim: z
          .number()
          .min(-20)
          .max(80)
          .default(1.2)
          .describe('How high above the ground at "at" it looks, in metres.'),
        lens: z
          .number()
          .min(5)
          .max(60)
          .default(28)
          .describe('How much it sees from top to bottom, in degrees. Less brings things nearer.'),
        drift: z
          .number()
          .min(-3)
          .max(3)
          .default(0)
          .describe('How fast it moves to the right meanwhile, in metres a second.'),
      })
      .optional()
      .describe('Where it is seen from. Without it the camera goes slowly around it, from above.'),
    stays: z
      .number()
      .min(1)
      .max(30)
      .optional()
      .describe('Seconds it stays, if longer than it takes to read.'),
    shows: idSchema
      .optional()
      .describe('A tableau for a film (tableaux.json) whose people are in the picture.'),
  }),
  z.strictObject({
    endPrologue: z
      .literal(true)
      .describe('Shows the end of the Prologue. The player may walk on afterwards.'),
  }),
]);

/** One effect. */
export type Effect = z.infer<typeof effectSchema>;
