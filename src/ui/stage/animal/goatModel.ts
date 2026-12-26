/**
 * The shape and the picture of a goat: a deep belly on fine legs, cloven
 * hooves, a long face with eyes to the sides and slots for pupils, horns that
 * sweep back, hanging ears, a beard, and an upright tail.
 *
 * The coat is painted in greys, which only say how light each pixel is. Whose
 * coat it is, with which patches and stripes, is decided for each goat while
 * it is drawn (goatCoat.ts). Whatever has a colour is the same on all of them.
 *
 * Depends on: three.js, dogForm.ts, goatRig.ts, figure (fur, paint, sculpt),
 * pixels.ts, work.ts.
 */
import { Matrix4, type BufferGeometry, type DataTexture } from 'three';
import { clumped, fringe } from '../figure/fur';
import { ramp, speck, tone, type Dab, type Painter } from '../figure/paint';
import { patch, Sculpt, type Hang, type Patch, type Point } from '../figure/sculpt';
import { tilingNoise, type Rgb } from '../pixels';
import type { Rig } from '../figure/skeleton';
import type { Work } from '../work';
import {
  chain,
  hill,
  hull,
  leaf,
  limb,
  painted,
  slide,
  type Form,
  type Joint,
  type Station,
} from './dogForm';
import { GOAT, GOAT_EYE, GOAT_LEGS, goatRig } from './goatRig';

/** Pixels per metre on the body and on the head. */
const PIXELS = { body: 210, head: 380 } as const;
/** The share of points along each side of a shape that a goat far away has. */
const COARSE = 0.45;
/** The clumps its short coat lies in, in pixels, and how strongly they show. */
const SHORT = { long: 8, wide: 3, depth: 0.42 } as const;
/** The longer hair on thighs, brisket, and spine. */
const SHAGGY = { long: 15, wide: 5, depth: 0.7 } as const;
/** How much larger than life its head is, as those of people here are. */
const HEAD = 1.14;

/** What a goat is made of, once sculpted. The far shape wears the same picture. */
export interface GoatModel {
  readonly rig: Rig;
  readonly near: BufferGeometry;
  readonly far: BufferGeometry;
  readonly texture: DataTexture;
  readonly relief: DataTexture | null;
}

/** Sculpts and paints a goat, bit by bit. */
export function* raiseGoatModel(): Work<GoatModel> {
  const rig = goatRig();
  const fine = new Sculpt(rig);
  yield* sculptGoat(fine);
  const { geometry, texture, relief, packed } = yield* fine.finishSlowly();
  const coarse = new Sculpt(rig, COARSE);
  yield* sculptGoat(coarse);
  return { rig, near: geometry, far: coarse.shape(packed), texture, relief };
}

/** A pixel of the coat: exactly grey, which is how the shader knows it. */
function hair(value: number, at: Dab, salt = 0): Rgb {
  const v = value + speck({ ...at, y: at.y >> 1 }, salt) * 0.045;
  const step = Math.round(Math.max(0.12, Math.min(1, v)) * 14) / 14;
  const grey = Math.round(step * 255);
  return [grey, grey, grey];
}

const HORN = ramp('#7d6c58');
const HOOF = ramp('#3d342f');
const SKIN = ramp('#c98f86');
const DARK = ramp('#3a2a2c');
const LEATHER = ramp('#7a4a2c');
const BRASS = ramp('#c79a3e');

const skin = (form: Form, painter: Painter, pixels: number): Patch =>
  patch(form.girth * pixels, form.long * pixels, painter);

function* sculptGoat(s: Sculpt): Work {
  yield* trunk(s);
  yield* neck(s);
  yield* legs(s, true);
  yield* legs(s, false);
  yield* head(s);
  tail(s);
  udder(s);
  collar(s);
  yield;
}

