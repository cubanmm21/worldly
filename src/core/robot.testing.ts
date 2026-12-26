/**
 * A robot that plays the game by choosing at random among everything the
 * player could do. Tests use it to find dead ends and invalid states. Used
 * only by *.test.ts files.
 *
 * `strollFor` plays differently: like a person with time to spare, second by
 * second, to count what a real hour of play brings.
 *
 * When an action is added to the game, add it to `possibleActions` too.
 *
 * Depends on: actions.ts, animals.ts, bands.ts, dice.ts, encounters.ts, fight/, fights.ts, land.ts, passTime.ts, reducer.ts,
 * remarks.ts, save.ts, scene.ts, travel.ts, wayfinding.ts, world.ts, testFixtures.ts.
 */
import type { Action } from './actions';
import { OUTFIT_SLOTS } from './appearance';
import type { GameContent } from './content';
import { animalPlaces } from './animals';
import { Dice } from './dice';
import { distanceTo, STARTING_DISTANCE } from './bands';
import { MEETING_DISTANCE } from './encounters';
import { decide, problemWith } from './fight';
import { boutOf } from './fights';
import { landOf } from './land';
import { SECONDS_PER_HOUR } from './passTime';
import { applyAction, modeOf } from './reducer';
import { DOINGS, isRemarkDue, nextRemark, type Around, type Pace } from './remarks';
import { partyMembers } from './party';
import { seedRng } from './rng';
import { parseSave, serializeSave } from './save';
import { viewPassage } from './scene';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { seaFare } from './travel';
import { pointPlaces, POINT_REACH } from './points';
import { residentPlaces, sceneWith } from './residents';
import { findWay, type Step } from './wayfinding';
import { exitsFrom } from './world';

/** Everything the player could do now. */
export function possibleActions(state: GameState, content: GameContent = testContent): Action[] {
  switch (modeOf(state)) {
    case 'over':
      return [];
    case 'fight':
      return fightingIn(state, content);
    case 'scene':
      return (viewPassage(state, content)?.choices ?? []).map((c) => ({
        type: 'choose',
        choiceId: c.id,
      }));
    case 'film':
      return [{ type: 'watched' }];
    case 'reading':
      return [{ type: 'read', paperId: null }];
    case 'called':
      return [{ type: 'fight', bandId: state.call ?? '', by: 'them', things: [] }];
    case 'ending':
      return [{ type: 'walk-on' }];
    case 'journey':
      return state.journey?.sea
        ? [{ type: 'travel-on' }]
        : [
            { type: 'travel-on' },
            { type: 'turn-back' },
            { type: 'sleep' },
            ...peopleAndPoints(state, content),
          ];
    case 'wild':
      return [
        ...stepsFrom(state),
        ...remarksIn(state),
        ...treatmentsIn(state),
        ...peopleAndPoints(state, content),
        { type: 'pass-time', minutes: 30 },
        { type: 'sleep' },
      ];
    case 'town':
      return [
        ...stepsFrom(state),
        ...remarksIn(state),
        ...treatmentsIn(state),
        ...peopleAndPoints(state, content),
        { type: 'greet', personId: 'folk-1' },
        { type: 'pass-time', minutes: 30 },
        { type: 'sleep' },
        ...exitsFrom(state.world, state.placeId)
          .filter((e) => e.road.kind !== 'sea' || state.silver >= seaFare(e.road))
          .map((e): Action => ({ type: 'set-out', to: e.to.id })),
      ];
  }
}

/** Residents to talk to and things to use beside the party, by anyone in it. */
function peopleAndPoints(state: GameState, content: GameContent): Action[] {
  const isBeside = ({ x, z }: Step): boolean =>
    (x - state.position.x) ** 2 + (z - state.position.z) ** 2 <= POINT_REACH ** 2;
  return partyMembers(state).flatMap((who) => [
    ...Object.values(content.residents)
      .filter(
        (r) =>
          r.id !== who.id &&
          state.party.includes(r.id) &&
          sceneWith(state, content, r, who) !== undefined,
      )
      .map((r): Action => ({ type: 'talk', residentId: r.id, by: who.id })),
    ...Object.keys(state.pack).map((gearId): Action => ({ type: 'wear', gearId, by: who.id })),
    ...OUTFIT_SLOTS.filter((slot) => who.worn[slot] !== undefined).map((slot): Action => ({
      type: 'take-off',
      slot,
      by: who.id,
    })),
    ...residentPlaces(state, content)
      .filter(
        (p) =>
          !p.indoors && isBeside(p) && sceneWith(state, content, p.resident, who) !== undefined,
      )
      .map((p): Action => ({ type: 'talk', residentId: p.resident.id, by: who.id })),
    ...pointPlaces(state, content)
      .filter(isBeside)
      .map((p): Action => ({ type: 'use', pointId: p.point.id, by: who.id })),
  ]);
}

