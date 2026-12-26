/**
 * Shapes for finely sculpted animals, on top of the sculptor people are made
 * with. A hull is a round body along an axis (a trunk, a skull, a paw), a
 * limb is a round body along a bent path (a leg, a neck), and a leaf is a
 * thin curved sheet with thickness (an ear). Hulls and limbs can say where in
 * space each pixel of their picture lies, so that markings are painted where
 * they belong on the animal and not where they happen to fall in a picture.
 * Pictures can be painted ahead in small steps, so that building never holds
 * up a frame.
 *
 * It is its own file because the fine body (dogFine.ts) and the fine face
 * (dogFace.ts) both build with it.
 *
 * Depends on: three.js, figure (paint, sculpt), pixels.ts, work.ts.
 */
import { Vector3 } from 'three';
import { touched, type Dab, type Touch } from '../figure/paint';
import { along, curve, patch, type Patch, type Point, type Weights } from '../figure/sculpt';
import type { Rgb } from '../pixels';
import type { Work } from '../work';

/** How many pixels are painted before pausing, plain and with fur: about half a millisecond's worth. */
const PAINT_STEP = { plain: 1200, fur: 400 } as const;

/**
 * Paints a patch ahead of time, pausing often, and gives a patch that only
 * copies what was painted. So a large picture never holds up a frame when it
 * is packed with the others. Holes are kept. With `skip`, for shapes that wear
 * a picture painted before, nothing is painted.
 */
export function* painted(worn: Patch, skip = false): Work<Patch> {
  if (skip) return worn;
  const { width, height } = worn;
  const kept: (Rgb | null)[] = [];
  const touches: Touch[] = [];
  const { painter } = worn;
  const step = painter.touch ? PAINT_STEP.fur : PAINT_STEP.plain;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = { x, y, w: width, h: height, u: (x + 0.5) / width, v: (y + 0.5) / height };
      kept.push(painter(at));
      if (painter.touch) touches.push(painter.touch(at));
      if (kept.length % step === 0) yield;
    }
  }
  const copy = (at: Dab): Rgb | null => kept[at.y * width + at.x] ?? null;
  const touch = (at: Dab): Touch => touches[at.y * width + at.x] ?? {};
  return patch(width, height, painter.touch ? touched(copy, touch) : copy, worn.finish);
}

/** The tallest shoulder, in metres, that is painted at full fineness. */
const FINE_SHOULDER = 0.3;

/**
 * How finely a dog is painted, as a share of the pixels per metre of a small
 * dog: 1 up to a shoulder of 30 cm, and less for a bigger dog, so that its
 * picture stays within the same size.
 */
export const fineness = (shoulder: number): number => Math.min(1, FINE_SHOULDER / shoulder);

