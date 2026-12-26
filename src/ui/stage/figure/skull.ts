/**
 * The shape of the head. A smooth skull made of rings, which hats and hair
 * are fitted to, and on it the relief of a face: brow, eye sockets, nose,
 * cheekbones, lips, jaw, and chin. The relief differs from person to person
 * by the choices in their appearance, their form, and their build.
 *
 * Its own file so that the painting (facePaint.ts), the mesh (head.ts), and
 * hair can all follow the same face.
 *
 * Depends on: core/appearance.ts, sculpt.ts, random.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { hash } from '../random';
import { ringAt, ringPoint, type Point, type Ring } from './sculpt';

/** The rings of the head, from under the chin to the crown. */
const HEAD: readonly Ring[] = [
  { y: 1.362, x: 0.05, z: 0.06, back: 0.05 },
  { y: 1.376, x: 0.066, z: 0.114, back: 0.075, square: 2.2 },
  { y: 1.4, x: 0.092, z: 0.132, back: 0.09, square: 2.3 },
  { y: 1.44, x: 0.12, z: 0.14, back: 0.116, square: 2.4 },
  { y: 1.49, x: 0.137, z: 0.141, back: 0.138, square: 2.4 },
  { y: 1.55, x: 0.142, z: 0.139, back: 0.152, square: 2.35 },
  { y: 1.61, x: 0.141, z: 0.138, back: 0.156, square: 2.25 },
  { y: 1.665, x: 0.127, z: 0.123, back: 0.143, square: 2.1 },
  { y: 1.712, x: 0.093, z: 0.09, back: 0.107 },
  { y: 1.738, x: 0.05, z: 0.048, back: 0.057 },
  { y: 1.747, x: 0, z: 0, back: 0 },
];
/** Heights of the lowest and highest point of the head above the ground, in metres. */
export const HEAD_SPAN = { low: 1.362, high: 1.747 } as const;

/** Heights of the features of the face, in metres. Everyone shares them, so all headwear fits. */
export const FACE_AT = {
  chin: 1.392,
  mouth: 1.4355,
  noseBase: 1.462,
  noseTip: 1.474,
  /** The lower and upper lid. */
  eyeLow: 1.503,
  eyeHigh: 1.538,
  brow: 1.558,
} as const;

/** The ring around the skull at a height, made larger by `grow` metres. */
export function headAt(y: number, grow = 0): Ring {
  let i = HEAD.findIndex((ring) => ring.y > y) - 1;
  if (i < 0) i = y <= HEAD_SPAN.low ? 0 : HEAD.length - 2;
  const [a, b] = [HEAD[i] as Ring, HEAD[i + 1] as Ring];
  const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
  const ring = ringAt(HEAD, i + t);
  return { ...ring, y, x: ring.x + grow, z: ring.z + grow, back: (ring.back ?? ring.z) + grow };
}

/** A point on the skull at a height and an angle (0 is the front, growing to +X). */
export function onHead(y: number, angle: number, grow = 0): Point {
  return ringPoint(headAt(y, grow), angle);
}

/** A soft rise or hollow on both sides of the face. */
interface Bump {
  /** Its middle: angle from the front in radians, and height in metres. */
  readonly a: number;
  readonly y: number;
  /** How far it reaches, in radians and in metres. */
  readonly wide: number;
  readonly high: number;
  /** How far out it pushes the skin, in metres; below 0 for a hollow. */
  readonly out: number;
}

/** How a nose differs from the usual one. */
interface Nose {
  readonly wide: number;
  readonly out: number;
  /** Extra height of the bridge, in metres. */
  readonly bridge: number;
  /** How much higher the tip sits, in metres. */
  readonly lift: number;
}

/** By `face.nose`: usual, broad, long and arched, small and turned up. */
const NOSES: readonly [Nose, ...Nose[]] = [
  { wide: 1, out: 1, bridge: 0, lift: 0 },
  { wide: 1.32, out: 1.04, bridge: -0.001, lift: 0 },
  { wide: 0.94, out: 1.18, bridge: 0.0055, lift: -0.003 },
  { wide: 0.9, out: 0.76, bridge: -0.002, lift: 0.004 },
];
/** The outline of a nose from the side: heights, and how far it stands out, in metres. */
const NOSE_LINE: readonly (readonly [number, number])[] = [
  [1.455, 0],
  [1.4625, 0.0085],
  [1.4735, 0.0255],
  [1.486, 0.0215],
  [1.5, 0.0145],
  [1.52, 0.0085],
  [1.538, 0.0035],
  [1.556, 0],
];
/** Half the width of a nose at the same heights. */
const NOSE_WIDE: readonly (readonly [number, number])[] = [
  [1.455, 0.021],
  [1.4735, 0.0215],
  [1.486, 0.0165],
  [1.51, 0.0125],
  [1.556, 0.013],
];
/** The wings of the nose: how far from the middle, how high up, how big, and how far out. */
const NOSE_WING = { x: 0.0165, y: 1.468, reach: 0.011, out: 0.0085 } as const;

/** Reads a value from a list of pairs, blending between them. */
export function readLine(pairs: readonly (readonly [number, number])[], x: number): number {
  const first = pairs[0] as readonly [number, number];
  if (x <= first[0]) return first[1];
  for (let i = 1; i < pairs.length; i++) {
    const [ax, ay] = pairs[i - 1] as readonly [number, number];
    const [bx, by] = pairs[i] as readonly [number, number];
    if (x <= bx) return ay + (by - ay) * ((x - ax) / (bx - ax));
  }
  return (pairs[pairs.length - 1] as readonly [number, number])[1];
}

