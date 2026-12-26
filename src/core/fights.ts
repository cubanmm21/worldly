/**
 * Fights in the game: the only link between a game and the rules of a fight
 * (fight/). It begins one with a band, passes on what fighters do, and works
 * out what is left when it is over: health, experience, silver, and the dead.
 *
 * The stage plays what happened. It asks `newsOf` for it, which is never saved:
 * whoever loads a game sees the fight as it stands.
 *
 * Depends on: fight/ (the rules), companions.ts, gear.ts (what people wear), bands.ts,
 * applyEffects.ts (experience), guards.ts, scene.ts, ids.ts, land.ts, medicine.ts, party.ts,
 * passTime.ts, places.ts, schema.ts, time.ts, turn.ts;
 * state.ts and content.ts (types).
 */
import { distanceTo, STARTING_DISTANCE } from './bands';
import { maxHealth, PLAYER_ID } from './character';
import { mourn } from './companions';
import type { GameContent } from './content';
import { awardXp } from './applyEffects';
import {
  act,
  aftermath,
  beginFight,
  chanceUnnoticed,
  characterFighter,
  fieldOnLand,
  fightSchema,
  foeFighter,
  openBattle,
  over,
  placeInGroup,
  retreatFrom,
  resume,
  type BattleGround,
  type Battlefield,
  type Bout,
  type Fight,
  type FightAction,
  type FightEvent,
  type Fighter,
  type Spot,
  type Standing,
} from './fight';
import { outfitOf } from './gear';
import { afterGuards, alliesAgainst, guardOf, named } from './guards';
import { idSchema } from './ids';
import { landOf } from './land';
import { injure } from './medicine';
import { partyMembers, playerOf } from './party';
import { passTime } from './passTime';
import { groundsOf } from './places';
import { goOnAfterFight } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { clockAt } from './time';
import { startScene } from './scene';
import { notice, type Turn } from './turn';

/** The share of the silver that robbers leave, and that those who yield keep. */
const LEFT_BY_ROBBERS = 0.2;
const KEPT_BY_YIELDING = 0.5;
/** The least share of health with which people get up after a fight among friends. */
const WINDED = 0.5;
/** Hours until a robbed hero wakes. */
const HOURS_OUT_COLD = 6;
/** How far around a spot is searched for one to stand on, in metres. */
const SEARCH = 12;

/** How far from the hero others of the party can be as a fight begins, in metres. */
const FOLLOWS_WITHIN = 14;

/** What grows or lies on a battlefield and is not part of the land: core does not know it. */
const THINGS = {
  tree: { name: 'a tree', top: Infinity },
  boulder: { name: 'a boulder', top: 1.1 },
  crag: { name: 'a crag', top: Infinity },
} as const;
/** Schema for one of them. */
const thingSchema = z.strictObject({
  kind: z.enum(['tree', 'boulder', 'crag']),
  x: z.number(),
  z: z.number(),
  radius: z.number().min(0).max(4),
});
/** A tree or a rock on a battlefield, as the stage passes it in. */
export type Thing = z.infer<typeof thingSchema>;
/** The most of them on one battlefield. */
export const MAX_THINGS = 800;
/** Schema for all of them. The reducer checks what the stage sends with it. */
const thingsSchema = z.array(thingSchema).max(MAX_THINGS);

/** Schema for where members of the party stand as a fight begins, by their IDs. */
const placesSchema = z.record(idSchema, z.strictObject({ x: z.number(), z: z.number() }));
/** Where members of the party stand as a fight begins, by their IDs. */
export type Places = z.infer<typeof placesSchema>;

/** Schema for the fight of a game, with the ground it is on. */
export const gameFightSchema = z.strictObject({
  bandId: idSchema.describe('The band it is against, or the battle it is.'),
  things: thingsSchema.describe('The trees and rocks around, as they were when it began.'),
  fight: fightSchema,
});
/** The fight of a game. */
export type GameFight = z.infer<typeof gameFightSchema>;

/** Who begins a fight: a band that has noticed the party, or the party. */
export type Beginner = 'them' | 'party';

/** What happened in the step that led to a fight. */
const NEWS = new WeakMap<Fight, readonly FightEvent[]>();

/** What happened in the last step of a fight, in order. Nothing for one that was just loaded. */
export function newsOf(fight: Fight): readonly FightEvent[] {
  return NEWS.get(fight) ?? [];
}

/** What `boutOf` worked out last. Reading the ground takes a moment, and all steps share it. */
let known: { readonly key: string; readonly field: Battlefield } | undefined;

