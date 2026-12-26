/**
 * Battles under way: brings people in, watches for the moments that a battle's
 * data names, makes them happen, and goes from stage to stage, all within one
 * fight. `advance` is asked each time a fight checks whether it is over, so
 * nothing else in the rules has to know that a story is being told.
 *
 * Depends on: battleData.ts, field.ts, fight.ts, fighters.ts, ground.ts,
 * pushing.ts, wounds.ts of this folder.
 */
import {
  flagsOf,
  type Battle,
  type BattleCondition,
  type BattleDeed,
  type BattleState,
  type Enter,
  type Moment,
  type Place,
} from './battleData';
import { apart, toward, type Spot } from './field';
import { standing, type Fight, type FightContent, type Fighter, type Fray } from './fight';
import { foeFighter } from './fighters';
import { bareGround, ignite, kindle, type Ground } from './ground';
import { roomNear } from './pushing';
import { breathe, die, rise } from './wounds';

/** Rounds that a broken band runs before all who are left are gone. */
const ROUT_ROUNDS = 2;
/** Rounds without anyone being hurt after which a stage is taken to be over. */
const STANDSTILL = 8;
/** Those who come in together stand this far apart, in metres. */
const APART = 1.5;
/** The share of their health that those have who come back, and that whoever gets up for a last deed has. */
const BACK_AGAIN = 0.5;
const LAST_DEED = 0.3;
/** How near someone stands to whoever they shield, in metres. */
const SHIELDING = 1.5;
/** How many enemies cut someone down, and from how far they come, in metres. */
const BLADES = { most: 3, within: 6 } as const;

/** The battle of a fight, as data. */
function plotOf(content: FightContent, battle: BattleState): Battle {
  const plot = content.battles[battle.id];
  if (!plot) throw new Error(`There is no battle "${battle.id}".`);
  return plot;
}

/** Something measured east and south in the data, as it lies in the world. */
const turned = ({ north }: Pick<BattleState, 'north'>, { x, z }: Spot): Spot => ({
  x: -north.z * x - north.x * z,
  z: north.x * x - north.z * z,
});

/** Where a place is. */
function spotOf(battle: Pick<BattleState, 'points' | 'north'>, place: Place): Spot {
  const [name, x, z] = typeof place === 'string' ? [place, 0, 0] : [place.from, place.x, place.z];
  const point = battle.points[name];
  if (!point) throw new Error(`There is no point "${name}".`);
  const by = turned(battle, { x, z });
  return { x: point.x + by.x, z: point.z + by.z };
}

/** Where the `i`th of some people stands who come to one place: around it, ring by ring. */
export function placeInGroup({ x, z }: Spot, i: number): Spot {
  if (i === 0) return { x, z };
  const ring = i <= 4 ? 1 : 2;
  const [dx, dz] = AROUND[(i - 1) % AROUND.length] as (typeof AROUND)[number];
  return { x: x + dx * APART * ring, z: z + dz * APART * ring };
}
/** Beside first, then behind and before. */
const AROUND = [
  [1, 0.2],
  [-1, 0.2],
  [0.3, 1],
  [-0.3, -1],
] as const;

/** Whether something is so in a battle. `fight` is missing before the first blow. */
function holds(condition: BattleCondition, battle: BattleState, fight: Fight | undefined): boolean {
  if ('not' in condition) return !holds(condition.not, battle, fight);
  if ('any' in condition) return condition.any.some((c) => holds(c, battle, fight));
  if ('way' in condition) return battle.way === condition.way;
  if ('flag' in condition) return battle.flags.includes(condition.flag);
  if (!fight) return false;
  const count = (state: Ground['props'][number]['state']): number =>
    fight.ground.props.filter((p) => p.state === state).length;
  if ('round' in condition) return fight.round - battle.since + 1 >= condition.round;
  if ('fallen' in condition) return goneFrom(fight) - battle.gone >= condition.fallen;
  if ('left' in condition) return standing(fight, 'foes').length <= condition.left;
  if ('down' in condition) {
    // Whoever has not come yet is not down.
    const who = fight.fighters.find((f) => f.id === condition.down);
    return who !== undefined && who.state !== 'standing';
  }
  if ('saved' in condition) return count('safe') >= condition.saved;
  if ('burning' in condition) return count('burning') >= condition.burning;
  if ('burnt' in condition) return count('burnt') >= condition.burnt;
  return fight.ground.props.some((p) => p.id === condition.opened && p.state === 'open');
}

