/**
 * The edge: how far the hero can go for now (region.ts). A
 * ring around the handmade region of the template world. Whoever would step
 * across it turns around and says why, until a flag lifts it. See
 * docs/design/open-world.md, "The edge".
 *
 * Depends on: geometry.ts, handwork.ts (the seed), land.ts, region.ts, remarks.ts, world.ts; content.ts, state.ts,
 * and turn.ts (types).
 */
import type { GameContent } from './content';
import { distanceToEdge, isInside, type Point } from './geometry';
import { TEMPLATE_SEED } from './handwork';
import { landOf, METRES } from './land';
import type { Region } from './region';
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

/** The edge that a step would cross outward, if any. Whoever is outside already may come nearer. */
export function edgeInTheWay(
  state: GameState,
  content: GameContent,
  from: Spot,
  to: Spot,
): Region | undefined {
  const edges = edgesOf(state, content);
  if (edges.length === 0) return undefined;
  const land = landOf(state);
  const point = (spot: Spot): Point => {
    const [x, y] = land.offMap(spot);
    return { x, y };
  };
  return edges.find(({ ring }) => {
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
): Region | undefined {
  const { x, y } = settlementById(state.world, settlementId);
  return edgeInTheWay(state, content, state.position, { x: x * METRES, z: y * METRES });
}

/** Has the hero say why they turn back, unless they just did. */
export function turnBackAt(turn: Turn, edge: Region): void {
  const ids = edge.lines.map((_, i) => edgeLineId(edge.id, i));
  const { latest, waited } = turn.state.remarks;
  if (latest && ids.includes(latest.id) && waited < PAUSE) return;
  murmur(turn, ids);
}
