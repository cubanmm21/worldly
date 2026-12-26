/**
 * Devices: things with states that stand in the world, such as a chest, a
 * lever, a door, a snare. What one does with them is offered as points are
 * (points.ts), so the E key, the marks, scenes, and conditions work alike.
 * New here is only what points cannot do:
 *
 * - states that the stage draws, and that can block the way (land.ts);
 * - locks, with a key, a pick, or force;
 * - traps, which are noticed, disarmed, or walked into;
 * - puzzles, solved by the states of some devices or by the order of their use.
 *
 * What became of them is in deviceLog.ts. How to write them is in
 * docs/design/narrative.md, "Devices".
 *
 * Depends on: schema.ts (Zod), ids.ts, applyEffects.ts, attributes.ts, character.ts (tests),
 * conditions.ts, deviceLog.ts, effects.ts, land.ts, party.ts, places.ts, scene.ts, text.ts,
 * time.ts, turn.ts; content.ts and state.ts (types).
 */
import { applyEffects } from './applyEffects';
import { SKILL_INFO, skillSchema, type Skill } from './attributes';
import { chanceOfSuccess, practise, rollTest, skillBonus, type Character } from './character';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import {
  DEVICE_KIND_IDS,
  DEVICE_KINDS,
  deviceState,
  isSolved,
  MOST_IN_ORDER,
  MOST_LOOKED,
  noteOfDevice,
  setDevice,
  statesOf,
} from './deviceLog';
import { effectSchema } from './effects';
import { has } from './gear';
import { idSchema, nameSchema } from './ids';
import { landOf, type Barrier } from './land';
import { bestAt, partyMembers, playerOf } from './party';
import { findExactly, placeSchema, type Spot } from './places';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { fillText } from './text';
import { clockAt } from './time';
import { notice, type Turn } from './turn';

/** What picks a lock, and what breaks it. */
const PICKING: Skill = 'stealth';
const FORCING: Skill = 'athletics';
/** Hours until a lock that withstood a pick can be tried again. */
const PICK_AGAIN = 12;
/** What a door that holds costs whoever throws themselves against it, in health. */
const FORCE_HURTS = 2;
/** What is written before each way to open a lock, unless the data says otherwise. */
const LOCK_WORDS = { pick: 'Pick the lock', force: 'Force it' } as const;
/** From how far a trap can be noticed, in metres. */
const NOTICE_WITHIN = 9;
/** How much harder that is by night. */
const NIGHT_HARDER = 3;
/** How near a step must come to the middle of a trap to spring it, in metres, if the data does not say. */
const TRAP_REACH = 0.9;
/** What people learn: from noticing or disarming a trap, and from failing at something. */
const PRACTICE = { done: 1, failed: 2 } as const;
/** Added on every side of what blocks the way, in metres: half a body, so that nobody sticks in it. */
const BODY = 0.25;
/** The least depth of a barrier in metres. Steps are checked every half metre and must not leap it. */
const LEAST_DEEP = 0.7;
/** How far around itself a barrier that closes on somebody looks for a free spot, in metres. */
const SHOVED = 5;

const line = z.string().min(1).max(200);
const deed = z.string().min(1).max(40);
const effects = z.array(effectSchema).min(1).optional();
const difficulty = z.int().min(5).max(25);

const lockSchema = z
  .strictObject({
    key: idSchema.optional().describe('Gear that opens it at once. It is not used up.'),
    pick: difficulty
      .optional()
      .describe(
        `Difficulty for the best at Stealth. After a failure it can be tried again ${PICK_AGAIN} hours later.`,
      ),
    force: difficulty
      .optional()
      .describe(
        `Difficulty for the best at Athletics. It can be tried again and again; each failure costs ${FORCE_HURTS} health.`,
      ),
    says: line.describe('What is told while it does not open. May use {placeholders}.'),
    pickDoes: deed.optional().describe(`Instead of "${LOCK_WORDS.pick}".`),
    forceDoes: deed.optional().describe(`Instead of "${LOCK_WORDS.force}".`),
    loud: effects.describe('What every try to force it brings, whether it works or not.'),
  })
  .refine((l) => l.key ?? l.pick ?? l.force, 'A lock needs a "key", a "pick", or "force".')
  .describe('What has to be overcome first. Each way that is open now is offered by itself.');

