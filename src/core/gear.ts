/**
 * Gear: things to wear and to hold that the party has found or been given.
 * What nobody wears is in the pack. Over what someone set out in, they wear
 * what they were given; taking it off brings back their own. Pieces and what
 * they are worth in a fight are in fight/gear.ts.
 *
 * Depends on: schema.ts (Zod), ids.ts, appearance.ts, party.ts, turn.ts;
 * character.ts, content.ts, and state.ts (types).
 */
import {
  emptyOutfit,
  OUTFIT_SLOTS,
  startingOutfit,
  wornSchema,
  type Outfit,
  type OutfitSlot,
} from './appearance';
import type { Character } from './character';
import type { GameContent } from './content';
import { idSchema, nameSchema } from './ids';
import { memberOf, partyMembers } from './party';
import { z } from './schema';
import type { GameState } from './state';
import type { Turn } from './turn';

/** The most of one kind that a pack holds. */
const MOST_OF_ONE = 99;

/** Schema for one thing to wear or hold. */
export const gearSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "calts-knife".'),
    name: nameSchema.describe('Name shown to the player.'),
    about: z.string().min(1).max(200).describe('A sentence about it: what can be seen.'),
    slot: z.enum(OUTFIT_SLOTS).describe('Where it is worn.'),
    worn: wornSchema.describe('The piece and its colours, as in an outfit.'),
  })
  .describe('Something to wear or to hold.');
/** Something to wear or to hold. */
export type Gear = z.infer<typeof gearSchema>;

/** Schema for the pack: how many of each thing nobody wears. */
export const packSchema = z.record(idSchema, z.int().min(1).max(MOST_OF_ONE));

/** Everything a member of the party wears and holds. */
export function outfitOf(content: GameContent, character: Character): Outfit {
  const { id, classId, cultureId, appearance, worn } = character;
  const resident = Object.hasOwn(content.residents, id) ? content.residents[id] : undefined;
  const outfit = resident
    ? { ...emptyOutfit(), ...resident.outfit }
    : startingOutfit(classId, cultureId, appearance.cloth);
  for (const slot of OUTFIT_SLOTS) {
    const gear = content.gear[worn[slot] ?? ''];
    if (gear) outfit[slot] = gear.worn;
  }
  return outfit;
}

/** Puts something into the pack. */
export function gain({ pack }: GameState, gearId: string): void {
  pack[gearId] = Math.min(MOST_OF_ONE, (pack[gearId] ?? 0) + 1);
}

/** Takes something out of the pack. Returns whether it was there. */
function takeOut(state: GameState, gearId: string): boolean {
  const count = Object.hasOwn(state.pack, gearId) ? (state.pack[gearId] ?? 0) : 0;
  if (count === 0) return false;
  if (count > 1) state.pack[gearId] = count - 1;
  else {
    state.pack = Object.fromEntries(Object.entries(state.pack).filter(([id]) => id !== gearId));
  }
  return true;
}

/** Whether the party has something, worn or in the pack. */
export function has(state: GameState, gearId: string): boolean {
  return (
    Object.hasOwn(state.pack, gearId) ||
    partyMembers(state).some((m) => Object.values(m.worn).includes(gearId))
  );
}

/** Takes something from the party, from the pack or off whoever wears it. */
export function loseGear(state: GameState, gearId: string): void {
  if (takeOut(state, gearId)) return;
  for (const member of partyMembers(state)) {
    const slot = OUTFIT_SLOTS.find((s) => member.worn[s] === gearId);
    if (!slot) continue;
    member.worn = without(member.worn, slot);
    return;
  }
}

/** Someone puts on something from the pack. What they wore there goes into it. */
export function wear({ state, content }: Turn, gearId: string, by?: string): void {
  const member = memberOf(state, by);
  const gear = Object.hasOwn(content.gear, gearId) ? content.gear[gearId] : undefined;
  if (!gear || !takeOut(state, gearId)) throw new Error(`"${gearId}" is not in the pack.`);
  const before = member.worn[gear.slot];
  if (before !== undefined) gain(state, before);
  member.worn = { ...member.worn, [gear.slot]: gearId };
}

/** Someone takes something off. It goes into the pack. */
export function takeOff({ state }: Turn, slot: OutfitSlot, by?: string): void {
  const member = memberOf(state, by);
  const before = member.worn[slot];
  if (before === undefined) throw new Error(`Nothing to take off there: "${slot}".`);
  gain(state, before);
  member.worn = without(member.worn, slot);
}

/** Puts everything someone was given back into the pack. */
export function takeAllOff(state: GameState, character: Character): void {
  for (const gearId of Object.values(character.worn)) gain(state, gearId);
  character.worn = {};
}

const without = (worn: Character['worn'], slot: OutfitSlot): Character['worn'] =>
  Object.fromEntries(Object.entries(worn).filter(([s]) => s !== slot));
