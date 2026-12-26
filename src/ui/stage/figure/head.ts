/**
 * The head: one mesh for skull, face, and nose, with more points where the
 * face needs them, and two ears. Shut eyelids and two open mouths, a little and
 * wide, are thin patches kept just inside the skin; their bones push them out to blink and
 * talk.
 *
 * Depends on: core/appearance.ts, sculpt.ts, skull.ts, facePaint.ts, paint.ts.
 */
import type { Appearance } from '../../../core/appearance';
import { mix } from '../pixels';
import { acrossOf, facePainter, HEAD_PICTURE, riseOf } from './facePaint';
import { bloodOf, fleshTone, skinRamp, type Painter } from './paint';
import { patch, type Point, type Sculpt } from './sculpt';
import { faceOf, type FacePoint } from './skull';

/** Angles of the columns of points on one side of the face, from its middle to the cheek. */
const FACE_HALF = [0, 0.05, 0.105, 0.165, 0.235, 0.31, 0.39, 0.47, 0.56, 0.67, 0.8] as const;
/** The rest of the way to the back, for heads that show it, and for those under hair or a hood. */
const BACK_SEEN = [1, 1.28, 1.66, 2.12, 2.62, Math.PI] as const;
const BACK_COVERED = [1.15, 1.65, 2.35, Math.PI] as const;
/** Heights of the rows of points. */
const ROWS: readonly number[] = [
  1.362, 1.388, 1.404, 1.4185, 1.428, 1.4355, 1.4435, 1.453, 1.4625, 1.4735, 1.486, 1.5, 1.514,
  1.528, 1.543, 1.56, 1.612, 1.655, 1.7, 1.732, 1.747,
];
/** Where the skull ends under hair, a hood, or a hat: one row there replaces the three above the brow. */
const COVER_LINE = 1.682;
const ROWS_COVERED = [...ROWS.filter((y) => y < 1.65), COVER_LINE, 1.747];
// Figures far away use every second column and row, so there must be an even number of steps in
// both, and an even number of columns on each side of the middle.

/** Hair that hangs over the back of the head. */
const COVERS: readonly Appearance['hair']['style'][] = ['short', 'shaggy', 'bob', 'long'];

/** The columns around a whole head, from the back over the right side and the front. */
function columnsOf(covered: boolean): readonly number[] {
  const half = [...FACE_HALF, ...(covered ? BACK_COVERED : BACK_SEEN)];
  return [
    ...half
      .slice(1)
      .map((a) => -a)
      .reverse(),
    ...half,
  ];
}

/** The value at a place in a list, blending between two. */
function between(list: readonly number[], place: number): number {
  const i = Math.max(0, Math.min(list.length - 2, Math.floor(place + 1e-6)));
  const [a, b] = [list[i] as number, list[i + 1] as number];
  return a + (b - a) * (place - i);
}

/** Part of the head: its columns of points, and the first and last row. */
interface Part {
  readonly columns: readonly number[];
  readonly rows: readonly number[];
}

/**
 * Makes part of the head's surface, `out` metres off the skin and moved by
 * `depth`. Parts use the very points of the head itself, so they lie evenly
 * on it and never cut through.
 */
function surfaceOf(
  s: Sculpt,
  face: FacePoint,
  part: Part,
  options: {
    readonly hang: string;
    readonly painter: Painter;
    readonly closed?: boolean;
    readonly out?: number;
    readonly depth?: number;
    readonly hidden?: (point: Point) => boolean;
  },
): void {
  const { hang, painter, closed = false, out = 0, depth = 0, hidden } = options;
  const { columns, rows } = part;
  const angle = (u: number): number => between(columns, (columns.length - 1) * u);
  const height = (v: number): number => between(rows, (rows.length - 1) * v);
  const { wide, tall } = HEAD_PICTURE;
  // The pixels of the head's picture that this part covers.
  const left = Math.floor(acrossOf(angle(0)) * wide);
  const right = Math.ceil(acrossOf(angle(1)) * wide);
  const low = Math.floor(riseOf(height(0)) * tall);
  const top = Math.ceil(riseOf(height(1)) * tall);
  s.surface(
    columns.length - 1,
    rows.length - 1,
    (u, v) => {
      // Patches dip under the skin at their edges, so that no edge shows.
      const inside = closed || Math.min(u, 1 - u, v, 1 - v) > 0.01;
      const [x, y, z] = face(height(v), angle(u), inside ? out : -out / 3);
      return [x, y, z - depth];
    },
    {
      hang,
      closed,
      ...(hidden ? { hidden } : {}),
      across: (u) => (acrossOf(angle(u)) * wide - left) / (right - left),
      rise: (v) => (riseOf(height(v)) * tall - low) / (top - low),
      patch: patch(right - left, top - low, (at) => {
        const [x, y] = [at.x + left, at.y + low];
        return painter({ x, y, w: wide, h: tall, u: (x + 0.5) / wide, v: (y + 0.5) / tall });
      }),
    },
  );
}

