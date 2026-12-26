/**
 * Travel by map: journeys along the roads and by ship, and sleeping.
 * The rules are in docs/design/world.md.
 *
 * Depends on: scene.ts (events), passTime.ts, time.ts, turn.ts, world.ts,
 * character.ts, fog.ts, land.ts, party.ts, walking.ts.
 */
import { maxHealth } from './character';
import { clearFog } from './fog';
import { partyMembers } from './party';
import { passTime } from './passTime';
import { drawScene } from './scene';
import { landOf } from './land';
import { clockAt, hoursUntil, NIGHTFALL } from './time';
import { notice, type Turn } from './turn';
import { moveTo, squareOf } from './walking';
import { exitsFrom, type Road } from './world';

/** Hours walked before something may happen. */
const STRETCH_HOURS = 4;
/** The chance, in percent, that something happens after a stretch by day. */
const ROAD_EVENT_CHANCE = 35;
/** Added to that chance at night. */
const NIGHT_EVENT_CHANCE = 15;
/** The chance that something happens after a stretch at sea. */
const SEA_EVENT_CHANCE = 20;
/** The chance that something happens in camp. */
const CAMP_EVENT_CHANCE = 30;
/** Hours of a night's sleep. */
const SLEEP_HOURS = 8;

/** The fare for a sea route, in silver per person. */
export function seaFare(road: Road): number {
  return Math.round(road.hours * 0.75);
}

/** Sets out for a neighbouring settlement. Throws if no road leads there. */
export function setOut(turn: Turn, to: string): void {
  const { state } = turn;
  const exit = exitsFrom(state.world, state.placeId).find((e) => e.to.id === to);
  if (!exit) throw new Error(`No road leads from "${state.placeId}" to "${to}".`);
  const sea = exit.road.kind === 'sea';
  if (sea) {
    const fare = seaFare(exit.road) * state.party.length;
    if (state.silver < fare) throw new Error(`The fare is ${fare} silver.`);
    state.silver -= fare;
    notice(turn, `You pay ${fare} silver for passage.`);
  }
  state.journey = { to, hoursTotal: exit.road.hours, hoursDone: 0, sea };
  travelOn(turn);
}

/**
 * Walks on until something happens, night falls, or the journey ends. At
 * night it only goes one stretch at a time, because the player chose to.
 */
export function travelOn(turn: Turn): void {
  const { state, dice } = turn;
  while (state.journey && !state.scene) {
    const { journey } = state;
    const clock = clockAt(state.hour);
    const left = journey.hoursTotal - journey.hoursDone;
    // By day, stop at nightfall. Ships sail through the night.
    const untilNight = journey.sea || clock.isNight ? Infinity : hoursUntil(state.hour, NIGHTFALL);
    const stretch = Math.min(STRETCH_HOURS, left, untilNight);
    passTime(turn, stretch);
    journey.hoursDone += stretch;

    if (journey.hoursDone >= journey.hoursTotal) {
      arrive(turn);
      return;
    }
    if (!journey.sea) moveAlong(turn);
    const night = clockAt(state.hour).isNight;
    const chance = journey.sea
      ? SEA_EVENT_CHANCE
      : ROAD_EVENT_CHANCE + (night ? NIGHT_EVENT_CHANCE : 0);
    if (dice.chance(chance) && drawScene(turn, journey.sea ? 'sea' : 'road')) return;
    if (night && !journey.sea) {
      if (!clock.isNight) notice(turn, 'Night falls.');
      return;
    }
  }
}

/** Ends the journey in the square of its destination. */
function arrive(turn: Turn): void {
  const { state } = turn;
  if (!state.journey) return;
  const { x, z } = squareOf(state, state.journey.to);
  state.journey = null;
  moveTo(turn, x, z);
}

/** Moves the party to where on the road it has got to, seeing the land on the way. */
function moveAlong(turn: Turn): void {
  const { state } = turn;
  const { journey, placeId } = state;
  if (!journey) return;
  const road = landOf(state).roads.find(
    (r) =>
      (r.from === placeId && r.to === journey.to) || (r.to === placeId && r.from === journey.to),
  );
  if (!road) return;
  const points = road.from === placeId ? road.points : [...road.points].reverse();
  const reached = Math.floor((journey.hoursDone / journey.hoursTotal) * (points.length - 1));
  // The road can pass through other settlements; the journey goes on past them.
  points.slice(0, reached + 1).forEach((p, i) => {
    if (i % 8 === 0) clearFog(state.explored, p.x, p.z);
  });
  const at = points[reached];
  if (at) state.position = { x: at.x, z: at.z };
  state.inTown = false;
}

/** Turns around on the road and heads back. Ships do not turn back. */
export function turnBack(turn: Turn): void {
  const { state } = turn;
  const { journey } = state;
  if (!journey || journey.sea) throw new Error('There is no turning back now.');
  const from = state.placeId;
  state.placeId = journey.to;
  state.journey = {
    ...journey,
    to: from,
    hoursDone: journey.hoursTotal - journey.hoursDone,
  };
  travelOn(turn);
}

/** Camps by the road, or sleeps in a settlement. Something may happen in camp. */
export function sleep(turn: Turn): void {
  const { state, dice } = turn;
  if (state.journey?.sea) throw new Error('The ship sails on; there is no need to camp.');
  passTime(turn, SLEEP_HOURS);
  const hurt = partyMembers(state).some((m) => m.health < maxHealth(m));
  for (const member of partyMembers(state)) {
    // A night's rest heals a quarter of full health.
    const full = maxHealth(member);
    member.health = Math.min(full, member.health + Math.ceil(full / 4));
  }
  notice(turn, hurt ? 'You sleep, and wake a little stronger.' : 'You sleep, and wake rested.');
  if (!state.inTown && dice.chance(CAMP_EVENT_CHANCE)) drawScene(turn, 'camp');
}