/** Schema for one thing to do with a device. */
const deviceUseSchema = z
  .strictObject({
    from: z
      .union([idSchema, z.array(idSchema).min(1)])
      .describe('The state, or states, in which this can be done.'),
    to: idSchema.optional().describe('The state it is in then. The same as before if left out.'),
    does: deed.describe('What E does there, e.g. "Lift the lid".'),
    side: z
      .enum(['front', 'back'])
      .optional()
      .describe('It can be done only from the side it faces, or from behind. For bars on doors.'),
    when: z.array(conditionSchema).min(1).optional().describe('Only while all of these hold.'),
    once: z.literal(true).optional().describe('It can be done only once, by anyone.'),
    lock: lockSchema.optional(),
    says: line.optional().describe('A line told at the side of the screen, once it is done.'),
    effects: effects.describe('What it changes besides.'),
    sceneId: idSchema.optional().describe('The scene that begins, after the effects.'),
  })
  .describe('One thing to do with a device.');
type DeviceUse = z.infer<typeof deviceUseSchema>;

const trapSchema = z
  .strictObject({
    reach: z
      .number()
      .min(0.4)
      .max(6)
      .optional()
      .describe(`How near its middle a step springs it, in metres. ${TRAP_REACH} if left out.`),
    notice: difficulty.describe(
      `Difficulty for each of the party to notice it, once, within ${NOTICE_WITHIN} metres. By night it is ${NIGHT_HARDER} more.`,
    ),
    noticeBy: skillSchema.optional().describe('The skill for that. "survival" if left out.'),
    disarm: difficulty.describe('Difficulty to disarm it once found. A failure springs it.'),
    disarmBy: skillSchema.optional().describe('The skill for that. "stealth" if left out.'),
    does: deed.describe('What E does once it is found, e.g. "Loosen the noose".'),
    says: z
      .strictObject({
        found: line.describe('Told when somebody notices it.'),
        sprung: line.describe('Told when it catches the hero, or whoever tried to disarm it.'),
        disarmed: line.describe('Told when it is disarmed.'),
      })
      .describe('What is told at the side of the screen.'),
    harm: z
      .int()
      .min(0)
      .max(30)
      .describe('Health it costs. In a fight it can kill; anywhere else health stops at 1.'),
    holds: z
      .int()
      .min(1)
      .max(4)
      .optional()
      .describe('In a fight: for how many turns whoever it catches cannot move on.'),
    effects: effects.describe('What else it brings when it is sprung outside a fight.'),
    salvage: effects.describe('What disarming it brings, such as something to take along.'),
    resets: z
      .int()
      .min(1)
      .max(1000)
      .optional()
      .describe('Hours after which it is set again. By then the party knows where it is.'),
  })
  .describe(
    'Makes it a trap, with the states "armed", "found", "sprung", and "disarmed". Once found, the party steps over it.',
  );

/** Schema for one device. */
export const deviceSchema = z
  .strictObject({
    id: idSchema.describe('Unique device ID, e.g. "watch-gate".'),
    kind: z.enum(DEVICE_KIND_IDS).describe('What it looks like.'),
    name: nameSchema.describe('What it is, e.g. "The gate". Shown when a scene is with it.'),
    place: placeSchema.describe('Its middle, exactly there. The way it faces is its front.'),
    when: z
      .array(conditionSchema)
      .min(1)
      .optional()
      .describe('It is in the world only while all of these hold.'),
    states: z
      .array(idSchema)
      .min(2)
      .max(8)
      .optional()
      .describe('Its states, the first at the beginning. Those usual for its kind if left out.'),
    looks: z
      .record(idSchema, idSchema)
      .optional()
      .describe('For states with names of their own: which state of its kind each looks like.'),
    blocks: z
      .array(idSchema)
      .min(1)
      .optional()
      .describe('The states in which nobody can walk through it.'),
    wide: z
      .number()
      .min(0.4)
      .max(8)
      .optional()
      .describe('Its width in metres, for doors, slabs, and wires. As usual if left out.'),
    mark: z
      .enum(['sun', 'moon', 'ear', 'tower', 'hand', 'bird', 'fish', 'crown'])
      .optional()
      .describe('A sign cut into it, to tell stones, bowls, and levers apart.'),
    uses: z.array(deviceUseSchema).max(12).optional().describe('What can be done with it.'),
    trap: trapSchema.optional(),
  })
  .describe('A thing with states, which the stage draws and moves.');
