/**
 * Guards: enemies who belong to a place. They stand where the data says, are
 * never met by chance, and stay dead once beaten. They may have something to
 * say before it comes to blows, and a scene, a point, or a cue can have them
 * attack. The fight itself is like any other (fights.ts). How to write them is
 * in docs/design/narrative.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, applyEffects.ts, bands.ts, conditions.ts,
 * effects.ts, guardLog.ts, land.ts, places.ts, scene.ts, turn.ts; content.ts and state.ts (types).
 */
import { applyEffects } from './applyEffects';
import { distanceTo, isGuards, noticeDistance, type Band } from './bands';
import { allHold, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { effectSchema } from './effects';
import {
  allyId,
  areBeaten,
  bandIdOf,
  guardMemberId,
  isElsewhere,
  knownOf,
  noteOf,
  residentBehind,
} from './guardLog';
import { foeFighter, type Fighter } from './fight';
import { idSchema, nameSchema } from './ids';
import { landOf } from './land';
import { findPlace, placeSchema, type Spot } from './places';
import { residentPlace } from './residents';
import { startScene } from './scene';
import { z } from './schema';
import type { GameState } from './state';
import { notice, type Turn } from './turn';

/** Guards are put in the world when the party comes this near, in metres. */
const POST_WITHIN = 120;
/** After a fight they did not lose, they are back once the party has gone this far, in metres. */
const BACK_BEYOND = 60;
/** When a scene has them attack, those farther off than this come running, in metres. */
const COMES_FROM = 18;
/** How far from the party those who come running, or lie in wait, stand, in metres. */
const AMBUSH = [7, 13] as const;
/** Between two of them, in metres. */
const APART = 1.6;
/** Tries to find a spot for one of them, and after how many any ground will do. */
const TRIES = { all: 80, open: 50 } as const;

/** Fights in which nobody means to kill: against the hero alone, or the whole party. */
export const FRIENDLY = ['bout', 'brawl'] as const;

/** Schema for the guards of one place. */
export const guardSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "quarry-guards".'),
    name: nameSchema.describe('What the player sees above them, e.g. "Deserters".'),
    foes: z
      .array(
        z.strictObject({
          foeId: idSchema.describe('Which kind of enemy, from foes.json.'),
          place: placeSchema
            .optional()
            .describe(
              'Where they stand. Left out, they are nowhere until a scene has them attack.',
            ),
          as: idSchema
            .optional()
            .describe('The resident who this is. They look the same, and are nowhere else.'),
        }),
      )
      .min(1)
      .max(12)
      .describe('Each of them.'),
    allies: z
      .array(
        z.strictObject({
          foeId: idSchema.describe('How they fight: a kind of fighter from foes.json.'),
          as: idSchema
            .optional()
            .describe('The resident who this is. They fight from where they stand, if it is near.'),
          when: z
            .array(conditionSchema)
            .min(1)
            .optional()
            .describe('They help only if all of these hold.'),
          mayDie: z
            .literal(true)
            .optional()
            .describe(
              'They can die in this fight for good. If left out, they live whatever happens.',
            ),
        }),
      )
      .min(1)
      .max(8)
      .optional()
      .describe('Those who fight at the side of the party, and decide for themselves.'),
    when: z
      .array(conditionSchema)
      .min(1)
      .optional()
      .describe('They are there only while all of these hold.'),
    notices: z
      .number()
      .min(0)
      .max(22)
      .optional()
      .describe(
        'How near one can come before they act, in metres. 15 by day and 11 by night if left out; 0 if they never do.',
      ),
    sceneId: idSchema
      .optional()
      .describe(
        'What they say then, instead of attacking. After it they leave the party alone, unless the scene has them attack.',
      ),
    friendly: z
      .enum(FRIENDLY)
      .optional()
      .describe(
        'Nobody means to kill: whoever goes down is only out of it, on both sides, nobody is injured, and nothing is taken. In a "bout" the hero fights alone, and in a "brawl" the whole party does.',
      ),
    flag: idSchema.optional().describe('Set once they are beaten.'),
    effects: z.array(effectSchema).min(1).optional().describe('What happens once they are beaten.'),
    silver: z.int().min(0).max(1000).optional().describe('What they carry.'),
  })
  .describe('Enemies who belong to a place.');
