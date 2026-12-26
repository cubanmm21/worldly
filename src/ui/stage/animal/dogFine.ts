/**
 * A finely sculpted dog: a trunk with a deep chest and a tucked belly, a
 * thick neck, legs whose shoulders and thighs grow out of the trunk and
 * taper through elbow, wrist, stifle, and hock to paws with toes and claws,
 * a tail, and a collar with a tied bow. The head is in dogFace.ts. Dogs
 * whose looks ask for the "fine" sculpt are made here; the others in
 * dogModel.ts.
 *
 * It is its own file because it is a second, complete way to sculpt a dog,
 * as long as the first, and each can be read and tuned alone.
 *
 * Depends on: three.js, core/animals.ts, dogCoat.ts, dogFace.ts, dogForm.ts,
 * dogRig.ts, wolfFur.ts, figure (fur, paint, sculpt), work.ts.
 */
import { Matrix4, Vector3 } from 'three';
import type { DogLooks } from '../../../core/animals';
import { clumped, fringe, toward } from '../figure/fur';
import { plain, ramp, tone, type Painter } from '../figure/paint';
import { patch, type Hang, type Patch, type Point, type Sculpt } from '../figure/sculpt';
import type { Work } from '../work';
import { fineCoat, type Coat, type Place } from './dogCoat';
import { sculptFace } from './dogFace';
import {
  chain,
  fineness,
  hill,
  hull,
  limb,
  painted,
  slide,
  type Form,
  type Joint,
  type Station,
} from './dogForm';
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
  type Wild,
} from './dogRig';
import { wolfMane } from './wolfFur';

/** Pixels per metre on the body and legs of a small dog (see `fineness`). */
const PIXELS = 250;
/** How high the wrist is, as a share of the height of the shoulder: the same as in dog.ts. */
const WRIST = 0.08;
/** How many points go around the trunk, the neck, and a leg. */
const AROUND = { trunk: 18, neck: 14, leg: 10 } as const;
/** How far up and down the neck the collar sits (0 at the skull, 1 in the chest), and how wide it is. */
const COLLAR = { at: 0.6, wide: 0.055 } as const;
/** Where around the neck the bow is tied: 0.5 is under the chin, more is toward the left. */
const BOW_AT = 0.6;

/** The clumps of a long coat, in pixels. */
const FURRY = { long: 14, wide: 6 } as const;
/** The shorter fur on its legs. */
const SLEEK = { long: 10, wide: 4, depth: 0.5 } as const;
/** The rings of a ruff: where down the neck each grows, how long its fur is in skull radii, and how far it stands off. */
const RUFF = { rings: [0.24, 0.42, 0.6, 0.76], long: 0.62, lift: 0.45 } as const;
/** The breeches: where down the leg they grow, how long in skull radii, and how far they stand off. */
const BREECHES = { along: [0.12, 0.46], long: 0.5, lift: 0.5 } as const;
/** The plume of a bushy tail: how many rings of fur, how long against the thickness of the tail, and how far they stand off. */
const PLUME = { rings: 7, long: 1.7, lift: 0.42 } as const;

/** A wolf against a dog: how deep its belly is behind the ribs, how much fuller its neck, the size of its paws for its legs, and how thick its tail. */
const WOLF_TUCK = 0.8;
const WOLF_NECK = 0.24;
const WOLF_PAW = 0.86;
const WOLF_BRUSH = 1.35;

/** A patch the size of a form's surface. */
const skin = (form: Form, painter: Painter, pixels: number): Patch =>
  patch(form.girth * pixels, form.long * pixels, painter);

/** Pixels per metre on the body of this dog. */
const pixelsOf = (d: DogSize): number => PIXELS * fineness(d.shoulder);

/** Sculpts a whole dog finely, part by part. */
export function* sculptFine(s: Sculpt, looks: BeastLooks, d: DogSize): Work {
  const coat = fineCoat(looks);
  const long = looks.fur === 'long';
  yield* trunk(s, coat, d, long, looks.wild);
  yield* neck(s, coat, d, long, looks.wild);
  for (const front of [true, false]) yield* legs(s, looks, coat, d, front);
  tail(s, looks, coat, d);
  yield;
  yield* sculptFace(s, looks, coat, d);
  if (looks.collar) collar(s, looks.collar, d);
}

