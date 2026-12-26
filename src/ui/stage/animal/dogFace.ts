/**
 * The head of a finely sculpted dog: a domed skull with brows and cheeks
 * running into the muzzle, a soft nose with nostrils, a lower jaw with a row
 * of small teeth when it is undershot, round wet eyes set in sockets with a
 * lid that blinks, and ears with thickness, a curl, and a bare inside.
 *
 * It is its own file because the face is where a dog is looked at closest,
 * and is as long again as the body (dogFine.ts).
 *
 * Depends on: three.js, core/animals.ts, dogCoat.ts, dogForm.ts, dogRig.ts,
 * wolfFace.ts, figure (fur, paint, sculpt), work.ts.
 */
import { Matrix4 } from 'three';
import type { DogLooks } from '../../../core/animals';
import { clumped, fringe, toward } from '../figure/fur';
import { plain, ramp, speck, tone, type Painter } from '../figure/paint';
import { patch, type Patch, type Point, type Sculpt } from '../figure/sculpt';
import type { Rgb } from '../pixels';
import type { Work } from '../work';
import type { Coat } from './dogCoat';
import {
  chain,
  fineness,
  hill,
  hull,
  leaf,
  painted,
  slide,
  type Form,
  type LeafShape,
  type Station,
} from './dogForm';
import { eyeOf, headAt, type BeastLooks, type DogSize } from './dogRig';
import {
  tornAway,
  WOLF_EARS,
  WOLF_EYE,
  WOLF_OPEN,
  wolfSkull,
  wolfTeeth,
} from './wolfFace';

/** Pixels per metre on the head of a small dog (see `fineness`), and how many across an eye. */
const PIXELS = 380;
const EYE_PIXELS = 28;
/** How far an eye looks outward and upward, in radians. */
const EYE_AIM = { out: 0.3, up: 0.1 } as const;
/** How much of the eyeball is made, as an angle from the way it looks. */
const EYE_CAP = 1.1;
/**
 * How far the lids stand open, as angles from the way the eye looks: to each
 * corner, up, and down. A round opening looks gentle; a low upper lid would scowl.
 */
const OPEN = { side: 0.8, top: 0.6, bottom: 0.64, tilt: -0.12 } as const;
/** The four rings of a socket, from the rim on the eyeball outward: how far beyond the opening, and how far from the middle of the eye. */
const SOCKET = { angle: [0, 0.07, 0.26, 0.6], reach: [1.02, 1.035, 1, 0.86] } as const;
/** How far ahead of the middle of an eye the face lies around it, in eye radii. */
const SOCKET_DEEP = 0.8;
/** The iris and the pupil, as shares of the half of the eyeball that is made. */
const IRIS = 0.68;
const PUPIL = 0.42;
/** How far the lids of an animal stand open. */
const openOf = (looks: BeastLooks): { side: number; top: number; bottom: number; tilt: number } =>
  looks.wild ? WOLF_OPEN : OPEN;
/** How far the upper lid turns to shut the eye, in radians. */
export const lidSweep = (looks: BeastLooks): number => {
  const { top, bottom } = openOf(looks);
  return top + bottom + 0.07;
};
/**
 * How far outward the axis a lid turns about is swung, in radians: a little
 * more than the eye itself, so that a half-shut lid is level or droops at its
 * outer end, which is sleepy, and never at its inner end, which is a scowl.
 */
export const LID_SWING = EYE_AIM.out + 0.3;
/** How many lower teeth an undershot jaw shows, and how tall each is, from one side to the other. */
const TEETH = [0.78, 1, 0.92, 1.06, 0.94, 1.02, 0.8] as const;
/** The row of teeth: the gap from one tooth to the next, and how far the row sits to one side, in skull radii. */
const TOOTH = { gap: 0.066, aside: -0.05 } as const;
/** How wide and deep a lower jaw is when it shuts under the muzzle, against one that is undershot. */
const SLIM_JAW = { wide: 0.8, deep: 0.5 } as const;
/** How wide a finely sculpted muzzle is, for its jaws: a rounded block with cheek to each side, about half as wide as the head. */
const MUZZLE_WIDE = 0.78;
/** How much lower the tip of the right ear hangs than the left: no dog's ears quite match. */
const EAR_UNEVEN = 0.1;