/** The trunk: narrow over the shoulders, wide and low where the belly hangs, bony at the hips. */
function* trunk(s: Sculpt): Work {
  const at = (z: number, wide: number, top: number, low: number, square = 2): Station => ({
    at: z,
    wide,
    lift: 0.55,
    up: top - 0.55,
    down: 0.55 - low,
    square,
  });
  const body = hull(
    [
      { at: -0.378, wide: 0, up: 0, down: 0, lift: 0.6 },
      at(-0.366, 0.062, 0.652, 0.505),
      at(-0.32, 0.108, 0.694, 0.45, 2.2),
      at(-0.21, 0.136, 0.708, 0.392, 2.2),
      at(-0.07, 0.158, 0.694, 0.348, 2.1),
      at(0.07, 0.153, 0.69, 0.352),
      at(0.2, 0.124, 0.708, 0.376),
      at(0.29, 0.1, 0.692, 0.402),
      at(0.345, 0.056, 0.642, 0.46),
      { at: 0.362, wide: 0, up: 0, down: 0, lift: 0.55 },
    ],
    2,
  );
  const fur: Painter = (dab) => {
    const { p, u } = body.spot(dab);
    const high = 1 - Math.abs(u - 0.5) * 2;
    const ribs = hill(p[2], 0.08, 0.16) * hill(p[1], 0.55, 0.11) * Math.sin(p[2] * 150) * 0.035;
    // The hollow before the hip, and the shade under the belly.
    const hollow = hill(p[2], -0.17, 0.07) * hill(p[1], 0.6, 0.06) * 0.12;
    const blotch = (tilingNoise(p[2] * 14 + 9, p[1] * 14, 32, 5) - 0.5) * 0.1;
    return hair(0.6 + high * 0.3 + ribs - hollow + blotch, dab);
  };
  s.surface(16, body.rows, body.point, {
    closed: true,
    rise: body.rise,
    hang: ([, , z]) => {
      const front = slide(-0.02, 0.2, z);
      const back = slide(-0.02, 0.2, -z);
      return [
        ['chest', front],
        ['body', Math.max(0, 1 - front - back)],
        ['rump', back],
      ];
    },
    patch: yield* painted(skin(body, clumped(fur, SHORT), PIXELS.body), s.far),
  });
  yield;
  if (s.far) return;
  // A ridge of longer hair along the spine, and a fringe under the brisket.
  for (const side of [1, -1]) {
    tuft(
      s,
      'body',
      3 + side,
      0.6,
      0.034,
      0.12,
      22,
      (t) => {
        const z = -0.33 + t * 0.6;
        const top = body.point(0.5, near(body, z));
        return {
          at: [side * 0.006, top[1] - 0.012, z],
          out: [side * 0.7, 0.5, 0],
          lie: [side * 0.8, 0.02, -1],
        };
      },
      ([, , z]) => (z > 0.1 ? 'chest' : z < -0.1 ? 'rump' : 'body'),
    );
    tuft(s, 'chest', 8 + side, 0.2, 0.06, 0.25, 6, (t) => {
      const z = 0.14 + t * 0.19;
      return {
        at: [side * 0.035, body.point(0, near(body, z))[1] + 0.02, z],
        out: [side * 0.4, 0, 0.3],
        lie: [0, -1, -0.3],
      };
    });
  }
}

/** The place along a hull whose cross-section is nearest to a place on its axis. */
function near(form: Form, z: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (form.point(0.75, middle)[2] < z) low = middle;
    else high = middle;
  }
  return low;
}

/** A strip of longer hair along a line. */
function tuft(
  s: Sculpt,
  bone: string,
  salt: number,
  round: number,
  long: number,
  lift: number,
  pieces: number,
  root: (u: number) => { readonly at: Point; readonly out: Point; readonly lie: Point },
  hang?: (p: Point) => string,
): void {
  fringe(s, root, {
    paint: (clumps) =>
      clumped((dab) => hair(0.66 + dab.v * 0.18, dab, salt), { ...clumps, ...{ wide: 5, salt } }),
    round,
    long,
    lift,
    pieces,
    wild: 0.5,
    hang: hang ? (p) => [[hang(p), 1]] : bone,
  });
}