/** The trunk: rump, loin, tucked belly, ribs, deep chest, and forechest. */
function* trunk(s: Sculpt, coat: Coat, d: DogSize, long: boolean, wild?: Wild): Work {
  // A wolf's belly is drawn up behind its ribs.
  const tuck = wild ? WOLF_TUCK : 1;
  const back = -d.half - d.deep * 0.72;
  const front = d.half + d.deep * 0.62;
  const ring = (t: number, wide: number, up: number, down: number, lift: number): Station => ({
    at: back + (front - back) * t,
    wide: d.wide * wide,
    up: d.deep * up,
    down: d.deep * down,
    lift: d.middle + d.deep * lift,
  });
  const body = hull(
    [
      ring(0, 0, 0, 0, 0.3),
      ring(0.02, 0.44, 0.32, 0.4, 0.24),
      ring(0.1, 0.84, 0.72, 0.8, 0.08),
      ring(0.25, 0.94, 0.8, 0.88 * tuck, 0.02),
      ring(0.43, 0.87, 0.78, 0.7 * tuck, 0),
      ring(0.62, 1, 0.84, 0.98, 0),
      ring(0.8, 1.04, 0.9, 1.1, -0.02),
      ring(0.92, 0.84, 0.82, 0.98, -0.04),
      ring(0.995, 0.4, 0.38, 0.46, -0.08),
      ring(1.012, 0, 0, 0, -0.08),
    ],
    2,
  );
  const chest: Point = [0, d.middle - d.deep * 0.56, front];
  const fur: Painter = (at) => {
    const { p, u } = body.spot(at);
    const along = (p[2] - back) / (front - back);
    const high = Math.max(0, Math.min(1, (p[1] - d.middle + d.deep) / (d.deep * 2)));
    // One small pale spot low on the chest, and grey wisps around it.
    const spot = p[2] > d.half ? 1 - Math.hypot(p[0], p[1] - chest[1]) / (d.deep * 0.22) : 0;
    return coat(
      {
        part: 'body',
        high,
        along,
        // Streaks run down the sides, leaning back toward the belly.
        grain: [p[2] + p[1] * 0.4, u * body.girth],
        grey: slide(0.88, 0.98, along) * (1 - slide(0.4, 0.7, high)) * 0.2,
        spot: wild ? 0 : spot,
        left: p[0] > 0,
        // The hollow of the flank, and shade between the legs.
        light: -0.07 * hill(along, 0.43, 0.14) * hill(high, 0.3, 0.3),
      },
      at,
    );
  };
  s.surface(AROUND.trunk, body.rows, body.point, {
    closed: true,
    rise: body.rise,
    hang: ([, , z]) => trunkAt(d, z),
    patch: yield* painted(skin(body, long ? clumped(fur, FURRY) : fur, pixelsOf(d)), s.far),
  });
  if (wild) wolfMane(s, coat, d, body, wild.shaggy);
  yield;
}

/** The cross-sections of the neck from the skull down into the chest; `grow` widens them, for a collar. */
function neckJoints(d: DogSize, grow = 0): Joint[] {
  const [ny, nz] = neckRoot(d);
  const [hy, hz] = headAt(d);
  const k = d.skull;
  const at = (t: number): readonly [number, number] => [ny + (hy - ny) * t, nz + (hz - nz) * t];
  const joint = (
    [y, z]: readonly [number, number],
    wide: number,
    fore: number,
    aft: number,
  ): Joint => ({
    y,
    z,
    wide: wide * (1 + grow) + grow * k * 0.2,
    fore: fore * (1 + grow) + grow * k * 0.2,
    aft: aft * (1 + grow) + grow * k * 0.2,
  });
  return [
    joint(at(1.05), k * 0.6, k * 0.62, k * 0.6),
    joint(at(0.8), k * 0.76, k * 0.8, k * 0.72),
    joint(at(0.42), k * 0.82, k * 0.9, k * 0.76),
    joint([ny - d.deep * 0.16, nz - d.deep * 0.08], d.wide * 0.8, d.deep * 0.86, d.deep * 0.62),
    joint(
      [d.middle + d.deep * 0.16, d.half - d.deep * 0.42],
      d.wide * 0.8,
      d.deep * 0.8,
      d.deep * 0.6,
    ),
  ];
}

