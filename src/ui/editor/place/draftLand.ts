/**
 * The template world with a draft in it. Working out a whole land takes a
 * second; what is placed by hand changes only the plan of the first village.
 * So the land is made once, and `lay` gives it another plan.
 *
 * Also what differs between two plans, so that only that is built anew.
 *
 * Depends on: core (handwork, land, layout, townPlan, world).
 */
import type { Culture } from '../../../core/culture';
import { applyHandwork, TEMPLATE_SEED, type Handwork, type Target } from '../../../core/handwork';
import { Land, METRES, outwardFrom, roadInto, worldFor, type Handmade } from '../../../core/land';
import { frameToward, placeLayout, type Frame, type Layout } from '../../../core/layout';
import { isIndoors, planTown, type Box, type Spot, type TownPlan } from '../../../core/townPlan';
import { settlementById } from '../../../core/world';
import { onItsMap, type Clutter, type Maps, type Ways } from './items';

/** The land of the template world, whose first village follows the draft. */
export class DraftLand extends Land {
  /** The layout as it is without any handwork. */
  readonly layout: Layout;
  readonly #village: Frame;
  readonly #hidden: Frame | undefined;
  #plan: TownPlan | undefined;

  constructor(
    layout: Layout,
    content: Handmade & { readonly cultures: Readonly<Record<string, Culture>> },
  ) {
    const world = worldFor(TEMPLATE_SEED, content);
    // The rest of the region is there too, so that its roads run as they do in the game.
    super(TEMPLATE_SEED, world, layout, content);
    this.layout = layout;
    const { startId } = world;
    const road = roadInto(this, startId);
    const [middle, toward] = [startId, road.from === startId ? road.to : road.from].map((id) => {
      const { x, y } = settlementById(world, id);
      return { x: x * METRES, z: y * METRES };
    });
    // Safe: a list of two stays a list of two.
    this.#village = frameToward(middle as Spot, toward as Spot);
    const hidden = super.planOf(startId).camps.find((c) => c.isHidden);
    this.#hidden = hidden && mapOfCamp(hidden);
  }

