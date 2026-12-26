/**
 * The body of a goblin: a thin digger from under the ground, with a
 * humped back, a head too big for its neck, ears like torn leaves, pale eyes,
 * long clawed hands, and broad, splayed feet. It hangs on the skeleton people
 * have, sculpted standing up straight; only its stance bends it (goblinDeeds.ts).
 *
 * Space: metres of a figure 1.75 m tall. goblin.ts makes it small.
 *
 * Depends on: three.js, animal/dogForm.ts (round shapes), figure (body, fur,
 * paint, sculpt, skeleton), pixels.ts, random.ts, work.ts, goblinGear.ts.
 */
import { Matrix4 } from 'three';
import { hull, leaf, slide, type Station } from '../animal/dogForm';
import { hangArm, hangLeg, hangTorso } from '../figure/body';
import { fringe, pelt } from '../figure/fur';
import { cloth, plain, ramp, speck, tone, type Dab, type Painter } from '../figure/paint';
import { patch, ringAt, ringPoint, Sculpt, type Point, type Ring } from '../figure/sculpt';
import {
  armSpace,
  createRig,
  handSpace,
  JOINT,
  legSpace,
  SIDES,
  sign,
  THUMB,
  type Rig,
  type Side,
} from '../figure/skeleton';
import { tilingNoise, type Rgb } from '../pixels';
import { hash } from '../random';
import type { Work } from '../work';
import {
  drum,
  feather,
  harness,
  keepsake,
  potBelt,
  potHelmet,
  quiver,
  strawHat,
  weapons,
  type Rank,
} from './goblinGear';

/** Half the distance between its shoulder joints. */
const SHOULDER = 0.142;
/** Pixels per metre on its head and on the rest of it, before it is made small. */
const PIXELS = { head: 300, body: 190 } as const;

/** Bones people use for other things that do another job here, and where each sits from its parent. */
const MOVED: Readonly<Record<string, Point>> = {
  // The ears.
  lockAL: [0.118, 0.15, -0.03],
  lockAR: [-0.118, 0.15, -0.03],
  // The lower jaw, at its hinge.
  beard: [0, 0.03, 0.03],
  // The drum of a drummer, from the middle of the hips.
  skirtA2: [0, 0, 0],
  // The cord of the sling, its lower half, and the stone in its pouch.
  cloak10: [0, 0.14, -0.15],
  cloak11: [0, -0.24, 0],
  cloak12: [0, -0.24, 0],
};
/** The bones of the sling, from the hand down. */
export const SLING = ['cloak10', 'cloak11', 'cloak12'] as const;

/** What differs from one goblin to the next. */
export interface GoblinLooks {
  readonly hide: string;
  readonly back: string;
  readonly belly: string;
  readonly crest: string;
  readonly eyes: string;
  readonly rag: string;
  readonly rag2: string;
  /** How long its ears and its crest are: 1 is usual. */
  readonly ears: number;
  readonly mane: number;
  /** Which ear has a bite out of it. */
  readonly bitten: Side;
  /** What it is among the others: a slinger has full cheeks, a sling, and a bag. */
  readonly rank: Rank;
  readonly seed: number;
}

/** Hides, each with the darker fur of its back and its paler belly. */
const HIDES = [
  ['#a58a76', '#43383e', '#d0b89c'],
  ['#97897a', '#3a3a42', '#c8bca4'],
  ['#ae8068', '#4c342e', '#d8b090'],
  ['#88827e', '#2f2e38', '#beb4a8'],
] as const;
const SOOT = ['#3c3a40', '#1e1d24', '#4a464a'] as const;
const CRESTS = ['#2c2430', '#5a2e22', '#3a342e'] as const;
const EYES = ['#e4e08a', '#d8e4a0', '#f0cc6a'] as const;
/** Cloth from other people's washing lines. */
const RAGS = ['#8c3a2a', '#a87a34', '#4c6470', '#6a5a3c', '#70405a'] as const;

/** How long the crest of a rank is, if not as usual. */
const MANES: Partial<Record<Rank, number>> = { cleavers: 0.75, chief: 1.35, drum: 0.9 };
/** How much thicker the arms and legs of a rank are, if at all. */
const BRAWN: Partial<Record<Rank, number>> = { chief: 1.3, cleavers: 1.1, fork: 1.08 };

/** The looks of a goblin, the same every time for a seed. */
export function goblinLooks(seed: number, rank: Rank): GoblinLooks {
  const pick = <T>(list: readonly T[], salt: number): T =>
    // Safe: the place is always inside the list.
    list[Math.floor(hash(seed, salt, 91) * list.length)] as T;
  // Commandos rub themselves with soot.
  const [hide, back, belly] = rank === 'cleavers' ? SOOT : pick(HIDES, 1);
  return {
    hide,
    back,
    belly,
    crest: pick(CRESTS, 2),
    eyes: pick(EYES, 3),
    rag: pick(RAGS, 4),
    rag2: pick(RAGS, 5),
    ears: 0.9 + hash(seed, 6, 91) * 0.25,
    mane: (MANES[rank] ?? 1) * (0.85 + hash(seed, 7, 91) * 0.4),
    bitten: hash(seed, 8, 91) > 0.5 ? 'L' : 'R',
    rank,
    seed,
  };
}

/** The skeleton of a goblin: that of people, with some bones put elsewhere. */
export function goblinRig(): Rig {
  const rig = createRig(SHOULDER);
  for (const [name, at] of Object.entries(MOVED)) {
    const i = rig.index[name] ?? 0;
    const bone = rig.list[i];
    const above = rig.bind[rig.parents[i] ?? 0];
    if (!bone || !above) continue;
    bone.position.set(...at);
    bone.updateMatrix();
    rig.bind[i]?.multiplyMatrices(above, bone.matrix);
  }
  return rig;
}

