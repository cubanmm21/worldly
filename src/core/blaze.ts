/**
 * The blaze: how a settlement burns. It is data (src/content/data/fires.json):
 * which building catches when, how far the fire has come at each moment of the
 * story, what smoke is seen from afar, and where fire closes a way. Everything
 * is worked out from the state of the game, so a saved game burns on where it
 * was left. The picture of it is in src/ui/stage/blaze/. See docs/design/fire.md.
 *
 * A fire has a clock of its own that runs from 0 (nothing burns) to 1 (all of
 * it is over). The story sets how far it is, and the hours of the game move it
 * on in between.
 *
 * Depends on: schema.ts (Zod), ids.ts, layout.ts (maps), places.ts, townPlan.ts;
 * content.ts and state.ts (types).
 */
import type { GameContent } from './content';
import { idSchema } from './ids';
import { atSchema, onMap, type Frame } from './layout';
import { groundsOf, placeState } from './places';
import { z } from './schema';
import type { GameState } from './state';
import type { Building, Spot } from './townPlan';

const clock = z.number().min(0).max(1);

const stageSchema = z
  .strictObject({
    flag: idSchema.optional().describe('It begins when the story sets this flag.'),
    cue: idSchema.optional().describe('Or when this cue happens.'),
    from: clock.describe('Where the clock of the fire stands then.'),
    to: clock.describe('How far it runs on by itself.'),
    hours: z.number().min(0.1).max(48).describe('The hours of the game that this takes.'),
    smokes: z
      .array(
        z.strictObject({
          at: atSchema.describe('Where it rises: [east, north] on the map of the settlement.'),
          size: z
            .number()
            .min(0.2)
            .max(6)
            .describe('How wide it is. 1 is a thin line, 5 a cloud over the whole village.'),
        }),
      )
      .max(6)
      .describe('The smoke that is seen from far away.'),
  })
  .refine((s) => (s.flag === undefined) !== (s.cue === undefined), 'Say either "flag" or "cue".')
  .describe('A moment of the story that says how far the fire has come.');

const barrierSchema = z
  .strictObject({
    line: z.tuple([atSchema, atSchema]).describe('Its two ends: [east, north].'),
    from: clock.describe('It burns from here on the clock of the fire.'),
    until: clock.describe('Up to here.'),
  })
  .describe('Fire and fallen beams across a way. Nobody walks through.');

/** Schema for the fire of a settlement. */
export const fireSchema = z
  .strictObject({
    id: idSchema.describe('The settlement that burns, by the ID of its layout.'),
    spread: clock.describe(
      'When the last building catches, on the clock. They go in the order of the numbers in chalk on their doors.',
    ),
    wind: atSchema.describe(
      'The way the smoke leans: [east, north]. Its length is how strongly, 1 being usual.',
    ),
    lasts: clock.describe('How much of the clock one building burns, until only its walls stand.'),
    also: z
      .array(z.strictObject({ building: idSchema, from: clock }))
      .describe('Buildings that catch out of turn, or have no number, and when they do.'),
    spared: z.array(idSchema).describe('Buildings that the fire leaves standing.'),
    overlook: z
      .strictObject({ at: atSchema, within: z.number().min(5).max(80) })
      .optional()
      .describe('Where all of it is seen. The camera turns to it there, as long as it burns.'),
    razed: z
      .array(idSchema)
      .default([])
      .describe('Buildings of which hardly a wall is left in the end.'),
    stages: z.array(stageSchema).min(1).describe('In the order of the story. The last one counts.'),
    barriers: z.array(barrierSchema).max(20),
  })
  .describe('How a settlement burns down.');
/** How a settlement burns down. */
export type Fire = z.infer<typeof fireSchema>;

/** Smoke seen from afar. */
export type FarSmoke = z.infer<typeof stageSchema>['smokes'][number];

/** How far a fire has come. */
export interface Blaze {
  readonly fire: Fire;
  /** From 0 to 1. */
  readonly clock: number;
  /** Whether it is out: the morning after. */
  readonly isOut: boolean;
  readonly smokes: readonly FarSmoke[];
}

/** How near one can come to a line of fire, in metres. */
export const FIRE_REACH = 2.2;
/** From how far its heat is felt, in metres. */
export const HEAT_REACH = 8;