/** The neck: short and thick, fuller at the throat. */
function* neck(s: Sculpt, coat: Coat, d: DogSize, long: boolean, wild?: Wild): Work {
  const shape = limb(neckJoints(d, wild ? WOLF_NECK : 0), 2);
  const fur: Painter = (at) => {
    const { u, v } = shape.spot(at);
    const high = Math.abs(u - 0.5) * 2;
    return coat(
      {
        part: 'neck',
        high,
        along: v,
        grain: [v * shape.long, u * shape.girth],
        grey: (1 - slide(0.2, 0.5, high)) * 0.55,
        // Shade under the jaw.
        light: -0.1 * (1 - slide(0.1, 0.5, high)) * (1 - slide(0.2, 0.6, v)),
      },
      at,
    );
  };
  s.surface(AROUND.neck, shape.rows, shape.point, {
    closed: true,
    rise: shape.rise,
    hang: (_, __, v) => chain(['head', 'neck', 'chest'], slide(0.12, 0.4, v) + slide(0.5, 0.9, v)),
    patch: yield* painted(
      skin(shape, long ? clumped(fur, { ...FURRY, toward: 'end' }) : fur, pixelsOf(d)),
      s.far,
    ),
  });
  if (long) ruff(s, coat, d, shape, wild?.shaggy);
  yield;
}

/** The ruff of a long coat: rings of fur down the neck, longest at the throat, over the collar and the chest. */
function ruff(s: Sculpt, coat: Coat, d: DogSize, shape: Form, shaggy = 1): void {
  for (const [i, v] of RUFF.rings.entries()) {
    const bones = chain(['head', 'neck', 'chest'], slide(0.12, 0.4, v) + slide(0.5, 0.9, v));
    const middle = mid(shape.point(0, v), shape.point(0.5, v));
    fringe(
      s,
      (u) => {
        const at = shape.point(u, v);
        return { at, out: toward(middle, at), lie: toward(at, shape.point(u, v + 0.14)) };
      },
      {
        paint: (clumps) =>
          clumped(
            (at) =>
              coat(
                {
                  part: 'neck',
                  high: Math.abs(at.u - 0.5) * 2,
                  along: v,
                  grain: [v * shape.long, at.u * shape.girth],
                },
                at,
              ),
            { ...clumps, salt: 30 + i },
          ),
        round: shape.girth,
        long: d.skull * RUFF.long * shaggy,
        lift: RUFF.lift,
        pieces: 14,
        closed: true,
        hang: () => bones,
      },
    );
  }
}

/** The breeches of a long coat: fur that stands out behind the thighs. */
function breeches(s: Sculpt, coat: Coat, d: DogSize, shape: Form, hang: Hang, shaggy = 1): void {
  const [from, to] = BREECHES.along;
  for (const [i, aside] of [-0.3, 0.3].entries()) {
    fringe(
      s,
      (u) => ({
        // Behind the leg, a little to each side.
        at: shape.point(0.75 + aside * 0.14, from + (to - from) * u),
        out: [-aside, 0, -1],
        lie: [0, -0.75, -0.35],
      }),
      {
        paint: (clumps) =>
          clumped(
            (at) =>
              coat(
                {
                  part: 'leg',
                  high: 0.6,
                  along: from + (to - from) * at.u,
                  grain: [at.u * 0.1, 0],
                },
                at,
              ),
            { ...clumps, salt: 40 + i },
          ),
        round: shape.long * (to - from),
        long: d.skull * BREECHES.long * shaggy,
        lift: BREECHES.lift,
        pieces: 5,
        hang,
      },
    );
  }
}

/** The point halfway between two. */
const mid = (a: Point, b: Point): Point => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
  (a[2] + b[2]) / 2,
];