/** Paints its hide. `back` is how much dark fur a place has, `dirt` how much earth, `pale` how much of the belly. */
type Hide = (
  at: Dab,
  place: {
    readonly back?: number;
    readonly dirt?: number;
    readonly pale?: number;
    readonly light?: number;
  },
) => Rgb;

function hideOf(looks: GoblinLooks): Hide {
  const [skin, fur, belly] = [ramp(looks.hide), ramp(looks.back), ramp(looks.belly)];
  const earth = ramp('#4a3526');
  return (at, { back = 0, dirt = 0, pale = 0, light = 0 }) => {
    const grain = tilingNoise(at.u * 9, at.v * 9, 9, looks.seed & 63) - 0.5;
    const fine = speck(at, 5);
    const value = 0.5 + light + grain * 0.22 + fine * 0.05;
    if (back + grain * 0.8 + fine * 0.14 > 0.55) return tone(fur, value + fine * 0.12, at, 0.1);
    if (dirt + grain * 0.9 + fine * 0.1 > 0.55) return tone(earth, value + 0.04, at, 0.1);
    // Freckles, darker, here and there.
    if (hash(at.x >> 1, at.y >> 1, 17) > 0.985) return tone(skin, value - 0.2, at, 0);
    if (pale + grain * 0.6 > 0.5) return tone(belly, value, at, 0.1);
    return tone(skin, value, at, 0.1);
  };
}

/** The trunk from the crotch to the neck: a hanging belly, thin ribs, and a hump. */
const TRUNK: readonly Ring[] = [
  { y: 0.745, x: 0.05, z: 0.05 },
  { y: 0.79, x: 0.1, z: 0.08, back: 0.085 },
  { y: 0.86, x: 0.104, z: 0.105, back: 0.08 },
  { y: 0.93, x: 0.1, z: 0.122, back: 0.078 },
  { y: 1.0, x: 0.094, z: 0.095, back: 0.09 },
  { y: 1.08, x: 0.112, z: 0.088, back: 0.125 },
  { y: 1.16, x: 0.128, z: 0.082, back: 0.165 },
  { y: 1.23, x: 0.132, z: 0.07, back: 0.178 },
  { y: 1.29, x: 0.105, z: 0.06, back: 0.15 },
  { y: 1.34, x: 0.066, z: 0.056, back: 0.1 },
  { y: 1.4, x: 0.052, z: 0.055, back: 0.07 },
];
/** The ring of the trunk at a height. */
function trunkRing(y: number): Ring {
  const i = Math.max(0, Math.min(TRUNK.length - 2, TRUNK.findIndex((r) => r.y > y) - 1));
  const [a, b] = [TRUNK[i] as Ring, TRUNK[i + 1] as Ring];
  return { ...ringAt(TRUNK, i + Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)))), y };
}
const grown = (ring: Ring, by: number): Ring => ({
  ...ring,
  x: ring.x + by,
  z: ring.z + by,
  back: (ring.back ?? ring.z) + by,
});

/** Sculpts a goblin, part by part. A `share` below 1 uses fewer points. */
export function* sculptGoblin(rig: Rig, looks: GoblinLooks, share = 1): Work<Sculpt> {
  const s = new Sculpt(rig, share);
  const hide = hideOf(looks);
  trunk(s, hide);
  yield;
  limbs(s, hide, BRAWN[looks.rank] ?? 1);
  yield;
  s.within(new Matrix4().makeTranslation(0, JOINT.head, 0), () => {
    head(s, looks, hide);
    ears(s, looks, hide);
  });
  yield;
  crest(s, looks);
  yield;
  rags(s, looks);
  if (looks.rank === 'slinger') sling(s);
  weapons(s, looks.rank, SHOULDER);
  return s;
}

function trunk(s: Sculpt, hide: Hide): void {
  s.loft(TRUNK, {
    around: 16,
    steps: 1,
    hang: hangTorso,
    patch: patch(0.62 * PIXELS.body, 0.66 * PIXELS.body, (at) => {
      // Around it, 0.5 is the front.
      const front = 1 - Math.abs(at.u - 0.5) * 2;
      const ribs =
        slide(0.42, 0.52, at.v) *
        slide(0.86, 0.74, at.v) *
        slide(0.45, 0.6, front) *
        (Math.sin(at.v * 62 + Math.abs(at.u - 0.5) * 9) > 0.3 ? -0.17 : 0.05);
      const spine = front < 0.06 && Math.sin(at.v * 80) > 0 ? 0.14 : 0;
      return hide(at, {
        back: slide(0.42, 0.12, front) * 0.95 * slide(0.02, 0.3, at.v),
        pale: slide(0.66, 0.9, front) * slide(0.75, 0.5, at.v),
        light: ribs + spine + (front - 0.5) * 0.08,
      });
    }),
  });
}

/** Rings of an arm, from the wrist up to the shoulder: thin, with a knob of an elbow and a digger's forearm. */
const ARM: readonly Ring[] = [
  { y: -0.462, x: 0.026, z: 0.032 },
  { y: -0.42, x: 0.031, z: 0.036 },
  { y: -0.35, x: 0.04, z: 0.043, back: 0.046 },
  { y: -0.29, x: 0.036, z: 0.036, back: 0.048 },
  { y: -0.24, x: 0.033, z: 0.028, back: 0.056 },
  { y: -0.2, x: 0.026, z: 0.027, back: 0.036 },
  { y: -0.12, x: 0.026, z: 0.027 },
  { y: -0.04, x: 0.036, z: 0.036 },
  { y: 0.01, x: 0.036, z: 0.036 },
  { y: 0.036, x: 0, z: 0 },
];
/** Rings of a leg, from the ankle up to the hip: a bird's shin, a knob of a knee, a hopper's thigh. */
const LEG: readonly Ring[] = [
  { y: 0.05, x: 0.034, z: 0.036 },
  { y: 0.1, x: 0.029, z: 0.032 },
  { y: 0.2, x: 0.026, z: 0.028, back: 0.032 },
  { y: 0.32, x: 0.031, z: 0.03, back: 0.046 },
  { y: 0.4, x: 0.038, z: 0.044, back: 0.036 },
  { y: 0.45, x: 0.043, z: 0.054, back: 0.036 },
  { y: 0.5, x: 0.044, z: 0.05, back: 0.046 },
  { y: 0.62, x: 0.058, z: 0.062, back: 0.064 },
  { y: 0.74, x: 0.066, z: 0.07, back: 0.07 },
  { y: 0.82, x: 0.05, z: 0.05 },
];
/** Fingers: how far across the palm each starts, how long it is, and how far its claw leans out. */
const FINGERS = [
  [0.036, 0.1, 0.014],
  [0, 0.115, 0],
  [-0.036, 0.096, -0.014],
] as const;
/** Toes, two too many: the way each points, from straight ahead outward, how long it is, and how thick. */
const TOES = [
  [-0.95, 0.125, 0.8],
  [-0.52, 0.17, 0.95],
  [-0.12, 0.205, 1],
  [0.28, 0.195, 0.95],
  [0.68, 0.165, 0.85],
  [1.1, 0.12, 0.75],
] as const;