/** The injuries that could be bound now. */
function treatmentsIn(state: GameState): Action[] {
  if (state.supplies.bandages < 1) return [];
  return partyMembers(state).flatMap((member) =>
    member.injuries
      .filter((injury) => !injury.treated)
      .map((injury): Action => ({ type: 'treat', characterId: member.id, injuryId: injury.id })),
  );
}

/** What a mind would do in the fight now, for either side. */
function fightingIn(state: GameState, content: GameContent): Action[] {
  const bout = boutOf(state, content);
  if (!bout || bout.fight.ending) return [{ type: 'leave-fight' }];
  const thinking = decide(bout);
  let next = thinking.next();
  while (!next.done) next = thinking.next();
  const action = next.value.find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
  return [{ type: 'fight-on', action }];
}

/** Someone beside the hero, and the animals of the first village, for remarks. */
function remarksIn(state: GameState): Action[] {
  if (!isRemarkDue(state, 'normal')) return [];
  const { x, z } = state.position;
  const people = state.inTown
    ? [
        { id: 'folk-1', x: x + 2, z },
        { id: 'folk-2', x: x + 3, z: z + 1 },
      ]
    : [];
  const animals = animalPlaces(state, testContent).map(({ animal, x, z }) => ({
    id: animal.id,
    x,
    z,
    doing: 'sit' as const,
  }));
  const around: Around = { facing: { x: 1, z: 0 }, people, animals };
  return [{ type: 'remark', around, pace: 'normal' }];
}

/** Steps in eight directions, and anyone near enough to meet. */
function stepsFrom(state: GameState): Action[] {
  const { x, z } = state.position;
  const land = landOf(state);
  const steps = [-8, 0, 8].flatMap((dx) =>
    [-8, 0, 8]
      .filter((dz) => (dx !== 0 || dz !== 0) && land.canWalk(x, z, x + dx, z + dz))
      .map((dz): Action => ({ type: 'walk', x: x + dx, z: z + dz })),
  );
  const near = state.encounters
    .filter((e) => (e.x - x) ** 2 + (e.z - z) ** 2 < MEETING_DISTANCE ** 2)
    .map((e): Action => ({ type: 'meet', encounterId: e.id }));
  const bands = state.bands
    .filter((b) => distanceTo(b, state) < STARTING_DISTANCE)
    .map((b): Action => ({ type: 'fight', bandId: b.id, by: 'party', things: [] }));
  return [...steps, ...near, ...bands];
}

/** Plays `steps` random actions and returns the final state. Throws on any problem. */
export function playRandomly(
  seed: string,
  steps: number,
  start = newTestGame(seed),
  content: GameContent = testContent,
): GameState {
  // The robot's own dice, so its choices do not disturb the game's.
  const dice = new Dice(seedRng(`robot:${seed}`));
  let state = start;
  for (let step = 0; step < steps; step++) {
    const actions = possibleActions(state, content);
    if (modeOf(state) === 'over') return state;
    if (actions.length === 0) {
      throw new Error(`Stuck at step ${step}: ${JSON.stringify(state.scene ?? state.journey)}`);
    }
    state = applyAction(state, dice.pick(actions), content);
    if (step % 25 === 0 || step === steps - 1) {
      const loaded = parseSave(serializeSave(state), content);
      if (!loaded.ok) throw new Error(`Step ${step} cannot be saved: ${loaded.error.message}`);
    }
  }
  return state;
}