/** Enemies who are out of a fight. */
const goneFrom = (fight: Fight): number =>
  fight.fighters.filter((f) => f.side === 'foes' && f.state !== 'standing').length;

/** Whether all of some conditions hold. None at all do. */
const allHold = (
  list: readonly BattleCondition[] | undefined,
  battle: BattleState,
  fight: Fight | undefined,
): boolean => (list ?? []).every((c) => holds(c, battle, fight));

/** Makes everyone who comes in together. */
function recruits(
  content: FightContent,
  battle: BattleState,
  enters: readonly Enter[],
  fight: Fight | undefined,
): Fighter[] {
  const plot = plotOf(content, battle);
  const way = plot.ways.find((w) => w.id === battle.way);
  return enters.flatMap((enter) => {
    if (!allHold(enter.when, battle, fight)) return [];
    if (enter.person !== undefined) {
      const { person } = enter;
      const known = plot.people[person];
      if (!known) throw new Error(`Nobody called "${person}" is in this battle.`);
      // Whoever is here already, or has fallen, does not come again.
      if (fight?.fighters.some((f) => f.id === person)) return [];
      const at = spotOf(battle, way?.people?.[person] ?? enter.at);
      return [
        {
          ...foeFighter(content, known.kind, person, at, known.side),
          ...(known.name === undefined ? {} : { name: known.name }),
          ally: known.side === 'party',
          proper: true,
          kept: known.kept ?? false,
        },
      ];
    }
    const middle = spotOf(battle, enter.at);
    return Array.from({ length: enter.count ?? 1 }, (_, i) => {
      battle.entered += 1;
      const id = `${enter.kind}-${battle.entered}`;
      return foeFighter(content, enter.kind ?? '', id, placeInGroup(middle, i));
    });
  });
}

/** Everything a battle begins with, for `beginFight`. */
export interface Opening {
  readonly battle: BattleState;
  readonly ground: Ground;
  /** Everyone of the first stage. The party is added by whoever begins the fight. */
  readonly fighters: readonly Fighter[];
  /** Where the hero and companions stand. */
  readonly party: Spot;
  readonly unnoticed: 'party' | 'foes' | undefined;
}

/** What a place knows of itself, for a battle that is fought there. */
export interface BattleGround {
  /** Which way its north is, as a step of length 1. Up the map if left out. */
  readonly north?: Spot;
  /** Where its own spots are, by name. The points it does not know lie around the middle. */
  readonly points?: Readonly<Record<string, Spot>>;
  /** Its own things that a battle can use instead of bringing its own. */
  readonly things?: readonly (Spot & { readonly kind: string })[];
  /** What the story remembers: a battle that is tried again goes on where it had got to. */
  readonly flags?: Readonly<Record<string, unknown>>;
}

/** How far a thing of the place may be from where the data has one, in metres. */
const THEIRS_WITHIN = 9;

/** Sets up a battle around a spot. */
export function openBattle(
  content: FightContent,
  battleId: string,
  wayId: string,
  centre: Spot,
  { north = { x: 0, z: -1 }, points: known = {}, things = [], flags = {} }: BattleGround = {},
): Opening {
  const plot = content.battles[battleId];
  const way = plot?.ways.find((w) => w.id === wayId);
  if (!plot || !way) throw new Error(`There is no battle "${battleId}" that begins "${wayId}".`);
  const points = Object.fromEntries(
    Object.entries(plot.points).map(([name, point]) => {
      const by = turned({ north }, point);
      const { x, z } = known[name] ?? { x: centre.x + by.x, z: centre.z + by.z };
      return [name, { x, z }];
    }),
  );
  const battle: BattleState = {
    id: battleId,
    way: wayId,
    stage: 0,
    since: 1,
    points,
    north: { x: north.x, z: north.z },
    gone: 0,
    entered: 0,
    done: [],
    flags: flagsOf(plot).filter((flag) => Object.hasOwn(flags, flag)),
    rout: null,
    scene: null,
    between: false,
  };
  battle.stage = nextStage(plot, battle, 0, undefined);
  const stage = plot.stages[battle.stage];
  if (!stage) throw new Error(`The battle "${battleId}" has nothing to begin with.`);
  return {
    battle,
    ground: {
      ...bareGround(),
      props: plot.props.map((p) => {
        const spot = spotOf(battle, p.at);
        const [own] = things
          .filter((t) => t.kind === p.stands && apart(t, spot) <= THEIRS_WITHIN)
          .sort((a, b) => apart(a, spot) - apart(b, spot));
        return {
          id: p.id,
          kind: p.kind,
          x: own?.x ?? spot.x,
          z: own?.z ?? spot.z,
          turned: p.turned ?? 0,
          state: 'whole',
          left: 0,
          ...(own ? { theirs: true as const } : {}),
        };
      }),
    },
    fighters: recruits(content, battle, stage.enter, undefined),
    party: spotOf(battle, way.party),
    unnoticed: way.unnoticed,
  };
}

