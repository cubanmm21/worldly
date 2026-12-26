/**
 * Lying on the ground, going down, and getting up again. There are three ways to
 * lie: on the back, on the front, and on the right side, propped on an elbow.
 * Going down and getting up are keys between those and standing.
 *
 * The trunk is laid exactly on the ground afterwards (rest.ts), so the heights of
 * the hips here are only about right.
 *
 * Depends on: keys.ts, poseKit.ts, stance.ts, skeleton.ts.
 */
import { movement, type Key, type Movement, type Triple } from './keys';
import { plant, type Moment } from './poseKit';
import { JOINT, SIDES, type Side } from './skeleton';
import type { Stance } from './stance';

/** How somebody lies: on the back, on the front, or on the right side. */
export type Form = 'back' | 'front' | 'side';
/** How much is left in them: only knocked over, badly hurt, or dead. */
export type Left = 'prone' | 'downed' | 'dead';

/** How much higher a hand is that lies under a shield, whose edges curve down, in metres. */
const UNDER_SHIELD = 0.045;

/** Holds a hand to a place on or above the ground. */
function brace(
  out: Stance,
  side: Side,
  spot: Triple,
  thumb: Triple,
  elbow: Triple,
  curl: number,
  shield = false,
): void {
  const arm = out.arms[side];
  arm.brace = 1;
  arm.spot.set(...spot);
  if (shield) arm.spot.y += UNDER_SHIELD;
  arm.thumb.set(...thumb);
  arm.elbow.set(...elbow);
  // A shield lies face up.
  arm.face.set(0, 1, 0);
  arm.curl = curl;
}

/** Puts a foot, given outwards, above the ground, and forward, hanging loose from the shin. */
function rest(out: Stance, side: Side, foot: Triple, knee: Triple, pitch = 0.3, limp = 1): void {
  const leg = out.legs[side];
  leg.foot.set(...foot);
  leg.knee.set(...knee);
  leg.pitch = pitch;
  leg.limp = limp;
  leg.yaw = 0.25;
}