/** Metres walked in a second, and how long the stroller looks round a settlement, in seconds. */
const STROLL = 3;
const LOOK_ROUND = [180, 420] as const;
/** Townsfolk in each settlement of a stroll, and how many seconds each stays at a spot. */
const FOLK = { village: 9, town: 18, city: 28 } as const;
const FOLK_STAY = 14;

/** A remark made during a stroll, with the second it was made. */
export interface Overheard {
  readonly second: number;
  readonly id: string;
  readonly by: string;
}

/**
 * Plays for some real seconds like someone with time to spare: looks round a
 * settlement, walks the road to the next one, and so on, without ever talking
 * or using the map. Townsfolk and dogs move from spot to spot. Returns every
 * remark made on the way.
 */
export function strollFor(
  seed: string,
  seconds: number,
  pace: Pace,
  start = newTestGame(seed),
): { heard: Overheard[]; state: GameState } {
  const dice = new Dice(seedRng(`stroll:${seed}`));
  const land = landOf(start);
  const heard: Overheard[] = [];
  let state = start;
  let facing = { x: 0, z: 1 };
  let way: { x: number; z: number }[] = [];
  let goingTo: string | undefined;
  let leaveAt = dice.int(...LOOK_ROUND);
  let folk: { id: string; x: number; z: number }[] = [];
  let animals: Around['animals'] = [];

  /** Spots where people stand in the settlement the party is in. */
  const spots = (): { x: number; z: number }[] =>
    land
      .planOf(state.placeId)
      .fixtures.map((f) => ({ x: f.x + f.faceX * 1.7, z: f.z + f.faceZ * 1.7 }))
      .filter((s) => land.canStand(s.x, s.z));

  for (let second = 0; second < seconds; second++) {
    if (way.length === 0) {
      if (goingTo !== undefined || !state.inTown || second < leaveAt) {
        if (goingTo !== undefined) leaveAt = second + dice.int(...LOOK_ROUND);
        goingTo = undefined;
        const near = spots();
        if (near.length > 0) way = findWay(land, state.position, dice.pick(near));
      } else {
        const roads = land.roads.filter((r) => r.from === state.placeId || r.to === state.placeId);
        const road = dice.pick(roads);
        const out = road.from === state.placeId;
        goingTo = out ? road.to : road.from;
        way = (out ? [...road.points] : [...road.points].reverse()).map(({ x, z }) => ({ x, z }));
      }
    }
    // One second of walking.
    for (let left = STROLL; left > 0 && way[0];) {
      const { x, z } = state.position;
      const [dx, dz] = [way[0].x - x, way[0].z - z];
      const length = Math.sqrt(dx * dx + dz * dz);
      const step = Math.min(left, length);
      if (length < 0.01) {
        way.shift();
        continue;
      }
      facing = { x: dx / length, z: dz / length };
      const to = { x: x + facing.x * step, z: z + facing.z * step };
      if (!land.canWalk(x, z, to.x, to.z)) {
        // Someone would walk around it. What matters here is only to get on.
        state = { ...state, position: { ...way[0] } };
        break;
      }
      state = applyAction(state, { type: 'walk', ...to }, testContent);
      left -= step;
    }
    state = applyAction(state, { type: 'pass-time', minutes: 60 / SECONDS_PER_HOUR }, testContent);

    if (second % FOLK_STAY === 0) {
      const town = land.townAt(state.position.x, state.position.z);
      const near = town ? spots() : [];
      folk =
        town && near.length > 0
          ? Array.from({ length: FOLK[town.settlement.kind] }, (_, i) => {
              const spot = dice.pick(near);
              return { id: `folk-${i}`, x: spot.x + dice.int(-8, 8) / 10, z: spot.z };
            })
          : [];
      animals = animalPlaces(state, testContent).map(({ animal, x, z }) => ({
        id: animal.id,
        x: x + dice.int(-6, 6),
        z: z + dice.int(-6, 6),
        doing: dice.pick(DOINGS),
      }));
    }
    const around: Around = { facing, people: folk, animals };
    const saying = nextRemark(state, testContent, around, pace);
    if (!saying) continue;
    state = applyAction(state, { type: 'remark', around, pace }, testContent);
    heard.push({ second, id: saying.id, by: saying.by });
  }
  return { heard, state };
}