/** The neck: flat from side to side and deep, set low in the chest. */
function* neck(s: Sculpt): Work {
  const joint = (y: number, z: number, wide: number, fore: number, aft: number): Joint => ({
    y,
    z,
    wide,
    fore,
    aft,
  });
  const shape = limb(
    [
      joint(0.9, 0.425, 0.045, 0.045, 0.042),
      joint(0.83, 0.415, 0.052, 0.056, 0.05),
      joint(0.73, 0.372, 0.058, 0.074, 0.064),
      joint(0.625, 0.305, 0.08, 0.108, 0.092),
      joint(0.545, 0.22, 0.096, 0.13, 0.12),
    ],
    2,
  );
  const fur: Painter = (dab) => {
    const { u, v } = shape.spot(dab);
    const throat = 1 - Math.abs(u - 0.5) * 2;
    // Two long muscles, and the shade of the jaw.
    const cord = hill(Math.abs(u - 0.5), 0.2, 0.09) * 0.1;
    return hair(0.86 - throat * 0.16 - (1 - slide(0, 0.3, v)) * throat * 0.2 + cord, dab, 3);
  };
  const hang: Hang = (_, __, v) =>
    chain(
      ['head', 'neck2', 'neck', 'chest'],
      slide(0.02, 0.3, v) + slide(0.3, 0.62, v) + slide(0.62, 0.95, v),
    );
  s.surface(12, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang,
    patch: yield* painted(
      skin(shape, clumped(fur, { ...SHORT, toward: 'end' }), PIXELS.body),
      s.far,
    ),
  });
  yield;
  if (s.far) return;
  // Wattles: two small tassels of skin that many goats have at the throat.
  const tassel = patch(10, 14, (dab) => hair(0.62 + dab.v * 0.2, dab, 4));
  for (const side of [1, -1]) {
    s.tube(
      [
        [side * 0.022, 0.785, 0.452],
        [side * 0.03, 0.765, 0.466],
        [side * 0.031, 0.73, 0.465],
      ],
      (v) => [0.006 + v * 0.004, 0.006 + v * 0.004],
      { hang: 'neck2', patch: tassel, around: 5, rows: 3 },
    );
  }
}

