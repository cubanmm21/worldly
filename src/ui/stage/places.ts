/**
 * Places: settlements and sites, as whatever draws the land around them sees
 * them. Both have a plan, so one builder raises their houses, one painter
 * their streets, and one planter keeps trees out of them.
 *
 * Depends on: core/dressing.ts, core/land.ts, core/townPlan.ts (types), core/world.ts.
 */
import { dressingPlan, type Dressing } from '../../core/dressing';
import type { Land } from '../../core/land';
import type { TownPlan } from '../../core/townPlan';
import { countryOf, settlementById } from '../../core/world';

/** Metres from the player at which a settlement is built, and dropped. */
const TOWN_WITHIN = 700;
const TOWN_BEYOND = 1000;
/** The same for a site: at least this far, and always this much before it can be noticed. */
const SITE_WITHIN = 260;
const SITE_EARLIER = 90;
/** How much farther a site is dropped than it is built. */
const SITE_KEPT = 1.4;
/** Around a settlement the land is worked, and its grass trodden, for this many times its radius. */
const WORKED = 2.2;

/** A settlement or a site. */
export interface Place {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** The radius of a settlement's streets. 0 for a site, around which nature stays wild. */
  readonly radius: number;
  /** Metres from its middle to the farthest building or thing. */
  readonly reach: number;
  /** The same to the farthest field, camp, or plant. */
  readonly extent: number;
  /** Metres from its middle within which grass must look out for what stands there. */
  readonly worked: number;
  /** How much of its streets is paved, from 0 to 1. */
  readonly paved: number;
  readonly cultureId: string;
  /** Metres from the player at which it is built, and at which it is dropped. */
  readonly within: number;
  readonly beyond: number;
  /** Metres from a spot to the nearest part of it. */
  readonly metresTo: (x: number, z: number) => number;
  /** The dressing it is, if it is only there while the story says so. */
  readonly dressing?: string;
  /** What stands in it. Asked anew each time, because the world editor changes it. */
  readonly plan: () => TownPlan;
}

/** Every settlement and every site of a land. */
export function placesOf(land: Land): readonly Place[] {
  const { world } = land;
  const homeCulture = countryOf(world, settlementById(world, world.startId)).cultureId;
  return [
    ...land.towns.map((t): Place => {
      const { settlement, x, z, radius, reach, extent } = t;
      return {
        id: settlement.id,
        ...{ x, z, radius, reach, extent },
        worked: radius * WORKED,
        paved: { village: 0, town: 0.75, city: 1 }[settlement.kind],
        cultureId: countryOf(world, settlement).cultureId,
        within: TOWN_WITHIN,
        beyond: TOWN_BEYOND,
        metresTo: (toX, toZ) => land.metresTo(t, toX, toZ),
        plan: () => land.planOf(settlement.id),
      };
    }),
    ...land.sites.all.map(({ site, x, z, reach, plan, cave }): Place => {
      const within = Math.max(SITE_WITHIN, site.seenFrom + SITE_EARLIER);
      // Nothing grows on the rock over a cave, which may lie at the rim.
      const extent = reach + (cave ? cave.radius * 2 : 0);
      return {
        id: `site:${site.id}`,
        ...{ x, z, reach, extent },
        radius: 0,
        worked: extent,
        paved: 0,
        cultureId: site.culture ?? homeCulture,
        within,
        beyond: within * SITE_KEPT,
        metresTo: (toX, toZ) => Math.hypot(x - toX, z - toZ) - reach,
        plan: () => plan,
      };
    }),
  ];
}

/** What the story puts at the sites of a land, each as a place of its own on the ground of its site. */
export function dressingPlaces(land: Land, dressings: readonly Dressing[]): readonly Place[] {
  const sites = placesOf(land);
  return dressings.flatMap((d) => {
    const site = sites.find(({ id }) => id === `site:${d.site}`);
    const plan = dressingPlan(land, d);
    return site && plan
      ? [{ ...site, id: `dressing:${d.id}`, dressing: d.id, plan: () => plan }]
      : [];
  });
}