/** Both front legs, or both hind legs. One shape and one picture serve a pair, mirrored. */
function* legs(s: Sculpt, looks: BeastLooks, coat: Coat, d: DogSize, front: boolean): Work {
  // Half the thickness of a leg at its thickest, and half the width of a paw.
  const t = d.wide * 0.36 + 0.006;
  const paw = t * (looks.wild ? WOLF_PAW : 0.72);
  const top = d.middle + d.deep * 0.5;
  const lean = -d.apart * 0.4;
  const [hip, knee, hock, toe] = hindRest(d);
  if (!hip || !knee || !hock || !toe) return;
  const home = front ? d.half : -d.half;
  const elbow = d.shoulder - d.front[0];
  const wrist = d.shoulder * WRIST;
  const between = (a: number, b: number, at: number): number => a + (b - a) * at;
  // Where the foot stands: under the wrist, or at the hind toe.
  const stand = home + (front ? 0 : toe[1]);
  const foot: Joint[] = [
    { y: paw * 0.62, z: stand + paw * 0.12, wide: paw * 0.86, fore: paw * 0.7, aft: paw * 0.66 },
    { y: paw * 0.2, z: stand + paw * 0.16, wide: paw * 0.74, fore: paw * 0.6, aft: paw * 0.56 },
    { y: paw * 0.04, z: stand + paw * 0.16, wide: 0, fore: 0, aft: 0 },
  ];
  const joints: Joint[] = front
    ? [
        { y: top, z: home - d.deep * 0.16, x: lean, wide: t * 0.5, fore: t * 0.9, aft: t * 0.9 },
        {
          y: d.shoulder + d.front[0] * 0.06,
          z: home - t * 0.1,
          x: lean * 0.25,
          wide: t * 0.76,
          fore: t * 1.3,
          aft: t * 1.45,
        },
        {
          y: between(d.shoulder, elbow, 0.56),
          z: home,
          wide: t * 0.78,
          fore: t * 1.02,
          aft: t * 1.32,
        },
        // The point of the elbow stands out behind.
        { y: elbow, z: home, wide: t * 0.66, fore: t * 0.78, aft: t * 1.04 },
        {
          y: between(elbow, wrist, 0.22),
          z: home + t * 0.06,
          wide: t * 0.6,
          fore: t * 0.72,
          aft: t * 0.68,
        },
        { y: between(elbow, wrist, 0.66), z: home, wide: t * 0.45, fore: t * 0.48, aft: t * 0.47 },
        // The wrist is a little knuckled in front.
        { y: wrist + paw * 0.6, z: home, wide: t * 0.41, fore: t * 0.47, aft: t * 0.41 },
        ...foot,
      ]
    : [
        { y: top, z: home + t * 0.2, x: lean, wide: t * 0.5, fore: t, aft: t },
        {
          y: hip[0],
          z: home + knee[1] * 0.2,
          x: lean * 0.2,
          wide: t * 0.82,
          fore: t * 1.7,
          aft: t * 1.5,
        },
        {
          y: between(hip[0], knee[0], 0.55),
          z: home + knee[1] * 0.62,
          wide: t * 0.86,
          fore: t * 1.42,
          aft: t * 1.62,
        },
        // The stifle, with the joint just behind the front of the knee.
        { y: knee[0], z: home + knee[1] - t * 0.3, wide: t * 0.7, fore: t * 0.94, aft: t * 1.2 },
        {
          y: between(knee[0], hock[0], 0.52),
          z: home + between(knee[1], hock[1], 0.52),
          wide: t * 0.56,
          fore: t * 0.54,
          aft: t * 0.86,
        },
        // The point of the hock stands out behind. From here down the leg runs a
        // little ahead of its bone: when the dog sits, that is what keeps it on the
        // ground and not in it.
        { y: hock[0], z: home + hock[1] + t * 0.3, wide: t * 0.44, fore: t * 0.44, aft: t * 0.66 },
        {
          y: between(hock[0], 0, 0.5),
          z: home + between(hock[1], toe[1], 0.5) + t * 0.38,
          wide: t * 0.4,
          fore: t * 0.4,
          aft: t * 0.4,
        },
        { y: paw * 1.1, z: stand + t * 0.42, wide: t * 0.42, fore: t * 0.42, aft: t * 0.42 },
        ...foot,
      ];
  // The seam of the picture runs down the inside of the leg.
  const shape = limb(joints, 2, 0.25);
  const fur: Painter = (at) => {
    const { p, u, v } = shape.spot(at);
    const low = 1 - slide(paw * 1.2, paw * 2.6, p[1]);
    const place: Place = {
      part: low > 0.5 ? 'paw' : 'leg',
      high: Math.abs(((u + 0.5) % 1) - 0.5) * 2,
      along: v,
      // Streaks wind around the leg.
      grain: [v * shape.long + u * shape.girth * 0.35, u * shape.girth],
      // Tawnier down the lower leg, and dark at the foot.
      warm: 0.16 * hill(p[1], d.shoulder * 0.42, d.shoulder * 0.3) - low * 0.4,
      light: (p[1] / d.shoulder - 0.5) * 0.12,
    };
    return coat(place, at);
  };
  const long = looks.fur === 'long';
  const worn = yield* painted(
    skin(shape, long ? clumped(fur, { ...SLEEK, toward: 'end' }) : fur, pixelsOf(d)),
    s.far,
  );
  const horn = patch(
    3,
    4,
    plain(looks.coat === 'brindle' || looks.wild ? '#231c1c' : '#d8ccb8', 0.5),
    {
      metal: 0.3,
    },
  );
  const toeSkin = patch(8, 8, (at) =>
    coat({ part: 'paw', high: at.v, along: 1, grain: [at.x * 0.004, at.y * 0.004] }, at),
  );
  for (const leg of LEGS.filter((name) => name.startsWith('F') === front)) {
    const side = leg.endsWith('L') ? 1 : -1;
    const names = front
      ? ['chest', `upper${leg}`, `lower${leg}`, `paw${leg}`]
      : ['rump', `upper${leg}`, `lower${leg}`, `paw${leg}`, `toe${leg}`];
    const soft = t * 0.7;
    // Which bones move a point, by its height: each joint bends over about the thickness of the leg.
    const hang: Hang = ([, y]) => {
      const cut = (height: number, reach: number): number =>
        1 - slide(height - reach, height + reach, y);
      const place = front
        ? cut(d.shoulder + d.front[0] * 0.2, d.front[0] * 0.3) +
          cut(elbow, soft) +
          cut(wrist + paw * 0.3, soft * 0.5)
        : cut(hip[0] + d.hind[0] * 0.12, d.hind[0] * 0.32) +
          cut(knee[0], soft * 1.2) +
          cut(hock[0], soft * 0.8) +
          cut(paw * 0.7, paw * 0.4);
      return chain(names, place);
    };
    s.within(
      new Matrix4()
        .makeTranslation(side * d.apart, 0, 0)
        .multiply(new Matrix4().makeScale(side, 1, 1)),
      () => {
        s.surface(AROUND.leg, shape.rows, shape.point, {
          closed: true,
          rise: shape.rise,
          hang,
          patch: worn,
        });
        if (long && !front) breeches(s, coat, d, shape, hang, looks.wild?.shaggy);
        toes(s, paw, stand, names[names.length - 1] ?? 'body', toeSkin, horn);
      },
    );
    yield;
  }
}

