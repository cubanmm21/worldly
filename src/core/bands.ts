/**
 * Bands: groups of enemies out in the world. Which kinds there are is data;
 * this file decides where they turn up, and when they have noticed the party.
 * What happens then is fights.ts. See docs/design/combat.md.
 *
 * Depends on: schema.ts (Zod), ids.ts, culture.ts (kinds of land), dice.ts,
 * land.ts, party.ts, time.ts, turn.ts; state.ts and content.ts (types).
 */
import { TERRAINS, terrainSchema } from './culture';
import type { GameContent } from './content';
import type { Dice } from './dice';
import { idSchema, nameSchema } from './ids';
import { landOf } from './land';
import { partyMembers } from './party';
import { z } from './schema';
import type { GameState } from './state';
import { clockAt } from './time';
import type { Turn } from './turn';

/** How near the party comes before a band notices them, in metres, by day and by night. */
export const NOTICED = { day: 15, night: 11 } as const;
/** From how far a fight can be begun, by whoever begins it, in metres. */
export const STARTING_DISTANCE = 24;
/** How far ahead of the party a band turns up, in metres: far enough to see it first. */
const AHEAD = [48, 74] as const;
/** How far to the side of the way, at most, in metres. */
const ASIDE = 16;
/** No band comes this near to a settlement, in metres from its edge. */
const TOWN_PEACE = 60;
/** A band this far behind is gone for good, in metres. */
const LOST_DISTANCE = 220;
/** The most bands around at once. */
const MAX_BANDS = 2;
/** Between the members of a band, in metres. */
const SPREAD = 2.2;
/** The experience in one band that a lone member of the party of level 1 can face. */
const WORTH = { first: 55, eachLevel: 25 } as const;

/** Schema for one kind of band. */
export const bandKindSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "wolf-pack".'),
    name: nameSchema.describe('What the player sees above them, e.g. "Wolves".'),
    foes: z
      .array(
        z
          .strictObject({
            foeId: idSchema.describe('Which kind of enemy.'),
            least: z.int().min(0).max(8),
            most: z.int().min(1).max(8),
          })
          .refine((f) => f.least <= f.most, 'The least is more than the most.'),
      )
      .min(1)
      .describe('Who is in it. A small party meets fewer, but always the least.'),
    lands: z.array(terrainSchema).min(1).optional().describe('Where they are; everywhere if none.'),
    when: z.enum(['day', 'night']).optional().describe('When they are about; always if none.'),
    weight: z.int().min(1).max(100).describe('How common they are among those that fit.'),
    silver: z
      .strictObject({ least: z.int().min(0), most: z.int().min(0).max(1000) })
      .describe('What they carry, for whoever wins.'),
  })
  .describe('A kind of band.');
/** A kind of band. */
export type BandKind = z.infer<typeof bandKindSchema>;

/** Schema for one band in the world. */
const bandSchema = z.strictObject({
  id: idSchema,
  kindId: idSchema.describe('Its kind, or for the guards of a place, their ID.'),
  x: z.number().describe('Its middle, in metres.'),
  z: z.number(),
  foes: z
    .array(
      z.strictObject({
        id: idSchema,
        foeId: idSchema,
        x: z.number(),
        z: z.number(),
        faceX: z.number().optional().describe('The way they look, if it matters.'),
        faceZ: z.number().optional(),
      }),
    )
    .min(1)
    .max(16),
});
/** A band somewhere in the world. */
export type Band = z.infer<typeof bandSchema>;
/** Schema for all bands around. */
export const bandsSchema = z.array(bandSchema).max(64);

/** Whether a band are the guards of a place (guards.ts), and not a chance meeting. */
export function isGuards(band: { readonly id: string }): boolean {
  return band.id.startsWith('guard-');
}

/** The most experience a band may be worth to be a fair match for the party. */
export function worthFor(state: GameState): number {
  return partyMembers(state).reduce(
    (sum, member) => sum + WORTH.first + WORTH.eachLevel * (member.level - 1),
    0,
  );
}

/**
 * Puts a band somewhere ahead of a party walking in a direction (a unit vector). With `only`, it is
 * of one of these kinds.
 */
export function addBandAhead(
  turn: Turn,
  dirX: number,
  dirZ: number,
  only?: readonly string[],
): boolean {
  const { state, dice } = turn;
  if (only?.length === 0) return false;
  if (state.bands.filter((b) => !isGuards(b)).length >= MAX_BANDS) return false;
  for (let attempt = 0; attempt < 8; attempt++) {
    const far = dice.int(...AHEAD);
    const side = dice.int(-ASIDE * 10, ASIDE * 10) / 10;
    const x = state.position.x + dirX * far - dirZ * side;
    const z = state.position.z + dirZ * far + dirX * side;
    if (addBand(turn, x, z, undefined, only)) return true;
  }
  return false;
}

