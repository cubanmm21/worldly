/**
 * The head: skull, face, ears, and nose. The face is pixel art: eyes, brows,
 * mouth, and blush painted straight onto the head. Closed eyelids and an
 * open mouth are thin patches kept just inside the skin; their bones push
 * them out to blink and talk.
 *
 * Depends on: core/appearance.ts, sculpt.ts, skeleton.ts, paint.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { mix, rgb, tilingNoise, type Rgb } from '../pixels';
import { hash } from '../random';
import { near, ramp, skinRamp, tone, type Dab, type Painter } from './paint';
import { patch, PIXELS, ringAt, ringPoint, type Point, type Ring, type Sculpt } from './sculpt';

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
const LOW = 1.362;
const HIGH = 1.747;

/** The ring around the head at a height, made larger by `grow` metres. */
export function headAt(y: number, grow = 0): Ring {
  let i = HEAD.findIndex((ring) => ring.y > y) - 1;
  if (i < 0) i = y <= LOW ? 0 : HEAD.length - 2;
  const [a, b] = [HEAD[i] as Ring, HEAD[i + 1] as Ring];
  const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
  const ring = ringAt(HEAD, i + t);
  return { ...ring, y, x: ring.x + grow, z: ring.z + grow, back: (ring.back ?? ring.z) + grow };
}

/** A point on the head at a height and an angle (0 is the front, growing to +X). */
export function onHead(y: number, angle: number, grow = 0): Point {
  return ringPoint(headAt(y, grow), angle);
}

/** Pixels around the head, and up it. */
const WIDE = 96;
const TALL = Math.round((HIGH - LOW) * PIXELS.head);
const row = (y: number): number => Math.round((y - LOW) * PIXELS.head);
/** Rows the features sit on. */
const EYES = row(1.5);
const MOUTH = row(1.434);

/** Where stubble and short beards grow: 0 outside, up to 1 inside. */
function beardShade(away: number, y: number): number {
  const line = away < 3 ? MOUTH + 2.4 : MOUTH + 1 + (away - 3) * 0.72;
  if (y > line || away > 23) return 0;
  return Math.min(1, 0.55 + (line - y) * 0.2);
}