/** A thing with states. */
export type Device = z.infer<typeof deviceSchema>;

/** Schema for one puzzle. */
export const puzzleSchema = z
  .strictObject({
    id: idSchema.describe('Unique puzzle ID.'),
    note: z
      .string()
      .min(1)
      .max(300)
      .describe('What the answer is and where it is seen. Not shown.'),
    when: z.array(conditionSchema).min(1).optional().describe('It counts only while these hold.'),
    parts: z
      .array(idSchema)
      .min(1)
      .max(12)
      .describe('Its devices. Once it is solved nobody can use them any more.'),
    solved: z
      .union([
        z.strictObject({
          states: z.record(idSchema, idSchema).describe('The state that each part must be in.'),
          tried: idSchema
            .optional()
            .describe('It is judged only when this other device is used, right or wrong.'),
        }),
        z.strictObject({
          order: z
            .array(idSchema)
            .min(2)
            .max(MOST_IN_ORDER)
            .describe('The parts in the order they must be used.'),
          tells: z
            .enum(['at-once', 'at-end'])
            .default('at-end')
            .describe('Whether a wrong one is told at once, or only after as many as there are.'),
        }),
      ])
      .describe('What solves it: the "states" of its parts, or the "order" of their use.'),
    wrong: z
      .strictObject({
        says: line.optional(),
        effects,
        resets: z
          .boolean()
          .default(true)
          .describe('Whether all its parts go back to how they were at the beginning.'),
      })
      .optional()
      .describe('What a wrong answer brings. If left out, its parts only go back.'),
    says: line.optional().describe('Told when it is solved.'),
    effects: effects.describe('What solving it brings, such as { "device": …, "becomes": … }.'),
    sceneId: idSchema.optional().describe('The scene that begins then, after the effects.'),
  })
  .refine((p) => p.says ?? p.effects ?? p.sceneId, 'Solving it does nothing. Give it "effects".')
  .describe('Devices that are something to work out together. Solved once, for good.');
/** Devices that are something to work out together. */
export type Puzzle = z.infer<typeof puzzleSchema>;

/** A device in the world, and the state it is in. */
export interface DevicePlace extends Spot {
  readonly device: Device;
  readonly is: string;
}

/** The ways past a lock. "locked" is a try that can only fail. */
type Way = 'key' | 'pick' | 'force' | 'locked' | 'disarm';

/** Something to do with a device now. Its shape is that of a point. */
export interface Offer extends Spot {
  readonly point: {
    readonly id: string;
    readonly name: string;
    readonly does: string;
    readonly place: Device['place'];
    readonly says?: string | undefined;
    readonly effects?: DeviceUse['effects'];
    readonly sceneId?: string | undefined;
  };
  readonly device: Device;
  /** The use it is, or none for disarming a trap. */
  readonly use?: DeviceUse;
  readonly way?: Way;
  /** For a test of skill: which, and the chance in percent. */
  readonly test?: { readonly skill: string; readonly chance: number };
}

/** The device with an ID. Throws if there is none. */
function deviceOf(content: GameContent, id: string): Device {
  const device = Object.hasOwn(content.devices, id) ? content.devices[id] : undefined;
  if (!device) throw new Error(`Unknown device "${id}".`);
  return device;
}

/** Where a device is, if this world has it and the story has it there now. */
function placeOf(state: GameState, content: GameContent, device: Device): DevicePlace | undefined {
  const spot = findExactly(state, content, device.place);
  if (!spot || !allHold(device.when, state, content)) return undefined;
  return { device, is: deviceState(state, device), ...spot };
}

