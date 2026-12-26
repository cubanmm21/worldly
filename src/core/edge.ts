/**
 * The edge: how far the hero can go for now (region.ts). A
 * ring around the handmade region of the template world. Whoever would step
 * across it turns around and says why, until a flag lifts it. See
 * docs/design/open-world.md, "The edge". Closed grounds are the same the other
 * way round: whoever would step into them turns around, as long as the story says.
 *
 * Depends on: conditions.ts, geometry.ts, handwork.ts (the seed), land.ts, region.ts, remarks.ts, world.ts; content.ts, state.ts,
 * and turn.ts (types).
 */
import { allHold } from './conditions';
import type { GameContent } from './content';
import { distanceToEdge, isInside, type Point } from './geometry';
import { TEMPLATE_SEED } from './handwork';
import { landOf, METRES } from './land';
import type { ClosedGround, Region } from './region';
import { murmur } from './remarks';
import type { GameState } from './state';
import type { Spot } from './townPlan';
import type { Turn } from './turn';
import { settlementById } from './world';

/** The least minutes of the game's clock between two lines about it; 90 are a real minute. */
const PAUSE = 12;

/** The ID of the remark made of one of an edge's lines. */
export const edgeLineId = (edgeId: string, line: number): string => `edge-${edgeId}-${line + 1}`;

/** The edges that hold now. Only the template world has any. */
export function edgesOf(state: GameState, content: GameContent): Region[] {
  if (state.seed !== TEMPLATE_SEED) return [];
  return Object.values(content.region).filter((e) => state.flags[e.liftedBy] === undefined);
}

/** The closed grounds that nobody may enter now. Only the template world has any. */
function closedNow(state: GameState, content: GameContent): ClosedGround[] {
  if (state.seed !== TEMPLATE_SEED) return [];
  return Object.values(content.region)
    .flatMap((region) => region.closed)
    .filter(({ when }) => allHold(when, state, content));
}

/**
 * The edge that a step would cross outward, or the closed ground it would lead into, if any.
 * Whoever is on the wrong side already may come back.
 */
export function edgeInTheWay(
  state: GameState,
  content: GameContent,
  from: Spot,
  to: Spot,
): Region | ClosedGround | undefined {
  const edges = edgesOf(state, content);
  const closed = closedNow(state, content);
  if (edges.length + closed.length === 0) return undefined;
  const land = landOf(state);
  const point = (spot: Spot): Point => {
    const [x, y] = land.offMap(spot);
    return { x, y };
  };
  const [a, b] = [point(from), point(to)];
  /** Whether the step ends on the wrong side of a ring, and does not lead back toward the right one. */
  const isWrong = ({ ring }: Pick<Region, 'ring'>, wrongSide: 'in' | 'out'): boolean => {
    const corners = ring.map(([x, y]) => ({ x, y }));
    const isBad = (p: Point): boolean => isInside(p, corners) === (wrongSide === 'in');
    if (!isBad(b)) return false;
    return !isBad(a) || distanceToEdge(b, corners) > distanceToEdge(a, corners);
  };
  return edges.find((e) => isWrong(e, 'out')) ?? closed.find((c) => isWrong(c, 'in'));
}

/** The edge between the hero and a settlement, if there is one. */
export function edgeBefore(
  state: GameState,
  content: GameContent,
  settlementId: string,
): Region | ClosedGround | undefined {
  const { x, y } = settlementById(state.world, settlementId);
  return edgeInTheWay(state, content, state.position, { x: x * METRES, z: y * METRES });
}

/** Has the hero, or whoever is with them, say why they turn back, unless they just did. */
export function turnBackAt(turn: Turn, edge: Region | ClosedGround): void {
  const ids = edge.lines.map((_, i) => edgeLineId(edge.id, i));
  const { latest, waited } = turn.state.remarks;
  if (latest && ids.includes(latest.id) && waited < PAUSE) return;
  murmur(turn, ids, 'by' in edge ? edge.by : undefined);
}