/** How much finer and shorter the flecks of the coat are on the head than the streaks on the body. */
const FLECK = { fine: 1.5, short: 4 } as const;

/**
 * An eye closed for good: how much flatter the lids and the socket lie than
 * over an open eye, and, on the half of the eyeball that is made, the line
 * where the lids meet: its height, how far it sags in the middle, half its
 * width, and half its thickness.
 */
const SHUT = { flat: 0.86, at: -0.04, sag: 0.13, wide: 0.7, thick: 0.045 } as const;

const BLACK: Rgb = [10, 7, 9];

/** What the parts of a head share: its sizes, and where things are on it. */
interface Head {
  readonly k: number;
  /** Half the width of the muzzle. */
  readonly jaw: number;
  /** How far ahead the muzzle begins and ends. */
  readonly root: number;
  readonly tip: number;
  /** The height of the line where the lips meet. */
  readonly lip: number;
  /** Pixels per metre in its pictures. */
  readonly pixels: number;
  /** Whether the lower jaw stands ahead of the upper, so that the mouth shows. */
  readonly under: boolean;
  /** Whether it is the head of a wolf (wolfFace.ts). */
  readonly wolf: boolean;
}

/** Sculpts the head, in steps. */
export function* sculptFace(s: Sculpt, looks: BeastLooks, coat: Coat, d: DogSize): Work {
  const k = d.skull;
  const head: Head = {
    k,
    jaw: d.jaws * MUZZLE_WIDE,
    root: k * 0.92,
    tip: k * 0.78 + d.muzzle,
    lip: -k * 0.26 - d.jaws * 0.52,
    pixels: PIXELS * fineness(d.shoulder),
    under: looks.underbite,
    wolf: looks.wild !== undefined,
  };
  const space = new Matrix4().makeTranslation(0, ...headAt(d));
  // The two large pictures are painted first, in steps; then the shapes are made in place.
  const long = looks.fur === 'long';
  const skin = yield* painted(skullSkin(coat, head, d, long), s.far);
  s.within(space, () => {
    skull(s, skin, head, d);
    if (long) cheeks(s, coat, head, looks.wild?.shaggy);
  });
  yield;
  const chin = yield* painted(jawSkin(looks, coat, head), s.far);
  s.within(space, () => {
    nose(s, head);
    jaw(s, looks, chin, head);
    if (looks.wild) wolfTeeth(s, head, jawReach(looks, head)[0], looks.wild.scarred);
  });
  yield;
  for (const side of [1, -1] as const) {
    s.within(space, () => {
      eye(s, looks, coat, d, side);
      ear(s, looks, coat, head, side);
    });
    yield;
  }
}

/** A cross-section from how far along it is, half its width, and its top and bottom. */
const ring = (at: number, wide: number, top: number, bottom: number, square = 2): Station => ({
  at,
  wide,
  lift: (top + bottom) / 2,
  up: (top - bottom) / 2,
  down: (top - bottom) / 2,
  square,
});

/** How far a point is from a place on the left of the head, or from its mirror image on the right. */
const far = (p: Point, to: Point): number =>
  Math.hypot(Math.abs(p[0]) - to[0], p[1] - to[1], p[2] - to[2]);

/** Where the brows are, on the left, for a skull of radius `k`. */
const browOf = (k: number): Point => [k * 0.5, k * 0.54, k * 0.82];

