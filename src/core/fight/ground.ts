/**
 * The ground of a fight as the fight has changed it: fires, and things that
 * burn, are dragged away, or are opened. The land itself stays as it is; `over`
 * lays the changes on top of it, so that every rule that asks the battlefield
 * (walking, cover, light) knows of them without knowing about fire.
 *
 * Fires start where a fire pot breaks. They spread to things that can burn, and
 * burn out. They hurt whoever goes through, and whoever ends a turn in them, so
 * that there is always a chance to step out.
 *
 * Depends on: schema.ts (Zod), ids.ts; field.ts, fight.ts, props.ts (types),
 * wounds.ts of this folder.
 */
import { idSchema } from '../ids';
import { z } from '../schema';
import { apart, toward, type Battlefield, type Spot, type Standing } from './field';
import type { Fighter, Fray } from './fight';
import type { PropKind } from './props';

/** Damage from ending a turn in a fire, and from going through one. */
export const BURNING = { standing: 5, crossing: 3 } as const;
/** How far a fire on open ground reaches from its middle, in metres, and how many rounds it lasts. */
export const FIRE = { radius: 1.1, rounds: 3 } as const;
/** How far around a burning thing it burns, in metres. */
const LICKS = 0.35;
/** How near a fire must be to something to spread to it, in metres between their edges. */
const SPREADS = 1.6;
/** The chance that it does, each round, in percent. */
const SPREAD_CHANCE = 45;
/** How far a fire shines at night, in metres. */
const FIRELIGHT = 8;
/** How far something is dragged to be safe, in metres. */
const DRAGGED = 3;
/** The most fires and things. */
const MOST = { fires: 24, props: 40 } as const;
/** How finely a way is searched for fire, in metres. */
const WATCH = 0.3;
/** Those let out run this far, bowl over whoever is this near to their way, unless they leap aside. */
const STAMPEDE = { metres: 34, near: 0.85, apart: 1.1, topples: 65, each: 3 } as const;
/** How many of them there are, and their damage. */
const GOATS = { count: 5, damage: 2 } as const;

/** Schema for what a fight has changed about its ground. */
export const groundSchema = z.strictObject({
  fires: z
    .array(
      z.strictObject({
        x: z.number(),
        z: z.number(),
        left: z.int().min(1).max(12).describe('Rounds until it has burnt out.'),
      }),
    )
    .max(MOST.fires)
    .describe('Fires on open ground.'),
  props: z
    .array(
      z.strictObject({
        id: idSchema,
        kind: idSchema.describe('What it is, from props.json.'),
        x: z.number(),
        z: z.number(),
        turned: z.number().min(-360).max(360).describe('Which way it faces, in degrees.'),
        state: z.enum(['whole', 'burning', 'burnt', 'safe', 'open']),
        left: z.int().min(0).max(12).describe('Rounds until it has burnt out, while it burns.'),
        theirs: z
          .literal(true)
          .optional()
          .describe('The place has this one itself, so that nobody has to draw it.'),
      }),
    )
    .max(MOST.props),
});
/** What a fight has changed about its ground. */
export type Ground = z.infer<typeof groundSchema>;
/** One thing on the ground of a fight. */
export type Prop = Ground['props'][number];

/** Bare ground. */
export const bareGround = (): Ground => ({ fires: [], props: [] });

/** The kinds of things there are. */
export type PropKinds = Readonly<Record<string, PropKind>>;

/** Everything that burns, as circles. */
export function blazes(
  ground: Ground,
  kinds: PropKinds,
): { x: number; z: number; radius: number }[] {
  return [
    ...ground.fires.map(({ x, z }) => ({ x, z, radius: FIRE.radius })),
    ...ground.props
      .filter((p) => p.state === 'burning')
      .map(({ x, z, kind }) => ({ x, z, radius: (kinds[kind]?.radius ?? 0) + LICKS })),
  ];
}

/** Whether a spot is on fire. */
export function isBurning(ground: Ground, kinds: PropKinds, spot: Spot): boolean {
  if (ground.fires.length === 0 && ground.props.length === 0) return false;
  return blazes(ground, kinds).some((b) => apart(b, spot) < b.radius);
}

/** Whether a way leads through fire. The fire it begins in does not count. */
export function leadsThroughFire(
  ground: Ground,
  kinds: PropKinds,
  start: Spot,
  way: readonly Spot[],
): boolean {
  const all = blazes(ground, kinds);
  if (all.length === 0) return false;
  const burns = (spot: Spot): boolean => all.some((b) => apart(b, spot) < b.radius);
  let inside = burns(start);
  let at = start;
  for (const corner of way) {
    const steps = Math.ceil(apart(at, corner) / WATCH);
    for (let i = 1; i <= steps; i++) {
      const next = burns({
        x: at.x + ((corner.x - at.x) * i) / steps,
        z: at.z + ((corner.z - at.z) * i) / steps,
      });
      if (next && !inside) return true;
      inside = next;
    }
    at = corner;
  }
  return false;
}

/** A battlefield with what a fight has changed on top. */
interface Over extends Battlefield {
  readonly land: Battlefield;
}