/** Writes how somebody lies. */
export function lie(out: Stance, now: Moment, form: Form, left: Left): void {
  plant(out);
  out.lying = 1;
  const alive = left !== 'dead';
  const pace = left === 'prone' ? 2.4 : 1.7;
  const breath = alive ? Math.sin(now.time * pace + now.self * 6) : 0;
  // No two lie quite alike.
  const lean = now.self - 0.5;
  const grip = (side: Side): number => {
    const holds = (side === 'R' ? now.main : now.off) !== 'empty';
    return holds ? (alive ? 1 : 0.7) : 0.3;
  };
  for (const side of SIDES) out.arms[side].face.set(0, 1, 0);

  if (form === 'back') {
    out.tilt.set(-Math.PI / 2, 0, 0);
    out.hips.set(0, 0.12 - JOINT.pelvis, -0.36);
    if (alive) {
      // Propped on both elbows, one knee up, looking at whoever did it.
      out.twist.set(0.62 + breath * 0.02, 0, lean * 0.1);
      out.look.set(0.5, 0, 0);
      brace(out, 'R', [0.3, 0.075, -0.5], [-0.25, 0.1, 1], [0.45, -0.4, -1], grip('R'));
      brace(
        out,
        'L',
        [0.3, 0.075, -0.52],
        [-0.25, 0.1, 1],
        [0.45, -0.4, -1],
        grip('L'),
        now.off === 'shield',
      );
      rest(out, 'L', [0.15, JOINT.ankle, 0.08], [0.25, 1, 0.3], 0, 0);
      rest(out, 'R', [0.2, 0.075, 0.27], [0.5, 1, 0.1], -0.1, 1);
      return;
    }
    out.twist.set(0, 0, lean * 0.25);
    out.look.set(-0.06, 0.75 * (lean > 0 ? 1 : -1), 0.1);
    brace(out, 'R', [0.52, 0.075, -0.62 + lean * 0.2], [0.7, 0, 0.6], [0.4, -0.7, -0.6], grip('R'));
    brace(
      out,
      'L',
      [0.42, 0.075, -1.0],
      [-0.1, 0, -1],
      [0.8, -0.5, 0.2],
      grip('L'),
      now.off === 'shield',
    );
    rest(out, 'L', [0.2, 0.075, 0.3], [0.6, 1, 0], 0.25);
    rest(out, 'R', [0.24, 0.075, 0.12], [1, 0.45, 0], 0.35);
  } else if (form === 'front') {
    out.tilt.set(Math.PI / 2, 0, 0);
    out.hips.set(0, 0.12 - JOINT.pelvis, 0.2);
    rest(out, 'L', [0.15, 0.085, -0.49], [0.6, -0.3, 0.1], 1.4);
    rest(out, 'R', [0.22, 0.085, -0.4], [1, 0.05, 0.1], 1.4);
    if (alive) {
      // Pushing up on the forearms, head raised.
      out.twist.set(-0.5 + breath * 0.02, 0, lean * 0.1);
      out.look.set(-0.55, 0, 0);
      brace(out, 'R', [0.22, 0.075, 0.86], [-0.5, 0.05, 1], [1, -0.6, -0.5], grip('R'));
      brace(
        out,
        'L',
        [0.22, 0.075, 0.84],
        [-0.5, 0.05, 1],
        [1, -0.6, -0.5],
        grip('L'),
        now.off === 'shield',
      );
      return;
    }
    out.twist.set(0, 0, lean * 0.2);
    out.look.set(-0.05, 1.05 * (lean > 0 ? 1 : -1), 0);
    brace(out, 'R', [0.36, 0.075, 0.92], [-0.2, 0, 1], [1, -0.1, -0.2], grip('R'));
    brace(
      out,
      'L',
      [0.36, 0.075, 0.24],
      [0.3, 0, -1],
      [1, 0.3, 0],
      grip('L'),
      now.off === 'shield',
    );
  } else {
    out.tilt.set(0, -0.35, Math.PI / 2);
    out.hips.set(-0.05, 0.15 - JOINT.pelvis, 0.02);
    // The under leg is drawn up a little; the upper one rests in front of it.
    rest(out, 'R', [-0.44, 0.055, -0.12], [0.3, 0.05, 1], 0.4);
    rest(out, 'L', [0.4, 0.09, 0.2], [0.1, 0.12, 1], 0.4);
    if (alive) {
      // Up on the right elbow, the other hand pressed on the wound, sinking and starting again.
      const sink = Math.max(0, Math.sin(now.time * 0.5 + now.self * 9)) ** 3;
      out.twist.set(0.28 + breath * 0.03, 0.05, -0.62 + sink * 0.22);
      out.look.set(0.12 + sink * 0.3, 0.1, -0.35 + sink * 0.5);
      out.mouth = breath > 0.2 ? 1 : 0;
      brace(out, 'R', [0.42, 0.05, 0.34], [0.35, 0.05, 1], [0.55, -1, -0.4], grip('R'));
      if (now.off === 'shield') {
        brace(out, 'L', [-0.24, 0.09, 0.44], [-0.3, 0, 1], [0.4, 1, 0.2], 1);
        return;
      }
      const { L } = out.arms;
      L.hand.set(-0.14, -0.29, 0.17);
      L.thumb.set(-0.8, 0.5, 0.2);
      L.elbow.set(0.9, -0.3, -0.2);
      L.face.set(0.5, 0, 1);
      L.curl = now.off === 'empty' ? 0.25 : 1;
      return;
    }
    out.twist.set(0.15, 0.25, 0.05);
    out.look.set(0.15, 0.2, 0.3);
    brace(out, 'R', [0.6, 0.075, 0.3], [0.7, 0, 0.7], [0.2, -0.3, -1], grip('R'));
    brace(
      out,
      'L',
      [-0.3, 0.05, 0.36],
      [-0.8, 0, 0.6],
      [0.1, 1, 0.3],
      grip('L'),
      now.off === 'shield',
    );
  }
  out.lids = 1;
}

/** On both knees, toes on the ground. */
const KNEELING: Pick<Key, 'hips' | 'footL' | 'footR'> = {
  hips: [0, -0.385, 0.1],
  footL: { at: [0.11, 0, -0.38], pitch: 1.25, limp: 0, knee: [0.15, -0.2, 1] },
  footR: { at: [0.12, 0, -0.4], pitch: 1.25, limp: 0, knee: [0.15, -0.2, 1] },
};