/** The skull and the upper jaw, as one shape from the nape to the nose. */
function skullForm(head: Head): Form {
  if (head.wolf) return hull(wolfSkull(head), 2);
  const { k, jaw, root, tip, lip } = head;
  const muzzle = (t: number): number => root + (tip - root) * t;
  return hull(
    [
      ring(-k * 1.02, 0, k * 0.06, k * 0.06),
      ring(-k * 0.97, k * 0.4, k * 0.42, -k * 0.34),
      ring(-k * 0.74, k * 0.8, k * 0.82, -k * 0.62),
      ring(-k * 0.32, k * 1.02, k, -k * 0.78),
      ring(k * 0.1, k * 1.07, k * 1.02, -k * 0.84),
      ring(k * 0.46, k * 1.03, k * 0.97, -k * 0.82),
      ring(k * 0.72, k * 0.93, k * 0.8, -k * 0.78),
      // The face: the forehead drops in a soft stop, and the cheeks close in
      // quickly, so that the muzzle stands on it as a block of its own.
      ring(k * 0.85, k * 0.8, k * 0.5, -k * 0.72),
      ring(root, jaw * 1.22, k * 0.2, lip - k * 0.08, 2.3),
      ring(root + k * 0.07, jaw * 1.03, k * 0.08, lip, 2.6),
      ring(muzzle(0.45), jaw, k * 0.02, lip, 2.7),
      ring(muzzle(0.78), jaw * 0.96, -k * 0.04, lip, 2.7),
      ring(tip - k * 0.07, jaw * 0.8, -k * 0.12, lip + k * 0.03, 2.4),
      ring(tip, 0, lip * 0.56, lip * 0.56),
    ],
    2,
  );
}

/** The picture of the skull: the coat, with what a face has painted in. */
function skullSkin(coat: Coat, head: Head, d: DogSize, long: boolean): Patch {
  const { k, root, tip, lip } = head;
  const shape = skullForm(head);
  const mouth = ramp('#33222a');
  const eyeAt = eyeOf(d, 1).at;
  const brow = browOf(k);
  const cheek: Point = [k * 0.86, -k * 0.3, k * 0.5];
  const fur: Painter = (at) => {
    const { p, u } = shape.spot(at);
    const [x, y, z] = p;
    const high = 1 - Math.abs(u - 0.5) * 2;
    const front = slide(root - k * 0.04, root + k * 0.2, z);
    // Under the upper lip is the roof of the mouth.
    // A mouth that shuts shows none of it at the front: the lips meet there.
    if (front > 0.3 && high < 0.2 && (head.under || z < tip - k * 0.4)) {
      return tone(mouth, 0.3, at, 0);
    }
    const side = Math.abs(x);
    const eyes = hill(far(p, eyeAt), 0, k * 0.46);
    const lipLine = front * (1 - slide(lip + k * 0.03, lip + k * 0.1, y));
    const groove = front * (side < k * 0.018 && y < -k * 0.3 && z > tip - k * 0.2 ? 1 : 0);
    // Rows of pores where the whiskers grow.
    const pad = front * hill(y, lip + k * 0.24, k * 0.16) * slide(k * 0.14, k * 0.26, side);
    const pore = pad > 0.4 && at.x % 4 === 1 && (at.y + (at.x >> 2)) % 3 === 0 ? 1 : 0;
    return coat(
      {
        part: front > 0.5 ? 'muzzle' : 'head',
        high,
        along: (z + k * 1.02) / (tip + k * 1.02),
        // On a head the fur is short: flecks, finer and much shorter than on the body.
        // Measured down the forehead as well as along the head, so that they stay short on the brow.
        grain: [u * shape.girth * FLECK.fine, (z - y * 0.9) * FLECK.short],
        head: [side / k, y / k, z / k],
        left: x > 0,
        // Tawny over the eyes and on the cheeks; dark around the eyes and down the middle.
        warm:
          hill(far(p, brow), 0, k * 0.32) * 0.5 +
          hill(far(p, cheek), 0, k * 0.55) * 0.5 -
          eyes * 0.34 -
          hill(side, 0, k * 0.16) * 0.06 +
          0.02,
        light:
          -eyes * 0.1 -
          lipLine * 0.16 -
          groove * 0.3 +
          pore * 0.2 +
          front * slide(0.7, 0.95, high) * 0.07 +
          hill(far(p, brow), 0, k * 0.3) * 0.05,
      },
      at,
    );
  };
  return patch(
    shape.girth * head.pixels,
    shape.long * head.pixels,
    long ? clumped(fur, { long: 11, wide: 5 }) : fur,
  );
}

/** The cheeks of a long coat: where on the skull the tufts grow, their length in skull radii, and how far they stand off. */
const CHEEKS = { rows: [0.33, 0.25], from: 0.62, to: 0.97, long: 0.55, lift: 0.42 } as const;