function limbs(s: Sculpt, hide: Hide, brawn: number): void {
  // Muscle swells between the joints, not at the wrist and the ankle.
  const thick = (rings: readonly Ring[]): Ring[] =>
    rings.map((ring, i) => {
      const by = i === 0 ? 1 : brawn;
      return { ...ring, x: ring.x * by, z: ring.z * by, back: (ring.back ?? ring.z) * by };
    });
  const arm = patch(0.24 * PIXELS.body, 0.5 * PIXELS.body, (at) =>
    // Up the picture: the wrist, black with earth to the elbow, then the shoulder.
    hide(at, {
      back: slide(0.75, 1, at.v) * slide(0.3, 0.05, Math.abs(at.u - 0.5)) * 0.4,
      dirt: slide(0.55, 0.12, at.v) * 0.95,
      light: (at.v > 0.42 && at.v < 0.5 ? 0.1 : 0) - 0.02,
    }),
  );
  const leg = patch(0.32 * PIXELS.body, 0.8 * PIXELS.body, (at) =>
    hide(at, {
      back: slide(0.6, 0.95, at.v) * slide(0.22, 0.5, Math.abs(at.u - 0.5)) * 0.8,
      dirt: slide(0.36, 0.02, at.v),
      light: at.v > 0.46 && at.v < 0.56 && Math.abs(at.u - 0.5) < 0.14 ? 0.1 : 0,
    }),
  );
  const paw = patch(24, 24, (at) =>
    hide(at, { dirt: 0.52 + at.v * 0.1, light: (at.v - 0.5) * 0.2 }),
  );
  const digit = patch(12, 16, (at) =>
    // Knuckles catch the light.
    hide(at, { dirt: 0.5, light: Math.abs(((at.v * 3) % 1) - 0.5) < 0.16 ? 0.14 : -0.04 }),
  );
  const horn = ramp('#cdbd98');
  const claw = patch(
    5,
    10,
    (at) => tone(horn, 0.75 - at.v * 0.5 + (at.x === 2 ? 0.16 : 0), at, 0),
    {
      metal: 0.35,
    },
  );
  for (const side of SIDES) {
    s.within(armSpace(side, SHOULDER), () => {
      s.loft(thick(ARM), { around: 8, hang: hangArm(side), patch: arm });
    });
    s.within(handSpace(side, SHOULDER), () => {
      hand(s, side, paw, digit, claw);
    });
    s.within(legSpace(side), () => {
      s.loft(thick(LEG), { around: 9, hang: hangLeg(side), patch: leg });
      foot(s, side, paw, digit, claw);
    });
  }
}

type Skins = Parameters<Sculpt['ball']>[2]['patch'];

/** A spade of a hand: three long fingers and a thumb, each with a claw as long as itself. */
function hand(s: Sculpt, side: Side, paw: Skins, digit: Skins, claw: Skins): void {
  s.ball([0, -0.042, 0], [0.024, 0.056, 0.055], {
    hang: `hand${side}`,
    around: 8,
    rows: 5,
    patch: paw,
  });
  for (const [across, long, lean] of FINGERS) {
    const joint = -0.124;
    const end = -0.078 - long;
    s.tube(
      [
        [0.002, -0.066, across],
        [0.006, joint, across * 1.25],
        [0, end, across * 1.4 + lean * 0.5],
      ],
      (v) => [0.0155 - v * 0.003, 0.0155 - v * 0.003],
      {
        hang: ([, y]) => {
          const tips = slide(joint + 0.012, joint - 0.012, y);
          return [
            [`fingers${side}`, 1 - tips],
            [`tips${side}`, tips],
          ];
        },
        around: 6,
        rows: 4,
        patch: digit,
      },
    );
    s.tube(
      [
        [0.003, end + 0.012, across * 1.4 + lean * 0.5],
        [0.002, end - 0.05, across * 1.5 + lean],
        [-0.034, end - 0.105, across * 1.55 + lean * 1.4],
      ],
      (v) => [0.013 * (1 - v * 0.9), 0.016 * (1 - v * 0.9)],
      { hang: `tips${side}`, around: 5, rows: 4, patch: claw },
    );
  }
  const [root, joint, end] = THUMB;
  s.tube([[...root], [...joint], [...end]], (v) => [0.017 - v * 0.004, 0.017 - v * 0.004], {
    hang: (_, __, v) => [
      [`thumb${side}`, 1 - slide(0.4, 0.6, v)],
      [`thumbTip${side}`, slide(0.4, 0.6, v)],
    ],
    around: 6,
    rows: 3,
    patch: digit,
  });
  s.tube(
    [
      [...end],
      [end[0] - 0.012, end[1] - 0.034, end[2] + 0.002],
      [end[0] - 0.034, end[1] - 0.056, end[2] - 0.006],
    ],
    (v) => [0.012 * (1 - v * 0.9), 0.013 * (1 - v * 0.9)],
    { hang: `thumbTip${side}`, around: 5, rows: 3, patch: claw },
  );
}

