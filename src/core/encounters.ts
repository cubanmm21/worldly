/**
 * Encounters: scenes that wait somewhere in the world until the player walks
 * up to them, or walks on by. See docs/design/open-world.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, land.ts, scene.ts, turn.ts; state.ts
 * (type).
 */
import { idSchema } from './ids';
import { landOf } from './land';
import { pickScene, startScene, type Moment } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import type { Turn } from './turn';

/** How close the player must be to an encounter to begin it, in metres. */
export const MEETING_DISTANCE = 4.5;
/** An encounter this far behind is gone for good, in metres. */
const LOST_DISTANCE = 170;
/** The most encounters waiting at once. */
const MAX_ENCOUNTERS = 5;
/** How far ahead encounters on the road appear, in metres. */
const AHEAD = [26, 44] as const;

/** Schema for one encounter. */
export const encounterSchema = z.strictObject({
  id: idSchema.describe('Unique among the encounters waiting.'),
  sceneId: idSchema,
  x: z.number().describe('Where it waits, in metres.'),
  z: z.number(),
  hails: z
    .number()
    .positive()
    .max(50)
    .optional()
    .describe('They call out, and the scene begins by itself, when the player is this close.'),
});
/** A scene waiting in the world. */
export type Encounter = z.infer<typeof encounterSchema>;
/** Schema for all encounters waiting. */
export const encountersSchema = z.array(encounterSchema).max(20);

/** Puts an encounter ahead of someone walking in a direction (a unit vector). */
export function addEncounterAhead(turn: Turn, dirX: number, dirZ: number): void {
  const { state, dice } = turn;
  const { x, z } = state.position;
  const land = landOf(state);
  for (let attempt = 0; attempt < 8; attempt++) {
    const far = dice.int(...AHEAD);
    const side = dice.int(-60, 60) / 10;
    let spot = { x: x + dirX * far - dirZ * side, z: z + dirZ * far + dirX * side };
    // People keep to the side of the road, not the middle of it.
    const road = land.roadAt(spot.x, spot.z);
    if (road && road.distance < 3) {
      spot = { x: spot.x - road.dirZ * 3.4, z: spot.z + road.dirX * 3.4 };
    }
    if (addEncounter(turn, 'road', spot.x, spot.z)) return;
  }
}

/** Puts encounters around the settlement the player has just walked into. */
export function addTownEncounters(turn: Turn, count: number): void {
  const { state, dice } = turn;
  const plan = landOf(state).planOf(state.placeId);
  const doors = plan.buildings.filter((b) => b.use !== 'wall' && b.use !== 'tower');
  let added = 0;
  for (let attempt = 0; attempt < 20 && added < count; attempt++) {
    const door = dice.pick(doors);
    // In front of a house, a little to the side of its door.
    const out = door.depth / 2 + 1.3;
    const side = dice.pick([-1.7, 1.7]);
    const x = door.x + door.faceX * out - door.faceZ * side;
    const z = door.z + door.faceZ * out + door.faceX * side;
    if (addEncounter(turn, attempt === 0 ? 'arrive' : 'explore', x, z)) added += 1;
  }
}

/** Puts an encounter at a spot, if it is free and a scene fits. Returns whether it did. */
function addEncounter(turn: Turn, moment: Moment, x: number, z: number): boolean {
  const { state } = turn;
  if (state.encounters.length >= MAX_ENCOUNTERS) return false;
  const free =
    landOf(state).canStand(x, z) &&
    landOf(state).heightAt(x, z) > 0.2 &&
    state.encounters.every((e) => (e.x - x) ** 2 + (e.z - z) ** 2 > 12 ** 2);
  if (!free) return false;
  const sceneId = pickScene(
    turn,
    moment,
    state.encounters.map((e) => e.sceneId),
  );
  if (sceneId === undefined) return false;
  state.encounters.push({ id: `${sceneId}-${state.hour}`, sceneId, x, z });
  return true;
}

/** Forgets encounters the player has left far behind. */
export function dropDistantEncounters(state: GameState): void {
  const { x, z } = state.position;
  state.encounters = state.encounters.filter(
    (e) => (e.x - x) ** 2 + (e.z - z) ** 2 < LOST_DISTANCE ** 2,
  );
}

/** Begins the encounter of whoever calls out to the player here. Returns whether anyone does. */
export function hail(turn: Turn, by?: string): boolean {
  const { state } = turn;
  const { x, z } = state.position;
  const caller = state.encounters.find(
    (e) => e.hails !== undefined && (e.x - x) ** 2 + (e.z - z) ** 2 <= e.hails ** 2,
  );
  if (!caller) return false;
  begin(turn, caller, by);
  return true;
}

/** Begins an encounter the player is standing beside. */
export function meet(turn: Turn, encounterId: string, by?: string): void {
  const { state } = turn;
  const encounter = state.encounters.find((e) => e.id === encounterId);
  if (!encounter) throw new Error(`No encounter "${encounterId}" is waiting.`);
  const { x, z } = state.position;
  if ((encounter.x - x) ** 2 + (encounter.z - z) ** 2 > MEETING_DISTANCE ** 2) {
    throw new Error('That is too far away.');
  }
  begin(turn, encounter, by);
}

/** Takes an encounter off the list and starts its scene. */
function begin(turn: Turn, encounter: Encounter, by?: string): void {
  turn.state.encounters = turn.state.encounters.filter((e) => e.id !== encounter.id);
  startScene(turn, encounter.sceneId, { by, with: { kind: 'waiting', id: encounter.id } });
}