/** A pair of legs: one shape and one picture for both, mirrored. */
function* legs(s: Sculpt, front: boolean): Work {
  const joint = (y: number, z: number, wide: number, fore: number, aft: number, x = 0): Joint => ({
    y,
    z,
    wide,
    fore,
    aft,
    x,
  });
  const joints = front
    ? [
        joint(0.655, 0.185, 0.03, 0.055, 0.06, -0.02),
        joint(0.565, 0.205, 0.05, 0.075, 0.085, 0.004),
        joint(0.465, 0.212, 0.044, 0.052, 0.068, 0.004),
        joint(0.385, 0.22, 0.031, 0.035, 0.04),
        joint(0.305, 0.228, 0.03, 0.033, 0.029),
        joint(0.205, 0.224, 0.0215, 0.0225, 0.0225),
        joint(0.095, 0.224, 0.0255, 0.0265, 0.028),
        joint(0.052, 0.238, 0.0225, 0.025, 0.024),
      ]
    : [
        joint(0.675, -0.21, 0.03, 0.07, 0.075, -0.024),
        joint(0.575, -0.205, 0.056, 0.105, 0.11, 0.006),
        joint(0.475, -0.185, 0.052, 0.085, 0.105, 0.008),
        joint(0.405, -0.2, 0.041, 0.062, 0.07, 0.002),
        joint(0.33, -0.27, 0.03, 0.032, 0.044),
        joint(0.268, -0.32, 0.026, 0.027, 0.037),
        joint(0.18, -0.312, 0.0205, 0.0215, 0.0235),
        joint(0.098, -0.301, 0.0245, 0.0255, 0.026),
        joint(0.052, -0.288, 0.0225, 0.025, 0.024),
      ];
  // The seam runs down the inside.
  const shape = limb(joints, 2, 0.25);
  const top = front ? 0.62 : 0.64;
  const fur: Painter = (dab) => {
    const { p, u } = shape.spot(dab);
    const inside = Math.abs(((u + 0.5) % 1) - 0.5) * 2;
    const knee = hill(p[1], front ? 0.3 : 0.27, 0.05) * 0.08;
    return hair(0.5 + inside * 0.24 + slide(0.05, top, p[1]) * 0.14 + knee, dab, 2);
  };
  const worn = yield* painted(
    skin(shape, clumped(fur, { ...SHORT, toward: 'end' }), PIXELS.body),
    s.far,
  );
  const horn = patch(16, 9, (dab) => tone(HOOF, 0.35 + dab.v * 0.3 + speck(dab) * 0.1, dab, 0), {
    metal: 0.12,
  });
  const cut = (height: number, reach: number, y: number): number =>
    1 - slide(height - reach, height + reach, y);
  const levels: readonly (readonly [number, number])[] = front
    ? [
        [0.55, 0.09],
        [0.305, 0.035],
        [0.085, 0.022],
      ]
    : [
        [0.58, 0.09],
        [0.42, 0.05],
        [0.272, 0.032],
        [0.085, 0.022],
      ];
  for (const leg of GOAT_LEGS.filter((name) => name.startsWith('F') === front)) {
    const side = leg.endsWith('L') ? 1 : -1;
    const x = front ? GOAT.apart.front : GOAT.apart.hind;
    const names = [front ? 'chest' : 'rump', ...levels.map((_, i) => `${leg}${i}`)];
    const hang: Hang = ([, y]) =>
      chain(
        names,
        levels.reduce((sum, [height, reach]) => sum + cut(height, reach, y), 0),
      );
    s.within(
      new Matrix4().makeScale(side, 1, 1).multiply(new Matrix4().makeTranslation(x, 0, 0)),
      () => {
        s.surface(10, shape.rows, shape.point, {
          closed: true,
          rise: shape.rise,
          hang,
          patch: worn,
        });
        // Two claws, a little apart, and long in front.
        const z = front ? 0.246 : -0.28;
        for (const half of [1, -1]) {
          s.surface(
            7,
            3,
            (u, v) => {
              const angle = (u - 0.5) * Math.PI * 2;
              const row = [0, 1, 1.18, 0][Math.round(v * 3)] ?? 0;
              const y = [0.05, 0.05, 0.003, 0.003][Math.round(v * 3)] ?? 0;
              const ahead = Math.cos(angle);
              return [
                half * 0.0135 + Math.sin(angle) * 0.0125 * row,
                y,
                z + (1 - y / 0.05) * 0.009 + ahead * (ahead > 0 ? 0.031 : 0.022) * row,
              ];
            },
            { closed: true, hang: names[names.length - 1] ?? 'body', patch: horn },
          );
        }
        if (!front && !s.far) {
          // Longer hair at the back of the thigh.
          tuft(s, `${leg}0`, 20, 0.16, 0.07, 0.25, 5, (t) => ({
            at: [0.05 - t * 0.075, 0.54, -0.265 - Math.sin(t * Math.PI) * 0.025],
            out: [0.2, 0, -1],
            lie: [0, -1, -0.2],
          }));
        }
      },
    );
    yield;
  }
}

/** A cross-section of the head, from how far along it is, half its width, and its top and bottom. */
const ring = (at: number, wide: number, top: number, low: number, square = 2): Station => ({
  at: at * HEAD,
  wide: wide * HEAD,
  lift: ((top + low) / 2) * HEAD,
  up: ((top - low) / 2) * HEAD,
  down: ((top - low) / 2) * HEAD,
  square,
});

