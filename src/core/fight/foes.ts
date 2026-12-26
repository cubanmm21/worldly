/**
 * Foes: the kinds of enemies there are, as data (src/content/data/foes.json).
 * People wear and hold the same pieces as anyone, so their gear counts by the
 * same rules; beasts have teeth and a hide instead.
 *
 * Depends on: schema.ts (Zod), ids.ts, appearance.ts, attributes.ts, gear.ts.
 */
import { OUTFIT_SLOTS, wornSchema } from '../appearance';
import { ATTRIBUTES, skillSchema } from '../attributes';
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';
import { pieceIdSchema } from './gear';

/** What someone does in a fight beyond striking at whoever is nearest. */
export const ROLES = ['line', 'shield', 'archer', 'surgeon', 'burner', 'drummer'] as const;

/** Schema for one kind of enemy, or of a friend who fights by themselves. */
export const foeSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "bandit-archer".'),
    name: nameSchema.describe('Name shown to the player.'),
    description: z
      .string()
      .min(1)
      .max(300)
      .describe('A sentence or two for the player, saying only what can be seen.'),
    kind: z
      .enum(['person', 'beast', 'creature'])
      .describe(
        'People and creatures are downed and may yield; a beast that goes down is dead. Only people can rob or be talked to.',
      ),
    attributes: z
      .strictObject(
        // Safe: built from every attribute.
        Object.fromEntries(ATTRIBUTES.map((a) => [a, z.int().min(1).max(10)])) as Record<
          (typeof ATTRIBUTES)[number],
          z.ZodInt
        >,
      )
      .describe('The six attributes, as characters have them.'),
    skills: z
      .partialRecord(skillSchema, z.int().min(1).max(10))
      .describe('Skill ranks. Those left out are 0.'),
    health: z.int().min(1).max(400).describe('Health when unhurt.'),
    speed: z.number().min(2).max(20).describe('Metres it moves in a turn, before its load.'),
    height: z.number().min(0.3).max(4).describe('Height of the body in metres.'),
    radius: z.number().min(0.2).max(1.5).describe('Half the width of the body in metres.'),
    outfit: z
      .partialRecord(z.enum(OUTFIT_SLOTS), wornSchema)
      .describe('What it wears and holds, as pieces of a figure. Empty for beasts.'),
    natural: pieceIdSchema
      .nullable()
      .describe('The weapon that is part of its body, such as "jaws". Null for people.'),
    hide: z.int().min(0).max(10).describe('Armour that is part of its body.'),
    nerve: z
      .int()
      .min(0)
      .max(100)
      .describe('How long it stays when losing: 0 runs at the first blood, 100 never.'),
    cunning: z
      .int()
      .min(0)
      .max(100)
      .describe('How well it picks what to do: 100 always takes what it thinks best.'),
    role: z
      .enum(ROLES)
      .optional()
      .describe(
        '"line" fights like anyone, and is what all are who have none. "shield" stays by weaker friends, "archer" keeps farther away, "surgeon" helps the fallen first, "burner" throws fire but not at friends, and while a "drummer" drums none of their side runs.',
      ),
    abilities: z
      .array(idSchema)
      .max(6)
      .optional()
      .describe('What they have learned, from abilities.json.'),
    carries: z
      .strictObject({
        bandages: z.int().min(0).max(20).optional(),
        draughts: z.int().min(0).max(20).optional(),
      })
      .optional()
      .describe('What they have with them to help the hurt.'),
    leader: z.boolean().describe('Others of its side stand firmer while it stands.'),
    fearsFire: z.boolean().describe('Whether it keeps away from anyone who carries fire.'),
    robs: z.boolean().describe('Whether it would rather rob a beaten hero than kill them.'),
    xp: z.int().min(0).max(1000).describe('Experience for beating it.'),
  })
  .describe('A kind of enemy.');
/** A kind of enemy. */
export type Foe = z.infer<typeof foeSchema>;