/** The first stage from some place on that is not passed over. */
function nextStage(
  plot: Battle,
  battle: BattleState,
  from: number,
  fight: Fight | undefined,
): number {
  const found = plot.stages.findIndex((s, i) => i >= from && allHold(s.only, battle, fight));
  return found < 0 ? plot.stages.length : found;
}

/** Where the party finds itself after a battle that it did not win, if the data says. */
export function retreatFrom(content: FightContent, battle: BattleState): Spot | undefined {
  const { retreat } = plotOf(content, battle);
  return retreat === undefined ? undefined : spotOf(battle, retreat);
}

/** What the player is after now, or undefined if this is no battle or it is over. */
export function goalOf(content: FightContent, fight: Fight): string | undefined {
  return fight.battle
    ? content.battles[fight.battle.id]?.stages[fight.battle.stage]?.goal
    : undefined;
}

/**
 * Lets the battle of a fight go on: moments come, and stages end and begin.
 * Returns whether there is more to come, so that the fight is not over.
 */
export function advance(fray: Fray): boolean {
  const { fight, content } = fray;
  const { battle } = fight;
  if (!battle) return false;
  const plot = plotOf(content, battle);
  if (battle.rout && fight.round - battle.rout.round >= ROUT_ROUNDS) scatter(fray);
  // Each turn of this loop ends a stage.
  while (battle.scene === null) {
    if (battle.between && !beginNext(fray, battle, plot)) break;
    const stage = plot.stages[battle.stage];
    if (!stage) return false;
    for (const moment of stage.moments) {
      if (isDue(moment, battle, fight)) bring(fray, battle, moment);
    }
    if (battle.scene !== null) break;
    const isOver = (): boolean =>
      standing(fight, 'foes').length === 0 ||
      fight.quietRounds >= STANDSTILL ||
      allHold(stage.until, battle, fight);
    if (!isOver()) return true;
    // What must happen does so now, which may bring in more enemies.
    for (const moment of stage.moments) {
      const has = battle.done.some((d) => d.id === moment.id);
      if (moment.sure && !has && allHold(moment.only, battle, fight)) bring(fray, battle, moment);
    }
    if (!isOver()) return true;
    fight.quietRounds = 0;
    for (const deed of stage.after ?? []) happen(fray, battle, deed);
    battle.between = true;
  }
  return battle.stage < plot.stages.length || battle.scene !== null;
}

/** Begins the next stage. Returns whether there is one. */
function beginNext(fray: Fray, battle: BattleState, plot: Battle): boolean {
  const { fight, content, events } = fray;
  battle.between = false;
  battle.stage = nextStage(plot, battle, battle.stage + 1, fight);
  battle.since = fight.round;
  battle.gone = goneFrom(fight);
  const next = plot.stages[battle.stage];
  if (!next) return false;
  events.push({ type: 'stage', stage: next.id, goal: next.goal });
  enter(fray, recruits(content, battle, next.enter, fight));
  return true;
}

/** Whether the time for something has come. */
function isDue(moment: Moment, battle: BattleState, fight: Fight): boolean {
  const last = battle.done.find((d) => d.id === moment.id);
  if (last && (moment.every === undefined || fight.round - last.round < moment.every)) return false;
  return allHold(moment.when, battle, fight) && allHold(moment.only, battle, fight);
}

/** Has a moment come. */
function bring(fray: Fray, battle: BattleState, moment: Moment): void {
  battle.done = [
    ...battle.done.filter((d) => d.id !== moment.id),
    { id: moment.id, round: fray.fight.round },
  ];
  for (const deed of moment.do) happen(fray, battle, deed);
}