  /** The plan of a settlement: the draft's for the first village. */
  override planOf(settlementId: string): TownPlan {
    if (this.#plan && settlementId === this.world.startId) return this.#plan;
    return super.planOf(settlementId);
  }

  /** The plan that the first village has with some handwork. */
  planWith(work: Handwork): { readonly plan: TownPlan; readonly lost: readonly Target[] } {
    const { startId } = this.world;
    const { layout, lost } = applyHandwork(this.layout, work);
    const roadIn = outwardFrom(roadInto(this, startId), startId);
    const plan = planTown(
      TEMPLATE_SEED,
      settlementById(this.world, startId),
      this.roads,
      (x, z) => this.heightAt(x, z),
      placeLayout(layout, this.#village, roadIn, this.#hidden),
    );
    return { plan, lost };
  }

  /** From now on the first village has this plan. */
  lay(plan: TownPlan): void {
    this.#plan = plan;
  }

  /** The maps that things of a plan are measured on. */
  mapsOf(plan: TownPlan): Maps {
    return {
      village: this.#village,
      camps: new Map(plan.camps.map((c) => [c.id, mapOfCamp(c)])),
    };
  }

  /** What chance left beside the buildings of a plan, on the map of the village. */
  clutterOf(plan: TownPlan): Clutter[] {
    return plan.fixtures.flatMap(({ beside, kind, variety, ...box }) =>
      beside === undefined ? [] : [{ beside, kind, variety, ...onItsMap(this.#village, box) }],
    );
  }

  /** The ways and spots of a plan that should stay free. */
  waysOf(plan: TownPlan): Ways {
    const reach = plan.radius * 4;
    const near = (p: Spot): boolean => Math.hypot(p.x - plan.x, p.z - plan.z) < reach;
    const roads = [...this.roads, ...this.ways]
      .map((r) => r.points.filter(near))
      .filter((r) => r.length > 0);
    return {
      ways: [...plan.streets, ...plan.camps.flatMap((c) => c.lanes), ...roads],
      // Whoever stands in a room is in nobody's way outside.
      spots: [
        ...plan.spots.filter((s) => !isIndoors(plan, s)),
        ...plan.camps.flatMap((c) => c.spots),
      ],
    };
  }
}

/** The map of a camp: its front is its north. */
const mapOfCamp = ({ x, z, faceX, faceZ }: Box): Frame => ({ x, z, northX: faceX, northZ: faceZ });

/** A circle of ground. */
export interface Circle extends Spot {
  readonly reach: number;
}

/** What differs between two plans of the same settlement. */
export interface Difference {
  /** The ground of what no longer stands where it did. */
  readonly gone: readonly Box[];
  /** A plan of nothing but what is new, to be built by itself at once. */
  readonly added: TownPlan;
  /** Whether anything that is built differs: buildings, things, or fields. */
  readonly isBuilt: boolean;
  /** Where plants, grass, and the colour of the ground may differ. */
  readonly around: readonly Circle[];
}

/** How far around something changed the ground and the grass may differ, in metres. */
const AROUND = 6;

/** What differs between two plans, whatever was done to get from one to the other. */
export function differenceOf(before: TownPlan, after: TownPlan, sizeOf: SizeOf): Difference {
  const gone: Box[] = [];
  const around: Circle[] = [];
  /** What is only in the second list. Notes the ground of both. */
  const compare = <T extends Spot>(
    old: readonly T[],
    now: readonly T[],
    boxOf: (one: T) => Box,
    isSolid: boolean,
  ): T[] => {
    const [was, is] = [old, now].map((list) => new Map(list.map((one) => [keyOf(one), one])));
    const left = [...(was ?? [])].filter(([key]) => !is?.has(key)).map(([, one]) => boxOf(one));
    const fresh = [...(is ?? [])].filter(([key]) => !was?.has(key)).map(([, one]) => one);
    if (isSolid) gone.push(...left);
    for (const { x, z, width, depth } of [...left, ...fresh.map(boxOf)]) {
      around.push({ x, z, reach: Math.hypot(width, depth) / 2 + AROUND });
    }
    return fresh;
  };
  const own = <T extends Box>(one: T): Box => one;
  const thing = (f: TownPlan['fixtures'][number]): Box => {
    const [width, depth] = sizeOf(f.kind);
    return { ...f, width, depth };
  };
  const circle = (one: Spot & { readonly radius?: number }): Box => {
    const side = (one.radius ?? 0) * Math.SQRT2;
    return { x: one.x, z: one.z, faceX: 0, faceZ: 1, width: side, depth: side };
  };
  const allThings = (plan: TownPlan): TownPlan['fixtures'] => [
    ...plan.fixtures,
    ...plan.camps.flatMap((c) => c.fixtures),
  ];
  const added: TownPlan = {
    ...after,
    buildings: compare(before.buildings, after.buildings, own, true),
    fixtures: compare(allThings(before), allThings(after), thing, true),
    fields: compare(before.fields, after.fields, own, true),
    camps: [],
  };
  const isBuilt =
    gone.length + added.buildings.length + added.fixtures.length + added.fields.length > 0;
  // A camp has lanes and trodden ground of its own.
  const bare = (plan: TownPlan): Box[] =>
    plan.camps.map(({ x, z, faceX, faceZ, width, depth }) => ({
      x,
      z,
      faceX,
      faceZ,
      width,
      depth,
    }));
  compare(bare(before), bare(after), own, false);
  compare(before.plants, after.plants, circle, false);
  compare(before.cleared, after.cleared, circle, false);
  return { gone, added, isBuilt, around };
}

/** Gives the width and depth of a thing. */
type SizeOf = (kind: TownPlan['fixtures'][number]['kind']) => readonly [number, number];

/** Everything about something, as text. */
const keyOf = (one: object): string => JSON.stringify(one);