/**
 * Puts a band at a spot: of the kind asked for, or of one that fits there, out of `only` if given.
 * Returns whether there was one.
 */
export function addBand(
  turn: Turn,
  x: number,
  z: number,
  kindId?: string,
  only?: readonly string[],
): boolean {
  const { state, dice, content } = turn;
  const land = landOf(state);
  const isFree = (atX: number, atZ: number): boolean =>
    land.canStand(atX, atZ) && land.heightAt(atX, atZ) > 0.2;
  if (!isFree(x, z)) return false;
  const nearTown = land.towns.some(
    (t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.radius + TOWN_PEACE) ** 2,
  );
  // What is at a site was put there by hand.
  if ((nearTown || land.siteAt(x, z)) && kindId === undefined) return false;

  const terrain = TERRAINS.find((t) => t === land.terrainAt(x, z));
  const time = clockAt(state.hour).isNight ? 'night' : 'day';
  const worth = worthFor(state);
  const xpOf = (foeId: string): number => content.foes[foeId]?.xp ?? 0;
  const leastWorth = (k: BandKind): number =>
    k.foes.reduce((sum, f) => sum + f.least * xpOf(f.foeId), 0);
  const kinds = Object.values(content.bands).filter((k) =>
    kindId === undefined
      ? (!only || only.includes(k.id)) &&
        (!k.lands || (terrain !== undefined && k.lands.includes(terrain))) &&
        (!k.when || k.when === time) &&
        leastWorth(k) <= worth
      : k.id === kindId,
  );
  if (kinds.length === 0) return false;
  const kind = dice.weighted(kinds, (k) => k.weight);

  const id = `${kind.id}-${state.hour}-${dice.int(0, 99_999)}`;
  const foes: Band['foes'] = [];
  for (const foeId of roll(dice, kind, worth, xpOf)) {
    // Around the middle, each in a place of their own.
    for (let attempt = 0; attempt < 12; attempt++) {
      const reach = SPREAD * (0.4 + attempt * 0.18 + foes.length * 0.25);
      const [dx, dz] = [dice.int(-100, 100) / 100, dice.int(-100, 100) / 100];
      const spot = { x: x + dx * reach, z: z + dz * reach };
      const apart = foes.every((f) => (f.x - spot.x) ** 2 + (f.z - spot.z) ** 2 > 1.2 ** 2);
      if (!apart || !isFree(spot.x, spot.z)) continue;
      foes.push({ id: `${id}-${foes.length + 1}`, foeId, ...spot });
      break;
    }
  }
  if (foes.length === 0) return false;
  state.bands.push({ id, kindId: kind.id, x, z, foes });
  return true;
}

/** Who is in a band: the least of each, and then more for as long as it stays a fair match. */
function roll(
  dice: Dice,
  kind: BandKind,
  worth: number,
  xpOf: (foeId: string) => number,
): string[] {
  const members = kind.foes.flatMap((f) => Array<string>(f.least).fill(f.foeId));
  let left = worth - members.reduce((sum, foeId) => sum + xpOf(foeId), 0);
  const more = kind.foes.flatMap((f) => Array<string>(dice.int(0, f.most - f.least)).fill(f.foeId));
  for (const foeId of dice.shuffle(more)) {
    if (xpOf(foeId) > left) continue;
    left -= xpOf(foeId);
    members.push(foeId);
  }
  return members;
}

/** The band that notices the party where it stands and attacks, if any. */
export function noticingBand(state: GameState, content: GameContent): Band | undefined {
  return state.bands.find((band) => {
    const guard = isGuards(band) ? content.guards[band.kindId] : undefined;
    // Those with something to say do not attack by themselves.
    if (guard?.sceneId !== undefined) return false;
    return distanceTo(band, state) <= noticeDistance(state, guard?.notices);
  });
}

/** How near the party can come before it is noticed, in metres. `byDay` is that of who watches. */
export function noticeDistance(state: GameState, byDay: number = NOTICED.day): number {
  return clockAt(state.hour).isNight ? (byDay * NOTICED.night) / NOTICED.day : byDay;
}

/** How far the nearest member of a band is from the party, in metres. */
export function distanceTo(band: Band, state: GameState): number {
  const { x, z } = state.position;
  return Math.sqrt(Math.min(...band.foes.map((f) => (f.x - x) ** 2 + (f.z - z) ** 2)));
}

/** Forgets bands the party has left far behind. */
export function dropDistantBands(state: GameState): void {
  const { x, z } = state.position;
  state.bands = state.bands.filter((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < LOST_DISTANCE ** 2);
}