/** Enemies who belong to a place. */
export type Guard = z.infer<typeof guardSchema>;

type Member = Band['foes'][number];

/** The guards that a band is, if this version of the game knows them. */
export function guardOf(content: GameContent, band: { readonly id: string }): Guard | undefined {
  return Object.values(content.guards).find((g) => bandIdOf(g.id) === band.id);
}

/** What the player sees above a band. */
export function bandName(content: GameContent, band: Band): string {
  return guardOf(content, band)?.name ?? content.bands[band.kindId]?.name ?? '';
}

/** Puts guards in the world who should be there, and takes away those who should not. */
export function postGuards(turn: Turn): void {
  const { state, content } = turn;
  const { x, z } = state.position;
  for (const guard of Object.values(content.guards)) {
    const id = bandIdOf(guard.id);
    const isThere = state.bands.some((b) => b.id === id);
    if (areBeaten(state, guard.id) || !allHold(guard.when, state, content)) {
      if (isThere && state.call !== id) state.bands = state.bands.filter((b) => b.id !== id);
      continue;
    }
    if (isThere) continue;
    const known = knownOf(state, guard.id);
    const foes = guard.foes.flatMap(({ foeId, place }, i) => {
      const memberId = guardMemberId(guard.id, i);
      const spot = place && findPlace(state, content, place);
      return spot && !known?.dead.includes(memberId) ? [memberAt(memberId, foeId, spot)] : [];
    });
    const band = bandOf(guard, foes);
    if (!band) continue;
    const away = (band.x - x) ** 2 + (band.z - z) ** 2;
    if (known?.away) {
      if (away < BACK_BEYOND ** 2) continue;
      known.away = false;
    }
    if (away < POST_WITHIN ** 2) state.bands.push(band);
  }
}

function memberAt(id: string, foeId: string, { x, z, faceX, faceZ }: Spot): Member {
  return { id, foeId, x, z, faceX, faceZ };
}

function bandOf({ id }: Guard, foes: Member[]): Band | undefined {
  if (foes.length === 0) return undefined;
  const middle = (of: (m: Member) => number): number =>
    foes.reduce((sum, m) => sum + of(m), 0) / foes.length;
  return { id: bandIdOf(id), kindId: id, x: middle((m) => m.x), z: middle((m) => m.z), foes };
}

/** Has guards who have something to say, and see the party, say it. Returns whether any did. */
export function hailByGuards(turn: Turn): boolean {
  const { state, content } = turn;
  for (const band of state.bands) {
    const guard = isGuards(band) ? guardOf(content, band) : undefined;
    if (guard?.sceneId === undefined || knownOf(state, guard.id)?.spoke) continue;
    if (distanceTo(band, state) > noticeDistance(state, guard.notices)) continue;
    noteOf(state, guard.id).spoke = true;
    startScene(turn, guard.sceneId, { with: { kind: 'guard', id: guard.id } });
    return true;
  }
  return false;
}

/**
 * Has guards attack, wherever they are: the fight begins as soon as the stage
 * is ready for it. Those who are far off come running. Does nothing if they
 * were beaten.
 */
export function callGuards(turn: Turn, guardId: string): void {
  const { state, content } = turn;
  const guard = Object.hasOwn(content.guards, guardId) ? content.guards[guardId] : undefined;
  if (!guard) throw new Error(`Unknown guards "${guardId}".`);
  if (areBeaten(state, guardId)) return;
  const known = noteOf(state, guardId);
  known.spoke = true;
  known.away = false;
  const id = bandIdOf(guardId);
  const there = state.bands.find((b) => b.id === id);
  const foes: Member[] = [];
  guard.foes.forEach(({ foeId, place }, i) => {
    const memberId = guardMemberId(guardId, i);
    if (known.dead.includes(memberId)) return;
    const own = there?.foes.find((f) => f.id === memberId);
    const spot = own
      ? { x: own.x, z: own.z, faceX: own.faceX ?? 0, faceZ: own.faceZ ?? 1 }
      : place && findPlace(state, content, place);
    foes.push(memberAt(memberId, foeId, isClose(state, spot) ? spot : comingFrom(turn, foes)));
  });
  const band = bandOf(guard, foes);
  if (!band) return;
  state.bands = [...state.bands.filter((b) => b.id !== id), band];
  state.call = id;
}

