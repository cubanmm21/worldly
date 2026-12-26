/**
 * The edge: how far the hero can go for now (src/content/data/region.json). A
 * ring around the handmade region of the template world. Whoever would step
 * across it turns around and says why, until a flag lifts it. See
 * docs/design/open-world.md, "The edge".
 *
 * Depends on: schema.ts (Zod), ids.ts, geometry.ts, handwork.ts (the seed),
 * land.ts, layout.ts, outlines.ts, remarks.ts, world.ts; content.ts, state.ts,
 * and turn.ts (types).
 */
import type { GameContent } from './content';
import { distanceToEdge, isInside, type Point } from './geometry';
import { TEMPLATE_SEED } from './handwork';
import { idSchema } from './ids';
import { landOf } from './land';
import { offMap } from './layout';
import { mapSpotSchema } from './outlines';
import { murmur } from './remarks';
import { z } from './schema';
import type { GameState } from './state';
import type { Spot } from './townPlan';
import type { Turn } from './turn';
import { settlementById } from './world';

/** The least minutes of the game's clock between two lines about it; 90 are a real minute. */
const PAUSE = 12;

/** Schema for one edge. */
export const edgeSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, such as the part of the story it belongs to.'),
    ring: z
      .array(mapSpotSchema)
      .min(3)
      .max(200)
      .describe(
        'Its corners, in order around the region: [east, north] of the first village, in metres.',
      ),
    liftedBy: idSchema.describe('The flag that takes it away for good.'),
    lines: z
      .array(z.string().min(1).max(90))
      .min(1)
      .describe('What the hero may say on turning back: about ten words each.'),
  })
  .describe('How far the hero can go until something has happened.');
/** How far the hero can go until something has happened. */
export type Edge = z.infer<typeof edgeSchema>;

/** The ID of the remark made of one of an edge's lines. */
export const edgeLineId = (edgeId: string, line: number): string => `edge-${edgeId}-${line + 1}`;

/** The edges that hold now. Only the template world has any. */
export function edgesOf(state: GameState, content: GameContent): Edge[] {
  if (state.seed !== TEMPLATE_SEED) return [];
  return Object.values(content.region).filter((e) => state.flags[e.liftedBy] === undefined);
}

/** The edge that a step would cross outward, if any. Whoever is outside already may come nearer. */
export function edgeInTheWay(
  state: GameState,
  content: GameContent,
  from: Spot,
  to: Spot,
): Edge | undefined {
  const { home } = landOf(state);
  if (!home) return undefined;
  const point = (spot: Spot): Point => {
    const [x, y] = offMap(home, spot);
    return { x, y };
  };
  return edgesOf(state, content).find(({ ring }) => {
    const corners = ring.map(([x, y]) => ({ x, y }));
    const [a, b] = [point(from), point(to)];
    if (isInside(b, corners)) return false;
    return isInside(a, corners) || distanceToEdge(b, corners) > distanceToEdge(a, corners);
  });
}

/** The edge between the hero and a settlement, if there is one. */
export function edgeBefore(
  state: GameState,
  content: GameContent,
  settlementId: string,
): Edge | undefined {
  const { x, y } = settlementById(state.world, settlementId);
  return edgeInTheWay(state, content, state.position, { x: x * 10, z: y * 10 });
}

/** Has the hero say why they turn back, unless they just did. */
export function turnBackAt(turn: Turn, edge: Edge): void {
  const ids = edge.lines.map((_, i) => edgeLineId(edge.id, i));
  const { latest, waited } = turn.state.remarks;
  if (latest && ids.includes(latest.id) && waited < PAUSE) return;
  murmur(turn, ids);
}