/** Paints the face and the rest of the head. */
function facePainter(person: Appearance): Painter {
  const { face, form } = person;
  const flesh = skinRamp(person.skin);
  const locks = ramp(person.hair.colour);
  const iris = ramp(face.eyeColour);
  const lash: Rgb = mix(rgb(person.hair.colour), [30, 18, 24], 0.72);
  const white: Rgb = mix([250, 244, 232], rgb(person.skin), 0.12);
  const lip = mix(rgb(person.skin), form === 'curved' ? [176, 44, 52] : [140, 54, 48], 0.5);
  const soft = form === 'curved';

  const lidShade = mix(rgb(person.skin), lash, 0.45);
  const eye = (at: Dab, away: number, side: number): Rgb | null => {
    // `i` counts pixels from the inner corner of the eye, `up` from its lower lid.
    const i = away - 3;
    const up = at.y - EYES;
    const tall = face.eyes === 1 ? 4 : 5;
    if (i < 0 || i > 5 || up < -1 || up > tall) return null;
    // The upper lashes: a dark arch, with a flick at the outer corner.
    if (up === tall) return (i >= 1 && i <= 4) || (i === 0 && face.eyes === 2) ? lash : null;
    if (i === 5) return up === tall - 1 ? (soft ? lash : lidShade) : null;
    if (up === -1) return i >= 1 && i <= 3 ? tone(flesh, 0.4, at, 0) : null;
    if (up === 0 && (i === 0 || i === 4)) return null;
    // Whites to each side of a round iris three pixels wide.
    if (i === 0) return up < tall - 1 ? white : face.eyes === 3 ? null : lash;
    if (i === 4) return up === tall - 1 ? mix(white, lash, 0.3) : white;
    if (up === tall - 1) return tone(iris, 0, at, 0);
    const gleam = side > 0 ? 3 : 1;
    if (up === tall - 2)
      return i === gleam ? [255, 253, 244] : tone(iris, i === 2 ? 0 : 0.2, at, 0);
    if (up === 0) return tone(iris, 0.95, at, 0);
    return tone(iris, i === 2 ? 0.05 : up === 1 ? 0.75 : 0.45, at, 0);
  };

  const brow = (at: Dab, away: number): boolean => {
    const i = away - 3;
    const wide = soft ? 5 : 6;
    if (i < 0 || i >= wide) return false;
    const lift = [0, i < 2 ? 0 : 1, i < 3 ? 1 : 0, i > 3 ? 0 : i][face.brows] ?? 0;
    const base = EYES + (face.eyes === 1 ? 6 : 7) + Math.min(1, lift);
    const thick = soft ? 1 : i < wide - 2 ? 2 : 1;
    return at.y >= base && at.y < base + thick;
  };

  return (at) => {
    const from = at.x - WIDE / 2 + 0.5;
    const away = Math.abs(from) - 0.5;
    const side = Math.sign(from);
    const { y } = at;

    if (away < 11) {
      if (brow(at, away)) return tone(locks, soft ? 0.12 : 0.2, at, 0);
      const drawn = eye(at, away, side);
      if (drawn) return drawn;
      const half = [2, 3, 2, 3][face.mouth] ?? 2;
      if (away < half + 1 && y === MOUTH + (away >= half ? ([0, 1, 1, 0][face.mouth] ?? 0) : 0)) {
        return mix(lip, [70, 20, 30], 0.42);
      }
      if (soft && away < half && y === MOUTH - 1) return mix(lip, [255, 210, 200], 0.18);
      if (away < half - 0.5 && y === MOUTH - (soft ? 2 : 1)) return tone(flesh, 0.42, at, 0);
      if (away < 1 && y === MOUTH + 2) return tone(flesh, 0.5, at, 0);
    }

    if (person.beard === 'stubble' || person.beard === 'short' || person.beard === 'full') {
      const amount = beardShade(away, y);
      if (amount > 0 && (person.beard !== 'stubble' || (at.x + y) % 2 === 0 || amount > 0.95)) {
        const base = tone(flesh, 0.5, at, 0);
        return mix(base, locks[2] ?? base, person.beard === 'stubble' ? 0.3 : 0.75);
      }
    }
    if (face.mark === 'freckles' && away > 1 && away < 11 && y > EYES - 5 && y < EYES - 0) {
      if (hash(at.x, y, 5) > 0.8) return tone(flesh, 0.44, at, 0);
    }
    if (face.mark === 'scar' && side > 0) {
      const down = EYES + 9 - y;
      if (down >= 0 && down < 15 && Math.round(away) === 7 + Math.floor(down / 6)) {
        return tone(flesh, down % 3 === 0 ? 0.2 : 0.98, at, 0);
      }
    }
    if (
      face.mark === 'lines' &&
      ((away === 9 && y === EYES + 1) || (away < 5 && y === EYES + 13))
    ) {
      return tone(flesh, 0.38, at, 0);
    }
    if (face.mark === 'paint' && away > 2 && away < 14 && (y === EYES - 3 || y === EYES - 4)) {
      return mix(rgb(person.cloth.main), [20, 20, 40], 0.1);
    }

    // Blush, light on cheekbones and brow, shade under brow and chin and at the sides.
    const blush = Math.max(0, 1 - Math.hypot(away - 8.5, (y - EYES + 4.5) * 1.3) / 5);
    let value = 0.63 + (tilingNoise(at.u * 8, at.v * 6, 8, 3) - 0.5) * 0.06;
    value += near(away, 7, 6) * near(y, EYES - 2, 4) * 0.08;
    value += near(y, EYES + 12, 5) * near(away, 0, 14) * 0.1;
    value -= near(away, 4, 2.5) * near(y, EYES + 5.5, 2) * 0.16;
    value -= Math.max(0, (away - 13) / 34) * 0.3;
    value -= Math.max(0, 1 - y / 5) * 0.42;
    const base = tone(flesh, value, at, 0.3);
    return blush > 0 ? mix(base, [214, 82, 70], blush * (soft ? 0.38 : 0.24)) : base;
  };
}

/** A thin patch that lies on the face, sunk `depth` metres below the skin. */
function facePatch(
  s: Sculpt,
  bone: string,
  box: { readonly from: number; readonly to: number; readonly low: number; readonly high: number },
  depth: number,
  painter: Painter,
): void {
  const angle = (away: number): number => (away / WIDE) * Math.PI * 2;
  const high = (px: number): number => LOW + ((px + 0.0) / TALL) * (HIGH - LOW);
  s.surface(
    4,
    2,
    (u, v) => {
      const point = onHead(
        high(box.low + (box.high - box.low) * v),
        angle(box.from + (box.to - box.from) * u),
        0.0022,
      );
      return [point[0], point[1], point[2] - depth];
    },
    { hang: bone, patch: patch(box.to - box.from, box.high - box.low, painter) },
  );
}