/** The ground of a fight. */
function fieldOf(
  state: Pick<GameState, 'seed' | 'world'>,
  centre: { readonly x: number; readonly z: number },
  things: readonly Thing[],
): Battlefield {
  const key = [state.seed, centre.x, centre.z, things.length].join(':');
  if (known?.key !== key) {
    known = { key, field: fieldOnLand(landOf(state), centre, standingAmong(things)) };
  }
  return known.field;
}

/** Tells what of a list of things stands at a spot. */
function standingAmong(things: readonly Thing[]): (x: number, z: number) => Standing | undefined {
  // By squares of one metre, since a fight asks thousands of times.
  const squares = new Map<string, Thing[]>();
  for (const thing of things) {
    const { x, z, radius } = thing;
    for (let i = Math.floor(x - radius); i <= x + radius; i++) {
      for (let j = Math.floor(z - radius); j <= z + radius; j++) {
        const key = `${i}:${j}`;
        squares.set(key, [...(squares.get(key) ?? []), thing]);
      }
    }
  }
  return (x, z) => {
    const found = squares
      .get(`${Math.floor(x)}:${Math.floor(z)}`)
      ?.find((t) => (t.x - x) ** 2 + (t.z - z) ** 2 <= t.radius ** 2);
    return found && { kind: found.kind, solid: true, ...THINGS[found.kind] };
  };
}

/** Everything needed to ask about the fight of a game, or undefined if there is none. */
export function boutOf(state: GameState, content: GameContent): Bout | undefined {
  if (!state.fight) return undefined;
  const { fight, things } = state.fight;
  const field = over(fieldOf(state, fight.centre, things), fight, content.props);
  return { fight, content, field };
}

/** What one of some people carries of what all have, by their place among them from 0. */
function shareOf(all: number, i: number, people: number): number {
  return Math.floor(all / people) + (i < all % people ? 1 : 0);
}

/** Where a member of the party stands: where the stage says, if that can be, or by the hero. */
function placeIn(state: GameState, sent: Places[string] | undefined): { x: number; z: number } {
  const { x, z } = state.position;
  if (!sent) return { x, z };
  const isNear = (sent.x - x) ** 2 + (sent.z - z) ** 2 <= FOLLOWS_WITHIN ** 2;
  return isNear && landOf(state).canStand(sent.x, sent.z) ? sent : { x, z };
}

const isHero = ({ id }: { readonly id: string }): boolean => id === PLAYER_ID;

/** The party as fighters, each where `at` says. They share what all have between them. */
function partyAt(
  { state, content }: Turn,
  at: (id: string, i: number) => Spot,
  members = partyMembers(state),
): Fighter[] {
  const { bandages, draughts } = state.supplies;
  return members.map((member, i, { length }) =>
    characterFighter(
      content,
      member,
      {
        outfit: outfitOf(content, member),
        bandages: shareOf(bandages, i, length),
        draughts: shareOf(draughts, i, length),
      },
      at(member.id, i),
      isHero(member),
    ),
  );
}

/** What begins a battle: which one, in which of its ways, and where its middle is. */
export interface BattleCall {
  readonly battleId: string;
  readonly way: string;
  readonly at: Spot;
  readonly things: readonly Thing[];
  /** The site it is at, which has its own spots and things. Without one it is open ground. */
  readonly site?: string;
}

/** The battle that the story has called for, and where; undefined if none, or nowhere. */
export function calledBattle(
  state: GameState,
  content: GameContent,
): Omit<BattleCall, 'things'> | undefined {
  if (state.battle === null) return undefined;
  const { id, way, site } = state.battle;
  const at = groundsOf(state, content, { site });
  return at && { battleId: id, way, at: { x: at.x, z: at.z }, site };
}

/** What a site knows of itself, for a battle there. */
function groundAt(
  state: GameState,
  content: GameContent,
  site: string | undefined,
): Omit<BattleGround, 'flags'> {
  const at = site === undefined ? undefined : groundsOf(state, content, { site });
  if (!at) return {};
  return {
    north: { x: at.northX, z: at.northZ },
    points: Object.fromEntries(at.spots.map(({ id, x, z }) => [id, { x, z }])),
    things: at.fixtures.map(({ kind, x, z }) => ({ kind, x, z })),
  };
}

/**
 * Begins a battle of the story (battles.json). What happened in it is told by flags
 * of the game, set as they come, e.g. `a3-pell-dead`. If it is not won, the cue that called
 * for it may do so again, and it goes on where it had got to.
 */