/** How far eyelids and the open mouth are sunk into the head, in metres. */
export const FACE_SUNK = 0.03;
/** How far they lie off the skin when they are out, in metres. */
const FACE_LIFT = 0.0009;

/** Where an ear joins the head. */
const EAR_AT = { x: 0.139, y: 1.507, z: -0.012 } as const;
/** Half its height and depth, how far its rim stands out, and how far the rim turns forward, in metres. */
const EAR = { high: 0.036, deep: 0.021, out: 0.021, lean: 0.011 } as const;
/** How far the tips of the ears stand out from the head, in metres. */
const EAR_REACH: Readonly<Record<Appearance['ears'], number>> = {
  round: 0,
  pointed: 0.06,
  long: 0.13,
};
/** From the head to the rim and back into the hollow: size, how far out, and how much of the tip it follows. */
const EAR_ROWS: readonly (readonly [number, number, number])[] = [
  [0.72, -0.35, 0],
  [1, 0.72, 0.92],
  [0.98, 1, 1],
  [0.74, 0.86, 0.72],
  [0.4, 0.22, 0.12],
  [0, 0.12, 0],
];

/** Makes both ears: a rim around a hollow, drawn out to a point for some peoples. */
function ears(s: Sculpt, person: Appearance): void {
  const flesh = skinRamp(person.skin);
  const blood = bloodOf(person.skin);
  const reach = EAR_REACH[person.ears];
  const worn = patch(12, 10, (at) => {
    // Up the picture: behind the ear, its rim, and the hollow inside.
    const value = at.v < 0.35 ? 0.54 : at.v < 0.55 ? 0.74 : at.v < 0.72 ? 0.46 : 0.26;
    return mix(fleshTone(flesh, value), blood, 0.16);
  });
  for (const side of [1, -1]) {
    s.surface(
      10,
      EAR_ROWS.length - 1,
      (u, v) => {
        const place = v * (EAR_ROWS.length - 1);
        const read = (k: 0 | 1 | 2): number =>
          between(
            EAR_ROWS.map((r) => r[k]),
            place,
          );
        const [size, out, follow] = [read(0), read(1), read(2)];
        const angle = u * Math.PI * 2;
        const [back, up] = [Math.sin(angle), Math.cos(angle)];
        // Narrower at the lobe; the tip grows from the top and leans back.
        const slim = up < 0 ? 1 + up * 0.32 : 1;
        const tip = reach * follow * Math.pow(Math.max(0, up), 3.2);
        const point: Point = [
          side * (EAR_AT.x + EAR.out * out * (1 + back * 0.35) + tip * 0.62),
          EAR_AT.y + EAR.high * size * up + tip * 0.6,
          EAR_AT.z - EAR.deep * size * slim * back + EAR.lean * out * 0.4 - tip * 0.55,
        ];
        return point;
      },
      { hang: 'head', patch: worn, closed: true },
    );
  }
}

/** What lies over the skull: nothing, a hat on the crown, or hair or a hood down to the nape. */
export type HeadCover = 'none' | 'hat' | 'hair';

/** Whether a point of the skull is always out of sight under each of them. */
const UNDER: Readonly<Record<HeadCover, (point: Point) => boolean>> = {
  none: () => false,
  hat: ([, y]) => y >= COVER_LINE - 1e-6,
  hair: ([, y, z]) => y >= COVER_LINE - 1e-6 || (z < -0.045 && y > 1.485),
};

/**
 * Makes the head and its face. Close caps and hoods leave no room for ears.
 * Skull that is always out of sight under `cover` is left out.
 */
export function head(s: Sculpt, person: Appearance, withEars: boolean, cover: HeadCover): void {
  const face = faceOf(person);
  const columns = columnsOf(cover === 'hair' && (!withEars || COVERS.includes(person.hair.style)));
  const whole: Part = { columns, rows: cover === 'none' ? ROWS : ROWS_COVERED };
  surfaceOf(s, face, whole, {
    hang: 'head',
    painter: facePainter(person),
    closed: true,
    hidden: UNDER[cover],
  });

  // Shut eyes and two open mouths, waiting inside the head.
  const inside = { out: FACE_LIFT, depth: FACE_SUNK };
  const shut = facePainter(person, { shut: true });
  const front = (columns.length - 1) / 2;
  const some = (from: number, to: number): readonly number[] =>
    columns.slice(front + from, front + to + 1);
  for (const eye of [some(2, 8), some(-8, -2)]) {
    surfaceOf(
      s,
      face,
      { columns: eye, rows: ROWS.slice(10, 16) },
      { hang: 'lids', painter: shut, ...inside },
    );
  }
  // As few points as the change needs: everyone carries them, and most are never near enough to see.
  for (const [hang, open, reach, rows] of [
    ['mouth', 'little', 3, ROWS.slice(3, 7)],
    ['mouthWide', 'wide', 4, ROWS.slice(2, 7)],
  ] as const) {
    const painter = facePainter(person, { open });
    surfaceOf(s, face, { columns: some(-reach, reach), rows }, { hang, painter, ...inside });
  }

  if (withEars) ears(s, person);
}
