/**
 * What became of the devices of the world (devices.ts): the state each is in,
 * who left it so, and which puzzles were solved. It is apart from the rules
 * so that conditions, which devices themselves have, can ask about it.
 *
 * Also here: the kinds of devices there are, and the states each kind can show.
 *
 * Depends on: schema.ts (Zod), ids.ts, said.ts; devices.ts, content.ts, and state.ts (types).
 */
import type { GameContent } from './content';
import type { Device } from './devices';
import { idSchema } from './ids';
import { deedSchema } from './said';
import { z } from './schema';
import type { GameState } from './state';

/** The most devices used in an order before a puzzle says yes or no. */
export const MOST_IN_ORDER = 12;

/** The most people whom a trap remembers. */
export const MOST_LOOKED = 16;

/** The states of a trap, whatever its kind. */
export const TRAP_STATES = ['armed', 'found', 'sprung', 'disarmed'] as const;

/** What a kind of device is like, whoever uses it. */
interface DeviceKind {
  /** Its states if the data names none, the first being how it is at the beginning. */
  readonly states: readonly [string, ...string[]];
  /** Every state it can be shown in. */
  readonly looks: readonly string[];
  /** Its width and depth in metres, for what blocks the way. */
  readonly size: readonly [wide: number, deep: number];
  /** Whether nobody can ever walk through it, whatever its state. */
  readonly solid: boolean;
}

const kind = (
  states: readonly [string, ...string[]],
  size: readonly [number, number],
  solid = false,
  more: readonly string[] = [],
): DeviceKind => ({ states, looks: [...states, ...more], size, solid });

/** Every kind of device that the stage can draw. */
export const DEVICE_KINDS = {
  chest: kind(['shut', 'open'], [0.95, 0.6], true, ['empty']),
  strongbox: kind(['shut', 'open'], [0.7, 0.5], true, ['empty']),
  door: kind(['shut', 'open'], [1.4, 0.24], false, ['barred', 'broken']),
  hatch: kind(['shut', 'open'], [1.3, 1.3], false, ['barred']),
  lever: kind(['up', 'down'], [0.5, 0.4], true),
  stone: kind(['north', 'east', 'south', 'west'], [0.8, 0.8], true),
  bowl: kind(['cold', 'lit'], [0.7, 0.7], true),
  lantern: kind(['cold', 'lit'], [0.4, 0.4], true),
  wheel: kind(['shut', 'open'], [1.3, 0.5], true, ['half']),
  slab: kind(['shut', 'open'], [1.7, 0.4]),
  floorboard: kind(['shut', 'open'], [0.9, 0.5], false, ['empty']),
  bucket: kind(['down', 'up'], [1.1, 0.9], true),
  snare: kind(TRAP_STATES, [1, 1]),
  tripwire: kind(TRAP_STATES, [2.2, 0.2]),
  pit: kind(TRAP_STATES, [1.8, 1.8]),
  jaws: kind(TRAP_STATES, [0.7, 0.7]),
  bells: kind(TRAP_STATES, [2.6, 0.2]),
} as const satisfies Record<string, DeviceKind>;
/** A kind of device. */
export type DeviceKindId = keyof typeof DEVICE_KINDS;
/** The IDs of every kind of device. */
export const DEVICE_KIND_IDS = Object.keys(DEVICE_KINDS) as [DeviceKindId, ...DeviceKindId[]];
/** The kinds that are traps, and nothing else. */
export const TRAP_KINDS: readonly DeviceKindId[] = ['snare', 'tripwire', 'pit', 'jaws', 'bells'];

const hour = z.int().min(0);

/** Schema for what became of the devices that were ever touched. */
export const devicesStateSchema = z.record(
  idSchema,
  z.strictObject({
    is: idSchema.describe('The state it is in.'),
    by: idSchema.nullable().describe('Who left it so, or null if it happened by itself.'),
    hour: hour.describe('When.'),
    looked: z
      .array(idSchema)
      .max(MOST_LOOKED)
      .default([])
      .describe('For a trap: who has come near it, and will not notice it any more by chance.'),
    picked: hour.nullable().default(null).describe('When its lock last withstood a pick.'),
  }),
);
/** What became of one device. */
export type DeviceNote = z.infer<typeof devicesStateSchema>[string];

/** Schema for how far the puzzles have got. */
export const puzzlesStateSchema = z.record(
  idSchema,
  z.strictObject({
    order: z.array(idSchema).max(MOST_IN_ORDER).describe('The devices used so far, in order.'),
    wrong: z.int().min(0).max(9999).describe('How often it was got wrong.'),
    solved: deedSchema.nullable().describe('Who solved it, and when.'),
  }),
);
/** How far one puzzle has got. */
type PuzzleNote = z.infer<typeof puzzlesStateSchema>[string];

/** Every state a device can be in, the first being how it is at the beginning. */
export function statesOf(device: Device): readonly [string, ...string[]] {
  // Safe: the schema asks for two states at least.
  return (device.states as [string, ...string[]] | undefined) ?? DEVICE_KINDS[device.kind].states;
}

/** What is known of a device, if anyone ever touched it. */
export function noteOfDevice(state: GameState, id: string): DeviceNote | undefined {
  return Object.hasOwn(state.devices, id) ? state.devices[id] : undefined;
}

/** The state that a device is in now. One that its data no longer has counts as the first. */
export function deviceState(state: GameState, device: Device): string {
  const states = statesOf(device);
  const is = noteOfDevice(state, device.id)?.is;
  return is !== undefined && states.includes(is) ? is : states[0];
}

/** Whether a device is in a state now. */
export function deviceIs(state: GameState, content: GameContent, id: string, is: string): boolean {
  const device = Object.hasOwn(content.devices, id) ? content.devices[id] : undefined;
  return device !== undefined && deviceState(state, device) === is;
}

/** Puts a device into a state, and remembers who did. Nothing else follows from it. */
export function setDevice(state: GameState, id: string, is: string, by: string | null): void {
  const { looked = [] } = noteOfDevice(state, id) ?? {};
  state.devices[id] = { is, by, hour: state.hour, looked, picked: null };
}

/** How far a puzzle has got, if anyone ever began it. */
export function noteOfPuzzle(state: GameState, id: string): PuzzleNote | undefined {
  return Object.hasOwn(state.puzzles, id) ? state.puzzles[id] : undefined;
}

/** Whether a puzzle was solved. */
export function isSolved(state: GameState, id: string): boolean {
  return (noteOfPuzzle(state, id)?.solved ?? null) !== null;
}
