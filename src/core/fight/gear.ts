/**
 * Weapons and armour: what each piece a figure wears or holds is worth in a
 * fight. The data is in src/content/data/ (weapons, armour), under the same
 * ids as the pieces of an outfit (appearance.ts), so whatever the 3D side
 * shows is what the rules count.
 *
 * Depends on: schema.ts (Zod), ids.ts, appearance.ts.
 */
import { OUTFIT_SLOTS, type Outfit, type OutfitSlot } from '../appearance';
import { nameSchema } from '../ids';
import { z } from '../schema';

/** Schema for the id of a piece of an outfit, e.g. "heaterShield". */
export const pieceIdSchema = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9]{0,63}$/, 'Use the id of a piece, such as "heaterShield"');

/** What a weapon does to a body. Decides the injury it can leave. */
export const HARMS = ['cut', 'stab', 'crush', 'bite', 'burn'] as const;

const percent = z.int().min(0).max(100);

/** Schema for one weapon. */
export const weaponSchema = z
  .strictObject({
    id: pieceIdSchema.describe('The id of the piece that shows it, e.g. "longsword".'),
    name: nameSchema.describe('Name shown to the player.'),
    skill: z.enum(['melee', 'archery']).describe('The skill it is used with.'),
    graceful: z
      .boolean()
      .describe('Light and quick: Grace counts instead of Might, if it is higher.'),
    hands: z.union([z.literal(1), z.literal(2)]).describe('How many hands it takes.'),
    power: z.int().min(1).max(30).describe('Damage before skill is added and armour is taken off.'),
    pierce: z.int().min(0).max(10).describe('How much armour it ignores.'),
    reach: z
      .number()
      .min(1)
      .max(4)
      .describe('How far it strikes, in metres, from the middle of one body to the next.'),
    range: z
      .strictObject({
        good: z.number().min(2).max(60).describe('Up to here it shoots at its best, in metres.'),
        far: z.number().min(2).max(90).describe('The farthest it shoots at all, in metres.'),
      })
      .nullable()
      .describe('How far it shoots. Null for a weapon that only strikes.'),
    parry: z.int().min(0).max(5).describe('Added to the defence of whoever holds it ready.'),
    harm: z.enum(HARMS).describe('What it does to a body.'),
    bleeds: percent.describe('The chance that a wound from it bleeds, in percent.'),
    topples: percent.describe('The chance that a hit knocks someone down, in percent.'),
    ignites: z
      .boolean()
      .optional()
      .describe('Whether it sets fire to the ground where it lands, hit or miss.'),
    light: z.boolean().describe('Whether it burns, and lights up whoever carries it.'),
    weight: z.number().min(0).max(20).describe('Weight in kilograms.'),
    natural: z.boolean().describe('Part of a body, such as teeth. Nobody can pick it up.'),
  })
  .describe('Something to fight with.');
/** Something to fight with. */
export type Weapon = z.infer<typeof weaponSchema>;

/** Schema for one piece of armour, or a shield. */
export const armourSchema = z
  .strictObject({
    id: pieceIdSchema.describe('The id of the piece that shows it, e.g. "gambeson".'),
    name: nameSchema.describe('Name shown to the player.'),
    slot: z.enum(OUTFIT_SLOTS).describe('Where it is worn. Shields are held in the off hand.'),
    armour: z
      .number()
      .min(0)
      .max(6)
      .multipleOf(0.5)
      .describe('Taken off every hit. The halves of all pieces are added up, then rounded down.'),
    defence: z
      .int()
      .min(0)
      .max(8)
      .describe('Added to defence while it is held: each point makes hitting 3% harder.'),
    weight: z.number().min(0).max(40).describe('Weight in kilograms. Slows, and drags in water.'),
  })
  .describe('Something that keeps a body whole.');
/** Something that keeps a body whole. */
export type Armour = z.infer<typeof armourSchema>;

/** Schema for what is in someone's hands. */
export const gripSchema = z.strictObject({
  main: pieceIdSchema.nullable().describe('The weapon in the main hand; null for bare fists.'),
  off: pieceIdSchema.nullable().describe('The shield or second weapon in the off hand.'),
});
/** What is in someone's hands. */
export type Grip = z.infer<typeof gripSchema>;

/** The weapon of whoever holds none. */
export const FISTS = 'fists';
/** What a knife on a belt can be drawn as. Every other belt piece stays there. */
const BELT_SLOTS: readonly OutfitSlot[] = ['belt1', 'belt2', 'belt3'];

/** The gear data. */
export interface GearData {
  readonly weapons: Readonly<Record<string, Weapon>>;
  readonly armour: Readonly<Record<string, Armour>>;
}

/** An entry, or undefined. Ids come from saves, so only a table's own entries count. */
function own<T>(table: Readonly<Record<string, T>>, id: string | undefined): T | undefined {
  return id !== undefined && Object.hasOwn(table, id) ? table[id] : undefined;
}

/**
 * The ways someone can hold what they carry, the usual one first. A bow is
 * carried in the off hand of an outfit but takes both; whatever cannot be held
 * with it is another grip, and so is a knife on the belt.
 */
export function gripsOf(outfit: Outfit, data: GearData): Grip[] {
  const main = own(data.weapons, outfit.mainHand?.piece);
  const offId = outfit.offHand?.piece;
  const off = own(data.weapons, offId);
  const shield = own(data.armour, offId);
  const grips: Grip[] = [];
  if (off?.hands === 2) grips.push({ main: off.id, off: null });
  if (main) {
    const second = main.hands === 1 && off?.hands !== 2 ? (off?.id ?? shield?.id ?? null) : null;
    grips.push({ main: main.id, off: second });
  } else if (off?.hands === 1 || shield) {
    grips.push({ main: off?.id ?? null, off: shield?.id ?? null });
  }
  for (const slot of BELT_SLOTS) {
    const knife = own(data.weapons, outfit[slot]?.piece);
    if (knife && !grips.some((g) => g.main === knife.id)) {
      grips.push({ main: knife.id, off: shield?.id ?? null });
    }
  }
  return grips.length > 0 ? grips : [{ main: null, off: null }];
}

/** The armour and weight of everything worn, without what is held. */
export function armourWorn(outfit: Outfit, data: GearData): { armour: number; weight: number } {
  let armour = 0;
  let weight = 0;
  for (const slot of OUTFIT_SLOTS) {
    if (slot === 'mainHand' || slot === 'offHand') continue;
    const piece = own(data.armour, outfit[slot]?.piece);
    armour += piece?.armour ?? 0;
    weight += piece?.weight ?? 0;
  }
  return { armour: Math.floor(armour), weight };
}

/** The weapon in the main hand of a grip. */
export function mainWeapon(grip: Grip, data: GearData): Weapon {
  const weapon = own(data.weapons, grip.main ?? FISTS);
  if (!weapon) throw new Error(`Unknown weapon "${grip.main ?? FISTS}".`);
  return weapon;
}

/** The second weapon of a grip, if there is one. */
export function offWeapon(grip: Grip, data: GearData): Weapon | undefined {
  return own(data.weapons, grip.off ?? undefined);
}

/** What the things in someone's hands add to their defence. */
export function defenceHeld(
  grip: Grip,
  data: GearData,
): { shield: Armour | undefined; parry: number } {
  return {
    shield: own(data.armour, grip.off ?? undefined),
    parry: Math.max(mainWeapon(grip, data).parry, offWeapon(grip, data)?.parry ?? 0),
  };
}