/** Four toes with a claw each, ahead of the foot: the middle two reach further. */
function toes(s: Sculpt, paw: number, stand: number, hang: string, fur: Patch, horn: Patch): void {
  for (let i = 0; i < 4; i++) {
    const across = (i - 1.5) / 1.5;
    const outer = Math.abs(across) > 0.5;
    const x = across * paw * 0.66;
    const z = stand + paw * (outer ? 0.6 : 0.9);
    s.ball([x, paw * 0.35, z], [paw * 0.27, paw * 0.35, paw * 0.52], {
      hang,
      around: 6,
      rows: 4,
      patch: fur,
    });
    const tip = z + paw * 0.42;
    s.tube(
      [
        [x + across * paw * 0.03, paw * 0.3, tip],
        [x + across * paw * 0.05, paw * 0.1, tip + paw * 0.2],
      ],
      (v) => [paw * 0.1 * (1 - v * 0.75), paw * 0.1 * (1 - v * 0.75)],
      { hang, around: 3, rows: 1, patch: horn },
    );
  }
}

/** The tail: bushy for a long coat, a tapering whip for a short one. */
function tail(s: Sculpt, looks: BeastLooks, coat: Coat, d: DogSize): void {
  const [y, z] = tailRoot(d);
  const bushy = looks.fur === 'long';
  const thick = d.skull * (bushy ? 0.34 * (looks.wild ? WOLF_BRUSH : 1) : 0.19);
  const link = d.tail / TAIL_LINKS;
  const path = Array.from({ length: TAIL_LINKS + 2 }, (_, i): Point => [0, y, z + link * (1 - i)]);
  const round = thick * Math.PI * 2;
  const hang: Hang = ([, , pz]) => {
    const place = (z - pz) / link;
    if (place < 0) return [['rump', 1]];
    const i = Math.min(TAIL_LINKS - 1, Math.floor(place));
    return chain(
      [`tail${i}`, `tail${Math.min(TAIL_LINKS - 1, i + 1)}`],
      slide(0.6, 1.2, place - i),
    );
  };
  const fur: Painter = (at) =>
    coat(
      {
        part: 'tail',
        high: 1 - Math.abs(at.u - 0.5) * 2,
        along: at.v,
        grain: [at.v * d.tail * 1.2, at.u * round],
      },
      at,
    );
  s.tube(
    path,
    (v) => {
      const thin = looks.tailBend === undefined ? 0.85 : 0.45;
      const size = bushy ? 0.55 + Math.sin(v * Math.PI) * 0.65 : 1.2 - v * thin;
      return [thick * size, thick * size];
    },
    {
      hang,
      patch: patch(
        round * pixelsOf(d),
        d.tail * 1.2 * pixelsOf(d),
        bushy ? clumped(fur, { ...FURRY, toward: 'end' }) : fur,
      ),
      around: 8,
      rows: 9,
    },
  );
  if (!bushy) return;
  // A plume: rings of fur, each lying over the next, longest in the middle.
  const whole = link * (TAIL_LINKS + 1);
  for (let i = 0; i < PLUME.rings; i++) {
    const v = 0.12 + (0.84 * i) / (PLUME.rings - 1);
    const size = thick * (0.45 + Math.sin(v * Math.PI) * 0.6);
    const long = thick * PLUME.long * (0.6 + Math.sin(v * Math.PI) * 0.6);
    fringe(
      s,
      (u) => {
        const angle = (u - 0.5) * Math.PI * 2;
        const out: Point = [Math.sin(angle), Math.cos(angle), 0];
        return {
          at: [out[0] * size, y + out[1] * size, z + link - whole * v],
          out,
          lie: [0, 0, -1],
        };
      },
      {
        paint: (clumps) =>
          clumped(
            (at) =>
              coat(
                {
                  part: 'tail',
                  high: 1 - Math.abs(at.u - 0.5) * 2,
                  along: v,
                  grain: [v * whole, at.u * round],
                },
                at,
              ),
            { ...clumps, wide: 6, salt: 50 + i },
          ),
        round,
        long,
        lift: PLUME.lift,
        pieces: 8,
        closed: true,
        hang,
      },
    );
  }
}