/** From standing to the ground: thrown on the back, thrown forward, or folding up. */
const FALLS: Readonly<Record<Form, Movement>> = {
  back: movement(1.05, 0.52, [
    {
      at: 0.12,
      hips: [0, -0.1, -0.09],
      tilt: [-0.26, -0.2, 0],
      twist: [0.35, 0, 0],
      look: [0.35, 0.1, 0],
      R: { hand: [0.12, -0.08, 0.36], thumb: [0.2, 0.9, 0.3], brace: 0 },
      L: { hand: [0.12, -0.04, 0.38], brace: 0 },
      footL: { step: [0, 0, 0] },
      mouth: 1,
      lids: 1,
      lying: 0,
    },
    {
      at: 0.32,
      hips: [0, -0.4, -0.3],
      tilt: [-0.8, -0.1, 0],
      twist: [0.4, 0, 0],
      look: [0.5, 0, 0],
      R: { hand: [0.26, 0.08, 0.28], thumb: [0.6, 0.8, 0.1], brace: 0 },
      L: { hand: [0.26, 0.1, 0.28], brace: 0 },
      footL: { step: [0, 0.12, 0.1], pitch: -0.4, limp: 0 },
      footR: { step: [0, 0, 0.02], pitch: -0.1, limp: 0 },
      lying: 0,
    },
    {
      at: 0.52,
      hips: [0, -0.72, -0.38],
      tilt: [-Math.PI / 2, 0, 0],
      twist: [0.05, 0, 0],
      look: [-0.1, 0, 0],
      R: { hand: [0.34, 0.1, 0.18], brace: 0.2 },
      L: { hand: [0.34, 0.12, 0.18], brace: 0.2 },
      footL: { at: [0.17, 0.3, 0.2], limp: 0.6 },
      footR: { at: [0.17, 0.12, 0.2], limp: 0.4 },
      lying: 1,
      mouth: 0,
    },
  ]),
  front: movement(1.1, 0.62, [
    {
      at: 0.12,
      hips: [0, -0.08, 0.1],
      tilt: [0.16, -0.1, 0],
      twist: [-0.35, 0, 0],
      look: [-0.35, 0, 0],
      R: { hand: [0.26, -0.18, 0.1], brace: 0 },
      L: { hand: [0.26, -0.12, 0.1], brace: 0 },
      mouth: 1,
      lying: 0,
    },
    {
      at: 0.36,
      hips: [0, -0.37, 0.16],
      tilt: [0.42, 0, 0],
      twist: [0.12, 0, 0],
      look: [-0.3, 0, 0],
      R: { hand: [0.06, -0.06, 0.4], thumb: [0.4, 0.3, 0.9], brace: 0 },
      L: { hand: [0.04, -0.06, 0.4], brace: 0 },
      footL: { at: [0.12, 0, -0.24], pitch: 1.1, limp: 0 },
      footR: { at: [0.13, 0, -0.3], pitch: 1.2, limp: 0 },
      lying: 0,
    },
    {
      at: 0.62,
      hips: [0, -0.72, 0.22],
      tilt: [Math.PI / 2, 0, 0],
      twist: [-0.1, 0, 0],
      look: [-0.3, 0, 0],
      R: { brace: 1 },
      L: { brace: 1 },
      footL: { at: [0.15, 0.1, -0.44], limp: 1 },
      footR: { at: [0.2, 0.05, -0.38], limp: 1 },
      lying: 1,
      mouth: 0,
    },
  ]),
  side: movement(1.5, 0.98, [
    {
      at: 0.2,
      hips: [0, -0.13, -0.02],
      tilt: [0.16, -0.2, 0],
      twist: [0.42, 0, 0],
      look: [0.3, 0.1, 0],
      R: { hand: [0.1, -0.33, 0.2], thumb: [0.3, -0.2, 0.9], brace: 0 },
      L: { hand: [-0.1, -0.28, 0.18], thumb: [-0.8, 0.5, 0.2] },
      footL: { step: [0, 0, 0], pitch: 0 },
      footR: { pitch: 0.3 },
      mouth: 1,
      lying: 0,
    },
    {
      at: 0.5,
      ...KNEELING,
      tilt: [0.06, -0.1, 0],
      twist: [0.36, 0, 0.05],
      look: [0.4, 0, 0.1],
      R: { hand: [0.14, -0.38, 0.14], thumb: [0.4, -0.1, 0.9], brace: 0 },
      L: { hand: [-0.13, -0.29, 0.17] },
      lying: 0,
    },
    {
      at: 0.66,
      hips: [-0.03, -0.41, 0.08],
      tilt: [0.05, -0.15, 0.14],
      twist: [0.34, 0, 0.12],
      look: [0.42, 0, 0.2],
      footL: { at: [0.11, 0, -0.38], pitch: 1.25, limp: 0 },
      footR: { at: [0.12, 0, -0.4], pitch: 1.25, limp: 0 },
      R: { brace: 0 },
      lying: 0,
    },
    {
      at: 0.98,
      hips: [-0.1, -0.7, 0.04],
      tilt: [0, -0.3, Math.PI / 2],
      twist: [0.2, 0, -0.15],
      look: [0.2, 0, 0.25],
      R: { brace: 1 },
      footL: { limp: 1 },
      footR: { limp: 1 },
      lying: 1,
      mouth: 0,
    },
  ]),
};