/** Every device in the world now, wherever it is. */
export function devicePlaces(state: GameState, content: GameContent): DevicePlace[] {
  return Object.values(content.devices).flatMap((d) => placeOf(state, content, d) ?? []);
}

/** The puzzle that a device is a part of, if any. */
const puzzleWith = (content: GameContent, deviceId: string): Puzzle | undefined =>
  Object.values(content.puzzles).find((p) => p.parts.includes(deviceId));

/** The ID under which a use is offered, and remembered if it can be done only once. */
const useId = (device: Device, i: number): string => `${device.id}-use-${i + 1}`;

/** Everything that can be done with devices now, wherever they are. */
export function deviceOffers(state: GameState, content: GameContent): Offer[] {
  return devicePlaces(state, content).flatMap((place) => offersOf(state, content, place));
}

function offersOf(state: GameState, content: GameContent, place: DevicePlace): Offer[] {
  const { device, is, x, z, faceX, faceZ } = place;
  const spot = { x, z, faceX, faceZ };
  const { id, name, trap, uses = [] } = device;
  if (trap && is === 'found') {
    const point = { id: `${id}-disarm`, name, does: trap.does, place: device.place };
    const test = testOf(state, content, trap.disarmBy ?? 'stealth', trap.disarm);
    return [{ ...spot, device, point, way: 'disarm', test }];
  }
  const puzzle = puzzleWith(content, id);
  if (puzzle && isSolved(state, puzzle.id)) return [];
  const ahead = (state.position.x - x) * faceX + (state.position.z - z) * faceZ;
  return uses.flatMap((use, i): Offer[] => {
    const { from, side, once, when, lock, does, says, effects, sceneId } = use;
    if (!(typeof from === 'string' ? from === is : from.includes(is))) return [];
    if (side !== undefined && ahead > 0 !== (side === 'front')) return [];
    const own = useId(device, i);
    if (once && Object.hasOwn(state.used, own)) return [];
    if (!allHold(when, state, content)) return [];
    const offer = { ...spot, device, use };
    const point = { id: own, name, does, place: device.place, says, effects, sceneId };
    if (!lock) return [{ ...offer, point }];
    if (lock.key !== undefined && has(state, lock.key)) return [{ ...offer, point, way: 'key' }];
    const ways: Offer[] = [];
    const picked = noteOfDevice(state, id)?.picked ?? null;
    if (lock.pick !== undefined && (picked === null || state.hour - picked >= PICK_AGAIN)) {
      ways.push({
        ...offer,
        point: { ...point, id: `${own}-pick`, does: lock.pickDoes ?? LOCK_WORDS.pick },
        way: 'pick',
        test: testOf(state, content, PICKING, lock.pick),
      });
    }
    if (lock.force !== undefined) {
      ways.push({
        ...offer,
        point: { ...point, id: `${own}-force`, does: lock.forceDoes ?? LOCK_WORDS.force },
        way: 'force',
        test: testOf(state, content, FORCING, lock.force),
      });
    }
    // Whoever has no way to open it can still find out that it is locked.
    return ways.length > 0 ? ways : [{ ...offer, point, way: 'locked' }];
  });
}

/** What the best of the party can expect of a test. */
function testOf(
  state: GameState,
  content: GameContent,
  skill: Skill,
  against: number,
): NonNullable<Offer['test']> {
  const { bonus } = bestAt(state, content, skill);
  return { skill: SKILL_INFO[skill].name, chance: chanceOfSuccess(bonus, against) };
}

/** The best of the party, starting with someone, tries a skill, and learns from it. */
function attempt(turn: Turn, skill: Skill, against: number, who: Character) {
  const { character, bonus } = bestAt(turn.state, turn.content, skill, who);
  const worked = rollTest(turn.dice, bonus, against);
  learn(turn, character, skill, worked);
  return { character, worked };
}

function learn(turn: Turn, who: Character, skill: Skill, worked: boolean): void {
  if (!practise(who, skill, worked ? PRACTICE.done : PRACTICE.failed)) return;
  notice(turn, `${who.givenName}'s ${SKILL_INFO[skill].name} is now ${who.skills[skill].rank}.`);
}