/**
 * The battlefield with the present state of the ground of a fight. It reads the
 * fight each time it is asked, so it stays right while an action is worked out.
 */
export function over(
  field: Battlefield,
  fight: { readonly ground: Ground },
  kinds: PropKinds,
): Battlefield {
  const land = 'land' in field ? (field as Over).land : field;
  let read: Ground | undefined;
  /** What stands in each square metre, so that empty ones need no closer look. */
  let standing = new Map<string, { prop: Prop; thing: Standing; radius: number }[]>();
  let burning: { x: number; z: number; radius: number }[] = [];
  const look = (): boolean => {
    const { ground } = fight;
    if (ground !== read) {
      read = ground;
      standing = new Map();
      burning = blazes(ground, kinds);
      for (const prop of ground.props) {
        const kind = kinds[prop.kind];
        if (!kind || kind.top === 0 || prop.state === 'burnt') continue;
        const { radius } = kind;
        const { solid, top, name } = kind;
        const thing: Standing = { kind: prop.kind, name, top, solid };
        for (let i = Math.floor(prop.x - radius); i <= prop.x + radius; i++) {
          for (let j = Math.floor(prop.z - radius); j <= prop.z + radius; j++) {
            const key = `${i}:${j}`;
            standing.set(key, [...(standing.get(key) ?? []), { prop, thing, radius }]);
          }
        }
      }
    }
    return standing.size > 0 || burning.length > 0;
  };
  const over: Over = {
    land,
    heightAt: (x, z) => land.heightAt(x, z),
    waterAt: (x, z) => land.waterAt(x, z),
    holds: (x, z) => land.holds(x, z),
    standsAt: (x, z) => {
      if (look() && standing.size > 0) {
        const here = standing.get(`${Math.floor(x)}:${Math.floor(z)}`);
        const found = here?.find((s) => (s.prop.x - x) ** 2 + (s.prop.z - z) ** 2 < s.radius ** 2);
        if (found) return found.thing;
      }
      return land.standsAt(x, z);
    },
    // Going around a fire is worth twice its width.
    isRough: (x, z) =>
      land.isRough(x, z) ||
      (look() && burning.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < b.radius ** 2)),
    isLit: (x, z) =>
      land.isLit(x, z) ||
      (look() && burning.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < FIRELIGHT ** 2)),
  };
  return over;
}

/** Puts a new state of the ground in place, and tells of it. */
function change({ fight, events }: Pick<Fray, 'fight' | 'events'>, ground: Ground): void {
  fight.ground = ground;
  events.push({ type: 'ground', ground });
}

/** A thing after it has caught fire, if it can. */
function lit(prop: Prop, kinds: PropKinds): Prop {
  const burns = kinds[prop.kind]?.burns ?? 0;
  return burns > 0 && (prop.state === 'whole' || prop.state === 'open')
    ? { ...prop, state: 'burning', left: burns }
    : prop;
}

/** Sets a spot on fire, with whatever stands there. */
export function kindle(fray: Fray, spot: Spot): void {
  const { fight, content, field } = fray;
  const { fires, props } = fight.ground;
  if (field.waterAt(spot.x, spot.z) > 0) return;
  const beside = fires.filter((f) => apart(f, spot) >= FIRE.radius / 2);
  change(fray, {
    fires: [...beside, { x: spot.x, z: spot.z, left: FIRE.rounds }].slice(-MOST.fires),
    props: props.map((p) =>
      apart(p, spot) < (content.props[p.kind]?.radius ?? 0) + FIRE.radius / 2
        ? lit(p, content.props)
        : p,
    ),
  });
}

/** Sets one thing on fire. */
export function ignite(fray: Fray, propId: string): void {
  const { ground } = fray.fight;
  const props = ground.props.map((p) => (p.id === propId ? lit(p, fray.content.props) : p));
  if (props.some((p, i) => p !== ground.props[i])) change(fray, { ...ground, props });
}

/** A round has gone by: fires spread, burn down, and go out. */
export function burnOn(fray: Fray): void {
  const { fight, content, dice } = fray;
  const { ground } = fight;
  const burning = blazes(ground, content.props);
  if (burning.length === 0) return;
  const props = ground.props.map((p): Prop => {
    const kind = content.props[p.kind];
    if (p.state === 'burning') {
      return p.left > 1 ? { ...p, left: p.left - 1 } : { ...p, state: 'burnt', left: 0 };
    }
    if (!kind || kind.burns === 0 || p.state === 'burnt' || p.state === 'safe') return p;
    const near = burning.some((b) => apart(b, p) < b.radius + kind.radius + SPREADS);
    return near && dice.chance(SPREAD_CHANCE) ? lit(p, content.props) : p;
  });
  const fires = ground.fires.flatMap((f) => (f.left > 1 ? [{ ...f, left: f.left - 1 }] : []));
  change(fray, { fires, props });
}