/** A collar around the neck, with a bow tied under the chin to one side, and a tag. */
function collar(s: Sculpt, worn: NonNullable<DogLooks['collar']>, d: DogSize): void {
  const k = d.skull;
  const [under, over] = [limb(neckJoints(d, -0.01), 2), limb(neckJoints(d, 0.07), 2)];
  const [low, high] = [COLLAR.at + COLLAR.wide, COLLAR.at - COLLAR.wide];
  const band = ramp(worn.colour);
  const brass = ramp('#d0a044');
  // Four rings: in at the bottom edge, out, up, and in again, so that the band has thickness.
  s.surface(16, 3, (u, v) => (v < 0.2 || v > 0.8 ? under : over).point(u, v < 0.5 ? low : high), {
    closed: true,
    hang: 'neck',
    patch: patch(over.girth * pixelsOf(d), 6, (at) => {
      // A brass stud now and then, and a lighter edge.
      if (at.y === 3 && at.x % 16 === 8) return tone(brass, 0.8, at, 0);
      return tone(band, 0.36 + at.v * 0.22 + (at.y === 5 ? 0.12 : 0), at, 0.2);
    }),
  });
  const middle = (low + high) / 2;
  const spot = (u: number, v = middle): Vector3 => new Vector3(...over.point(u, v));
  if (worn.bow) {
    // A space on the collar: X along the band, Y up the neck, Z out from it.
    const at = spot(BOW_AT);
    const across = spot(BOW_AT + 0.02)
      .sub(spot(BOW_AT - 0.02))
      .normalize();
    const up = spot(BOW_AT, high).sub(spot(BOW_AT, low)).normalize();
    const out = new Vector3().crossVectors(across, up).normalize();
    if (out.dot(at.clone().sub(spot(BOW_AT + 0.5))) < 0) out.negate();
    s.within(new Matrix4().makeBasis(across, up, out).setPosition(at), () => {
      bow(s, worn.bow ?? worn.colour, k);
    });
  }
  if (worn.tag) {
    const at = spot(0.5, low);
    const enamel = ramp(worn.tag);
    s.ball([at.x, at.y - k * 0.2, at.z + k * 0.04], [k * 0.14, k * 0.16, k * 0.04], {
      hang: 'neck',
      around: 8,
      rows: 5,
      patch: patch(6, 6, (dab) => tone(enamel, 0.4 + dab.v * 0.45, dab, 0), { metal: 0.6 }),
    });
  }
}

