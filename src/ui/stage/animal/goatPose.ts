/**
 * How a goat holds itself: a `Stance` of a few numbers (how far it lies down,
 * how low its neck is, where it looks, what its ears and jaw do), and where
 * its four feet are. `bend` turns that into the angles of its bones. Feet are
 * told where to stand and the legs follow, so nothing slides.
 *
 * Depends on: figure/skeleton.ts (types), dogRig.ts (bending two bones), goatRig.ts.
 */
import type { Rig } from '../figure/skeleton';
import { bend as bendJoint } from './dogRig';
import { GOAT, GOAT_LEGS, type GoatLeg, type Joint2 } from './goatRig';

/** What a goat does with its body, apart from its feet. Angles are in radians. */
export interface Stance {
  /** How far its front and its hind part lie on the ground, 0 to 1. */
  lieFront: number;
  lieHind: number;
  /** How far the body stands above its usual height, in metres, and how it tips and leans. */
  rise: number;
  pitch: number;
  roll: number;
  /** The neck: 0 upright, 1 with the mouth in the grass, below 0 stretched up. */
  neck: number;
  /** Where the head looks, from straight ahead, how it nods, and how it is cocked. */
  turn: number;
  nod: number;
  cock: number;
  /** The lower jaw: how far open, and how far to the side. */
  open: number;
  grind: number;
  /** Ears: above 0 forward and up, below 0 hanging back. */
  earL: number;
  earR: number;
  tail: number;
  wag: number;
  /** How far its eyes are shut, 0 to 1. */
  shut: number;
}

/** A goat that stands and looks ahead. */
export const atEase = (): Stance => ({
  lieFront: 0,
  lieHind: 0,
  rise: 0,
  pitch: 0,
  roll: 0,
  neck: 0,
  turn: 0,
  nod: 0,
  cock: 0,
  open: 0,
  grind: 0,
  earL: 0,
  earR: 0,
  tail: 0,
  wag: 0,
  shut: 0,
});

/** Where a foot is, from where it stands at rest under the body: aside, up, and ahead, in metres; and how it is folded. */
export interface Foot {
  x: number;
  y: number;
  z: number;
  fold: number;
}

/** Four feet at rest. */
export const feetAtRest = (): Record<GoatLeg, Foot> => ({
  HL: { x: 0, y: 0, z: 0, fold: 0 },
  FL: { x: 0, y: 0, z: 0, fold: 0 },
  HR: { x: 0, y: 0, z: 0, fold: 0 },
  FR: { x: 0, y: 0, z: 0, fold: 0 },
});

/** How far shoulders and hips sink when it lies, in metres. */
const LIES = { front: 0.32, hind: 0.325 } as const;
/** How far down the chest goes to reach the grass, and how knees stay a little soft. */
const REACHES = 0.075;
const SOFT = 0.012;
/** The turn of the lower and the upper half of the neck, and of the head, for a mouth in the grass. */
const GRAZES = { neck: 1.5, neck2: 0.72, head: -1.42 } as const;
/** How a turn of the head is shared out. */
const SHARE = { neck: 0.34, neck2: 0.36, head: 0.4 } as const;
/** Where knees and feet lie when it rests, from shoulder and hip: height and forward. */
const FOLDED = {
  front: [
    [-0.185, 0.185],
    [-0.012, -0.2],
    [0, -0.03],
  ],
  hind: [
    [-0.12, 0.14],
    [-0.085, -0.215],
    [-0.012, 0.185],
    [0, 0.03],
  ],
} as const satisfies Record<string, readonly Joint2[]>;
/** How far knees are spread when it lies, in radians. */
const SPREAD = { front: 0.16, hind: 0.42 } as const;
/** How far a lid is turned back into the skull while the eye is open, and how far down it comes to shut, in radians. */
const LID = { open: -0.62, shut: 1.4 } as const;

/** The angle of a bone seen from the side: 0 is straight up, a quarter turn ahead. */
const slant = (y: number, z: number): number => Math.atan2(z, y);
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const blend = (a: number, b: number, t: number): number => a + wrap(b - a) * t;

/** How long the bones of a leg are, and how they lie at rest. */
const bonesOf = (joints: readonly Joint2[]): { long: number; rest: number }[] =>
  joints.slice(1).map(([y, z], i) => {
    const [ay, az] = joints[i] ?? [0, 0];
    return { long: Math.hypot(y - ay, z - az), rest: slant(y - ay, z - az) };
  });
const LEG = { front: bonesOf(GOAT.front), hind: bonesOf(GOAT.hind) } as const;

