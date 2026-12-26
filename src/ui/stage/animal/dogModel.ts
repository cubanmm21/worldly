/**
 * The look of a dog: its body, head, legs, tail, coat, and collar, sculpted
 * in the same way as people and painted in the same pixels. Dogs whose looks
 * ask for the "fine" sculpt are made in dogFine.ts instead; the plain one is
 * here.
 *
 * Depends on: three.js, core/animals.ts, dogFine.ts, dogRig.ts, figure
 * (paint, sculpt, skeleton), pixels.ts, random.ts, work.ts.
 */
import { Matrix4 } from 'three';
import type { DogLooks } from '../../../core/animals';
import { plain, ramp, speck, tone, type Dab, type Painter, type Ramp } from '../figure/paint';
import { patch, Sculpt, type Hang, type Point, type Ring, type Weights } from '../figure/sculpt';
import type { Rig } from '../figure/skeleton';
import { tilingNoise } from '../pixels';
import { hash } from '../random';
import { finishNow, type Work } from '../work';
import { sculptFine } from './dogFine';
import {
  headAt,
  hindRest,
  LEGS,
  neckRoot,
  TAIL_LINKS,
  tailRoot,
  trunkAt,
  type BeastLooks,
  type DogSize,
} from './dogRig';

/** Pixels per metre on the body and on the head. */
const PIXELS = { body: 150, head: 200 } as const;

/** Turns shapes built upward to point forward: up becomes ahead, and the front the underside. */
const FORWARD = new Matrix4().makeRotationX(Math.PI / 2);