/** Eases from 0 at `from` to 1 at `to`. */
export const slide = (from: number, to: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A hill of height 1 at `middle` that is gone `reach` away. */
export const hill = (value: number, middle: number, reach: number): number => {
  const t = Math.max(0, 1 - Math.abs(value - middle) / reach);
  return t * t * (3 - 2 * t);
};

/** One cross-section of a hull. */
export interface Station {
  /** Where it is along the axis, which is +Z. */
  readonly at: number;
  /** Half its width. */
  readonly wide: number;
  /** How far it reaches above and below its middle. */
  readonly up: number;
  readonly down: number;
  /** How high its middle is. */
  readonly lift?: number;
  /** 2 is an ellipse; higher is squarer. */
  readonly square?: number;
}

/** A place on a shape: the point, and where it is around (0 to 1) and along (0 to 1) the shape. */
export interface Spot {
  readonly p: Point;
  readonly u: number;
  readonly v: number;
}

/** A round shape that can be given to `Sculpt.surface` and can place the pixels of its picture. */
export interface Form {
  /** How many rows of points it wants. */
  readonly rows: number;
  /** The point around (`u`) and along (`v`) it, both 0 to 1. */
  readonly point: (u: number, v: number) => Point;
  /** Where a row sits in the picture, so that pixels are the same size all along. */
  readonly rise: (v: number) => number;
  /** Its length along the surface, and its greatest girth, in metres: the size its picture should have. */
  readonly long: number;
  readonly girth: number;
  /** Where a pixel of its picture is. */
  readonly spot: (at: Dab) => Spot;
}

/** Sine and cosine of an angle, pushed out towards a square. */
function squircle(angle: number, square: number): readonly [number, number] {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  if (Math.abs(square - 2) < 0.01) return [s, c];
  const k = 2 / square;
  return [Math.sign(s) * Math.pow(Math.abs(s), k), Math.sign(c) * Math.pow(Math.abs(c), k)];
}

/** A smooth value through a list of numbers, at a place counted in items. */
function through(values: readonly number[], place: number): number {
  const last = values.length - 1;
  const i = Math.max(0, Math.min(last - 1, Math.floor(place)));
  const at = (j: number): number => values[Math.max(0, Math.min(last, j))] ?? 0;
  return curve(at(i - 1), at(i), at(i + 1), at(i + 2), place - i);
}

/** Lengths along a shape row by row, from 0 to 1, and the whole length. */
function measure(rows: number, step: (v0: number, v1: number) => number): [number[], number] {
  const sums = [0];
  for (let r = 1; r <= rows; r++) {
    sums.push((sums[r - 1] ?? 0) + step((r - 1) / rows, r / rows));
  }
  const total = sums[rows] || 1;
  return [sums.map((sum) => sum / total), total];
}

/** Looks a value up in a list of rising numbers: from a row to its height, or back. */
function lookUp(from: readonly number[], to: readonly number[], value: number): number {
  let i = 0;
  while (i < from.length - 2 && (from[i + 1] ?? 1) < value) i++;
  const [a, b] = [from[i] ?? 0, from[i + 1] ?? 1];
  const t = b > a ? Math.max(0, Math.min(1, (value - a) / (b - a))) : 0;
  return (to[i] ?? 0) + ((to[i + 1] ?? 1) - (to[i] ?? 0)) * t;
}

/**
 * Finishes a form from two rules: `row` works out a cross-section at a place
 * along the shape, and `place` puts a point around it. Cross-sections are
 * kept for each row of the picture, so painting stays quick.
 */
function form<Row>(
  rows: number,
  row: (v: number) => Row,
  place: (u: number, section: Row) => Point,
  girthOf: (section: Row) => number,
): Form {
  const point = (u: number, v: number): Point => place(u, row(v));
  const far = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // Measured along the top and one side, whichever is longer, so that ends that close to a point count.
  const [heights, long] = measure(rows, (v0, v1) => {
    const [from, to] = [row(v0), row(v1)];
    return Math.max(far(place(0.5, from), place(0.5, to)), far(place(0.75, from), place(0.75, to)));
  });
  const even = heights.map((_, r) => r / rows);
  let girth = 0;
  for (let r = 0; r <= rows; r++) girth = Math.max(girth, girthOf(row(r / rows)));
  const seen = new Map<number, { readonly v: number; readonly section: Row }>();
  return {
    rows,
    point,
    long,
    girth,
    rise: (v) => lookUp(even, heights, v),
    spot: (at) => {
      // Every pixel of a row is as far along, so that is worked out once a row.
      const key = at.y * 4096 + at.h;
      let known = seen.get(key);
      if (!known) {
        const v = lookUp(heights, even, at.v);
        known = { v, section: row(v) };
        seen.set(key, known);
      }
      return { p: place(at.u, known.section), u: at.u, v: known.v };
    },
  };
}

/**
 * A round body along +Z through a list of cross-sections. Around it, `u` is
 * 0 underneath, 0.5 on top, and 0.75 on the +X side, so the seam of its
 * picture is hidden below.
 */
export function hull(stations: readonly Station[], steps: number): Form {
  const last = stations.length - 1;
  const lists = {
    at: stations.map((s) => s.at),
    wide: stations.map((s) => s.wide),
    up: stations.map((s) => s.up),
    down: stations.map((s) => s.down),
    lift: stations.map((s) => s.lift ?? 0),
    square: stations.map((s) => s.square ?? 2),
  };
  return form(
    last * steps,
    (v): Required<Station> => {
      const place = v * last;
      return {
        at: through(lists.at, place),
        wide: Math.max(0, through(lists.wide, place)),
        up: Math.max(0, through(lists.up, place)),
        down: Math.max(0, through(lists.down, place)),
        lift: through(lists.lift, place),
        square: through(lists.square, place),
      };
    },
    (u, ring) => {
      const [sin, cos] = squircle((u - 0.5) * Math.PI * 2, ring.square);
      return [sin * ring.wide, ring.lift + cos * (cos > 0 ? ring.up : ring.down), ring.at];
    },
    (ring) => Math.PI * (ring.wide + (ring.up + ring.down) / 2),
  );
}

/** One cross-section of a limb. */
export interface Joint {
  /** Its middle: height and forward. */
  readonly y: number;
  readonly z: number;
  /** How far its middle is to the side, toward +X. */
  readonly x?: number;
  /** Half its width. */
  readonly wide: number;
  /** How far it reaches ahead of and behind its middle. */
  readonly fore: number;
  readonly aft: number;
}

/**
 * A round body along a path that bends in the plane of height and forward.
 * List its cross-sections from the top down: then "ahead" is the front of a
 * leg and the throat of a neck. Around it, `u` is 0.5 ahead and 0.75 on the
 * +X side; `turn` moves the seam of its picture to where it is hidden, as a
 * share of the way around.
 */
export function limb(joints: readonly Joint[], steps: number, turn = 0): Form {
  const last = joints.length - 1;
  const lists = {
    y: joints.map((j) => j.y),
    z: joints.map((j) => j.z),
    x: joints.map((j) => j.x ?? 0),
    wide: joints.map((j) => j.wide),
    fore: joints.map((j) => j.fore),
    aft: joints.map((j) => j.aft),
  };
  return form(
    last * steps,
    (v) => {
      const place = v * last;
      // Which way the limb runs here, and so which way is ahead of it.
      const [a, b] = [Math.max(0, place - 0.1), Math.min(last, place + 0.1)];
      const ty = through(lists.y, b) - through(lists.y, a);
      const tz = through(lists.z, b) - through(lists.z, a);
      const far = Math.hypot(ty, tz) || 1;
      return {
        x: through(lists.x, place),
        y: through(lists.y, place),
        z: through(lists.z, place),
        wide: Math.max(0, through(lists.wide, place)),
        fore: Math.max(0, through(lists.fore, place)),
        aft: Math.max(0, through(lists.aft, place)),
        aheadY: tz / far,
        aheadZ: -ty / far,
      };
    },
    (u, joint) => {
      const angle = (u - 0.5 + turn) * Math.PI * 2;
      const cos = Math.cos(angle);
      const out = cos * (cos > 0 ? joint.fore : joint.aft);
      return [
        joint.x + Math.sin(angle) * joint.wide,
        joint.y + joint.aheadY * out,
        joint.z + joint.aheadZ * out,
      ];
    },
    (joint) => Math.PI * (joint.wide + (joint.fore + joint.aft) / 2),
  );
}

/** Shares a point between two neighbouring bones of a list, by a place counted along the list. */
export function chain(names: readonly string[], place: number): Weights {
  const last = names.length - 1;
  const at = Math.max(0, Math.min(last, place));
  const i = Math.min(Math.max(0, last - 1), Math.floor(at));
  const t = slide(0, 1, at - i);
  const [a, b] = [names[i] ?? '', names[Math.min(last, i + 1)] ?? ''];
  return a === b || t === 0
    ? [[a, 1]]
    : [
        [a, 1 - t],
        [b, t],
      ];
}

/** How a leaf is shaped. */
export interface LeafShape {
  /** The line it grows along, from its root. */
  readonly path: readonly Point[];
  /** Half its width at a place along it, 0 to 1. */
  readonly wide: (v: number) => number;
  /** Half its thickness. */
  readonly thick: number;
  /** Roughly the direction of its width. */
  readonly side: Point;
  /** How far its edges curl toward its inner face, as a share of its width. */
  readonly cup: number;
}

/**
 * A thin curved sheet with thickness. Around it, `u` from 0.25 to 0.75 is the
 * inner face and the rest is the outer one. Give `point` to `Sculpt.surface`
 * with `rows` rows.
 */
export function leaf(shape: LeafShape, rows: number): (u: number, v: number) => Point {
  const frames = Array.from({ length: rows + 1 }, (_, r) => {
    const v = r / rows;
    const p = along(shape.path, v);
    const forward = along(shape.path, Math.min(1, v + 0.04))
      .sub(along(shape.path, Math.max(0, v - 0.04)))
      .normalize();
    const wide = new Vector3(...shape.side);
    const x = wide.addScaledVector(forward, -wide.dot(forward)).normalize();
    return { p, x, z: new Vector3().crossVectors(x, forward) };
  });
  return (u, v) => {
    const frame = frames[Math.round(v * rows)] ?? frames[0];
    if (!frame) return [0, 0, 0];
    const half = shape.wide(v);
    const angle = (u - 0.5) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const across = sin * half;
    const out = cos * shape.thick + sin * sin * half * shape.cup;
    const { p, x, z } = frame;
    return [
      p.x + x.x * across + z.x * out,
      p.y + x.y * across + z.y * out,
      p.z + x.z * across + z.z * out,
    ];
  };
}