/** A broad foot, far too many toes spread wide with skin between them, and a spur at the heel. */
function foot(s: Sculpt, side: Side, paw: Skins, digit: Skins, claw: Skins): void {
  const hang = `foot${side}`;
  s.ball([0, 0.036, 0.03], [0.05, 0.036, 0.082], { hang, around: 8, rows: 5, patch: paw });
  // The skin between the toes: a fan, nearly flat.
  s.surface(
    10,
    2,
    (u, v) => {
      const way = -0.95 + u * 2.05;
      const far = 0.02 + v * (0.135 - Math.abs(Math.sin(u * 5 * Math.PI)) * 0.03);
      return [Math.sin(way) * far, 0.032 - v * 0.022, 0.03 + Math.cos(way) * far];
    },
    { hang, patch: paw },
  );
  for (const [way, long, thick] of TOES) {
    const [sin, cos] = [Math.sin(way), Math.cos(way)];
    const on = (far: number, y: number): Point => [sin * far, y, 0.02 + cos * far];
    s.tube(
      [on(0.03, 0.045), on(long * 0.6, 0.032), on(long, 0.018)],
      (v) => [(0.0185 - v * 0.004) * thick, (0.02 - v * 0.005) * thick],
      { hang, around: 5, rows: 3, patch: digit },
    );
    s.tube(
      [on(long - 0.012, 0.022), on(long + 0.03, 0.026), on(long + 0.066, 0.004)],
      (v) => [0.012 * (1 - v * 0.88), 0.013 * (1 - v * 0.88)],
      { hang, around: 4, rows: 2, patch: claw },
    );
  }
  s.tube(
    [
      [0, 0.05, -0.02],
      [0, 0.04, -0.07],
      [0, 0.008, -0.1],
    ],
    (v) => [0.016 * (1 - v * 0.8), 0.016 * (1 - v * 0.8)],
    { hang, around: 5, rows: 3, patch: claw },
  );
}

const station = (at: number, wide: number, top: number, bottom: number, square = 2): Station => ({
  at,
  wide,
  lift: (top + bottom) / 2,
  up: (top - bottom) / 2,
  down: (top - bottom) / 2,
  square,
});
/** The skull, from the nape to the nose, measured from the joint of the head. */
const SKULL: readonly Station[] = [
  station(-0.155, 0, 0.1, 0.1),
  station(-0.145, 0.066, 0.17, 0.03),
  station(-0.09, 0.122, 0.236, -0.005),
  station(-0.02, 0.146, 0.262, -0.02),
  station(0.05, 0.15, 0.252, -0.026),
  station(0.105, 0.128, 0.214, -0.012),
  station(0.145, 0.086, 0.164, 0.004),
  station(0.19, 0.052, 0.126, 0.012, 2.2),
  station(0.24, 0.039, 0.105, 0.018, 2.2),
  station(0.275, 0.028, 0.092, 0.03),
  station(0.288, 0, 0.066, 0.066),
];
const CHIN: readonly Station[] = [
  station(-0.01, 0, -0.02, -0.02),
  station(0.01, 0.084, 0.02, -0.04),
  station(0.08, 0.082, 0.02, -0.05),
  station(0.15, 0.05, 0.022, -0.036),
  station(0.2, 0.032, 0.02, -0.022),
  station(0.226, 0, 0.0, 0.0),
];
/** The left eye: its middle, its radius, and how far it looks outward and up. */
const EYE = { at: [0.088, 0.142, 0.092], radius: 0.056, out: 0.5, up: 0.05 } as const;

function head(s: Sculpt, looks: GoblinLooks, hide: Hide): void {
  const shape = hull(SKULL, 2);
  const [ex, ey, ez] = EYE.at;
  const raw = ramp('#8e4a44');
  s.surface(18, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang: 'head',
    patch: patch(shape.girth * PIXELS.head, shape.long * PIXELS.head, (at) => {
      const { p, u } = shape.spot(at);
      const [x, y, z] = p;
      const eye = Math.hypot(Math.abs(x) - ex, y - ey, (z - ez) * 0.7);
      const high = 1 - Math.abs(u - 0.5) * 2;
      // Wrinkles across the snout, and folds under the eyes.
      const fold =
        z > 0.15 && high > 0.5 && Math.sin(z * 260) > 0.35
          ? -0.14
          : eye > 0.072 && eye < 0.08 && y < ey
            ? -0.16
            : 0;
      const scarred = looks.rank === 'chief' && Math.sign(x) === sign(looks.bitten);
      if (scarred) {
        // From where the ear was, past the eye, to the corner of the mouth, which it pulls open.
        const down = (0.2 - y) / 0.2;
        const off = Math.abs(z - 0.03 - down * 0.13 - Math.sin(down * 9) * 0.006);
        if (z > 0.1 && z < 0.22 && y < 0.05 - (0.22 - z) * 0.12) {
          return Math.sin(z * 330) > 0.1 ? [214, 190, 130] : tone(raw, 0.25, at, 0);
        }
        if (down > -0.2 && down < 0.95 && off < 0.011) return tone(ramp('#d89a8a'), 0.7, at, 0.1);
        if (down > -0.2 && down < 0.95 && off < 0.019) return tone(raw, 0.35, at, 0.1);
      }
      // One side of a fire-thrower has been too near its work.
      if (looks.rank === 'pots' && x * sign(looks.bitten) > 0.02 + Math.sin(z * 40) * 0.02) {
        const burnt = tilingNoise(at.u * 7, at.v * 7, 7, 9);
        if (burnt > 0.34)
          return tone(ramp(burnt > 0.62 ? '#4a2c2a' : '#b86a58'), 0.5 + fold, at, 0.15);
      }
      if (z > 0.17 && y < 0.03) return tone(raw, 0.3, at, 0.1);
      return hide(at, {
        back: slide(0.7, 0.95, high) * slide(0.12, 0.0, z) * 0.9 + slide(0.084, 0.06, eye) * 0.8,
        pale: slide(0.5, 0.2, high) * slide(0.0, 0.1, z) * 0.9,
        light: fold,
      });
    }),
    warp: ([x, y, z]) => {
      // A heavy brow over each eye, and a hollow beneath it.
      const brow = Math.max(0, 1 - Math.hypot((Math.abs(x) - 0.085) / 0.07, (y - 0.2) / 0.035));
      return [x, y, z + (z > 0.02 ? brow * 0.035 : 0)];
    },
  });
  s.ball([0, 0.074, 0.282], [0.026, 0.021, 0.02], {
    hang: 'head',
    around: 8,
    rows: 5,
    patch: patch(
      16,
      10,
      (at) => {
        const beside = Math.abs((at.u - 0.5) * 4);
        if (Math.hypot((beside - 0.4) / 0.22, (at.v - 0.45) / 0.2) < 1) return [38, 14, 18];
        return tone(ramp('#b8685e'), 0.5 + at.v * 0.3, at, 0);
      },
      { metal: 0.4 },
    ),
  });
  const ivory = patch(6, 10, (at) => tone(ramp('#d8bc7c'), 0.35 + at.v * 0.45, at, 0), {
    metal: 0.3,
  });
  // Two long digging teeth, curved back and not quite even.
  for (const [x, long] of [
    [0.011, 0.058],
    [-0.011, 0.046],
  ] as const) {
    s.tube(
      [
        [x, 0.036, 0.25],
        [x * 1.05, 0.03 - long * 0.55, 0.256],
        [x * 0.8, 0.03 - long, 0.246],
      ],
      (v) => [0.0105 - v * 0.004, 0.006 - v * 0.004],
      { hang: 'head', around: 5, rows: 3, patch: ivory },
    );
  }
  jaw(s, hide);
  for (const side of SIDES) eye(s, looks, hide, side);
  if (looks.rank === 'slinger') cheeks(s, hide);
}