/** The time of the game in hours, with its minutes. */
const hoursOf = (state: Pick<GameState, 'hour' | 'minute'>): number =>
  state.hour + state.minute / 60;

/** How far the fire of a settlement has come, or undefined if nothing burns or burnt there. */
export function blazeOf(
  state: Pick<GameState, 'places' | 'flags' | 'cues' | 'hour' | 'minute'>,
  content: Pick<GameContent, 'fires'>,
  id: string,
): Blaze | undefined {
  const fire = Object.hasOwn(content.fires, id) ? content.fires[id] : undefined;
  if (!fire) return undefined;
  const place = placeState(state, id);
  if (place === 'burnt') return { fire, clock: 1, isOut: true, smokes: [] };
  const begun = fire.stages.flatMap((stage) => {
    const [all, key] =
      stage.flag === undefined ? [state.cues, stage.cue ?? ''] : [state.flags, stage.flag];
    const since = Object.hasOwn(all, key) ? all[key] : undefined;
    return since === undefined ? [] : [{ stage, since }];
  });
  const now = begun.at(-1);
  if (!now) {
    // Set alight by something other than the story told here: it stands in full flame.
    const last = fire.stages.at(-1);
    return place === 'burning' && last
      ? { fire, clock: last.from, isOut: false, smokes: last.smokes }
      : undefined;
  }
  const { from, to, hours, smokes } = now.stage;
  const passed = Math.max(0, Math.min(1, (hoursOf(state) - now.since) / hours));
  return { fire, clock: from + (to - from) * passed, isOut: false, smokes };
}

/** When a building catches, on the clock of its fire, or undefined if it never does. */
export function catchesAt(
  fire: Fire,
  buildings: readonly Building[],
): (building: Building) => number | undefined {
  const last = buildings.reduce((most, b) => Math.max(most, b.chalk ?? 0), 1);
  return (b) => {
    if (b.id !== undefined && fire.spared.includes(b.id)) return undefined;
    const also = fire.also.find((a) => a.building === b.id);
    if (also) return also.from;
    if (b.chalk === undefined) return undefined;
    return (fire.spread * (b.chalk - 1)) / Math.max(1, last - 1);
  };
}

/** How far a building has burnt, from 0 (whole) to 1 (its walls are all that is left). */
export function burntShare(blaze: Blaze, catches: number | undefined): number {
  if (catches === undefined) return 0;
  return Math.max(0, Math.min(1, (blaze.clock - catches) / blaze.fire.lasts));
}

/** A line of fire in the world. */
export interface FireLine {
  readonly from: Spot;
  readonly to: Spot;
}

/** A barrier as a line in the world. */
export const lineIn = (frame: Frame, line: Fire['barriers'][number]['line']): FireLine => ({
  from: onMap(frame, line[0]),
  to: onMap(frame, line[1]),
});

/** The lines of fire that close a way now, in the whole world. */
export function fireLines(
  state: GameState,
  content: Pick<GameContent, 'fires' | 'layouts'>,
): FireLine[] {
  return Object.keys(content.fires).flatMap((id) => {
    const blaze = blazeOf(state, content, id);
    if (!blaze || blaze.isOut) return [];
    const frame = groundsOf(state, content, { settlement: id });
    if (!frame) return [];
    return blaze.fire.barriers
      .filter(({ from, until }) => blaze.clock >= from && blaze.clock <= until)
      .map(({ line }) => lineIn(frame, line));
  });
}

/** How far a spot is from a line of fire, in metres. */
export function metresToFire({ from, to }: FireLine, spot: Spot): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const along = ((spot.x - from.x) * dx + (spot.z - from.z) * dz) / (dx * dx + dz * dz || 1);
  const t = Math.max(0, Math.min(1, along));
  const [x, z] = [spot.x - from.x - dx * t, spot.z - from.z - dz * t];
  return Math.sqrt(x * x + z * z);
}

/** Whether a step would lead into fire. Whoever stands in it already may always get away. */
export function fireInTheWay(
  state: GameState,
  content: Pick<GameContent, 'fires' | 'layouts'>,
  from: Spot,
  to: Spot,
): boolean {
  return fireLines(state, content).some((line) => {
    // A long step must not leap over it.
    const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    const before = metresToFire(line, from);
    const nearest = Math.min(metresToFire(line, to), metresToFire(line, middle));
    return nearest < FIRE_REACH && nearest < before;
  });
}