const slide = (from: number, to: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** How high up the side of a body a pixel is: 0 under the belly, 1 along the back. */
const height = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

/** The part of the dog being painted. Heads and bodies run from back (v 0) to front (v 1). */
type Part = 'body' | 'neck' | 'head' | 'jaw' | 'leg' | 'ear' | 'tail';

/** Paints fur, marked the way this dog's coat is. `eye` is how far along the head the eyes are. */
function coat(looks: DogLooks, part: Part, eye = 1): Painter {
  const [main, second, pale] = [ramp(looks.main), ramp(looks.second), ramp(looks.pale)];
  const marks = MARKS[looks.coat];
  return (at) => {
    const high = part === 'leg' ? 0.5 : height(at);
    const fine = part === 'leg' ? 12 : 8;
    const fur =
      (tilingNoise(at.u * fine, at.v * fine, fine, 21) - 0.5) * (part === 'leg' ? 0.12 : 0.18) +
      speck(at, 4) * 0.05;
    // Lit from above, darker beneath.
    const value = 0.5 + fur + (part === 'leg' ? (at.v - 0.5) * 0.16 : (high - 0.5) * 0.24);
    const mark = marks(part, high, at, at.v / eye);
    const shades: Ramp = mark === 'second' ? second : mark === 'pale' ? pale : main;
    return tone(shades, value, at, 0.24);
  };
}

/** Which colour of the coat is where. On the head, `face` is 0 at the nape and 1 at the eyes. */
const MARKS: Readonly<
  Record<
    DogLooks['coat'],
    (part: Part, high: number, at: Dab, face: number) => 'main' | 'second' | 'pale'
  >
> = {
  // Near black, with thin tawny stripes down the sides, and a white patch on the chest.
  brindle: (part, high, at, face) => {
    if (part === 'body' && at.v > 0.88 && high < 0.36) return 'pale';
    if (part === 'neck' && at.v < 0.4 && high < 0.2) return 'pale';
    // The muzzle, feet, and ears stay almost black.
    if (part === 'jaw' || part === 'ear' || (part === 'head' && face > 1.05)) return 'main';
    if (part === 'leg' && at.v < 0.36) return 'main';
    const along = part === 'leg' || part === 'tail' ? at.v * 5 : at.v * 11;
    const wander = tilingNoise(at.u * 5, at.v * 5, 5, 8) * 1.5;
    const stripe = Math.sin((along * 1.4 + wander + high * 0.5) * Math.PI * 2);
    const broken = tilingNoise(at.u * 9, at.v * 9, 9, 3) > 0.4;
    return stripe > 0.5 && broken && high > 0.14 ? 'second' : 'main';
  },
  // White, with dark patches over both eyes and ears, a wide blaze between, and a few specks.
  patched: (part, high, at, face) => {
    if (part === 'ear') return 'second';
    if (part === 'head') {
      const ragged = (tilingNoise(at.u * 8, at.v * 8, 8, 5) - 0.5) * 0.08;
      const inside = high > 0.36 + ragged && high < 0.79 + ragged;
      if (inside && face > 0.2 && face < 1.16 + ragged) return 'second';
      return face > 1.25 && speck(at, 12) > 0.8 ? 'second' : 'main';
    }
    if (part === 'jaw') return speck(at, 12) > 0.8 ? 'second' : 'pale';
    if (part === 'tail') return at.v < 0.3 ? 'second' : 'main';
    if (part === 'body' && at.v < 0.12 && high > 0.7) return 'second';
    return hash(at.x >> 1, at.y >> 1, 9) > 0.988 ? 'second' : 'main';
  },
  // Dark along the back, warm below, with a white chest, white feet, and a greying face.
  saddle: (part, high, at, face) => {
    if (part === 'leg') return at.v < 0.24 ? 'pale' : 'main';
    if (part === 'ear') return at.u > 0.3 && at.u < 0.7 ? 'main' : 'second';
    if (part === 'jaw') return 'pale';
    if (part === 'head') {
      if (face > 1.15) return high < 0.45 || speck(at, 6) > 0.1 ? 'pale' : 'main';
      if (high < 0.3) return 'pale';
      return high > 0.8 && face < 0.95 ? 'second' : 'main';
    }
    if (part === 'tail') return high > 0.45 ? 'second' : 'pale';
    if (high < 0.34 && at.v > (part === 'neck' ? 0 : 0.7)) return 'pale';
    const line = 0.56 + (tilingNoise(at.u * 7, at.v * 7, 7, 2) - 0.5) * 0.2;
    return high > line ? 'second' : 'main';
  },
};

/** Sculpts a whole dog. */
export function sculptDog(rig: Rig, looks: BeastLooks, d: DogSize): Sculpt {
  return finishNow(sculptDogSlowly(rig, looks, d));
}

/**
 * The same as `sculptDog`, but bit by bit, for dogs that appear while someone is playing.
 * A `share` below 1 uses fewer points, for one seen from far away.
 */
export function* sculptDogSlowly(
  rig: Rig,
  looks: BeastLooks,
  d: DogSize,
  share = 1,
): Work<Sculpt> {
  const s = new Sculpt(rig, share);
  if (looks.sculpt === 'fine') {
    yield* sculptFine(s, looks, d);
    return s;
  }
  trunk(s, looks, d);
  for (const leg of LEGS) legs(s, looks, d, leg);
  tail(s, looks, d);
  yield;
  s.within(new Matrix4().makeTranslation(0, ...headAt(d)), () => {
    head(s, looks, d);
  });
  if (looks.collar) collar(s, looks.collar, d);
  return s;
}

function trunk(s: Sculpt, looks: DogLooks, d: DogSize): void {
  const back = -d.half - d.deep * 0.72;
  const front = d.half + d.deep * 0.62;
  const at = (t: number): number => back + (front - back) * t;
  // `cz` moves a ring down: the belly tucks up behind the ribs.
  const rings: Ring[] = [
    { y: at(0), x: 0, z: 0, cz: -d.deep * 0.25 },
    { y: at(0.03), x: d.wide * 0.5, z: d.deep * 0.44, cz: -d.deep * 0.2 },
    { y: at(0.13), x: d.wide * 0.88, z: d.deep * 0.8, cz: -d.deep * 0.08 },
    { y: at(0.26), x: d.wide * 0.94, z: d.deep * 0.84, cz: -d.deep * 0.08 },
    { y: at(0.44), x: d.wide * 0.86, z: d.deep * 0.74, cz: -d.deep * 0.16 },
    { y: at(0.64), x: d.wide, z: d.deep * 0.98, cz: 0 },
    { y: at(0.82), x: d.wide * 1.02, z: d.deep * 1.04, cz: d.deep * 0.04 },
    { y: at(0.94), x: d.wide * 0.78, z: d.deep * 0.82, cz: d.deep * 0.02 },
    { y: at(1), x: d.wide * 0.3, z: d.deep * 0.34, cz: 0 },
    { y: at(1.01), x: 0, z: 0 },
  ];
  const long = (front - back) * PIXELS.body;
  s.within(new Matrix4().makeTranslation(0, d.middle, 0).multiply(FORWARD), () => {
    s.loft(rings, {
      around: 16,
      steps: 2,
      hang: ([, y]) => trunkAt(d, y),
      patch: patch(40, long, coat(looks, 'body')),
    });
  });
  // The neck, thick at the shoulders.
  const [ny, nz] = neckRoot(d);
  const [hy, hz] = headAt(d);
  const lean = Math.atan2(hz - nz, hy - ny);
  const far = Math.hypot(hy - ny, hz - nz);
  s.within(
    new Matrix4()
      .makeTranslation(0, ny, nz)
      .multiply(new Matrix4().makeRotationX(lean))
      .multiply(new Matrix4().makeTranslation(0, 0, 0)),
    () => {
      s.loft(
        [
          { y: -d.deep * 0.72, x: d.wide * 0.72, z: d.deep * 0.72, back: d.deep * 0.5 },
          { y: -d.deep * 0.2, x: d.wide * 0.7, z: d.deep * 0.66, back: d.deep * 0.52 },
          { y: far * 0.45, x: d.skull * 0.72, z: d.skull * 0.78, back: d.skull * 0.7 },
          { y: far * 1.05, x: d.skull * 0.66, z: d.skull * 0.66 },
        ],
        {
          around: 14,
          steps: 2,
          hang: ([, y]) => {
            const t = slide(-d.deep * 0.3, far * 0.4, y);
            const up = slide(far * 0.7, far * 1.1, y);
            return [
              ['chest', 1 - t],
              ['neck', t * (1 - up)],
              ['head', t * up],
            ];
          },
          patch: patch(34, (far + d.deep) * PIXELS.body, coat(looks, 'neck')),
        },
      );
    },
  );
}

function legs(s: Sculpt, looks: DogLooks, d: DogSize, leg: (typeof LEGS)[number]): void {
  const x = leg.endsWith('L') ? d.apart : -d.apart;
  const thick = d.wide * 0.36 + 0.006;
  const fur = patch(30, d.shoulder * PIXELS.body, coat(looks, 'leg'));
  const front = leg.startsWith('F');
  const z = front ? d.half : -d.half;
  // Joints as [height, forward]. The top runs up inside the body, so no seam shows.
  const inside = d.middle + d.deep * 0.5;
  const joints: readonly (readonly [number, number])[] = front
    ? [
        [inside, -d.deep * 0.12],
        [d.shoulder, 0],
        [d.shoulder - d.front[0], 0],
        [d.shoulder * 0.12, 0],
        [0.012, 0.004],
      ]
    : [[inside, d.deep * 0.1], ...hindRest(d)];
  const path = joints
    .map(([y, forward], i): Point => [i === 0 ? x * 0.45 : x, y, z + forward])
    .reverse();
  const elbow = front ? d.shoulder - d.front[0] : (joints[2]?.[0] ?? 0);
  const wrist = front ? d.shoulder * 0.08 : d.hind[2];
  const hang: Hang = ([, y]): Weights => {
    const soft = d.shoulder * 0.07;
    const top = slide(d.shoulder * 0.98, d.shoulder * 1.2, y);
    const upper = slide(elbow - soft, elbow + soft, y);
    const paw = 1 - slide(wrist - soft * 0.6, wrist + soft * 0.6, y);
    return [
      [front ? 'chest' : 'rump', top],
      [`upper${leg}`, upper * (1 - top)],
      [`lower${leg}`, (1 - upper) * (1 - paw)],
      [`paw${leg}`, (1 - upper) * paw],
    ];
  };
  const sizes = front ? [0.72, 0.68, 0.76, 1.15, 0.7] : [0.66, 0.62, 0.9, 1.45, 0.8];
  s.tube(
    path,
    (v) => {
      const place = v * (sizes.length - 1);
      const i = Math.min(sizes.length - 2, Math.floor(place));
      const size = (sizes[i] ?? 1) + ((sizes[i + 1] ?? 1) - (sizes[i] ?? 1)) * (place - i);
      return [thick * size, thick * size * (front ? 1 : 1 + 0.3 * slide(0.5, 0.9, v))];
    },
    { hang, patch: fur, around: 10, rows: 14 },
  );
  // The paw, with dark lines between the toes.
  const ground = front ? 0 : (hindRest(d)[3]?.[1] ?? 0);
  const paint = coat(looks, 'leg');
  const dark = ramp('#2a2020');
  s.ball([x, thick * 0.62, z + ground + thick * 0.45], [thick * 0.98, thick * 0.66, thick * 1.3], {
    hang: `paw${leg}`,
    around: 10,
    rows: 6,
    patch: patch(16, 7, (at) => {
      const toe = at.v < 0.6 && Math.abs(at.u - 0.5) < 0.2 && at.x % 3 === 1;
      return toe ? tone(dark, 0.4, at, 0) : paint({ ...at, v: 0.05 });
    }),
  });
}

function tail(s: Sculpt, looks: DogLooks, d: DogSize): void {
  const [y, z] = tailRoot(d);
  const thick = d.skull * (looks.coat === 'saddle' ? 0.34 : 0.2);
  const link = d.tail / TAIL_LINKS;
  const path = Array.from({ length: TAIL_LINKS + 2 }, (_, i): Point => [0, y, z + link * (1 - i)]);
  s.tube(
    path,
    (v) => {
      // Bushy in the middle for long fur, tapering for short.
      const size = looks.coat === 'saddle' ? 0.55 + Math.sin(v * Math.PI) * 0.65 : 1.15 - v * 0.75;
      return [thick * size, thick * size];
    },
    {
      hang: ([, , pz]) => {
        const place = (z - pz) / link;
        if (place < 0) return [['rump', 1]];
        const i = Math.min(TAIL_LINKS - 1, Math.floor(place));
        const t = slide(0.6, 1.2, place - i);
        const next = Math.min(TAIL_LINKS - 1, i + 1);
        return [
          [`tail${i}`, 1 - t],
          [`tail${next}`, t],
        ];
      },
      patch: patch(14, d.tail * PIXELS.body * 1.2, coat(looks, 'tail')),
      around: 8,
      rows: 12,
    },
  );
}

/** How far along the head the eyes are, from 0 at the nape to 1 at the nose. */
const eyeAt = (d: DogSize): number => (d.skull * 1.76) / (d.skull * 1.8 + d.muzzle);

/** The head, sculpted around the middle of the skull and facing +Z. */
function head(s: Sculpt, looks: DogLooks, d: DogSize): void {
  const k = d.skull;
  const tip = k * 0.78 + d.muzzle;
  const j = d.jaws;
  const long = tip + k * 1.02;
  const fur = coat(looks, 'head', eyeAt(d));
  const mouth = ramp('#33222a');
  // One shape from the back of the skull to the tip of the nose; `cz` lowers it.
  const rings: Ring[] = [
    { y: -k * 1.02, x: 0, z: 0 },
    { y: -k * 0.92, x: k * 0.5, z: k * 0.48 },
    { y: -k * 0.5, x: k * 0.92, z: k * 0.84, back: k * 0.86 },
    { y: k * 0.05, x: k * 1.02, z: k * 0.86, back: k * 0.96 },
    { y: k * 0.5, x: k * 0.88, z: k * 0.76, back: k * 0.76 },
    { y: k * 0.82, x: j * 1.16, z: j * 0.84, back: j * 0.9, cz: k * 0.2 },
    { y: k * 0.82 + d.muzzle * 0.4, x: j * 1.04, z: j * 0.66, back: j * 0.72, cz: k * 0.26 },
    { y: tip - j * 0.35, x: j * 0.96, z: j * 0.62, back: j * 0.62, cz: k * 0.26, square: 2.4 },
    { y: tip, x: j * 0.6, z: j * 0.4, back: j * 0.4, cz: k * 0.24 },
    { y: tip + 0.002, x: 0, z: 0, cz: k * 0.24 },
  ];
  s.within(FORWARD, () => {
    s.loft(rings, {
      around: 18,
      steps: 2,
      upright: true,
      hang: 'head',
      patch: patch(k * 5.4 * PIXELS.head, long * PIXELS.head, (at) => {
        const under = height(at) < 0.2 && at.v > 0.56;
        return under ? tone(mouth, 0.3, at, 0) : fur(at);
      }),
    });
  });
  // The nose.
  s.ball([0, -k * 0.24 + j * 0.3, tip - 0.002], [j * 0.46, j * 0.34, j * 0.3], {
    hang: 'head',
    around: 8,
    rows: 5,
    patch: patch(9, 6, (at) => tone(ramp('#2a2426'), at.v > 0.72 ? 0.85 : 0.3, at, 0), {
      metal: 0.5,
    }),
  });
  jaw(s, looks, d, tip);
  for (const side of [1, -1] as const) {
    eye(s, looks, d, side);
    ear(s, looks, d, side);
  }
}

function jaw(s: Sculpt, looks: DogLooks, d: DogSize, tip: number): void {
  const [k, j] = [d.skull, d.jaws];
  // An undershot jaw reaches past the nose, and its small teeth stand over the lip.
  const reach = looks.underbite ? tip + j * 0.2 : tip - j * 0.25;
  const drop = -k * 0.26 - j * 0.52;
  s.within(new Matrix4().makeTranslation(0, drop, 0).multiply(FORWARD), () => {
    s.loft(
      [
        { y: k * 0.3, x: 0, z: 0 },
        { y: k * 0.36, x: j * 0.96, z: j * 0.42, back: j * 0.3 },
        { y: (k * 0.4 + reach) / 2, x: j * 0.9, z: j * 0.4, back: j * 0.24 },
        { y: reach - j * 0.3, x: j * 0.8, z: j * 0.36, back: j * 0.24 },
        { y: reach, x: j * 0.4, z: j * 0.18, back: j * 0.16 },
        { y: reach + 0.001, x: 0, z: 0 },
      ],
      { around: 12, steps: 2, hang: 'jaw', patch: patch(18, 14, coat(looks, 'jaw')) },
    );
  });
  const tongue = plain('#c8606a', 0.6);
  s.ball([0, drop + j * 0.2, reach - j * 0.75], [j * 0.52, j * 0.1, j * 0.9], {
    hang: 'jaw',
    around: 8,
    rows: 4,
    patch: patch(6, 6, tongue),
  });
  if (!looks.underbite) return;
  const ivory = plain('#f4ecd8', 0.72);
  for (let i = 0; i < 6; i++) {
    const across = (i - 2.5) / 2.5;
    // The outer two are the longest.
    const tall = Math.abs(across) > 0.9 ? 0.17 : 0.11;
    const z = reach - j * 0.08 - across * across * j * 0.3;
    s.block([across * j * 0.56, drop + j * (0.2 + tall), z], [j * 0.07, j * tall, j * 0.05], {
      hang: 'jaw',
      patch: patch(2, 3, ivory),
    });
  }
}

function eye(s: Sculpt, looks: DogLooks, d: DogSize, side: 1 | -1): void {
  const k = d.skull;
  const name = side > 0 ? 'left' : 'right';
  const [x, y, z] = [side * k * 0.5, k * 0.2, k * 0.74];
  const r = k * 0.23;
  if (looks.closedEye === name) {
    // A lid drawn shut long ago: a dark curve, a little sunken.
    s.tube(
      [
        [x - r * 1.15, y + r * 0.05, z - (side > 0 ? 0 : r * 0.7)],
        [x, y - r * 0.42, z + r * 0.35],
        [x + r * 1.15, y + r * 0.05, z - (side > 0 ? r * 0.7 : 0)],
      ],
      () => [r * 0.2, r * 0.16],
      { hang: 'head', patch: patch(3, 6, plain('#2a1c18', 0.3)), rows: 6, around: 5 },
    );
    return;
  }
  const iris = ramp(looks.eyes);
  const white = ramp('#e9ddd0');
  const dark = ramp('#171012');
  const [w, h] = [34, 26];
  // Turned outward a little, as dogs' eyes are.
  const socket = new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new Matrix4().makeRotationY(side * 0.42));
  s.within(socket, () => {
    const fur = coat(looks, 'head', eyeAt(d));
    /** The coat as it is around the eye. */
    const around = (at: Dab): ReturnType<Painter> =>
      fur({ ...at, u: 0.5 + side * 0.31, v: eyeAt(d) });
    s.ball([0, 0, -r * 0.14], [r, r, r * 0.8], {
      hang: 'head',
      around: 14,
      rows: 10,
      patch: patch(
        w,
        h,
        (at) => {
          // Pixels from the middle of the iris, which sits a little toward the nose.
          const across = (at.u - 0.5) * w + side * 0.6;
          const up = (at.v - 0.5) * h - 0.3;
          const far = Math.hypot(across, up);
          const glint = Math.hypot(across + 1.9, up - 2.3);
          if (glint < 1.35) return [255, 252, 244];
          if (Math.hypot(across - 2, up + 2.2) < 0.75) return tone(iris, 1, at, 0);
          if (far < 2.5) return tone(dark, 0.05, at, 0);
          if (far < 5.6) {
            // Lit from above through the eye: the iris glows at the bottom, with fine rays.
            const rays = Math.sin(Math.atan2(up, across) * 11) * 0.07;
            return tone(iris, 0.52 - up * 0.075 + rays, at, 0.2);
          }
          if (far < 6.5) return tone(iris, 0.08, at, 0);
          // Only slivers of white show, in the corners.
          if (Math.abs(up) < 2.6 && Math.abs(across) < 8.2) return tone(white, 0.5, at, 0);
          return Math.abs(across) > 9 ? around(at) : tone(dark, 0.12, at, 0);
        },
        { metal: 0.55 },
      ),
    });
    // Lids of fur over and under it, with a dark rim, so that it sits in the face.
    const lid = (at: Dab): ReturnType<Painter> =>
      at.u > 0.36 && at.u < 0.6 ? tone(dark, 0.3, at, 0) : around(at);
    for (const over of [1, -1] as const) {
      const lift = over > 0 ? 0.62 : -0.74;
      s.tube(
        [
          [-r * 1.12, -r * 0.06, r * 0.1],
          [-r * 0.6, r * lift * 0.86, r * 0.56],
          [0, r * lift, r * 0.66],
          [r * 0.6, r * lift * 0.86, r * 0.56],
          [r * 1.12, -r * 0.06, r * 0.1],
        ],
        (v) => {
          const full = 0.4 + Math.sin(v * Math.PI) * 0.6;
          return [r * 0.3 * full, r * 0.24 * full];
        },
        { hang: 'head', patch: patch(10, 14, lid), rows: 10, around: 7 },
      );
    }
  });
}