function jaw(s: Sculpt, hide: Hide): void {
  const shape = hull(CHIN, 2);
  const raw = ramp('#7a3438');
  s.surface(10, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang: 'beard',
    patch: patch(shape.girth * PIXELS.head, shape.long * PIXELS.head, (at) => {
      const high = 1 - Math.abs(at.u - 0.5) * 2;
      return high > 0.72 ? tone(raw, 0.36, at, 0.1) : hide(at, { pale: 0.7, light: -0.06 });
    }),
  });
  // Needles along the lower jaw.
  const ivory = ramp('#d8bc7c');
  s.surface(
    10,
    1,
    (u, v) => {
      const turn = (u - 0.5) * 2;
      return [turn * 0.05, 0.014 + v * 0.03, 0.2 - Math.abs(turn) ** 2 * 0.1];
    },
    {
      hang: 'beard',
      patch: patch(40, 8, (at) => {
        const place = at.u * 10;
        const middle = 1 - Math.abs((place % 1) * 2 - 1);
        const tall = 0.4 + hash(Math.floor(place), 3) * 0.6;
        return at.v > tall * Math.min(1, middle * 1.5) ? null : tone(ivory, 0.5, at, 0);
      }),
    },
  );
}

/** Big, pale, and staring, with a pupil like a pinprick; and a lid that waits inside the head until it shuts. */
function eye(s: Sculpt, looks: GoblinLooks, hide: Hide, side: Side): void {
  const way = sign(side);
  const [x, y, z] = EYE.at;
  const iris = ramp(looks.eyes);
  const cap =
    (radius: number, wide: number) =>
    (u: number, v: number): Point => {
      const [ax, ay] = [(u - 0.5) * 2 * wide, (v - 0.5) * 2 * wide];
      return [
        radius * Math.sin(ax) * Math.cos(ay),
        radius * Math.sin(ay),
        radius * Math.cos(ax) * Math.cos(ay),
      ];
    };
  const space = new Matrix4()
    .makeTranslation(way * x, y, z)
    .multiply(new Matrix4().makeRotationY(way * EYE.out))
    .multiply(new Matrix4().makeRotationX(-EYE.up));
  // An archer aims with one, and has the other shut already.
  if (looks.rank === 'bow' && side === 'L') {
    s.within(space, () => {
      s.surface(8, 8, cap(EYE.radius, 1.35), {
        hang: 'head',
        patch: patch(28, 28, (at) => {
          const line = 0.42 + ((at.u - 0.5) * 2) ** 2 * 0.2;
          return Math.abs(at.v - line) < 0.04
            ? [30, 18, 18]
            : hide(at, { back: at.v > 0.8 ? 0.5 : 0.2, light: at.v > line ? 0.04 : -0.1 });
        }),
      });
    });
    return;
  }
  s.within(space, () => {
    s.surface(8, 8, cap(EYE.radius, 1.35), {
      hang: 'head',
      patch: patch(
        28,
        28,
        (at) => {
          const [ax, ay] = [(at.u - 0.5) * 2, (at.v - 0.5) * 2];
          const far = Math.hypot(ax + way * 0.12, ay);
          // The upper lid slants down toward the nose, which makes it glare.
          const under = 0.5 + way * ax * 0.85 - ay;
          if (under < 0) return hide(at, { back: 0.5, light: -0.04 });
          if (under < 0.09) return [26, 16, 18];
          if (Math.hypot(ax + 0.2, ay - 0.24) < 0.1) return [255, 253, 240];
          if (far < 0.15) return [12, 8, 10];
          if (far < 0.62) {
            const rays = Math.sin(Math.atan2(ay, ax) * 11) * 0.06;
            return tone(iris, 0.72 - far * 0.45 + rays, at, 0.1);
          }
          return far < 0.72 ? [40, 26, 24] : tone(ramp('#6a4038'), 0.3, at, 0);
        },
        { metal: 0.5, glow: 0.3 },
      ),
    });
  });
  s.within(space.clone().premultiply(new Matrix4().makeTranslation(0, 0, -0.03)), () => {
    s.surface(6, 6, cap(EYE.radius * 1.05, 1.2), {
      hang: 'lids',
      patch: patch(20, 20, (at) =>
        Math.abs(at.v - 0.42) < 0.04 ? [30, 18, 18] : hide(at, { back: 0.35, light: -0.08 }),
      ),
    });
  });
}