/** Makes one thing happen. */
function happen(fray: Fray, battle: BattleState, deed: BattleDeed): void {
  const { fight, content, events } = fray;
  if ('enter' in deed) {
    enter(fray, recruits(content, battle, deed.enter, fight));
  } else if ('say' in deed) {
    const speaker = deed.say.who
      .map((id) => fight.fighters.find((f) => f.id === id))
      .find((f) => f?.state === 'standing');
    if (speaker) events.push({ type: 'said', who: speaker.id, text: deed.say.text });
  } else if ('fall' in deed) {
    fall(fray, battle, deed.fall);
  } else if ('ignite' in deed) {
    for (const id of deed.ignite) ignite(fray, id);
  } else if ('flag' in deed) {
    if (!battle.flags.includes(deed.flag)) battle.flags.push(deed.flag);
  } else if ('rally' in deed) {
    const { most, at } = deed.rally;
    const spot = spotOf(battle, at);
    const back = fight.fighters.filter((f) => f.side === 'foes' && f.state === 'escaped');
    enter(
      fray,
      back.slice(0, most).map((f, i) => ({
        ...f,
        ...placeInGroup(spot, i),
        state: 'standing',
        health: Math.max(1, Math.round(f.maxHealth * BACK_AGAIN)),
      })),
    );
  } else if ('rout' in deed) {
    const spot = spotOf(battle, deed.rout);
    battle.rout = { ...spot, round: fight.round };
    events.push({ type: 'routed', to: spot });
  } else if ('breathe' in deed) {
    breathe(fray, deed.breathe / 100);
  } else if (allHold(deed.when, battle, fight)) {
    battle.scene = deed.scene;
  }
}

/** Puts people into the fight. They are seen at once, and act after everyone else. */
function enter(fray: Fray, fighters: readonly Fighter[]): void {
  const { fight, events } = fray;
  fighters.forEach((made, i) => {
    const fighter = structuredClone(made);
    Object.assign(fighter, roomNear(fray, fighter, fighter));
    const to = toward(fighter, fight.centre);
    Object.assign(fighter, { faceX: to.x, faceZ: to.z });
    const old = fight.fighters.findIndex((f) => f.id === fighter.id);
    if (old >= 0) fight.fighters[old] = fighter;
    else {
      fight.fighters.push(fighter);
      fight.order.push(fighter.id);
    }
    const known = { id: fighter.id, x: fighter.x, z: fighter.z };
    const side = fighter.side === 'party' ? 'foes' : 'party';
    fight.known[side] = [...fight.known[side].filter((k) => k.id !== fighter.id), known];
    events.push({
      type: 'entered',
      fighter: structuredClone(fighter),
      ...(i > 0 ? { together: true as const } : {}),
    });
  });
}

/** Everyone who is left of a broken band is gone. */
function scatter({ fight, events }: Fray): void {
  standing(fight, 'foes').forEach((who, i) => {
    who.state = 'escaped';
    who.conditions = [];
    events.push({
      type: 'escaped',
      who: who.id,
      at: { x: who.x, z: who.z },
      ...(i > 0 ? { together: true as const } : {}),
    });
  });
}

/** Someone falls because the story says so. */
function fall(
  fray: Fray,
  battle: BattleState,
  { who: id, by, from, at: stand, shielding }: Extract<BattleDeed, { fall: unknown }>['fall'],
): void {
  const { fight, events } = fray;
  const who = fight.fighters.find((f) => f.id === id);
  if (!who || who.state === 'dead') return;
  // Down, they get up once more: what they do last is their own.
  if (who.state === 'downed') rise(fray, who, LAST_DEED);
  const source = from === undefined ? undefined : spotOf(battle, from);
  const hero = shielding && fight.fighters.find((f) => f.hero && f.state === 'standing');
  const way = hero && toward(hero, source ?? fight.centre);
  const goal = way
    ? { x: hero.x + way.x * SHIELDING, z: hero.z + way.z * SHIELDING }
    : stand && spotOf(battle, stand);
  if (goal) {
    const to = roomNear(fray, who, goal);
    events.push({
      type: 'moved',
      who: who.id,
      way: [{ x: who.x, z: who.z }, to],
      manner: 'run',
    });
    Object.assign(who, to);
  }
  const at = { x: who.x, z: who.z };
  const near = standing(fight, 'foes').sort((a, b) => apart(a, who) - apart(b, who));
  /** A bolt or a pot is thrown by whoever stands where it comes from, if anyone does. */
  const thrower = source && near.find((f) => apart(f, source) < 3);
  const blades = near.filter((f) => apart(f, who) <= BLADES.within).slice(0, BLADES.most);
  events.push({
    type: 'fated',
    who: who.id,
    by,
    others: by === 'blades' ? blades.map((f) => f.id) : thrower ? [thrower.id] : [],
    from: thrower ? { x: thrower.x, z: thrower.z } : (source ?? near[0] ?? at),
    at,
    shielding: hero ? hero.id : null,
  });
  fight.hurtThisRound = true;
  die(fray, who);
  if (by === 'flame') kindle(fray, at);
}