/** Bends the bones of a goat into a stance on its four feet. Matrices are left to the caller. */
export function bend(rig: Rig, stance: Stance, feet: Readonly<Record<GoatLeg, Foot>>): void {
  const bone = (name: string): (typeof rig.list)[number] =>
    // Safe: the names here are those of goatRig.ts.
    rig.list[rig.index[name] ?? 0] as (typeof rig.list)[number];
  const { lieFront, lieHind, neck, turn } = stance;
  const low = Math.max(0, neck) * REACHES * (1 - lieFront);
  const front = lieFront * LIES.front + low + SOFT;
  const hind = lieHind * LIES.hind + SOFT;
  const half = GOAT.front[0][1];
  const pitch = stance.pitch + Math.atan2(front - hind, half * 2);
  const drop = (front + hind) / 2 - stance.rise;
  const body = bone('body');
  body.position.y = GOAT.middle - drop;
  body.rotation.set(pitch, 0, stance.roll);
  bone('chest').rotation.set(0, turn * 0.08, 0);

  const down = Math.max(0, neck);
  // A lying goat has no far way to the grass, and an upright neck leans back a little.
  const reach = down * (1 - lieFront * 0.25);
  const up = Math.min(0, neck);
  bone('neck').rotation.set(
    reach * GRAZES.neck + up * 0.3 - pitch * 0.7,
    turn * SHARE.neck * (1 - down * 0.6),
    turn * SHARE.neck * down * -0.5,
    'YXZ',
  );
  bone('neck2').rotation.set(
    reach * GRAZES.neck2 + up * 0.2,
    turn * SHARE.neck2 * (1 - down * 0.6),
    0,
    'YXZ',
  );
  bone('head').rotation.set(
    GOAT.nose + reach * GRAZES.head - up * 0.42 + stance.nod,
    turn * SHARE.head,
    stance.cock,
    'YXZ',
  );
  bone('jaw').rotation.set(stance.open * 0.3, stance.grind * 0.12, stance.grind * 0.1);
  bone('jaw').position.x = stance.grind * 0.006;
  bone('beard').rotation.set(
    -(GOAT.nose + reach * 0.5) * 0.7 - stance.nod * 0.5,
    0,
    stance.grind * 0.12,
  );
  // Ears hang a little; forward they also rise, and back they droop.
  for (const [name, side, ear] of [
    ['earL', 1, stance.earL],
    ['earR', -1, stance.earR],
  ] as const) {
    bone(name).rotation.set(0, side * -0.62 * ear, side * (0.12 + 0.3 * ear - 0.25), 'YZX');
  }
  for (const [name, side] of [
    ['lidL', 1],
    ['lidR', -1],
  ] as const) {
    // About the line along the face, since the eyes look to the sides.
    bone(name).rotation.set(0, 0, -side * (LID.open + stance.shut * (LID.shut - LID.open)));
  }
  bone('tail').rotation.set(0.35 - stance.tail * 0.6, stance.wag * 0.5, stance.wag * 0.6);

  for (const leg of GOAT_LEGS) {
    const isFront = leg.startsWith('F');
    const side = leg.endsWith('L') ? 1 : -1;
    const lies = isFront ? lieFront : lieHind;
    const joints: readonly Joint2[] = isFront ? GOAT.front : GOAT.hind;
    const bones = isFront ? LEG.front : LEG.hind;
    const folded: readonly Joint2[] = isFront ? FOLDED.front : FOLDED.hind;
    const [ty, tz] = joints[0] ?? [0, 0];
    // Where the shoulder or hip has gone with the body.
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
    const [oy, oz] = [ty - GOAT.middle, tz];
    const top: Joint2 = [GOAT.middle - drop + oy * cos - oz * sin, oy * sin + oz * cos];
    const foot = feet[leg];
    const fetlock = joints[joints.length - 1] ?? [0, 0];
    const goal: Joint2 = [fetlock[0] + foot.y, fetlock[1] + foot.z];
    const angles: number[] = [];
    if (isFront) {
      const [upper, lower] = [bones[0]?.long ?? 0, bones[1]?.long ?? 0];
      const far = Math.hypot(goal[0] - top[0], goal[1] - top[1]);
      const most = (upper + lower) * 0.998;
      const end: Joint2 =
        far > most
          ? [top[0] + ((goal[0] - top[0]) * most) / far, top[1] + ((goal[1] - top[1]) * most) / far]
          : goal;
      const knee = bendJoint(top, end, upper, lower, 1);
      angles.push(
        slant(knee[0] - top[0], knee[1] - top[1]),
        slant(end[0] - knee[0], end[1] - knee[1]),
      );
    } else {
      const cannon = bones[2] ?? { long: 0, rest: 0 };
      // The heel comes up as the foot trails behind, and folds as it swings.
      const lean = cannon.rest + foot.z * -1.1 + foot.fold * 0.7;
      const hock: Joint2 = [
        goal[0] - Math.cos(lean) * cannon.long,
        goal[1] - Math.sin(lean) * cannon.long,
      ];
      const [upper, lower] = [bones[0]?.long ?? 0, bones[1]?.long ?? 0];
      const knee = bendJoint(top, hock, upper, lower, 1);
      angles.push(
        slant(knee[0] - top[0], knee[1] - top[1]),
        slant(hock[0] - knee[0], hock[1] - knee[1]),
        lean,
      );
    }
    // A bone turns by how its angle differs from the one at rest, less what those above it turned.
    let above = pitch;
    angles.forEach((angle, i) => {
      const laid = folded[i] ?? [0, 0];
      const wanted = blend(angle, slant(laid[0], laid[1]), lies);
      const turned = wrap(wanted - (bones[i]?.rest ?? 0));
      const joint = bone(`${leg}${i}`);
      joint.rotation.set(wrap(turned - above), 0, 0, 'ZXY');
      if (i === 0) {
        const spread = isFront ? SPREAD.front : SPREAD.hind;
        joint.rotation.z = side * lies * spread + foot.x * 1.9 - stance.roll;
      }
      above = turned;
    });
    // Hooves stay flat on the ground, trail while they swing, and point back or ahead at rest.
    const hoof = blend(foot.fold * 1.1, isFront ? 2.4 : -1.25, lies);
    bone(`${leg}${angles.length}`).rotation.set(wrap(hoof - above), 0, 0);
  }
}