/** Cheeks full of pebbles, with the shape of each showing through. */
function cheeks(s: Sculpt, hide: Hide): void {
  for (const side of SIDES) {
    const way = sign(side);
    s.ball([way * 0.112, 0.022, 0.082], [0.076, 0.072, 0.088], {
      hang: 'head',
      around: 12,
      rows: 9,
      warp: (p, u, v) => {
        const lump = Math.max(0, Math.sin(u * 19 + 1) * Math.sin(v * 13 + u * 5)) * 0.011;
        return [p[0] + way * lump, p[1] + lump * 0.3, p[2] + lump * 0.4];
      },
      patch: patch(56, 34, (at) => {
        const lump = Math.sin(at.u * 19 + 1) * Math.sin(at.v * 13 + at.u * 5);
        return hide(at, { pale: 0.75, light: lump * 0.16 + (at.v - 0.5) * 0.16 });
      }),
    });
  }
}

function ears(s: Sculpt, looks: GoblinLooks, hide: Hide): void {
  const inside = ramp('#a8604e');
  const rows = 9;
  for (const side of SIDES) {
    const way = sign(side);
    // The warchief has a stump on one side.
    const gone = looks.rank === 'chief' && looks.bitten === side;
    const long = (gone ? 0.1 : 0.4) * looks.ears;
    const path: Point[] = [
      [way * 0.112, 0.14, -0.03],
      [way * (0.112 + long * 0.34), 0.14 + long * 0.26, -0.05],
      [way * (0.112 + long * 0.68), 0.14 + long * 0.46, -0.085],
      [way * (0.112 + long * 0.98), 0.14 + long * 0.5, -0.14],
    ];
    const bitten = looks.bitten === side && !gone;
    s.surface(
      10,
      rows,
      leaf(
        {
          path,
          // Turned over on the left, so that both open forward.
          side: [-0.42, -way * 0.86, -way * 0.1],
          wide: (v) =>
            0.125 * looks.ears * Math.sin(Math.min(1, 0.16 + v * 0.95) * Math.PI) ** 0.75 + 0.004,
          thick: 0.007,
          cup: 0.3,
        },
        rows,
      ),
      {
        closed: true,
        hang: (_, __, v) => [
          ['head', 1 - slide(0.02, 0.24, v)],
          [`lockA${side}`, slide(0.02, 0.24, v)],
        ],
        patch: patch(0.36 * PIXELS.head, long * PIXELS.head, (at) => {
          // Upward is positive on both.
          const across = -way * Math.sin((at.u - 0.5) * Math.PI * 2);
          const ragged = Math.sin(at.v * 37 + looks.seed) * 0.05 + Math.sin(at.v * 71) * 0.04;
          // Its lower edge is frayed, and one ear has a bite out of it.
          if (across < -0.86 + ragged && at.v > 0.3) return null;
          if (bitten && across > 0.1 + Math.abs(at.v - 0.6) * 5.5 + ragged) return null;
          const inner = at.u > 0.25 && at.u < 0.75;
          const veins = Math.sin(across * 9 + Math.sin(at.v * 8) * 1.4) > 0.82 ? -0.18 : 0;
          if (inner && Math.abs(across) < 0.84) {
            return tone(inside, 0.6 - at.v * 0.1 + veins + speck(at, 3) * 0.04, at, 0.15);
          }
          return hide(at, { back: 0.3 + at.v * 0.3, light: veins * 0.5 });
        }),
      },
    );
  }
}

/** How many stiff quills stand in its crest. */
const QUILLS = 20;

/** Bristles from the brow over the hump to the loins. */
function crest(s: Sculpt, looks: GoblinLooks): void {
  const paint = (salt: number): Parameters<typeof fringe>[2]['paint'] => {
    return (clumps) => pelt({ ...clumps, colour: looks.crest, tips: looks.back, wide: 5, salt });
  };
  const singed = looks.rank === 'pots' ? sign(looks.bitten) : 0;
  const hatted = looks.rank === 'fork' || looks.rank === 'drum';
  for (const [i, aside] of [-1, -0.5, 0, 0.5, 1].entries()) {
    // Burnt off, on one side.
    if (singed * aside > 0) continue;
    // Down the back.
    const at = (u: number): Point => {
      const y = 1.33 - u * 0.42;
      return ringPoint(trunkRing(y), Math.PI + aside * 0.26);
    };
    fringe(s, (u) => ({ at: at(u), out: [aside * 0.4, 0, -1], lie: [0, -0.8, -0.1] }), {
      paint: paint(3 + i),
      round: 0.46,
      long: (0.17 - Math.abs(aside) * 0.06) * Math.min(1, looks.mane),
      lift: 1.15 - Math.abs(aside) * 0.4,
      wild: 0.6,
      pieces: 9,
      hang: hangTorso,
    });
    // Over the head, unless there is a hat on it.
    if (hatted) continue;
    const top = hull(SKULL, 2);
    fringe(
      s,
      (u) => {
        const [x, y, z] = top.point(0.5 + aside * 0.06, 0.54 - u * 0.4);
        return {
          at: [x, y + JOINT.head - 0.004, z],
          out: [aside * 0.35, 1, 0],
          lie: [0, 0.1, -0.8],
        };
      },
      {
        paint: paint(9 + i),
        round: 0.24,
        long: (0.18 - Math.abs(aside) * 0.07) * looks.mane,
        lift: 1.2 - Math.abs(aside) * 0.35,
        wild: 0.6,
        pieces: 6,
        hang: 'head',
      },
    );
  }
  if (!hatted) mop(s, looks, singed, paint(21));
  quills(s, looks, hatted, singed);
}