/** How far eyelids and the open mouth are sunk into the head, in metres. */
export const FACE_SUNK = 0.03;

/** How far the tips of the ears stand out from the head, in metres. */
const EAR_REACH: Readonly<Record<Appearance['ears'], number>> = {
  round: 0,
  pointed: 0.06,
  long: 0.13,
};

/** Makes the head and its face. Close caps and hoods leave no room for ears. */
export function head(s: Sculpt, person: Appearance, ears = true): void {
  const { face, form } = person;
  const flesh = skinRamp(person.skin);
  const painter = facePainter(person);
  s.loft(HEAD, {
    around: 24,
    hang: 'head',
    upright: true,
    patch: patch(WIDE, TALL, painter),
  });

  // Closed eyes and an open mouth, waiting inside the head.
  const lash: Rgb = mix(rgb(person.hair.colour), [30, 18, 24], 0.72);
  for (const side of [1, -1]) {
    const box = { from: 2 * side, to: 10 * side, low: EYES - 1, high: EYES + 6 };
    facePatch(s, 'lids', box, FACE_SUNK, (at) => {
      if (at.y === 1 && at.x > 0 && at.x < 7) return lash;
      if (at.y === 0) return tone(flesh, 0.44, at, 0);
      return tone(flesh, 0.52 + at.y * 0.02, at, 0);
    });
  }
  facePatch(s, 'mouth', { from: -3, to: 3, low: MOUTH - 2, high: MOUTH + 2 }, FACE_SUNK, (at) => {
    if ((at.x === 0 || at.x === 5) && (at.y === 0 || at.y === 3)) return tone(flesh, 0.6, at, 0);
    if (at.y === 3) return [120, 44, 44];
    return at.y === 0 ? [190, 92, 84] : [74, 22, 30];
  });

  // The nose: small, but enough to cast a shadow and catch the light.
  const size = [1, 1.25, 1.1, 0.85][face.nose] ?? 1;
  const long = [1, 1.05, 1.35, 0.8][face.nose] ?? 1;
  const slim = form === 'curved' ? 0.82 : 1;
  const nose = patch(5, 7, (at) =>
    tone(
      flesh,
      at.v < 0.2 ? 0.4 : at.u > 0.35 && at.u < 0.65 ? 0.86 : at.v > 0.8 ? 0.62 : 0.6,
      at,
      0,
    ),
  );
  s.surface(
    6,
    4,
    (u, v) => {
      const y = 1.462 + v * 0.062 * long;
      const [half, out] = (
        [
          [0.01, 0.002],
          [0.0185, 0.019],
          [0.0135, 0.0165],
          [0.009, 0.008],
          [0.006, -0.003],
        ] as const
      )[Math.round(v * 4)] ?? [0, 0];
      const angle = (u - 0.5) * Math.PI;
      const surface = onHead(y, 0)[2];
      return [
        Math.sin(angle) * half * size * slim,
        y,
        surface - 0.006 + Math.cos(angle) * (out + 0.004) * size,
      ];
    },
    { hang: 'head', patch: nose },
  );

  if (!ears) return;
  const ear = patch(5, 6, (at) =>
    tone(flesh, Math.hypot(at.u - 0.5, at.v - 0.5) < 0.28 ? 0.34 : 0.6, at, 0),
  );
  const reach = EAR_REACH[person.ears];
  for (const side of [1, -1]) {
    s.ball([side * 0.144, 1.505, -0.012], [0.017, 0.036, 0.025], {
      hang: 'head',
      patch: ear,
      around: 6,
      rows: 4,
    });
    if (reach === 0) continue;
    // A blade from the ear up and back, narrowing to a point.
    s.surface(
      6,
      4,
      (u, v) => {
        const angle = u * Math.PI * 2;
        const slim = 1 - v * 0.94;
        return [
          side * (0.146 + v * reach * 0.62 + Math.cos(angle) * 0.009 * slim),
          1.505 + v * reach * 0.6 + Math.sin(angle) * 0.03 * slim,
          -0.012 - v * reach * 0.55 + Math.cos(angle) * 0.014 * slim,
        ];
      },
      { hang: 'head', patch: ear },
    );
  }
}