function ear(s: Sculpt, looks: DogLooks, d: DogSize, side: 1 | -1): void {
  const k = d.skull;
  const hang = side > 0 ? 'earL' : 'earR';
  const [x, y, z] = [side * k * 0.6, k * 0.62, -k * 0.1];
  const fur = coat(looks, 'ear');
  const inner = ramp('#c08a80');
  if (looks.ears === 'upright') {
    // A tall cup, open to the front.
    s.within(
      new Matrix4()
        .makeTranslation(x, y, z)
        .multiply(new Matrix4().makeRotationZ(-side * 0.26))
        .multiply(new Matrix4().makeRotationX(0.08)),
      () => {
        s.loft(
          [
            { y: -k * 0.2, x: k * 0.4, z: k * 0.12, back: k * 0.26 },
            { y: k * 0.25, x: k * 0.43, z: k * 0.02, back: k * 0.24 },
            { y: k * 0.75, x: k * 0.28, z: k * 0.0, back: k * 0.15 },
            { y: k * 1.24, x: 0.001, z: 0.001 },
          ],
          {
            around: 12,
            steps: 3,
            hang,
            patch: patch(18, 20, (at) => {
              const front = Math.abs(at.u - 0.5) < 0.19 && at.v < 0.8 && at.v > 0.06;
              return front ? tone(inner, 0.46 - at.v * 0.12, at) : fur({ ...at, u: 0.1 });
            }),
          },
        );
      },
    );
    return;
  }
  // Ears that fold over: up from the skull, then out and down.
  const out = looks.ears === 'sideways' ? 1 : 0.55;
  s.tube(
    [
      [x - side * k * 0.12, y - k * 0.02, z],
      [x + side * k * 0.26 * out, y + k * (looks.ears === 'sideways' ? 0.24 : 0.32), z + k * 0.04],
      [x + side * k * 0.78 * out, y + k * 0.12, z + k * 0.16],
      [x + side * k * 0.98 * out, y - k * 0.42, z + k * 0.3],
    ],
    (v) => [k * (0.4 - v * v * 0.27), k * (0.1 - v * 0.05)],
    {
      hang,
      patch: patch(12, 16, fur),
      around: 8,
      rows: 10,
      side: looks.ears === 'sideways' ? [0, 0.6, 0.8] : [0.5 * side, 0, 0.85],
    },
  );
}

