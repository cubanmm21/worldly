/**
 * What became of the guards of places (guards.ts). It is apart from them so
 * that conditions, which guards themselves have, can ask about it.
 *
 * Depends on: schema.ts (Zod), ids.ts, party.ts; content.ts and state.ts (types).
 */
import { idSchema } from './ids';
import { companionIs } from './party';
import { z } from './schema';
import type { GameContent } from './content';
import type { GameState } from './state';

/** The ID of the band that some guards are. */
export const bandIdOf = (guardId: string): string => `guard-${guardId}`;
/** The ID in fights of one of them, by their place in the data from 0. */
export const guardMemberId = (guardId: string, i: number): string =>
  `${bandIdOf(guardId)}-${i + 1}`;
/** The ID in fights of someone who helps the party against them. */
export const allyId = (guardId: string, i: number): string => `${bandIdOf(guardId)}-ally-${i + 1}`;

/** Schema for what became of the guards that were met. */
export const guardsStateSchema = z.record(
  idSchema,
  z.strictObject({
    dead: z.array(idSchema).max(16).describe('Which of them are dead.'),
    beaten: z.int().min(0).nullable().describe('The hour they were beaten, if they were.'),
    spoke: z.boolean().describe('Whether they have said what they had to say.'),
    away: z.boolean().describe('Whether a fight parted them, and they are not back yet.'),
  }),
);
type GuardState = z.infer<typeof guardsStateSchema>[string];

/** What became of some guards, if they were ever met. */
export function knownOf(state: GameState, guardId: string): GuardState | undefined {
  return Object.hasOwn(state.guards, guardId) ? state.guards[guardId] : undefined;
}

/** Whether some guards were beaten. */
export function areBeaten(state: GameState, guardId: string): boolean {
  return typeof knownOf(state, guardId)?.beaten === 'number';
}

/** The state of some guards, made if there was none. */
export function noteOf(state: GameState, guardId: string): GuardState {
  return (state.guards[guardId] ??= { dead: [], beaten: null, spoke: false, away: false });
}

/** Everyone in the fights of the story who is a resident: their ID there, and the resident's. */
function castIn(content: GameContent): { guardId: string; memberId: string; as: string }[] {
  return Object.values(content.guards).flatMap(({ id, foes, allies = [] }) => [
    ...foes.flatMap(({ as }, i) =>
      as ? [{ guardId: id, memberId: guardMemberId(id, i), as }] : [],
    ),
    ...allies.flatMap(({ as }, i) => (as ? [{ guardId: id, memberId: allyId(id, i), as }] : [])),
  ]);
}

/** Everyone in the battles of the story who is a resident. Who dies there is told by flags. */
function peopleOf(content: GameContent): { battleId: string; memberId: string; as: string }[] {
  return Object.values(content.battles).flatMap(({ id, people }) =>
    Object.entries(people).flatMap(([memberId, { resident }]) =>
      resident === undefined ? [] : [{ battleId: id, memberId, as: resident }],
    ),
  );
}

/** The resident that someone in a fight is, if any. */
export function residentBehind(content: GameContent, memberId: string): string | undefined {
  return [...castIn(content), ...peopleOf(content)].find((c) => c.memberId === memberId)?.as;
}

/** Whether a resident died: in the party, against it, or at its side. */
export function isDead(state: GameState, content: GameContent, residentId: string): boolean {
  return (
    companionIs(state, residentId, 'dead') ||
    castIn(content).some(
      ({ guardId, memberId, as }) =>
        as === residentId && knownOf(state, guardId)?.dead.includes(memberId) === true,
    )
  );
}

/** Whether a resident is not where they live: in the party, among enemies, in a fight, or dead. */
export function isElsewhere(state: GameState, content: GameContent, residentId: string): boolean {
  if (state.party.includes(residentId) || isDead(state, content, residentId)) return true;
  const fight = state.fight?.fight;
  const isIn = (memberId: string): boolean =>
    fight?.fighters.some((f) => f.id === memberId) === true;
  if (
    fight?.battle &&
    peopleOf(content).some(
      (p) => p.as === residentId && p.battleId === fight.battle?.id && isIn(p.memberId),
    )
  )
    return true;
  return castIn(content).some(
    ({ memberId, as }) =>
      as === residentId &&
      (state.bands.some((b) => b.foes.some((f) => f.id === memberId)) || isIn(memberId)),
  );
}