export function startBattle(turn: Turn, call: BattleCall): void {
  const { state, content, dice } = turn;
  const { battleId, way, at, site } = call;
  const things = thingsSchema.parse(call.things);
  const centre = { x: at.x, z: at.z };
  const opening = openBattle(content, battleId, way, centre, {
    ...groundAt(state, content, site),
    flags: state.flags,
  });
  state.battle = null;
  const party = partyAt(turn, (_, i) => placeInGroup(opening.party, i));
  const step = beginFight(
    {
      rng: dice.state,
      centre,
      dark: clockAt(state.hour).isNight,
      fighters: [...party, ...opening.fighters],
      unnoticed: opening.unnoticed,
      battle: opening.battle,
      ground: opening.ground,
    },
    fieldOf(state, centre, things),
    content,
  );
  settle(turn, battleId, things, step);
}

/** Keeps what a step led to: the fight, its flags, and a conversation it waits for. */
function settle(
  turn: Turn,
  bandId: string,
  things: GameFight['things'],
  step: { readonly fight: Fight; readonly events: readonly FightEvent[] },
): void {
  const { state } = turn;
  state.fight = { bandId, things, fight: step.fight };
  NEWS.set(step.fight, step.events);
  const { battle } = step.fight;
  if (!battle) return;
  for (const flag of battle.flags) state.flags[flag] ??= state.hour;
  if (battle.scene !== null) startScene(turn, battle.scene);
}

/** Goes on with a battle once the conversation it waited for is over. */
export function endFightScene(turn: Turn): void {
  const { state, content } = turn;
  if (!state.fight?.fight.battle?.scene || state.scene) return;
  const { bandId, things, fight } = state.fight;
  settle(turn, bandId, things, resume(fight, fieldOf(state, fight.centre, things), content));
}

/** Whether a conversation goes on in the middle of a fight. */
export function isTalkingInFight(state: Pick<GameState, 'fight'>): boolean {
  return (state.fight?.fight.battle?.scene ?? null) !== null;
}

/** Begins a fight with a band nearby. Throws if it is too far away. */
export function startFight(
  turn: Turn,
  bandId: string,
  by: Beginner,
  sent: readonly Thing[],
  sentPlaces: Places = {},
): void {
  const { state, content, dice } = turn;
  const band = state.bands.find((b) => b.id === bandId);
  if (!band) throw new Error('There is nobody to fight.');
  // Whom a scene has attack is there already.
  const called = state.call === bandId;
  if (!called && distanceTo(band, state) > STARTING_DISTANCE)
    throw new Error('That is too far away.');
  const things = thingsSchema.parse(sent);
  const places = placesSchema.parse(sentPlaces);

  const { x, z } = state.position;
  const guard = guardOf(content, band);
  const members = partyMembers(state).filter((m) => guard?.friendly !== 'bout' || isHero(m));
  const party = partyAt(turn, (id) => placeIn(state, places[id]), members);
  // Among friends nobody dies, however hard they are hit.
  const kept = guard?.friendly !== undefined;
  const meant = (f: Fighter): Fighter => (kept ? { ...f, kept } : f);
  const own = [...party, ...(guard ? alliesAgainst(turn, guard) : [])].map(meant);
  const foes = band.foes.map((f) => meant(named(content, foeFighter(content, f.foeId, f.id, f))));
  const centre = { x: (x + band.x) / 2, z: (z + band.z) / 2 };
  const field = fieldOf(state, centre, things);
  const dark = clockAt(state.hour).isNight;
  // Whoever begins may do so before the others know they are there.
  const [comers, watchers] = by === 'party' ? [own, foes] : [foes, own];
  const chance = chanceUnnoticed(comers, watchers, {
    dark,
    trees: field.standsAt(x, z) !== undefined || things.length > MANY_TREES,
    above: heightOf(field, comers) - heightOf(field, watchers),
  });
  // A band that waits in the open seldom takes anyone unawares.
  const surprises = !called && dice.chance(by === 'party' ? chance : chance / 2);
  const step = beginFight(
    {
      rng: dice.state,
      centre,
      dark,
      fighters: [...own, ...foes],
      unnoticed: surprises ? (by === 'party' ? 'party' : 'foes') : undefined,
    },
    field,
    content,
  );
  state.call = null;
  state.fight = { bandId, things, fight: step.fight };
  state.bands = state.bands.filter((b) => b.id !== bandId);
  NEWS.set(step.fight, step.events);
}
/** From this many trees on a battlefield it is a wood, which helps whoever comes quietly. */
const MANY_TREES = 40;

/** The middle height of some fighters. */
function heightOf(field: Battlefield, fighters: readonly Fighter[]): number {
  return fighters.reduce((sum, f) => sum + field.heightAt(f.x, f.z), 0) / fighters.length;
}

/** The fighter whose turn it is does something. Throws if that is not allowed. */
export function fightOn(turn: Turn, action: FightAction): void {
  const { state, content } = turn;
  const bout = boutOf(state, content);
  if (!bout || !state.fight) throw new Error('There is no fight.');
  const step = act(bout.fight, bout.field, content, action);
  settle(turn, state.fight.bandId, state.fight.things, step);
}