/** Tufts from the cheeks back over the ruff. */
function cheeks(s: Sculpt, coat: Coat, head: Head, shaggy = 1): void {
  const shape = skullForm(head);
  const { k } = head;
  for (const side of [0, 1]) {
    for (const [i, v] of CHEEKS.rows.entries()) {
      const around = (u: number): number => {
        const place = CHEEKS.from + (CHEEKS.to - CHEEKS.from) * u;
        return side ? place : 1 - place;
      };
      fringe(
        s,
        (u) => {
          const at = shape.point(around(u), v);
          return { at, out: toward([0, 0, at[2]], at), lie: [0, -0.25, -0.95] };
        },
        {
          paint: (clumps) =>
            clumped(
              (at) => {
                const [x, y, z] = shape.point(around(at.u), v);
                return coat(
                  {
                    part: 'head',
                    high: 1 - Math.abs(around(at.u) - 0.5) * 2,
                    along: v,
                    grain: [at.u * k, 0],
                    head: [Math.abs(x) / k, y / k, z / k],
                  },
                  at,
                );
              },
              { ...clumps, wide: 6, salt: 60 + i },
            ),
          round: shape.girth * (CHEEKS.to - CHEEKS.from),
          long: k * CHEEKS.long * shaggy,
          lift: CHEEKS.lift,
          pieces: 6,
          hang: 'head',
        },
      );
    }
  }
}

/** Sculpts the skull in its picture. */
function skull(s: Sculpt, skin: Patch, head: Head, d: DogSize): void {
  const { k } = head;
  const shape = skullForm(head);
  const brow = browOf(k);
  s.surface(22, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang: 'head',
    patch: skin,
    warp: (p) => {
      // Each eye lies in a hollow of the face, and the brows stand out over them.
      const { at: eye, radius } = eyeOf(d, 1);
      const off = Math.hypot(Math.abs(p[0]) - eye[0], p[1] - eye[1]);
      // The hollow ends where the muzzle begins, which stays whole.
      const hollow =
        p[2] > eye[2]
          ? eye[2] +
            radius * SOCKET_DEEP +
            (slide(radius * 0.95, radius * 1.8, off) +
              slide(head.root, head.root + k * 0.1, p[2])) *
              k
          : p[2];
      // The inner ends of the brows stand a little higher: a questioning look.
      const lifted = hill(far(p, [brow[0] * 0.8, brow[1], brow[2]]), 0, k * 0.3);
      return [p[0], p[1] + lifted * k * 0.03, Math.min(p[2], hollow) + lifted * k * 0.04];
    },
  });
}

/** The nose: broad and soft, with a nostril to each side and a groove between. */
function nose(s: Sculpt, { k, jaw, tip }: Head): void {
  const [wide, tall, deep] = [jaw * 0.54, k * 0.2, k * 0.16];
  const leather = ramp('#484044');
  const middle = tip - k * 0.05;
  // It sits on the top front edge of the muzzle.
  s.ball([0, -k * 0.2, middle], [wide, tall, deep], {
    hang: 'head',
    around: 12,
    rows: 6,
    warp: ([x, y, z], _, v) => {
      // Wings flare to the sides below, and the middle is drawn in between them.
      const flare = 1 + 0.14 * hill(v, 0.36, 0.3);
      const ahead = z > middle ? 1 : 0;
      const cleft = hill(x, 0, wide * 0.3) * (1 - slide(0.3, 0.6, v)) * ahead;
      // Each nostril is a real dent in the front.
      const dent = hill(Math.abs(x), wide * 0.5, wide * 0.3) * hill(v, 0.5, 0.2) * ahead;
      return [x * flare, y, z - (cleft * 0.2 + dent * 0.34) * deep];
    },
    patch: patch(
      34,
      22,
      (at) => {
        // Across the front of the nose, -1 to 1, and up it, 0 to 1.
        const across = (at.u - 0.5) * 4;
        const beside = Math.abs(across);
        const hole = Math.hypot((beside - 0.35) / 0.14, (at.v - 0.48) / 0.11);
        // Each nostril is a comma that opens to the side.
        const slit =
          beside > 0.35 && beside < 0.74 && Math.abs(at.v - 0.38 - (beside - 0.35) * 0.16) < 0.035;
        if (hole < 1 || slit) return BLACK;
        if (beside < 0.05 && at.v < 0.5) return BLACK;
        // A soft rim of light over each nostril, and a wet shine on top.
        const rim = hole < 1.5 && at.v > 0.5 ? 0.1 : 0;
        const wet = beside < 0.34 && at.v > 0.72 && at.v < 0.86 ? 0.16 : 0;
        return tone(leather, 0.46 + wet + rim + (at.v - 0.5) * 0.24 + speck(at, 6) * 0.06, at, 0);
      },
      { metal: 0.55 },
    ),
  });
}

