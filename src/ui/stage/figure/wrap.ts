/**
 * Lays flat models around a body. Armour from Blender (tools/blender/plate.py)
 * is modelled as if the body were unrolled: X runs around it, Y up it, and Z
 * off it, in metres. Each function here takes such a point to where it belongs
 * on this wearer, over whatever they already wear, so one suit fits everyone.
 *
 * Depends on: body.ts, sculpt.ts, skeleton.ts (types).
 */
import {
  armRing,
  bustAt,
  footRing,
  hipReach,
  legRing,
  offArm,
  offSkin,
  palmRing,
  torsoAt,
  type Measures,
} from './body';
import { ringPoint, type Point, type Ring } from './sculpt';

/** Takes a point of a flat model to its place on a body. */
export type Wrap = (point: Point) => Point;

/** The same wrap, some metres further off the body. */
export const lifted =
  (wrap: Wrap, off: number): Wrap =>
  ([x, y, z]) =>
    wrap([x, y, z + off]);

/** How far one radian around each part reaches in the flat models, in metres, as in plate.py. */
const TURN = { torso: 0.14, arm: 0.055, leg: 0.07, foot: 0.05 } as const;

/** Steel spans both sides of a chest in one curve, however thin it is, in metres; and it is shaped flatter than the body. */
const STIFF = { from: 0.03, share: 0.85 } as const;

/** Around the trunk. X is 0 at the front. */
export function aroundTrunk(m: Measures): Wrap {
  return ([x, y, z]) => {
    const [px, py, pz] = ringPoint(torsoAt(m, y, z), x / TURN.torso);
    const front = Math.max(0, Math.cos(x / TURN.torso));
    // Eased in from the sides, so that no fold runs down the flank.
    const chest = bustAt(m, px, y, Math.max(STIFF.from, offSkin(m, z))) * STIFF.share;
    return [px, py, pz + chest * Math.min(1, front * 3)];
  };
}

/**
 * Around the hips and over the skirts worn beneath, from `top` down. `turn` moves
 * it round, in radians. `least` is how far it spreads at least for each metre
 * below the hips: widely for hoops of steel, less for what hangs.
 */
export function aroundHips(m: Measures, top: number, turn = 0, least = 0.2): Wrap {
  const spread = Math.max(m.spread, least);
  return ([x, y, z]) => {
    const high = top + y;
    const base = torsoAt(m, Math.max(high, 0.87), z);
    const low = Math.max(0, 0.93 - high);
    const wide = Math.max(base.x, base.x + (hipReach(m) + z - base.x) * Math.min(1, low / 0.06));
    const out = low * spread;
    const ring = { ...base, y: high, x: wide + out, z: base.z + out };
    return ringPoint({ ...ring, back: (base.back ?? base.z) + out }, turn + x / TURN.torso);
  };
}

/** Around the neck, from the collarbones (Y 0) up. */
export function aroundNeck(m: Measures, low: number): Wrap {
  return ([x, y, z]) => {
    const up = Math.max(0, Math.min(1, y / 0.045));
    // Wide where it rests on the chest, then upright.
    const flare = (1 - up) * (1 - up);
    const size = 0.6 + 0.4 * m.neck;
    const ring: Ring = {
      y: low + y,
      x: 0.079 * size + flare * 0.05 + z,
      z: 0.076 * size + flare * 0.034 + z,
      back: 0.08 * size + flare * 0.032 + z,
    };
    return ringPoint(ring, x / TURN.torso);
  };
}

/** Around an arm, in arm space. X is 0 on the side away from the body, `turn` moves it back. */
export function aroundArm(m: Measures, down = 0, turn = 0): Wrap {
  return ([x, y, z]) => {
    const at = down - y;
    return ringPoint(armRing(m, at, offArm(m) + z), Math.PI / 2 + turn + x / TURN.arm);
  };
}

/** Where the cap over a shoulder begins to close, how high it then reaches, and the length of its curve, in metres. */
const DOME = { from: 0.012, high: 0.056, curve: 0.092 } as const;

/** Over the shoulder joint, in arm space: around the arm below, closing to a dome above. */
export function overShoulder(m: Measures): Wrap {
  return ([x, y, z]) => {
    const bend = (Math.max(0, y - DOME.from) / DOME.curve) * (Math.PI / 2) * 0.97;
    const { x: wide, z: deep } = armRing(m, 0.05, offArm(m));
    const shut = Math.cos(bend);
    const height = Math.min(y, DOME.from) + (DOME.high + z) * Math.sin(bend);
    const ring = { y: height, x: (wide + z) * shut, z: (deep * 1.06 + z) * shut };
    return ringPoint(ring, Math.PI / 2 + x / TURN.arm);
  };
}

/** Around a leg, in leg space. X is 0 at the front. `at` is the height of Y 0. */
export function aroundLeg(m: Measures, at = 0, turn = 0): Wrap {
  return ([x, y, z]) => ringPoint(legRing(m, at + y, z), turn + x / TURN.leg);
}

/** On the back of the hand, in hand space. X runs across it, and Y up from the knuckles. */
export function onHand(m: Measures, knuckles: number, grow: number): Wrap {
  return ([x, y, z]) => {
    const ring = palmRing(m, y - knuckles, grow + z);
    const across = Math.max(-0.98, Math.min(0.98, x / 0.047));
    return ringPoint(ring, Math.acos(across));
  };
}

/** Over a foot, in leg space. X runs over it from side to side, and Y from heel to toe. */
export function overFoot(grow: number): Wrap {
  return ([x, y, z]) => {
    const { half, high, middle } = footRing(y);
    const angle = x / TURN.foot;
    const lift = Math.cos(angle);
    const off = grow + z;
    return [
      middle + Math.sin(angle) * (half + off),
      Math.max(0.004, (0.35 + 0.65 * Math.max(0, lift) + 0.3 * Math.min(0, lift)) * (high + off)),
      y + off * Math.max(-1, Math.min(1, (y - 0.06) / 0.1)),
    ];
  };
}