/** The sizes of a bow, as shares of the skull: a wing's length, its height at the end and at the knot, and how puffed it is. */
const BOW = { long: 0.66, tall: 0.3, pinch: 0.1, puff: 0.1 } as const;

/** A bow of cloth: two puffed wings pinched into a knot. Sculpted lying on the band, which runs along X. */
function bow(s: Sculpt, colour: string, k: number): void {
  const silk = ramp(colour);
  const cloth: Painter = (at) => {
    // The face that shows is the middle of the picture; creases fan out from the knot.
    const up = Math.sin((at.u - 0.5) * Math.PI * 2);
    const crease = Math.abs(Math.abs(up) - 0.42 - at.v * 0.2) < 0.09 && at.v < 0.62;
    const weave = at.x % 4 === 1 || at.y % 4 === 2;
    const value = 0.52 + up * 0.14 + at.v * 0.1 - (crease ? 0.24 : 0) - (weave ? 0.07 : 0);
    return tone(silk, value, at, 0.2);
  };
  const worn = patch(22, 14, cloth);
  for (const side of [1, -1] as const) {
    s.surface(
      8,
      6,
      (u, v) => {
        const angle = (u - 0.5) * Math.PI * 2;
        // Closed to a point at the knot and rounded off at the far end.
        const full = v === 0 ? 0 : 1 - slide(0.82, 1, v) * (v === 1 ? 1 : 0.35);
        const tall = (BOW.pinch + (BOW.tall - BOW.pinch) * slide(0, 0.6, v)) * k * full;
        const thick = BOW.puff * k * (0.5 + 0.5 * Math.sin(Math.min(1, v * 1.15) * Math.PI)) * full;
        return [
          side * v * BOW.long * k,
          Math.sin(angle) * tall,
          // The wings lie back along the neck.
          BOW.puff * k * (0.8 - v * v * 1.6) + Math.cos(angle) * thick,
        ];
      },
      { closed: true, hang: 'neck', patch: worn },
    );
  }
  s.ball([0, 0, BOW.puff * k], [k * 0.12, k * 0.15, k * 0.11], {
    hang: 'neck',
    around: 6,
    rows: 4,
    patch: patch(5, 6, (at) => tone(silk, 0.4 + at.v * 0.3 - (at.y % 3 === 0 ? 0.1 : 0), at, 0.1)),
  });
}