/** Tells a line of the data. */
function tell(turn: Turn, words: string | undefined): void {
  if (words !== undefined) notice(turn, fillText(words, turn.state, turn.content));
}

/**
 * Does what was offered, up to the words, effects, and scene of the use itself,
 * which points.ts goes on with. Returns whether it worked.
 */
export function workDevice(turn: Turn, offer: Offer, who: Character): boolean {
  const { device, use, way, point } = offer;
  if (way === 'disarm') {
    disarm(turn, device, who);
    return false;
  }
  if (!use || !unlocked(turn, offer, who)) return false;
  const { state } = turn;
  if (use.once)
    state.used[point.id.replace(/-(pick|force)$/, '')] = { by: who.id, hour: state.hour };
  if (use.to !== undefined) setDevice(state, device.id, use.to, who.id);
  return true;
}

/** Lets the puzzle that a device belongs to judge that it was used. Called when all else is done. */
export function noteUse(turn: Turn, { device }: Offer, who: Character): void {
  const { content, state } = turn;
  for (const puzzle of Object.values(content.puzzles)) {
    if (isSolved(state, puzzle.id) || !allHold(puzzle.when, state, content, who)) continue;
    const { solved, parts } = puzzle;
    if ('states' in solved) {
      if (solved.tried !== device.id) continue;
      if (areRight(state, content, solved.states)) solve(turn, puzzle, who);
      else getWrong(turn, puzzle, who);
      continue;
    }
    if (!parts.includes(device.id)) continue;
    const { order: before } = noteOnPuzzle(state, puzzle.id);
    const isBack = deviceState(state, device) === statesOf(device)[0] && before.includes(device.id);
    const isSprung = !device.uses?.some((u) => u.to !== undefined);
    // Putting something back as it was takes back what was done with it last.
    const order =
      isBack && !isSprung
        ? before.filter((_, i) => i !== before.lastIndexOf(device.id))
        : [...before, device.id];
    noteOnPuzzle(state, puzzle.id).order = order;
    const isRight = order.every((id, i) => id === solved.order[i]);
    if (order.length >= solved.order.length || (!isRight && solved.tells === 'at-once')) {
      if (isRight) solve(turn, puzzle, who);
      else getWrong(turn, puzzle, who);
    }
  }
}

/** The memory of a puzzle, made if there was none. */
const noteOnPuzzle = (state: GameState, id: string) =>
  (state.puzzles[id] ??= { order: [], wrong: 0, solved: null });

/** Whether some devices are all in the states they should be in. */
const areRight = (
  state: GameState,
  content: GameContent,
  states: Readonly<Record<string, string>>,
): boolean =>
  Object.entries(states).every(([id, is]) => deviceState(state, deviceOf(content, id)) === is);

function solve(turn: Turn, puzzle: Puzzle, who: Character): void {
  const { state } = turn;
  const note = noteOnPuzzle(state, puzzle.id);
  note.solved = { by: who.id, hour: state.hour };
  note.order = [];
  tell(turn, puzzle.says);
  applyEffects(turn, puzzle.effects, who);
  if (puzzle.sceneId !== undefined) startScene(turn, puzzle.sceneId, { by: who.id });
}

function getWrong(turn: Turn, { id, parts, wrong }: Puzzle, who: Character): void {
  const { state, content } = turn;
  const note = noteOnPuzzle(state, id);
  note.order = [];
  note.wrong = Math.min(9999, note.wrong + 1);
  if (wrong?.resets !== false) {
    for (const part of parts) {
      const device = deviceOf(content, part);
      if (deviceState(state, device) !== statesOf(device)[0]) {
        setDevice(state, part, statesOf(device)[0], null);
      }
    }
  }
  tell(turn, wrong?.says);
  applyEffects(turn, wrong?.effects, who);
}