/** Rows of bristles from side to side of the head, so that the crest is thick from the front too. */
function mop(
  s: Sculpt,
  looks: GoblinLooks,
  singed: number,
  paint: Parameters<typeof fringe>[2]['paint'],
): void {
  const top = hull(SKULL, 2);
  for (let row = 0; row < 5; row++) {
    const along = 0.6 - row * 0.1;
    const wide = 0.075 + Math.min(row, 2) * 0.018;
    fringe(
      s,
      (u) => {
        // Burnt off on one side, the rest crowds to the other.
        const aside = singed === 0 ? (u - 0.5) * 2 : -singed * u;
        const [x, y, z] = top.point(0.5 + aside * wide, along);
        return {
          at: [x, y + JOINT.head - 0.006, z],
          out: [aside * 0.55, 0.9, 0],
          lie: [0, 0.1, -0.35 - row * 0.12],
        };
      },
      {
        paint,
        round: 0.14,
        long: (0.115 + (row === 1 || row === 2 ? 0.025 : 0)) * looks.mane,
        lift: 1,
        wild: 0.5,
        pieces: 7,
        hang: 'head',
      },
    );
  }
}

/** Stiff quills that stand up out of the bristles, from between the eyes to the loins. */
function quills(s: Sculpt, looks: GoblinLooks, hatted: boolean, singed: number): void {
  const horn = ramp(looks.crest);
  const paint = patch(5, 16, (at) => tone(horn, 0.3 + at.v * 0.5, at, 0.1));
  const top = hull(SKULL, 2);
  for (let i = 0; i < QUILLS; i++) {
    const share = i / (QUILLS - 1);
    const onHead = share < 0.42;
    if (onHead && hatted) continue;
    const aside = ((i % 3) - 1) * 0.5;
    if (singed * aside > 0) continue;
    const long = (0.13 + hash(looks.seed, i, 47) * 0.09) * looks.mane;
    let at: Point;
    if (onHead) {
      const [x, y, z] = top.point(0.5 + aside * 0.05, 0.56 - (share / 0.42) * 0.4);
      at = [x, y + JOINT.head - 0.01, z];
    } else {
      at = ringPoint(trunkRing(1.34 - ((share - 0.42) / 0.58) * 0.36), Math.PI + aside * 0.24);
    }
    const [up, back] = onHead ? [0.85, -0.55] : [-0.6, -0.75];
    const [x, y, z] = at;
    s.tube(
      [
        at,
        [x + aside * long * 0.3, y + up * long * 0.6, z + back * long * 0.5],
        [x + aside * long * 0.5, y + up * long * 0.8, z + back * long],
      ],
      (v) => [0.009 * (1 - v * 0.9), 0.009 * (1 - v * 0.9)],
      { hang: onHead ? 'head' : hangTorso, around: 4, rows: 2, patch: paint },
    );
  }
}

/** Cloth with holes in it and a ragged lower edge. */
function ragged(colour: string, salt: number): Painter {
  const main = cloth(colour, { folds: 4, depth: 0.7, salt });
  return (at) => {
    const torn = 0.1 + hash(Math.floor(at.x / 3), salt, 7) * 0.24;
    if (at.v < torn) return null;
    if (tilingNoise(at.u * 5, at.v * 5, 5, salt) > 0.87) return null;
    return main(at);
  };
}

function rags(s: Sculpt, looks: GoblinLooks): void {
  const rope = ramp('#8a744a');
  const cord = patch(60, 5, (at) => tone(rope, 0.4 + ((at.x + at.y) % 4 < 2 ? 0.2 : 0), at, 0));
  s.loft(
    [0.846, 0.856, 0.87, 0.88].map((y, i) =>
      grown(trunkRing(y), i === 1 || i === 2 ? 0.016 : 0.002),
    ),
    { around: 12, hang: 'hips', patch: cord },
  );
  // A flap before and one behind, each on a bone that swings.
  for (const [bone, way, wide, low, colour, salt] of [
    ['skirtA0', 0, 0.62, 0.5, looks.rag, 3],
    ['skirtA4', Math.PI, 0.8, 0.44, looks.rag2, 5],
  ] as const) {
    s.surface(
      6,
      5,
      (u, v) => {
        const y = low + (0.868 - low) * v;
        const ring = grown(trunkRing(Math.max(0.84, y)), 0.012 + (1 - v) * 0.02);
        return [...ringPoint({ ...ring, y }, way + (u - 0.5) * 2 * wide)];
      },
      {
        hang: ([, y]) => {
          const loose = slide(0.87, 0.8, y);
          return [
            ['hips', 1 - loose],
            [bone, loose],
          ];
        },
        patch: patch(0.18 * PIXELS.body, (0.868 - low) * PIXELS.body, ragged(colour, salt)),
      },
    );
  }
  dressed(s, looks);
}

/** What each rank wears besides: what it needs, and what it has stolen. */
function dressed(s: Sculpt, looks: GoblinLooks): void {
  const { rank, seed } = looks;
  const head = (work: () => void): void => {
    s.within(new Matrix4().makeTranslation(0, JOINT.head, 0), work);
  };
  if (rank === 'slinger' || rank === 'sickle' || rank === 'bow') shawl(s, looks);
  if (rank === 'digger') treasure(s);
  if (rank === 'sickle' || rank === 'fork') {
    const way = -sign(looks.bitten);
    treasure(s, Math.floor(hash(seed, 12, 91) * 3));
    head(() => {
      // Crow feathers behind one ear, or in the band of the hat.
      for (let i = 0; i < 2; i++) {
        const [x, y, z] = [way * (0.13 - i * 0.02), 0.2 + i * 0.02, -0.04 - i * 0.03];
        feather(s, [x, y, z], [x * 1.3, y + 0.24, z - 0.14 - i * 0.06], 'head', i, 0.03);
      }
    });
  }
  if (rank === 'fork') head(() => strawHat(s));
  if (rank === 'bow') quiver(s);
  if (rank === 'pots') potBelt(s);
  if (rank === 'cleavers') head(() => band(s));
  if (rank === 'drum') {
    head(() => potHelmet(s));
    drum(s);
  }
  if (rank === 'chief') {
    harness(s, (angle, y, out) => ringPoint(grown(trunkRing(y), out), angle));
  }
}