/** From the ground to standing. */
const RISES: Readonly<Record<Form, Movement>> = {
  back: movement(1.25, 0.9, [
    {
      at: 0.34,
      hips: [0, -0.68, -0.3],
      tilt: [-0.7, 0, 0],
      twist: [0.6, 0.15, 0],
      look: [0.2, 0, 0],
      R: { brace: 1, spot: [0.3, 0.05, -0.52] },
      L: { brace: 0, hand: [0.05, -0.2, 0.34] },
      footL: { at: [0.14, 0, 0.08], limp: 0 },
      footR: { at: [0.16, 0, -0.04], limp: 0, pitch: 0.2, knee: [0.4, 0.6, 1] },
      lying: 0.6,
    },
    {
      at: 0.66,
      hips: [0, -0.42, -0.1],
      tilt: [0.42, -0.2, 0],
      twist: [0.35, 0, 0],
      look: [-0.5, 0.2, 0],
      R: { brace: 0, hand: [0.1, -0.34, 0.2] },
      L: { brace: 0, hand: [0.05, -0.28, 0.26] },
      footL: { step: [0, 0, 0], limp: 0 },
      footR: { step: [0, 0, 0], limp: 0, pitch: 0.6, knee: [0.4, 0, 1] },
      lying: 0,
    },
  ]),
  front: movement(1.3, 0.95, [
    {
      at: 0.36,
      hips: [0, -0.5, 0.02],
      tilt: [0.95, 0, 0],
      twist: [0.05, 0, 0],
      look: [-0.6, 0, 0],
      R: { brace: 1, spot: [0.23, 0.06, 0.46], elbow: [0.6, 0.2, -1] },
      L: { brace: 1, spot: [0.23, 0.06, 0.46], elbow: [0.6, 0.2, -1] },
      footL: { at: [0.12, 0.02, -0.36], pitch: 1.2, limp: 0, knee: [0.2, -0.1, 1] },
      footR: { at: [0.13, 0, -0.42], pitch: 1.25, limp: 0, knee: [0.2, -0.1, 1] },
      lying: 0,
    },
    {
      at: 0.74,
      hips: [0, -0.4, 0.0],
      tilt: [0.4, -0.15, 0],
      twist: [0.3, 0, 0],
      look: [-0.5, 0.15, 0],
      R: { brace: 0, hand: [0.1, -0.34, 0.2] },
      L: { brace: 0, hand: [0.03, -0.24, 0.28] },
      footL: { step: [0, 0, 0], pitch: 0, limp: 0 },
      footR: { step: [0, 0, -0.05], pitch: 1.1, limp: 0, knee: [0.3, -0.1, 1] },
      lying: 0,
    },
  ]),
  side: movement(1.45, 1.05, [
    {
      at: 0.42,
      hips: [-0.02, -0.52, 0.04],
      tilt: [0.35, -0.3, 0.55],
      twist: [0.2, 0, -0.2],
      look: [0.1, 0, -0.2],
      R: { brace: 1, spot: [0.36, 0.05, 0.36], elbow: [0.8, 0.2, -0.6] },
      footL: { at: [0.11, 0, -0.34], pitch: 1.1, limp: 0.2, knee: [0.15, -0.2, 1] },
      footR: { at: [0.12, 0, -0.38], pitch: 1.2, limp: 0.2, knee: [0.15, -0.2, 1] },
      lying: 0,
    },
    {
      at: 0.8,
      hips: [0, -0.39, 0.02],
      tilt: [0.3, -0.15, 0],
      twist: [0.32, 0, 0],
      look: [-0.35, 0.1, 0],
      R: { brace: 0, hand: [0.1, -0.34, 0.2] },
      footL: { step: [0, 0, 0], pitch: 0, limp: 0 },
      footR: { step: [0, 0, -0.05], pitch: 1.1, limp: 0, knee: [0.3, -0.1, 1] },
      lying: 0,
    },
  ]),
};

/** The movement of falling so that somebody ends up lying in a form. */
export const fallTo = (form: Form): Movement => FALLS[form];
/** The movement of getting up from a form. */
export const riseFrom = (form: Form): Movement => RISES[form];