/** How far ahead the lower jaw reaches, and how high its top is. */
function jawReach(looks: DogLooks, head: Head): readonly [number, number] {
  const { k, tip, lip } = head;
  // An undershot jaw reaches as far as the upper lip, so that its teeth stand in front of it.
  // Its top is inside the upper jaw, so that the lips overlap and no gap shows.
  return [looks.underbite ? tip - k * 0.01 : tip - k * (head.wolf ? 0.2 : 0.3), lip + k * 0.07];
}

/** The lower jaw, from under the cheeks to the chin. */
function jawForm(looks: DogLooks, head: Head): Form {
  const { k, jaw: wide, lip } = head;
  const [reach, top] = jawReach(looks, head);
  // A jaw that shuts under the muzzle is slighter than one that stands out ahead of it.
  const slim = looks.underbite ? 1 : SLIM_JAW.wide;
  const thin = looks.underbite ? 1 : SLIM_JAW.deep;
  return hull(
    [
      // Narrower than the muzzle and tucked under it, to a soft round chin.
      ring(k * 0.3, 0, lip - k * 0.08, lip - k * 0.08),
      ring(k * 0.45, wide * 0.7 * slim, top, lip - k * 0.1 * thin, 2.3),
      ring(k * 0.9, wide * 0.76 * slim, top, lip - k * 0.13 * thin, 2.3),
      ring(reach - k * 0.3, wide * 0.76 * slim, top, lip - k * 0.14 * thin, 2.3),
      ring(reach - k * 0.13, wide * 0.7 * slim, top, lip - k * 0.14 * thin, 2.2),
      ring(reach - k * 0.035, wide * 0.5 * slim, top - k * 0.03, lip - k * 0.1 * thin),
      ring(reach, 0, lip - k * 0.04, lip - k * 0.04),
    ],
    2,
  );
}

/** The picture of the lower jaw: dark lips, gums behind them, and a grizzled chin. */
function jawSkin(looks: DogLooks, coat: Coat, head: Head): Patch {
  const { k } = head;
  const [reach] = jawReach(looks, head);
  const shape = jawForm(looks, head);
  const gum = ramp('#4a2a30');
  return patch(shape.girth * head.pixels, shape.long * head.pixels, (at) => {
    const { p, u } = shape.spot(at);
    const high = 1 - Math.abs(u - 0.5) * 2;
    if (high > 0.86 && p[2] < reach - k * 0.3) return tone(gum, 0.2, at, 0.1);
    return coat(
      {
        part: 'jaw',
        high,
        along: p[2] / reach,
        grain: [u * shape.girth, p[2]],
        head: [Math.abs(p[0]) / k, p[1] / k, p[2] / k],
        grey: slide(reach - k * 0.5, reach - k * 0.1, p[2]) * (1 - slide(0.3, 0.5, high)) * 0.5,
        light: -0.08 + slide(0.6, 0.8, high) * -0.12,
      },
      at,
    );
  });
}

/** Sculpts the lower jaw in its picture, its tongue, and, when it is undershot, its teeth. */
function jaw(s: Sculpt, looks: DogLooks, skin: Patch, head: Head): void {
  const { k, jaw: wide } = head;
  const [reach, top] = jawReach(looks, head);
  const shape = jawForm(looks, head);
  s.surface(12, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang: 'jaw',
    patch: skin,
  });
  s.ball([0, top, k * 0.9], [wide * 0.5, k * 0.04, k * 0.4], {
    hang: 'jaw',
    around: 6,
    rows: 3,
    patch: patch(5, 5, plain('#c8606a', 0.6)),
  });
  if (!looks.underbite) return;
  const ivory = patch(3, 4, plain('#f0e7d2', 0.66));
  TEETH.forEach((tall, i) => {
    // Small, rounded, and not quite even, along the curve of the jaw.
    // Tiny and close together, in a row about as wide as the nose, a little to one side.
    const across = (i - (TEETH.length - 1) / 2) * TOOTH.gap;
    const x = (across + TOOTH.aside) * k;
    const z = reach - k * 0.045 - across * across * k * 0.5;
    s.ball([x, top + k * 0.024 * tall, z], [k * 0.033, k * 0.058 * tall, k * 0.028], {
      hang: 'jaw',
      around: 5,
      rows: 3,
      patch: ivory,
    });
  });
}

