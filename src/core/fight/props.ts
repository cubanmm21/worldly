/**
 * Props: the kinds of things that can stand on a battlefield and that a fight
 * can change, as data (src/content/data/props.json): shelters that burn, sacks
 * that can be dragged out of the flames, a pen that can be opened. What becomes
 * of them in a fight is in ground.ts.
 *
 * Depends on: schema.ts (Zod), ids.ts.
 */
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';

/** Schema for one kind of thing. */
export const propSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "lean-to". The stage draws it by this.'),
    name: nameSchema.describe('What it is called in a sentence, e.g. "a lean-to".'),
    radius: z.number().min(0.2).max(3).describe('How far it reaches from its middle, in metres.'),
    top: z.number().min(0).max(6).describe('Its top above the ground, in metres. It gives cover.'),
    solid: z.boolean().describe('Whether nobody can walk through it. Burnt things never are.'),
    burns: z
      .int()
      .min(0)
      .max(12)
      .describe('Rounds it burns once it has caught fire. 0 for what cannot burn.'),
    use: z
      .strictObject({
        does: z
          .enum(['save', 'open'])
          .describe(
            '"save" drags it out of reach of any fire. "open" lets out what is inside, which runs through the fight.',
          ),
        word: z.string().min(1).max(30).describe('What the player does, e.g. "Drag to safety".'),
      })
      .optional()
      .describe('What can be done with it, as the action of a turn.'),
  })
  .describe('A kind of thing on a battlefield that a fight can change.');
/** A kind of thing on a battlefield that a fight can change. */
export type PropKind = z.infer<typeof propSchema>;