/** A strip of dark cloth around the brow, its ends hanging behind. */
function band(s: Sculpt): void {
  const dark = patch(60, 8, cloth('#5a1f1f', { folds: 3, depth: 0.5, salt: 4 }));
  s.surface(
    16,
    1,
    (u, v) => {
      const angle = (u - 0.5) * Math.PI * 2;
      return [Math.sin(angle) * 0.146, 0.198 + v * 0.032, -0.02 + Math.cos(angle) * 0.142];
    },
    { hang: 'head', closed: true, patch: dark },
  );
  for (const way of [-1, 1]) {
    s.tube(
      [
        [0, 0.21, -0.155],
        [way * 0.04, 0.16, -0.22],
        [way * 0.05, 0.06, -0.25],
      ],
      () => [0.017, 0.003],
      { hang: 'head', around: 4, rows: 3, patch: dark },
    );
  }
}

/** A strip of somebody's blanket around its neck and one shoulder. */
function shawl(s: Sculpt, looks: GoblinLooks): void {
  s.surface(
    14,
    4,
    (u, v) => {
      const angle = u * Math.PI * 2;
      const y = 1.16 + v * 0.18 + Math.sin(angle) * 0.02;
      return [...ringPoint({ ...grown(trunkRing(y), 0.022 + (1 - v) * 0.016), y }, angle)];
    },
    {
      closed: true,
      hang: hangTorso,
      patch: patch(0.7 * PIXELS.body, 0.2 * PIXELS.body, ragged(looks.rag2, 11)),
    },
  );
}

/** What it is proudest of, on a string: a stolen key, or another thing (goblinGear.ts). */
function treasure(s: Sculpt, other?: number): void {
  const string = patch(3, 12, plain('#8a744a', 0.45));
  const brass = patch(6, 8, (at) => tone(ramp('#d0a044'), 0.4 + at.v * 0.4, at, 0), { metal: 0.9 });
  const on = (angle: number, y: number): Point => ringPoint(grown(trunkRing(y), 0.008), angle);
  s.tube(
    [
      on(-2.4, 1.32),
      on(-1.2, 1.29),
      on(-0.4, 1.2),
      on(0, 1.15),
      on(0.4, 1.2),
      on(1.2, 1.29),
      on(2.4, 1.32),
    ],
    () => [0.005, 0.005],
    { hang: hangTorso, around: 4, rows: 12, patch: string },
  );
  const [, , z] = on(0, 1.14);
  if (other !== undefined) {
    keepsake(s, other, [0, 1.15, z]);
    return;
  }
  s.tube(
    [
      [0, 1.14, z + 0.006],
      [0, 1.06, z + 0.016],
    ],
    () => [0.007, 0.006],
    {
      hang: 'chest',
      around: 5,
      rows: 1,
      patch: brass,
    },
  );
  s.block([0.014, 1.07, z + 0.015], [0.014, 0.011, 0.004], { hang: 'chest', patch: brass });
  s.ball([0, 1.15, z + 0.006], [0.022, 0.022, 0.006], {
    hang: 'chest',
    around: 8,
    rows: 4,
    patch: brass,
  });
}

/** The sling: two cords from the hand to a leather pouch with a stone in it; and a bag of more on the hip. */
function sling(s: Sculpt): void {
  const [x, top, z] = [0, JOINT.chest + 0.14, -0.15];
  const cord = patch(3, 20, (at) => tone(ramp('#b09a68'), at.y % 3 ? 0.55 : 0.3, at, 0));
  const hide = ramp('#6e4526');
  for (const aside of [1, -1]) {
    s.tube(
      [
        [x, top, z],
        [x + aside * 0.016, top - 0.24, z],
        [x + aside * 0.03, top - 0.46, z],
      ],
      () => [0.0055, 0.0055],
      {
        hang: ([, y]) => {
          const low = slide(top - 0.22, top - 0.26, y);
          return [
            [SLING[0], 1 - low],
            [SLING[1], low],
          ];
        },
        around: 4,
        rows: 4,
        patch: cord,
      },
    );
  }
  s.surface(
    8,
    4,
    (u, v) => {
      const [a, b] = [(u - 0.5) * Math.PI, (v - 0.5) * 2];
      return [
        x + Math.sin(a) * 0.036,
        top - 0.48 - Math.cos(a) * 0.03 * (1 - b * b * 0.5),
        z + b * 0.034,
      ];
    },
    { hang: SLING[1], patch: patch(14, 10, (at) => tone(hide, 0.4 + speck(at, 2) * 0.1, at)) },
  );
  s.ball([x, top - 0.48, z], [0.026, 0.024, 0.026], {
    hang: SLING[2],
    around: 6,
    rows: 4,
    flat: true,
    patch: patch(6, 6, (at) => tone(ramp('#8d8a86'), 0.45 + at.v * 0.3, at, 0)),
  });
  s.ball([0.128, 0.79, 0.03], [0.046, 0.07, 0.056], {
    hang: 'hips',
    around: 8,
    rows: 6,
    patch: patch(30, 24, (at) => {
      const lump = Math.sin(at.u * 25) * Math.sin(at.v * 14);
      return tone(hide, 0.42 + lump * 0.14 + (at.v > 0.8 ? 0.16 : 0), at);
    }),
  });
}