/** One eye: the ball, the socket of fur around it, and the upper lid that slides over it. */
function eye(s: Sculpt, looks: BeastLooks, coat: Coat, d: DogSize, side: 1 | -1): void {
  const wolf = looks.wild !== undefined;
  const open = openOf(looks);
  const [inIris, inPupil] = wolf ? [WOLF_EYE.iris, WOLF_EYE.pupil] : [IRIS, PUPIL];
  /** How far the upper lid stands open over a place across the eye, as an angle. A slanted eye has a slanted lid. */
  const lidEdge = (across: number): number =>
    open.top * Math.sqrt(Math.max(0, 1 - (across / open.side) ** 2)) +
    (wolf ? across * side * open.tilt * 0.8 : 0);
  const { at: middle, radius: r } = eyeOf(d, side);
  const shut = looks.closedEye === (side > 0 ? 'left' : 'right');
  const iris = ramp(looks.eyes);
  const white = ramp('#b9aca0');
  // Its own space: Z is the way it looks.
  const space = new Matrix4()
    .makeTranslation(...middle)
    .multiply(new Matrix4().makeRotationY(side * EYE_AIM.out))
    .multiply(new Matrix4().makeRotationX(-EYE_AIM.up));
  // A closed eye lies flatter in the face.
  if (shut) space.multiply(new Matrix4().makeScale(1, 1, SHUT.flat));
  /** The fur around the eye: `up` is 1 above it and -1 below. */
  const around = (up: number, shade: number, at: Parameters<Painter>[0]): Rgb =>
    coat(
      {
        part: 'head',
        high: 0.62,
        along: 0.6,
        grain: [at.x * 0.0026 + side, at.y * 0.0026],
        head: [Math.abs(middle[0]) / d.skull, middle[1] / d.skull, middle[2] / d.skull],
        warm: 0.12 + up * 0.14,
        light: shade,
      },
      at,
    );
  s.within(space, () => {
    if (shut) {
      // An eye closed for good: the lids lie smooth over it, a little sunken, and meet in
      // one soft line, as in sleep.
      const seam = ramp('#3a2a26');
      s.surface(
        7,
        7,
        (u, v) => {
          const [ax, ay] = [(u - 0.5) * 2 * EYE_CAP, (v - 0.5) * 2 * EYE_CAP];
          return [
            r * Math.sin(ax) * Math.cos(ay),
            r * Math.sin(ay),
            r * Math.cos(ax) * Math.cos(ay),
          ];
        },
        {
          hang: 'head',
          patch: patch(EYE_PIXELS, EYE_PIXELS, (at) => {
            const [x, y] = [(at.u - 0.5) * 2, (at.v - 0.5) * 2];
            const line = SHUT.at - SHUT.sag * (1 - (x / SHUT.wide) ** 2);
            if (Math.abs(x) < SHUT.wide && Math.abs(y - line) < SHUT.thick) {
              return tone(seam, 0.3, at, 0);
            }
            // The upper lid is full and catches the light; under the line lies its shade.
            const shade = y > line ? 0.04 - (y - line) * 0.1 : -0.1 + (line - y) * 0.16;
            return around(y > line ? 1 : -1, shade, at);
          }),
        },
      );
    } else {
      s.surface(
        7,
        7,
        (u, v) => {
          const [ax, ay] = [(u - 0.5) * 2 * EYE_CAP, (v - 0.5) * 2 * EYE_CAP];
          return [
            r * Math.sin(ax) * Math.cos(ay),
            r * Math.sin(ay),
            r * Math.cos(ax) * Math.cos(ay),
          ];
        },
        {
          hang: 'head',
          patch: patch(
            EYE_PIXELS,
            EYE_PIXELS,
            (at) => {
              const [x, y] = [(at.u - 0.5) * 2, (at.v - 0.5) * 2];
              // The iris sits a little toward the nose and a little high: looking up at someone.
              const far = Math.hypot(x + side * 0.05, y - 0.05);
              // Light from a window, on the same side of both eyes, and its faint echo below.
              if (Math.hypot(x + 0.17, y - 0.2) < 0.11) return [255, 253, 246];
              const lidShade = slide(0.2, 0.55, y) * 0.22;
              if (far < inPupil) return BLACK;
              if (far < inIris) {
                // Lit through from above, so that it glows below, with fine rays.
                const rays = Math.sin(Math.atan2(y, x) * 9) * 0.05;
                return tone(iris, 0.4 - y * 0.4 + rays - lidShade, at, 0.18);
              }
              if (far < inIris + 0.07) return tone(iris, 0.02, at, 0);
              return tone(white, 0.5 - lidShade * 1.6 - Math.abs(x) * 0.14, at, 0.1);
            },
            wolf ? { metal: 0.4, glow: WOLF_EYE.glow } : { metal: 0.6 },
          ),
        },
      );
    }
    // The socket: from a dark rim on the eyeball, over a soft ridge, down into the head.
    s.surface(
      12,
      3,
      (u, v) => {
        const turn = u * Math.PI * 2;
        const [cos, sin] = [Math.cos(turn - side * open.tilt), Math.sin(turn - side * open.tilt)];
        const tall = sin > 0 ? open.top : open.bottom;
        const edge = (open.side * tall) / Math.hypot(tall * cos, open.side * sin);
        const row = Math.round(v * 3);
        const angle = edge + (SOCKET.angle[row] ?? 0);
        const reach = r * (SOCKET.reach[row] ?? 1);
        return [
          Math.sin(angle) * Math.cos(turn) * reach,
          Math.sin(angle) * Math.sin(turn) * reach,
          Math.cos(angle) * reach,
        ];
      },
      {
        closed: true,
        hang: 'head',
        patch: patch(36, 9, (at) => {
          const up = Math.sin(at.u * Math.PI * 2);
          // A closed eye has no rim: fur runs over it.
          if (shut) return around(up, at.y < 2 ? -0.08 : -0.04 + at.v * 0.04, at);
          // A dark rim, heavier along the upper lid, as lashes are.
          if (at.y === 0 || (at.y === 1 && up > 0.2)) return BLACK;
          if (at.y === 1) return tone(ramp('#2a1c1a'), 0.3, at, 0);
          return around(up, -0.12 + at.v * 0.12 + (up < 0 ? -0.03 : 0.04), at);
        }),
      },
    );
  });
  if (shut) return;
  // The upper lid is part of a ball just over the eyeball, tucked up under the brow until it blinks.
  s.within(space, () => {
    s.surface(
      6,
      3,
      (u, v) => {
        const across = (u - 0.5) * 2 * (open.side + 0.16);
        const up = lidEdge(across) + 0.07 + v * (lidSweep(looks) + 0.12);
        const reach = r * 1.03;
        return [
          reach * Math.sin(across) * Math.cos(up),
          reach * Math.sin(up),
          reach * Math.cos(across) * Math.cos(up),
        ];
      },
      {
        hang: side > 0 ? 'lidL' : 'lidR',
        patch: patch(14, 12, (at) =>
          at.y === 0 ? BLACK : around(1, at.y < 3 ? -0.14 : -0.04, at),
        ),
      },
    );
  });
}