/** The head: a straight, narrowing face, with its jaw apart so that it can chew. */
function* head(s: Sculpt): Work {
  const space = new Matrix4()
    .makeTranslation(0, ...GOAT.poll)
    .multiply(new Matrix4().makeRotationX(GOAT.nose));
  const face = hull(
    [
      ring(-0.052, 0, 0.012, 0.012),
      ring(-0.046, 0.026, 0.034, -0.02),
      ring(-0.02, 0.045, 0.05, -0.036),
      ring(0.024, 0.052, 0.055, -0.04, 2.2),
      ring(0.055, 0.05, 0.05, -0.038, 2.3),
      ring(0.09, 0.0385, 0.034, -0.034, 2.4),
      ring(0.13, 0.0315, 0.02, -0.031, 2.4),
      ring(0.165, 0.0305, 0.013, -0.031, 2.5),
      ring(0.187, 0.0285, 0.005, -0.03, 2.3),
      ring(0.199, 0.018, -0.003, -0.024),
      ring(0.203, 0, -0.013, -0.013),
    ],
    2,
  );
  const [ex, ey, ez] = GOAT_EYE.at;
  const fur: Painter = (dab) => {
    const { p } = face.spot(dab);
    const [x, y, z] = [Math.abs(p[0]) / HEAD, p[1] / HEAD, p[2] / HEAD];
    // Bare skin around the nostrils, two slanting slits in it, and the cleft of the lip.
    const pad = z > 0.182 + Math.abs(y + 0.008) * 0.45;
    if (pad) {
      const slit = Math.abs(y + 0.004 - (x - 0.012) * 0.9) < 0.0045 && x > 0.008 && x < 0.021;
      const cleft = x < 0.0016 && y < -0.006;
      return slit || cleft ? tone(DARK, 0.2, dab, 0) : tone(SKIN, 0.42 + speck(dab) * 0.08, dab, 0);
    }
    if (y < -0.0295 && z > 0.06) return tone(DARK, 0.3, dab, 0);
    const eye = Math.hypot(Math.abs(p[0]) - ex, p[1] - ey, p[2] - ez);
    // Dark rims around the eyes, a bony brow, and a hollow down the cheek.
    if (eye < GOAT_EYE.radius * 1.12) return tone(DARK, 0.22, dab, 0);
    const brow = hill(z, 0.05, 0.03) * hill(y, 0.05, 0.02) * 0.14;
    const cheek = hill(z, 0.11, 0.05) * hill(y, -0.008, 0.018) * 0.14;
    return hair(0.76 + y * 2.2 + brow - cheek, dab, 6);
  };
  const worn = yield* painted(
    skin(face, clumped(fur, { long: 5, wide: 2, depth: 0.3 }), PIXELS.head),
    s.far,
  );
  const chin = hull(
    [
      ring(0.012, 0, -0.045, -0.045),
      ring(0.02, 0.034, -0.026, -0.064),
      ring(0.06, 0.036, -0.026, -0.072),
      ring(0.1, 0.027, -0.027, -0.062),
      ring(0.15, 0.0235, -0.027, -0.051),
      ring(0.18, 0.021, -0.027, -0.047),
      ring(0.191, 0, -0.034, -0.034),
    ],
    2,
  );
  const below = yield* painted(
    skin(
      chin,
      clumped(
        (dab) => {
          const { p } = chin.spot(dab);
          if (p[1] > -0.03 * HEAD) return tone(DARK, 0.3, dab, 0);
          return hair(0.68 + p[2] * 0.4, dab, 7);
        },
        { long: 5, wide: 2, depth: 0.3 },
      ),
      PIXELS.head,
    ),
    s.far,
  );
  yield;
  s.within(space, () => {
    s.surface(16, face.rows, face.point, {
      closed: true,
      rise: face.rise,
      hang: 'head',
      patch: worn,
    });
    s.surface(10, chin.rows, chin.point, {
      closed: true,
      rise: chin.rise,
      hang: 'jaw',
      patch: below,
    });
    horns(s);
    beard(s);
    const ball = eyeball();
    const lid = patch(14, 8, (dab) => hair(0.6 + dab.v * 0.2, dab, 9));
    for (const side of [1, -1] as const) {
      s.within(new Matrix4().makeScale(side, 1, 1), () => {
        eye(s, ball, lid, side === 1 ? 'L' : 'R');
        ear(s, side === 1 ? 'L' : 'R');
      });
    }
  });
  yield;
}

/** The picture of an eye: amber, with a slot for a pupil that lies level, and a glint. */
function eyeball(): Patch {
  const iris = ramp('#c98a2c');
  return patch(24, 24, ({ x, y, ...dab }) => {
    const [a, b] = [(x - 11.5) / 12, (y - 11.5) / 12];
    if (Math.hypot(a - 0.25, b - 0.35) < 0.13) return [250, 246, 236];
    if (Math.abs(b) < 0.17 && Math.abs(a) < 0.52) return [18, 12, 15];
    const far = Math.hypot(a, b);
    if (far > 0.8) return [36, 24, 27];
    return tone(iris, 0.78 - far * 0.5 + (b > 0.2 ? -0.12 : 0), { x, y, ...dab }, 0);
  });
}