/** Why someone cannot do anything with a thing now, as a sentence, or undefined. */
export function problemWithUse(
  fight: { readonly ground: Ground },
  kinds: PropKinds,
  who: Fighter,
  propId: string,
  arm: number,
): string | undefined {
  const prop = fight.ground.props.find((p) => p.id === propId);
  const kind = prop && kinds[prop.kind];
  if (!prop || !kind?.use) return 'There is nothing to do with that.';
  if (prop.state === 'burnt') return 'Nothing is left of it.';
  if (prop.state === 'safe' || prop.state === 'open') return 'That is done already.';
  return apart(who, prop) > arm + kind.radius ? 'Too far away.' : undefined;
}

/** Drags something to safety, or opens it. Returns the ways of those who were let out. */
export function use(fray: Fray, who: Fighter, propId: string): readonly (readonly Spot[])[] {
  const { fight, content, events } = fray;
  const { ground } = fight;
  const prop = ground.props.find((p) => p.id === propId);
  const kind = prop && content.props[prop.kind];
  if (!prop || !kind?.use) return [];
  const { does } = kind.use;
  events.push({ type: 'used', who: who.id, prop: propId, does, at: { x: prop.x, z: prop.z } });
  const moved = does === 'save' ? awayFromFire(fray, prop) : prop;
  change(fray, {
    ...ground,
    props: ground.props.map((p) =>
      p.id !== propId
        ? p
        : does === 'open'
          ? { ...p, state: 'open', left: 0 }
          : // What is pulled out of a heap of the place is no longer part of it.
            { ...p, ...moved, state: 'safe', left: 0, theirs: undefined },
    ),
  });
  return does === 'open' ? herd(fray, who, prop) : [];
}

/** Where something is dragged to: a few metres to wherever the fires are farthest. */
function awayFromFire({ fight, content, field }: Fray, prop: Prop): Spot {
  const burning = blazes(fight.ground, content.props).filter((b) => apart(b, prop) > 0.01);
  let best: { spot: Spot; far: number } | undefined;
  for (const [dx, dz] of COMPASS) {
    const spot = { x: prop.x + dx * DRAGGED, z: prop.z + dz * DRAGGED };
    if (!field.holds(spot.x, spot.z) || field.standsAt(spot.x, spot.z)) continue;
    if (field.waterAt(spot.x, spot.z) > 0) continue;
    const far = Math.min(20, ...burning.map((b) => apart(b, spot) - b.radius));
    if (far > (best?.far ?? -Infinity)) best = { spot, far };
  }
  return best?.spot ?? { x: prop.x, z: prop.z };
}
const HALF = Math.SQRT1_2;
/** Eight directions, as unit vectors. */
const COMPASS = [
  [1, 0],
  [HALF, HALF],
  [0, 1],
  [-HALF, HALF],
  [-1, 0],
  [-HALF, -HALF],
  [0, -1],
  [HALF, -HALF],
] as const;

/** The ways that those let out run: side by side, through the thick of it. */
function herd({ fight }: Fray, who: Fighter, from: Spot): Spot[][] {
  // Toward the middle of the enemies of whoever let them out.
  const enemies = fight.fighters.filter((f) => f.side !== who.side && f.state === 'standing');
  const middle =
    enemies.length === 0
      ? fight.centre
      : {
          x: enemies.reduce((sum, f) => sum + f.x, 0) / enemies.length,
          z: enemies.reduce((sum, f) => sum + f.z, 0) / enemies.length,
        };
  const way = toward(from, middle);
  return Array.from({ length: GOATS.count }, (_, i) => {
    const aside = (i - (GOATS.count - 1) / 2) * STAMPEDE.apart;
    const start = { x: from.x - way.z * aside * 0.4, z: from.z + way.x * aside * 0.4 };
    const out = { x: from.x - way.z * aside, z: from.z + way.x * aside };
    return [
      start,
      { x: out.x + way.x * 3, z: out.z + way.z * 3 },
      { x: out.x + way.x * STAMPEDE.metres, z: out.z + way.z * STAMPEDE.metres },
    ];
  });
}

/** Who is bowled over by those let out, and for how much. Whoever let them out stands clear. */
export function trampled(
  fray: Fray,
  ways: readonly (readonly Spot[])[],
  by: Fighter,
): { readonly fighter: Fighter; readonly damage: number }[] {
  const { fight, dice } = fray;
  return fight.fighters.flatMap((fighter) => {
    if (fighter.id === by.id || fighter.state !== 'standing') return [];
    const met = ways.some((way) =>
      way.some((end, i) => {
        const start = way[i - 1];
        return start && distanceToLine(start, end, fighter) < fighter.radius + STAMPEDE.near / 2;
      }),
    );
    const chance = STAMPEDE.topples - fighter.attributes.grace * STAMPEDE.each;
    return met && dice.chance(chance) ? [{ fighter, damage: GOATS.damage }] : [];
  });
}

/** The distance from a spot to the straight line between two others. */
function distanceToLine(from: Spot, to: Spot, spot: Spot): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const long = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((spot.x - from.x) * dx + (spot.z - from.z) * dz) / long));
  return apart(spot, { x: from.x + dx * t, z: from.z + dz * t });
}