const isClose = ({ position: { x, z } }: GameState, spot: Spot | undefined): spot is Spot =>
  spot !== undefined && (spot.x - x) ** 2 + (spot.z - z) ** 2 < COMES_FROM ** 2;

/** Those who fight at the side of the party against some guards, as fighters. */
export function alliesAgainst(turn: Turn, guard: Guard): Fighter[] {
  const { state, content } = turn;
  const known = knownOf(state, guard.id);
  const beside: Member[] = [];
  return (guard.allies ?? []).flatMap(({ foeId, as, when }, i) => {
    const id = allyId(guard.id, i);
    const isGone = known?.dead.includes(id) === true || (as && isElsewhere(state, content, as));
    if (isGone || !allHold(when, state, content)) return [];
    const resident = as === undefined ? undefined : content.residents[as];
    const spot = resident && residentPlace(state, content, resident);
    const member = memberAt(id, foeId, isClose(state, spot) ? spot : comingFrom(turn, beside));
    beside.push(member);
    return [named(content, foeFighter(content, foeId, id, member, 'party'))];
  });
}

/** A fighter by the name of the resident they are, if they are one. */
export function named(content: GameContent, fighter: Fighter): Fighter {
  const name = content.residents[residentBehind(content, fighter.id) ?? '']?.name;
  return name === undefined ? fighter : { ...fighter, name };
}

/** Somewhere around the party, with nothing in between if possible, and apart from others. */
function comingFrom({ state, dice }: Turn, others: readonly Member[]): Spot {
  const land = landOf(state);
  const { x, z } = state.position;
  for (let attempt = 0; attempt < TRIES.all; attempt++) {
    const [dx, dz] = [dice.int(-100, 100), dice.int(-100, 100)];
    const long = Math.sqrt(dx * dx + dz * dz);
    if (long < 1) continue;
    const far = dice.int(AMBUSH[0] * 10, AMBUSH[1] * 10) / 10;
    const spot = { x: x + (dx / long) * far, z: z + (dz / long) * far };
    const isFree =
      land.canStand(spot.x, spot.z) &&
      (attempt > TRIES.open || land.canWalk(spot.x, spot.z, x, z)) &&
      others.every((f) => (f.x - spot.x) ** 2 + (f.z - spot.z) ** 2 > APART ** 2);
    if (isFree) return { ...spot, faceX: -dx / long, faceZ: -dz / long };
  }
  return { x, z, faceX: 0, faceZ: 1 };
}

/** Works out what became of some guards after a fight with them, and what that brings. */
export function afterGuards(
  turn: Turn,
  guard: Guard,
  fighters: readonly Fighter[],
  won: boolean,
): void {
  const { state } = turn;
  const known = noteOf(state, guard.id);
  const lives = (guard.allies ?? []).flatMap((a, i) => (a.mayDie ? [] : [allyId(guard.id, i)]));
  const dead = fighters.filter(
    (f) => f.foeId !== null && f.state === 'dead' && !lives.includes(f.id),
  );
  known.dead = [...new Set([...known.dead, ...dead.map((f) => f.id)])];
  for (const { side, name } of dead) if (side === 'party') notice(turn, `${name} is dead.`);
  if (!won) {
    known.away = true;
    return;
  }
  known.beaten = state.hour;
  if (guard.silver) {
    state.silver += guard.silver;
    notice(turn, `You find ${guard.silver} silver on them.`);
  }
  if (guard.flag !== undefined) state.flags[guard.flag] = state.hour;
  applyEffects(turn, guard.effects);
}
