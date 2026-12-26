/**
 * The battlefield: the one way a fight looks at the world. It asks for the
 * height of the ground, the water, what stands where, and light, and nothing
 * else, so the same rules run on the real land (landField.ts), on handcrafted
 * places, and on small made-up fields in tests.
 *
 * Also here: what one stride costs, and what one spot can see of another.
 *
 * Depends on: land.ts (what can be waded and climbed).
 */
import { MAX_SLOPE, WADING_DEPTH } from '../land';

/** A spot on the ground, in metres. */
export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Something standing on the ground: a wall, a barrel, a trunk. */
export interface Standing {
  /** What kind of thing it is, e.g. "house" or "cart". Its data will hang on this later. */
  readonly kind: string;
  /** What it is called in a sentence, e.g. "a cart". */
  readonly name: string;
  /** Its top above the ground, in metres. Infinity for a house. */
  readonly top: number;
  /** Whether it stops people walking. */
  readonly solid: boolean;
}

/** The world, as a fight sees it. Asked often, so answers must be quick. */
export interface Battlefield {
  /** The height of the ground, or of the bed under water, in metres. */
  heightAt(x: number, z: number): number;
  /** The depth of the water; 0 on dry ground and on bridges. */
  waterAt(x: number, z: number): number;
  /** What stands at a spot. */
  standsAt(x: number, z: number): Standing | undefined;
  /** Whether the ground is rubble, or otherwise slow to cross. */
  isRough(x: number, z: number): boolean;
  /** Whether a lamp or a fire lights the spot at night. */
  isLit(x: number, z: number): boolean;
  /** Whether a spot belongs to the battlefield at all. */
  holds(x: number, z: number): boolean;
}

/** Wading, climbing, scrambling, and rubble cost this many times the distance. */
export const SLOW_FACTOR = 2;
/** Swimming costs this many times the distance. */
export const SWIM_FACTOR = 3;
/** Water shallower than this does not slow anyone. */
const PADDLING_DEPTH = 0.15;
/** Ground rising more than this many metres per metre is climbed, at twice the cost. */
const CLIMB_SLOPE = 0.5;
/** Ground dropping more than this many metres per metre is a ledge: nobody walks off it. */
const LEDGE_SLOPE = 2.4;
/** The highest bank a swimmer can pull themselves onto, in metres. */
const BANK = 1.2;
/** How often a stride is checked, in metres. */
const STRIDE_CHECK = 0.5;
/** How often a line of sight is checked, in metres. */
const SIGHT_CHECK = 0.4;
/** The parts of a body looked for, as shares of its height: legs, chest, head. */
const BODY_PARTS = [0.3, 0.62, 0.95] as const;
/** Where the eyes are, and where arrows come from, as a share of the height. */
const EYES = 0.92;

/** The distance between two spots. */
export function apart(a: Spot, b: Spot): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/** The direction from one spot to another, as a unit vector. North if they are the same. */
export function toward(from: Spot, to: Spot): Spot {
  const length = apart(from, to);
  return length < 1e-6
    ? { x: 0, z: -1 }
    : { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
}

/** Whether water at a spot is too deep to stand in. */
export function isDeep(field: Battlefield, spot: Spot): boolean {
  return field.waterAt(spot.x, spot.z) > WADING_DEPTH;
}

/** The height of someone's feet: on the ground, or held up by deep water. */
export function footing(field: Battlefield, x: number, z: number): number {
  return field.heightAt(x, z) + Math.max(0, field.waterAt(x, z) - WADING_DEPTH);
}

/**
 * What a straight line on foot costs, in metres of movement; Infinity if it
 * cannot be walked. Nobody walks into deep water or off a ledge by choice, but
 * whoever is in the water can swim, and climb out.
 */
export function strideCost(field: Battlefield, from: Spot, to: Spot): number {
  const length = apart(from, to);
  if (length === 0) return 0;
  const steps = Math.ceil(length / STRIDE_CHECK);
  const each = length / steps;
  let cost = 0;
  let height = footing(field, from.x, from.z);
  let swimming = isDeep(field, from);
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const z = from.z + ((to.z - from.z) * i) / steps;
    if (!field.holds(x, z) || field.standsAt(x, z)?.solid) return Infinity;
    const water = field.waterAt(x, z);
    const deep = water > WADING_DEPTH;
    if (deep && !swimming) return Infinity;
    const next = footing(field, x, z);
    const rise = next - height;
    if (rise > (swimming ? BANK : MAX_SLOPE * each) || -rise > LEDGE_SLOPE * each) return Infinity;
    const slow =
      water > PADDLING_DEPTH ||
      rise > CLIMB_SLOPE * each ||
      -rise > MAX_SLOPE * each ||
      field.isRough(x, z);
    cost += each * (swimming ? SWIM_FACTOR : slow ? SLOW_FACTOR : 1);
    height = next;
    swimming = deep;
  }
  return cost;
}

/** What can be seen of someone from a spot. */
export interface View {
  /** none: open to view. half: partly hidden. full: cannot be seen or hit. */
  readonly cover: 'none' | 'half' | 'full';
  /** What hides them; undefined if it is the lie of the land. */
  readonly behind: Standing | undefined;
}

const OPEN: View = { cover: 'none', behind: undefined };

/**
 * What someone at one spot sees of someone at another. Lines run from the eyes
 * of the first to the legs, chest, and head of the second; whatever rises above
 * a line hides that part.
 */
export function viewBetween(
  field: Battlefield,
  from: Spot,
  viewerHeight: number,
  to: Spot,
  targetHeight: number,
): View {
  const steps = Math.ceil(apart(from, to) / SIGHT_CHECK);
  if (steps <= 1) return OPEN;
  const eyes = footing(field, from.x, from.z) + viewerHeight * EYES;
  const feet = footing(field, to.x, to.z);
  const hidden = [false, false, false];
  let count = 0;
  let behind: Standing | undefined;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const thing = field.standsAt(x, z);
    const top = field.heightAt(x, z) + (thing?.top ?? 0);
    for (let p = 0; p < BODY_PARTS.length; p++) {
      if (hidden[p]) continue;
      // Safe: `p` is an index of BODY_PARTS.
      const part = feet + targetHeight * (BODY_PARTS[p] as number);
      if (top <= eyes + (part - eyes) * t) continue;
      hidden[p] = true;
      behind = thing ?? behind;
      count += 1;
    }
    if (count === BODY_PARTS.length) return { cover: 'full', behind };
  }
  return count === 0 ? OPEN : { cover: 'half', behind };
}