/** One eye on the left of the head. It looks out and a little ahead; its lid closes from above. */
function eye(s: Sculpt, ball: Patch, lid: Patch, side: 'L' | 'R'): void {
  const [ex, ey, ez] = GOAT_EYE.at;
  const r = GOAT_EYE.radius;
  const aim = new Matrix4()
    .makeTranslation(ex, ey, ez)
    .multiply(new Matrix4().makeRotationY(Math.PI / 2 - 0.3));
  s.within(aim, () => {
    s.surface(
      8,
      8,
      (u, v) => {
        // A cap of the ball toward +Z, seen square on.
        const [a, b] = [(u - 0.5) * 2, (v - 0.5) * 2];
        const [px, py] = [a * Math.sqrt(1 - (b * b) / 2), b * Math.sqrt(1 - (a * a) / 2)];
        const flat = Math.min(0.999, Math.hypot(px, py));
        return [px * r, py * r, Math.sqrt(1 - flat * flat) * r * 0.96];
      },
      { hang: 'head', patch: ball },
    );
    s.surface(
      8,
      3,
      (u, v) => {
        const across = (u - 0.5) * Math.PI * 1.04;
        const up = 0.98 + v * 1.0;
        const far = r * 1.05;
        return [
          Math.sin(across) * Math.cos(up * 0.9) * far + Math.sin(across) * far * 0.25,
          Math.sin(up) * far,
          Math.cos(across) * Math.cos(up) * far,
        ];
      },
      { hang: `lid${side}`, patch: lid },
    );
  });
}

/** An ear: long and leaf-shaped, held out to the side, bare and pink within. */
function ear(s: Sculpt, side: 'L' | 'R'): void {
  const shape = leaf(
    {
      path: [
        [0.044, 0.034, -0.004],
        [0.075, 0.04, -0.008],
        [0.112, 0.034, -0.012],
        [0.148, 0.016, -0.016],
      ],
      wide: (v) => 0.0265 * Math.sin(Math.min(1, 0.22 + v * 0.95) * Math.PI) ** 0.75 + 0.001,
      thick: 0.0045,
      side: [0, 0.5, 1],
      cup: 0.55,
    },
    6,
  );
  s.surface(10, 6, shape, {
    closed: true,
    hang: `ear${side}`,
    patch: patch(40, 42, (dab) => {
      const inner = dab.u > 0.31 && dab.u < 0.69 && dab.v > 0.06 && dab.v < 0.9;
      if (inner) return tone(SKIN, 0.3 + Math.abs(dab.u - 0.5) * 1.3 + speck(dab) * 0.07, dab, 0);
      return hair(0.72 + dab.v * 0.1, dab, 11);
    }),
  });
}

/** Two horns that rise from the brow and sweep back, ringed with ridges. */
function horns(s: Sculpt): void {
  const ringed = patch(
    26,
    74,
    (dab) => {
      const ridge = Math.abs(((dab.v * 15 + Math.sin(dab.u * 6.28) * 0.3) % 1) - 0.5) * 2;
      return tone(HORN, 0.3 + ridge * 0.34 + dab.v * 0.12 + speck(dab, 3) * 0.08, dab, 0);
    },
    { metal: 0.1 },
  );
  for (const side of [1, -1]) {
    s.tube(
      [
        [side * 0.021, 0.047, 0.016],
        [side * 0.028, 0.095, 0.008],
        [side * 0.038, 0.135, -0.022],
        [side * 0.052, 0.156, -0.066],
        [side * 0.066, 0.154, -0.112],
      ],
      (v) => [0.0135 * (1 - v * 0.82), 0.0185 * (1 - v * 0.84)],
      { hang: 'horns', patch: ringed, around: 7, rows: 8, buried: true },
    );
  }
}