/** How an ear comes to its tip: from where along it narrows, how sharply, and by how much. */
interface Taper {
  readonly from: number;
  readonly power: number;
  readonly by: number;
}

/**
 * The ears, for a left ear, as shares of the skull: the path one grows along,
 * the way its width lies, how far its edges cup, how it comes to its tip, the
 * colour of its bare inside, and whether the right ear turns its width the
 * other way (an ear that folds out to the side does).
 */
const EARS: Readonly<
  Record<
    DogLooks['ears'],
    {
      readonly path: readonly Point[];
      readonly side: Point;
      readonly cup: number;
      readonly tip: Taper;
      readonly inside: string;
      readonly turned: boolean;
      /** How big it is, for the skull. */
      readonly size: number;
    }
  >
> = {
  // Rose ears: up a little, then folded out to the side, with the tip drooping.
  sideways: {
    path: [
      [0.56, 0.5, -0.12],
      [0.78, 0.9, -0.15],
      [0.98, 1.0, -0.1],
      [1.2, 0.86, 0.04],
      [1.3, 0.58, 0.16],
    ],
    side: [0.64, -0.48, -0.61],
    cup: 0.3,
    tip: { from: 0.72, power: 2, by: 0.72 },
    inside: '#9c6c62',
    turned: true,
    size: 1,
  },
  // Button ears: up from the corners of the skull, then folded over forward and out, so
  // that the flap hangs beside the brow.
  folded: {
    path: [
      [0.58, 0.52, -0.1],
      [0.8, 0.96, -0.1],
      [1.0, 1.08, 0.02],
      [1.14, 0.88, 0.2],
      [1.16, 0.5, 0.32],
    ],
    side: [0.6, -0.4, -0.7],
    cup: 0.24,
    tip: { from: 0.66, power: 2, by: 0.62 },
    inside: '#a87a70',
    turned: true,
    size: 1.22,
  },
  // Tall and pricked, leaning out, open to the front, and pointed.
  upright: {
    path: [
      [0.5, 0.5, -0.12],
      [0.68, 1.0, -0.14],
      [0.86, 1.46, -0.14],
      [1.0, 1.88, -0.1],
    ],
    side: [1, 0, 0],
    cup: 0.42,
    tip: { from: 0.3, power: 1.5, by: 0.86 },
    inside: '#c8a08c',
    turned: false,
    size: 1,
  },
};