/** Tries to get past the lock of a use, if it has one. */
function unlocked(turn: Turn, { device, use, way }: Offer, who: Character): boolean {
  const lock = use?.lock;
  if (!lock || way === 'key') return true;
  const { state } = turn;
  const pick = way === 'pick' ? lock.pick : undefined;
  const force = way === 'force' ? lock.force : undefined;
  if (pick !== undefined) {
    if (attempt(turn, PICKING, pick, who).worked) return true;
    const { is, by, hour, looked } = noteOfDevice(state, device.id) ?? {
      ...{ is: deviceState(state, device), by: null, hour: state.hour, looked: [] },
    };
    state.devices[device.id] = { is, by, hour, looked, picked: state.hour };
  } else if (force !== undefined) {
    const { character, worked } = attempt(turn, FORCING, force, who);
    applyEffects(turn, lock.loud, who);
    if (worked) return true;
    tell(turn, lock.says);
    applyEffects(turn, [{ health: -FORCE_HURTS }], character);
    return false;
  }
  tell(turn, lock.says);
  return false;
}

/** Tries to disarm a trap that was found. A failure springs it on whoever tried. */
function disarm(turn: Turn, device: Device, who: Character): void {
  const { trap } = device;
  if (!trap) return;
  const { character, worked } = attempt(turn, trap.disarmBy ?? 'stealth', trap.disarm, who);
  if (!worked) return spring(turn, device, character);
  setDevice(turn.state, device.id, 'disarmed', character.id);
  tell(turn, trap.says.disarmed);
  applyEffects(turn, trap.salvage, character);
}

/** Springs a trap on somebody, outside a fight. It never kills. */
function spring(turn: Turn, device: Device, who: Character): void {
  const { trap } = device;
  if (!trap) return;
  setDevice(turn.state, device.id, 'sprung', who.id);
  tell(turn, trap.says.sprung);
  if (trap.harm > 0) applyEffects(turn, [{ health: -trap.harm }], who);
  applyEffects(turn, trap.effects, who);
}

/** How far a spot is from the straight way between two others, squared. */
function awayFromWay(from: Way2, to: Way2, { x, z }: Way2): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const along = ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1);
  const t = Math.max(0, Math.min(1, along));
  return (from.x + dx * t - x) ** 2 + (from.z + dz * t - z) ** 2;
}
type Way2 = Pick<Spot, 'x' | 'z'>;

/**
 * Whether a step comes to a trap: a wire springs along all of its width, anything
 * else around its middle.
 */
export function treadsOn(place: Omit<DevicePlace, 'is'>, from: Way2, to: Way2): boolean {
  const { device, x, z, faceX, faceZ } = place;
  const reach = device.trap?.reach ?? TRAP_REACH;
  const [wide, deep] = DEVICE_KINDS[device.kind].size;
  const isWire = wide > deep * 4;
  if (!isWire) return awayFromWay(from, to, place) <= reach * reach;
  // Measured on the wire: ahead of it, and along it.
  const on = (s: Way2) => ({
    ahead: (s.x - x) * faceX + (s.z - z) * faceZ,
    along: (s.z - z) * faceX - (s.x - x) * faceZ,
  });
  const [a, b] = [on(from), on(to)];
  if (a.ahead > 0 === b.ahead > 0) return false;
  const t = a.ahead / (a.ahead - b.ahead);
  return Math.abs(a.along + (b.along - a.along) * t) <= (device.wide ?? wide) / 2;
}

/**
 * The party has taken a step: whoever comes near a trap may notice it, once each,
 * and one that nobody noticed springs on the hero. One noticed at the last moment
 * does not: the hero stops short. Returns whether one was sprung.
 */
