/**
 * Walking: moving through the world step by step. Core has the last word on
 * where the player can go; the stage only shows it. See docs/design/open-world.md.
 *
 * Depends on: bands.ts, encounters.ts, fog.ts, land.ts, remarks.ts, time.ts, turn.ts,
 * world.ts; state.ts (type).
 */
import { addEncounterAhead, addTownEncounters, dropDistantEncounters, hail } from './encounters';
import { addBandAhead, dropDistantBands } from './bands';
import { clearFog } from './fog';
import { landOf } from './land';
import { noteArrival } from './remarks';
import type { GameState } from './state';
import { clockAt } from './time';
import { notice, type Turn } from './turn';
import { settlementById } from './world';

/** The farthest one step may go, in metres. The stage sends one every few metres. */
export const MAX_STEP = 12;
/** How often something may turn up, in metres walked outside settlements. */
const ENCOUNTER_DISTANCE = 110;
/** The chance each time, in percent, that something waits ahead on the way. */
const ENCOUNTER_CHANCE = { day: 45, night: 55 } as const;
/** Out of a hundred things that turn up, how many are enemies. */
const HOSTILE = { day: 45, night: 70 } as const;
/** How many people with something to say a settlement has. */
const TOWN_ENCOUNTERS = [1, 3] as const;

/** Walks in a straight line to a nearby spot. Throws if something is in the way. */
export function walk(turn: Turn, toX: number, toZ: number): void {
  const { state, dice } = turn;
  const land = landOf(state);
  const { x, z } = state.position;
  const length = Math.sqrt((toX - x) ** 2 + (toZ - z) ** 2);
  if (!(length <= MAX_STEP)) throw new Error('That is too far for one step.');
  if (length === 0) return;
  if (!land.canWalk(x, z, toX, toZ)) throw new Error('Something is in the way.');

  // Leaving the road or wandering about ends a journey by map.
  state.journey = null;
  moveTo(turn, toX, toZ);

  if (hail(turn) || state.inTown) return;
  state.wandered += length;
  if (state.wandered < ENCOUNTER_DISTANCE) return;
  state.wandered = 0;
  const time = clockAt(state.hour).isNight ? 'night' : 'day';
  if (!dice.chance(ENCOUNTER_CHANCE[time])) return;
  const [dirX, dirZ] = [(toX - x) / length, (toZ - z) / length];
  if (dice.chance(HOSTILE[time]) && addBandAhead(turn, dirX, dirZ)) return;
  addEncounterAhead(turn, dirX, dirZ);
}

/** Puts the party at a spot, and works out what they see and where they are. */
export function moveTo(turn: Turn, x: number, z: number): void {
  const { state, dice } = turn;
  state.position = { x, z };
  clearFog(state.explored, x, z);
  dropDistantEncounters(state);
  dropDistantBands(state);

  const land = landOf(state);
  const town = land.townAt(x, z)?.settlement;
  if (!town) {
    state.inTown = false;
    return;
  }
  const entering = !state.inTown || state.placeId !== town.id;
  state.inTown = true;
  state.placeId = town.id;
  if (entering) {
    clearFog(state.explored, x, z, land.planOf(town.id).radius * 2);
    noteArrival(state, town);
    const isNew = !state.visited.includes(town.id);
    if (isNew) state.visited.push(town.id);
    notice(turn, isNew ? `You reach ${town.name}.` : `You are back in ${town.name}.`);
    addTownEncounters(turn, dice.int(...TOWN_ENCOUNTERS));
  }
  state.lastSeen[town.id] = state.hour;
}

/** The middle of a settlement's square, in metres. */
export function squareOf(state: GameState, placeId: string): { x: number; z: number } {
  const { x, y } = settlementById(state.world, placeId);
  return { x: x * 10, z: y * 10 };
}

/**
 * A state whose party stands somewhere possible. An update can reshape the
 * land under a saved game; then the party goes back to its last settlement.
 */
export function onSolidGround(state: GameState): GameState {
  const { x, z } = state.position;
  if (landOf(state).canStand(x, z)) return state;
  return { ...state, position: squareOf(state, state.placeId), inTown: true, journey: null };
}