/** One ear: a leaf of some thickness, furred outside and bare inside, that curls at its edges. */
function ear(s: Sculpt, looks: BeastLooks, coat: Coat, head: Head, side: 1 | -1): void {
  const { k } = head;
  const kind = looks.wild ? WOLF_EARS : EARS[looks.ears];
  const torn = looks.wild?.scarred === true && side < 0;
  // The right ear is the left one mirrored; the inside is the face toward +Z of the leaf.
  const flip = kind.turned ? side : 1;
  const root = kind.path[0] ?? [0, 0, 0];
  const grown = (from: number, to: number): number => from + (to - from) * kind.size;
  const shape: LeafShape = {
    path: kind.path.map((at, i): Point => {
      // A bigger ear grows further from the same root.
      const [x, y, z] = kind.size === 1 ? at : at.map((c, n) => grown(root[n] ?? c, c));
      const hung = side < 0 ? (EAR_UNEVEN * i) / (kind.path.length - 1) : 0;
      return [side * (x ?? 0) * k, ((y ?? 0) - hung) * k, (z ?? 0) * k];
    }),
    side: [kind.side[0], kind.side[1] * flip, kind.side[2] * flip],
    wide: (v) =>
      k *
      kind.size *
      (0.34 + 0.12 * Math.sin(Math.min(1, v * 1.1 + 0.1) * Math.PI)) *
      // A rounded tip, or a pointed one.
      (1 - slide(kind.tip.from, 1, v) ** kind.tip.power * kind.tip.by),
    thick: k * 0.07,
    cup: kind.cup,
  };
  const inside = ramp(kind.inside);
  const [rows, long] = [9, k * 1.5];
  const bone = side > 0 ? 'earL' : 'earR';
  s.surface(10, rows, leaf(shape, rows), {
    closed: true,
    hang: (_, __, v) => chain(['head', bone], slide(0.04, 0.3, v)),
    patch: patch(k * 1.1 * head.pixels, long * head.pixels, (at) => {
      const edge = Math.abs(at.u - 0.5) * 4;
      if (torn && tornAway(Math.sin((at.u - 0.5) * Math.PI * 2), at.v)) return null;
      // Bare skin in the middle of the inner face, deepest toward the root.
      if (edge < 0.72 - at.v * 0.4 && at.v < 0.8) {
        return tone(inside, 0.4 + at.v * 0.2 + edge * 0.12 + speck(at, 3) * 0.04, at, 0.2);
      }
      return coat(
        { part: 'ear', high: 0.6, along: at.v, grain: [at.u * k * 1.1, at.v * long], light: -0.03 },
        at,
      );
    }),
  });
}