/** 1 in the middle, easing to 0 at a distance of 1. */
const soft = (squared: number): number => (squared >= 1 ? 0 : (1 - squared) * (1 - squared));

/** The rises and hollows of someone's face. */
function bumpsOf(person: Appearance): Bump[] {
  const broad = person.form === 'broad';
  const { face, build } = person;
  const full = { slight: -0.6, average: 0, sturdy: 0.3, heavy: 1 }[build];
  // Nobody's jaw and cheeks are quite alike.
  const own = hash(Number.parseInt(person.skin.slice(1), 16), face.eyes * 4 + face.nose, 17) - 0.5;
  const other = hash(Number.parseInt(person.hair.colour.slice(1), 16), face.mouth, 23) - 0.5;
  const aged = face.mark === 'lines' ? 1 : 0;
  return [
    // The forehead, and the ridge the brows sit on.
    { a: 0.24, y: 1.605, wide: 0.55, high: 0.05, out: 0.003 },
    { a: 0.3, y: 1.561, wide: 0.42, high: 0.021, out: broad ? 0.0085 : 0.005 },
    { a: 0, y: 1.556, wide: 0.2, high: 0.02, out: broad ? 0.004 : 0.002 },
    // Eye sockets, deepest beside the nose, with the eyeball swelling inside.
    { a: 0.33, y: 1.52, wide: 0.34, high: 0.033, out: -0.0105 },
    { a: 0.19, y: 1.525, wide: 0.13, high: 0.024, out: -0.0045 },
    { a: 0.35, y: 1.519, wide: 0.17, high: 0.02, out: 0.006 },
    // Temples, cheekbones, and the hollow under them.
    { a: 1.02, y: 1.578, wide: 0.35, high: 0.045, out: -0.004 },
    { a: 0.68, y: 1.49, wide: 0.58, high: 0.052, out: 0.0045 + own * 0.003 },
    { a: 0.45, y: 1.474, wide: 0.3, high: 0.026, out: 0.004 + full * 0.003 },
    {
      a: 0.84,
      y: 1.448,
      wide: 0.42,
      high: 0.036,
      out: (broad ? -0.0012 : 0) + full * 0.004 - aged * 0.002,
    },
    // The muzzle the mouth sits on, both lips, and the line between them.
    { a: 0, y: 1.443, wide: 0.42, high: 0.03, out: 0.005 },
    { a: 0.055, y: 1.4435, wide: 0.17, high: 0.0085, out: broad ? 0.0035 : 0.0045 },
    { a: 0, y: 1.4355, wide: 0.24, high: 0.005, out: -0.0035 },
    { a: 0, y: 1.4275, wide: 0.17, high: 0.0095, out: broad ? 0.0045 : 0.0055 },
    { a: 0.24, y: 1.436, wide: 0.07, high: 0.012, out: -0.003 },
    // The fold under the lower lip, and the chin.
    { a: 0, y: 1.415, wide: 0.26, high: 0.01, out: -0.0035 },
    { a: 0, y: 1.394, wide: broad ? 0.42 : 0.3, high: 0.022, out: broad ? 0.01 : 0.007 },
    // The corners of the jaw.
    {
      a: 1.22,
      y: 1.42,
      wide: 0.5,
      high: 0.042,
      out: (broad ? 0.0085 : 0.001) + full * 0.005 + other * 0.004,
    },
    { a: 0.7, y: 1.392, wide: 0.45, high: 0.026, out: (broad ? 0.005 : 0) + full * 0.006 },
  ];
}

/** How far someone's nose stands out from the face, `x` metres from the middle. */
function noseOf(person: Appearance): (x: number, y: number) => number {
  const { wide, out, bridge, lift } = NOSES[person.face.nose] ?? NOSES[0];
  const slim = person.form === 'curved' ? 0.86 : 1;
  return (x, y) => {
    // Only the tip is lifted; the root stays between the eyes.
    const at = y - lift * soft(((y - FACE_AT.noseTip) / 0.03) ** 2);
    const half = readLine(NOSE_WIDE, at) * wide * slim;
    const hump = bridge * soft(((y - 1.508) / 0.024) ** 2);
    const ridge = (readLine(NOSE_LINE, at) * out * slim + hump) * soft((x / half) ** 2 * 0.72);
    const wing =
      NOSE_WING.out *
      slim *
      soft(
        ((x - NOSE_WING.x * wide * slim) / NOSE_WING.reach) ** 2 +
          ((at - NOSE_WING.y) / NOSE_WING.reach) ** 2,
      );
    return ridge + wing * (Math.abs(x) < half ? 1 : 0.6);
  };
}

/** Finds points on someone's face by height, angle, and distance off the skin. */
export type FacePoint = (y: number, angle: number, grow?: number) => Point;

/** The face of a person: like `onHead`, with all its relief. */
export function faceOf(person: Appearance): FacePoint {
  const bumps = bumpsOf(person);
  const nose = noseOf(person);
  return (y, angle, grow = 0) => {
    const point = onHead(y, angle, grow);
    const a = Math.abs(angle);
    if (a > 1.9) return point;
    let out = 0;
    for (const { a: middle, y: height, wide, high, out: far } of bumps) {
      out += far * soft(((a - middle) / wide) ** 2 + ((y - height) / high) ** 2);
    }
    if (a < 0.4) out += nose(Math.abs(point[0]), y);
    // Features at the front point forward rather than fanning out.
    const way = angle * 0.55;
    return [point[0] + Math.sin(way) * out, y, point[2] + Math.cos(way) * out];
  };
}