/** Leaves the battlefield once the fight has ended, with whatever came of it. */
export function leaveFight(turn: Turn): void {
  const { state, content, dice } = turn;
  if (!state.fight) throw new Error('There is no fight.');
  const { fight, bandId } = state.fight;
  const after = aftermath({ fight, content });
  dice.state = after.rng;
  state.fight = null;

  const guard = guardOf(content, { id: bandId });
  const hero = fight.fighters.find(isHero);
  if (hero) {
    state.position = standNear(state, hero);
  }
  const total = (of: (f: Fighter) => number): number =>
    fight.fighters.reduce((sum, f) => sum + (state.party.includes(f.id) ? of(f) : 0), 0);
  state.supplies = { bandages: total((f) => f.bandages), draughts: total((f) => f.draughts) };
  for (const { id, alive, health, injuryId } of after.party) {
    const member = state.characters[id];
    if (!member) continue;
    const least = guard?.friendly ? Math.ceil(maxHealth(member) * WINDED) : 0;
    member.health = Math.max(health, least);
    if (injuryId !== null) {
      injure(content, member, injuryId);
      const name = content.injuries[injuryId]?.name ?? 'an injury';
      notice(turn, `${member.name} lives, but not unhurt: ${name.toLowerCase()}.`);
    }
    if (alive) continue;
    if (id === PLAYER_ID) {
      state.fallen = { hour: state.hour, to: nameOfFoe(fight, content) };
      return;
    }
    mourn(turn, member);
  }

  const { kind } = fight.ending ?? { kind: 'parted' };
  const lose = (kept: number, text: (silver: number) => string): void => {
    const lost = state.silver - Math.floor(state.silver * kept);
    state.silver -= lost;
    if (lost > 0) notice(turn, text(lost));
  };
  if (after.xp > 0) {
    notice(turn, `You learn from it: ${after.xp} experience.`);
    awardXp(turn, after.xp);
  }
  if (fight.battle && kind !== 'won') {
    letComeAgain(state, content, fight.battle.id);
    state.position = standNear(state, retreatFrom(content, fight.battle) ?? state.position);
  }
  if (guard) {
    afterGuards(turn, guard, fight.fighters, kind === 'won');
  }
  if (kind === 'won' && !guard) {
    const purse = content.bands[kindOf(bandId, content)]?.silver;
    const found = purse ? dice.int(purse.least, Math.max(purse.least, purse.most)) : 0;
    if (found > 0) {
      state.silver += found;
      notice(turn, `You find ${found} silver on them.`);
    }
  } else if (after.robbed) {
    lose(LEFT_BY_ROBBERS, (silver) => `You wake hours later. ${silver} silver is gone.`);
    passTime(turn, HOURS_OUT_COLD);
  } else if (kind === 'yielded' && !guard?.friendly) {
    lose(KEPT_BY_YIELDING, (silver) => `They let you go, and keep ${silver} silver.`);
  }
  goOnAfterFight(turn, kind === 'won');
}

/** Has the cues that call for a battle do so again, as soon as they hold. */
function letComeAgain(state: GameState, content: GameContent, battleId: string): void {
  for (const { id, effects = [] } of Object.values(content.cues)) {
    if (effects.some((e) => 'battle' in e && e.battle === battleId)) {
      state.cues = Object.fromEntries(Object.entries(state.cues).filter(([cue]) => cue !== id));
    }
  }
}

/** The kind of a band, from its ID: the kind, the hour, and a number. */
function kindOf(bandId: string, content: GameContent): string {
  return Object.keys(content.bands).find((id) => bandId.startsWith(`${id}-`)) ?? '';
}

/** Who the hero fell to, for the last page of their story. */
function nameOfFoe(fight: Fight, content: GameContent): string {
  const foe = fight.fighters.find((f) => f.side === 'foes' && f.state === 'standing');
  return (foe?.foeId && content.foes[foe.foeId]?.name) ?? 'the wilds';
}

/** A spot where someone can stand, as near as possible to another. */
function standNear(
  state: GameState,
  { x, z }: { readonly x: number; readonly z: number },
): { x: number; z: number } {
  const land = landOf(state);
  const steps = SEARCH * 2;
  let best = state.position;
  let least = Infinity;
  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      const far = i * i + j * j;
      if (far >= least || !land.canStand(x + i / 2, z + j / 2)) continue;
      least = far;
      best = { x: x + i / 2, z: z + j / 2 };
    }
  }
  return best;
}

/** Whether the hero's story is over. Death is for good. */
export function isOver(state: GameState): boolean {
  return state.fallen !== null || playerOf(state).health <= 0;
}