/** The beard: a hanging tuft, with ragged locks around it. */
function beard(s: Sculpt): void {
  const shaggy: Painter = clumped((dab) => hair(0.6 + dab.v * 0.22, dab, 13), {
    ...SHAGGY,
    long: 20,
  });
  const [y, z] = [-0.058, 0.145];
  s.tube(
    [
      [0, y + 0.014, z],
      [0, y - 0.03, z + 0.004],
      [0, y - 0.075, z - 0.004],
      [0.003, y - 0.118, z - 0.022],
    ],
    (v) => [0.016 * (1 - v * 0.86), 0.02 * (1 - v * 0.8)],
    {
      hang: 'beard',
      patch: patch(24, 42, (dab) => shaggy({ ...dab, v: 1 - dab.v })),
      around: 6,
      rows: 5,
      buried: true,
    },
  );
  if (s.far) return;
  for (const side of [1, -1]) {
    tuft(s, 'beard', 30 + side, 0.05, 0.085, 0.12, 3, (t) => ({
      at: [side * 0.011, y - 0.004, z - 0.016 + t * 0.03],
      out: [side, 0, 0.2],
      lie: [0, -1, -0.12],
    }));
  }
}

/** The tail: short, flat, carried up, with long hair at its edges. */
function tail(s: Sculpt): void {
  const [y, z] = GOAT.tail;
  const shape = leaf(
    {
      path: [
        [0, y - 0.01, z + 0.02],
        [0, y + 0.03, z - 0.022],
        [0, y + 0.075, z - 0.05],
        [0, y + 0.118, z - 0.056],
      ],
      wide: (v) => 0.03 * Math.sin(Math.min(1, 0.3 + v * 0.8) * Math.PI) ** 0.7 + 0.002,
      thick: 0.011,
      side: [1, 0, 0],
      cup: 0.35,
    },
    5,
  );
  const fur = clumped((dab) => hair(0.74 + dab.v * 0.16, dab, 15), { ...SHAGGY, toward: 'end' });
  s.surface(8, 5, shape, { closed: true, hang: 'tail', patch: patch(30, 30, fur) });
}

/** The udder of a nanny. */
function udder(s: Sculpt): void {
  const [y, z] = GOAT.udder;
  const bare = patch(24, 16, (dab) => tone(SKIN, 0.4 + dab.v * 0.24 + speck(dab) * 0.06, dab, 0));
  s.ball([0, y - 0.035, z], [0.062, 0.068, 0.062], {
    hang: 'udder',
    patch: bare,
    around: 9,
    rows: 5,
  });
  for (const side of [1, -1]) {
    s.tube(
      [
        [side * 0.03, y - 0.085, z + 0.012],
        [side * 0.036, y - 0.122, z + 0.02],
      ],
      (v) => [0.0105 - v * 0.004, 0.0105 - v * 0.004],
      { hang: 'udder', patch: bare, around: 5, rows: 2, buried: true },
    );
  }
}

/** A leather collar with a small bell, for a goat that belongs to somebody. */
function collar(s: Sculpt): void {
  const [y, z] = [0.735, 0.378];
  const tilt = new Matrix4().makeTranslation(0, y, z).multiply(new Matrix4().makeRotationX(0.46));
  const strap = patch(44, 5, (dab) =>
    tone(LEATHER, (dab.y === 0 || dab.y === 4 ? 0.3 : 0.52) + speck(dab, 2) * 0.08, dab, 0),
  );
  const brass = patch(14, 10, (dab) => tone(BRASS, 0.35 + dab.v * 0.45, dab, 0), { metal: 0.8 });
  s.within(tilt, () => {
    s.surface(
      14,
      3,
      (u, v) => {
        const angle = u * Math.PI * 2;
        const row = Math.round(v * 3);
        const out = row === 1 || row === 2 ? 0.0085 : 0.001;
        const up = row < 2 ? -0.011 : 0.011;
        const cos = Math.cos(angle);
        return [
          Math.sin(angle) * (0.0585 + out),
          up,
          0.004 + cos * ((cos > 0 ? 0.074 : 0.066) + out),
        ];
      },
      { closed: true, hang: 'collar', patch: strap },
    );
    s.loft(
      [
        { y: -0.052, x: 0.019, z: 0.015, cz: 0.09 },
        { y: -0.03, x: 0.015, z: 0.012, cz: 0.088 },
        { y: -0.018, x: 0.007, z: 0.006, cz: 0.086 },
        { y: -0.008, x: 0.004, z: 0.004, cz: 0.084 },
      ],
      { hang: 'collar', patch: brass, around: 7 },
    );
  });
}