function collar(s: Sculpt, worn: NonNullable<DogLooks['collar']>, d: DogSize): void {
  const [ny, nz] = neckRoot(d);
  const [hy, hz] = headAt(d);
  const lean = Math.atan2(hz - nz, hy - ny);
  const far = Math.hypot(hy - ny, hz - nz);
  const r = d.skull * 0.82;
  const high = d.skull * 0.15;
  const band = ramp(worn.colour);
  const brass = ramp('#d0a044');
  s.within(
    new Matrix4().makeTranslation(0, ny, nz).multiply(new Matrix4().makeRotationX(lean)),
    () => {
      const y = far * 0.4;
      s.loft(
        [
          { y: y - high, x: r * 0.9, z: r * 0.96, back: r * 0.86 },
          { y: y - high, x: r * 1.02, z: r * 1.08, back: r * 0.98 },
          { y: y + high, x: r, z: r * 1.05, back: r * 0.95 },
          { y: y + high, x: r * 0.86, z: r * 0.9, back: r * 0.82 },
        ],
        {
          around: 16,
          hang: 'neck',
          patch: patch(36, 5, (at) =>
            at.x % 6 === 0 && at.y === 2
              ? tone(brass, 0.8, at, 0)
              : tone(band, 0.4 + at.v * 0.3, at),
          ),
        },
      );
      if (worn.bow) {
        // Tied at the side, where it can be seen from above and in front.
        const silk = ramp(worn.bow);
        const paint: Painter = (at) =>
          tone(silk, 0.42 + at.v * 0.4 - (at.x % 4 === 0 ? 0.2 : 0), at);
        const [bx, bz] = [r * 0.86, r * 0.62];
        for (const [dx, dy, dz] of [
          [-0.34, 0.3, 0.42],
          [0.34, 0.3, -0.42],
        ] as const) {
          s.ball(
            [bx + dx * r * 0.7, y + dy * r * 0.3, bz + dz * r * 0.9],
            [r * 0.3, r * 0.3, r * 0.36],
            {
              hang: 'neck',
              around: 7,
              rows: 5,
              patch: patch(8, 6, paint),
            },
          );
        }
        s.ball([bx + r * 0.06, y, bz + r * 0.05], [r * 0.15, r * 0.17, r * 0.15], {
          hang: 'neck',
          around: 6,
          rows: 4,
          patch: patch(4, 4, (at) => tone(silk, 0.36 + at.v * 0.3, at)),
        });
      }
      if (worn.tag) {
        const enamel = ramp(worn.tag);
        s.ball([0, y - high - r * 0.14, r * 1.1], [r * 0.17, r * 0.19, r * 0.05], {
          hang: 'neck',
          around: 8,
          rows: 5,
          patch: patch(6, 6, (at) => tone(enamel, 0.4 + at.v * 0.45, at, 0), { metal: 0.6 }),
        });
      }
    },
  );
}