export function stepOnDevices(turn: Turn, from: Way2, to: Way2): boolean {
  const { state, content, dice } = turn;
  const harder = clockAt(state.hour).isNight ? NIGHT_HARDER : 0;
  for (const device of Object.values(content.devices)) {
    const { trap } = device;
    if (!trap || deviceState(state, device) !== 'armed') continue;
    // Where it is comes first, since nearly all of them are far away.
    const spot = findExactly(state, content, device.place);
    if (!spot || awayFromWay(from, to, spot) > NOTICE_WITHIN ** 2) continue;
    if (!allHold(device.when, state, content)) continue;
    const skill = trap.noticeBy ?? 'survival';
    const before = noteOfDevice(state, device.id)?.looked ?? [];
    const looked = [...before];
    const finder = partyMembers(state).find((member) => {
      if (looked.includes(member.id)) return false;
      looked.push(member.id);
      return rollTest(dice, skillBonus(content, member, skill), trap.notice + harder);
    });
    if (looked.length > before.length) {
      state.devices[device.id] = {
        ...{ is: 'armed', by: null, hour: state.hour, picked: null },
        looked: looked.slice(0, MOST_LOOKED),
      };
    }
    if (finder) {
      setDevice(state, device.id, 'found', finder.id);
      learn(turn, finder, skill, true);
      tell(turn, trap.says.found);
    } else if (treadsOn({ device, ...spot }, from, to)) {
      spring(turn, device, playerOf(state));
      return true;
    }
  }
  return false;
}

/**
 * Whatever devices bring about by themselves: puzzles whose parts are all as they
 * should be, and traps that are set again. Returns whether anything changed.
 */
export function settleDevices(turn: Turn): boolean {
  const { state, content } = turn;
  let moved = false;
  for (const puzzle of Object.values(content.puzzles)) {
    const { solved, parts } = puzzle;
    if (!('states' in solved) || solved.tried !== undefined || isSolved(state, puzzle.id)) continue;
    if (!areRight(state, content, solved.states)) continue;
    if (!allHold(puzzle.when, state, content)) continue;
    const last = parts.flatMap((id) => noteOfDevice(state, id) ?? []).at(-1);
    const who = partyMembers(state).find((m) => m.id === last?.by) ?? playerOf(state);
    solve(turn, puzzle, who);
    moved = true;
  }
  for (const [id, note] of Object.entries(state.devices)) {
    if (note.is !== 'sprung') continue;
    const trap = Object.hasOwn(content.devices, id) ? content.devices[id]?.trap : undefined;
    if (trap?.resets === undefined || state.hour - note.hour < trap.resets) continue;
    setDevice(state, id, 'found', null);
    moved = true;
  }
  return moved;
}

/** Devices that can ever be in the way, for each set of game data. */
const barring = new WeakMap<GameContent['devices'], readonly Device[]>();

/** Everything that stands in the way now because of a device. */
export function barriersNow(state: GameState, content: GameContent): Barrier[] {
  let all = barring.get(content.devices);
  if (!all) {
    all = Object.values(content.devices).filter((d) => d.blocks ?? DEVICE_KINDS[d.kind].solid);
    barring.set(content.devices, all);
  }
  return all.flatMap((device) => {
    const { solid, size } = DEVICE_KINDS[device.kind];
    if (!solid && !device.blocks?.includes(deviceState(state, device))) return [];
    const place = placeOf(state, content, device);
    if (!place) return [];
    const { x, z, faceX, faceZ } = place;
    return [
      {
        ...{ id: device.id, name: device.name, x, z, faceX, faceZ },
        halfWide: (device.wide ?? size[0]) / 2 + BODY,
        halfDeep: Math.max(LEAST_DEEP, size[1] + 2 * BODY) / 2,
      },
    ];
  });
}

/**
 * Tells the land what stands in the way now. Called before and after every
 * action, and by the stage for a game that was loaded.
 */
export function barDevices(state: GameState, content: GameContent): void {
  landOf(state).noteBarriers(barriersNow(state, content));
}

/** Moves the party out of the way of what has just closed on them. */
export function stepAside(turn: Turn): void {
  const { state, content } = turn;
  barDevices(state, content);
  const land = landOf(state);
  const { x, z } = state.position;
  const barrier = land.barrierAt(x, z);
  if (!barrier) return;
  const { faceX, faceZ } = barrier;
  const ahead = (x - barrier.x) * faceX + (z - barrier.z) * faceZ >= 0 ? 1 : -1;
  for (let far = 0.25; far <= SHOVED; far += 0.25) {
    for (const way of [ahead, -ahead]) {
      const spot = { x: x + faceX * way * far, z: z + faceZ * way * far };
      if (!land.canStand(spot.x, spot.z)) continue;
      state.position = spot;
      return;
    }
  }
}
