/**
 * A knight's suit of plate: body, legs, shoes, and gauntlets. The plates come
 * from Blender (tools/blender/plate.py) and are laid around the wearer here.
 * Where a joint bends there are several narrow plates, each stiff and turning
 * a little further than the last, with mail showing in the gaps, as on a real one.
 *
 * Depends on: body.ts, models.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts,
 * wrap.ts.
 */
import { Matrix4 } from 'three';
import { feet, hands, hangSkirt, hangTorso, leggings } from '../body';
import { partsOf } from '../models';
import { cloth, leather, near, ramp, tone, touched, type Painter } from '../paint';
import { pick, type Piece } from '../piece';
import type { Point, Sculpt, Weights } from '../sculpt';
import { armSpace, handSpace, JOINT, legSpace, SIDES, UPPER_ARM } from '../skeleton';
import {
  aroundArm,
  aroundHips,
  aroundLeg,
  aroundNeck,
  aroundTrunk,
  onHand,
  overFoot,
  overShoulder,
  type Wrap,
} from '../wrap';

const MODEL = 'model.plate';
const HIDE = '#5a3a24';
const MIRROR = new Matrix4().makeScale(-1, 1, 1);

/** Makes a half on the left, and the same on the right. */
function twice(s: Sculpt, make: () => void): void {
  make();
  s.within(MIRROR, make);
}

/** The same wrap, some metres further off the body. */
const lifted =
  (wrap: Wrap, off: number): Wrap =>
  ([x, y, z]) =>
    wrap([x, y, z + off]);

/** Bones that share a stiff plate between them: every point the same. */
const shared =
  (...weights: Weights): (() => Weights) =>
  () =>
    weights;

/** Hides layers of an arm or leg that lie wholly under plates. */
const hide = (s: Sculpt, around: string, low: number, high: number): void => {
  s.cover({ around, thick: () => Infinity }, low, high);
};

/** The plates over a shoulder: the narrow ones below its cap, how far down, and how much they turn with the arm. */
const LAMES = [
  { down: 0.066, turn: 0.84, off: 0.0075 },
  { down: 0.092, turn: 0.95, off: 0.0045 },
] as const;
/** How far the cap stands off, over the narrow plates. */
const CAP_OFF = 0.011;
/** How much the cap itself turns with the arm; the rest stays with the chest. */
const CAP_TURNS = 0.62;
/** Tops of the hoops around the hips, and how far each stands off, in metres. */
const HOOPS = [
  { top: 0.914, off: 0.001 },
  { top: 0.875, off: 0.0045 },
  { top: 0.836, off: 0.008 },
] as const;
/** Where the plates over the thighs hang: height, and turn from the front in radians. */
const TASSET = { top: 0.856, turn: 0.56, off: 0.012 } as const;

/** Body, shoulders, and arms. */
export const plate: Piece = {
  colours: ['#aab2ba', '#e2c078', HIDE],
  bulk: 0.018,
  flare: 0.1,
  hips: 0.04,
  *make({ sculpt: s, body: m, covered }, colours) {
    const put = partsOf(s, MODEL, [pick(colours, 0), pick(colours, 1), colours[2] ?? HIDE]);
    const trunk = aroundTrunk(m);
    hide(s, 'torso', 0.9, 1.19);
    hide(s, 'neck', 1.27, 1.42);
    twice(s, () => {
      put('back', hangTorso, trunk);
      put('breast', hangTorso, lifted(trunk, 0.004));
      put('plackart', hangTorso, lifted(trunk, 0.0075));
      for (const { top, off } of HOOPS) {
        put('hoop', 'hips', lifted(aroundHips(m, top), off));
      }
      const tasset = lifted(aroundHips(m, TASSET.top, TASSET.turn), TASSET.off);
      const weights = hangSkirt as (point: Point, u: number, v: number) => Weights;
      put('tasset', ([x]) => weights([(x < 0 ? -1 : 1) * 0.09, 0.78, 0.12], 0, 0), tasset);
      put('gorget', 'chest', aroundNeck(m, 1.29));
      if (!covered) put('belt', 'hips', lifted(aroundHips(m, 0.918), 0.004));
    });
    for (const side of SIDES) {
      yield;
      const [upper, fore] = [`upperArm${side}`, `foreArm${side}`];
      hide(s, `arm${side}`, -0.225, 0.1);
      hide(s, `arm${side}`, -0.44, -0.27);
      s.within(armSpace(side, m.shoulder), () => {
        for (const { down, turn, off } of LAMES) {
          put('lame', shared([upper, turn], ['chest', 1 - turn]), lifted(aroundArm(m, down), off));
        }
        put(
          'cap',
          shared([upper, CAP_TURNS], ['chest', 1 - CAP_TURNS]),
          lifted(overShoulder(m), CAP_OFF),
        );
        put('rerebrace', upper, aroundArm(m));
        put('vambrace', fore, aroundArm(m));
        // The cup over the elbow turns half as far as the forearm.
        const elbow = shared([upper, 0.5], [fore, 0.5]);
        put('couter', elbow, lifted(aroundArm(m, UPPER_ARM, 0.75), 0.005));
        put('elbowFan', elbow, lifted(aroundArm(m, UPPER_ARM, 0.1), 0.027));
      });
    }
  },
};

/** Thighs, knees, and shins, over close hose. */
export const plateLegs: Piece = {
  colours: ['#aab2ba', '#5a4c44', '#e2c078'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, under, trim] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#e2c078'];
    leggings(s, m, { painter: cloth(under, { folds: 3, depth: 0.7 }), grow: 0.006 });
    const put = partsOf(s, MODEL, [steel, trim, HIDE]);
    for (const side of SIDES) {
      hide(s, `leg${side}`, 0.08, 0.4);
      s.within(legSpace(side), () => {
        const [thigh, shin] = [`thigh${side}`, `shin${side}`];
        const over = lifted(aroundLeg(m), 0.007);
        put('greave', shin, over);
        put('cuisse', thigh, over);
        const knee = shared([thigh, 0.5], [shin, 0.5]);
        const at = JOINT.knee + 0.004;
        put('poleyn', knee, lifted(aroundLeg(m, at), 0.009));
        put('kneeFan', knee, lifted(aroundLeg(m, at, 1.35), 0.026));
      });
    }
  },
};

/** Jointed steel shoes over leather ones. */
export const sabatons: Piece = {
  colours: ['#aab2ba', '#e2c078'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, trim] = [pick(colours, 0), pick(colours, 1)];
    feet(s, leather('#4a3428'));
    leggings(s, m, { from: 0.075, to: 0.13, grow: 0.008, rows: 2, painter: leather('#4a3428') });
    const put = partsOf(s, MODEL, [steel, trim, HIDE]);
    for (const side of SIDES) {
      s.within(legSpace(side), () => {
        put('sabaton', `foot${side}`, overFoot(0.004));
      });
    }
  },
};

/** Leather fingers with a row of small steel plates along the back of each. */
function platedFingers(steel: string, glove: string): Painter {
  const [main, hide] = [ramp(steel), leather(glove, false, 0.5)];
  const LONG = 5;
  const plated = (u: number): boolean => Math.abs(u - 0.75) < 0.27;
  return touched(
    (at) => {
      if (!plated(at.u)) return hide(at);
      const down = at.y % LONG;
      const light = near(at.u, 0.75, 0.3) * 0.22;
      return tone(main, down === 0 ? 0.12 : 0.42 + (down / LONG) * 0.2 + light, at, 0);
    },
    (at) =>
      plated(at.u)
        ? { high: 1.6 - ((at.y % LONG) / LONG) * 1.2, metal: 1, rough: 0.34 }
        : { high: 0 },
  );
}

/** Steel gauntlets with flared cuffs, over leather gloves. */
export const gauntlets: Piece = {
  colours: ['#aab2ba', '#6e4526', '#e2c078'],
  hides: ['hands'],
  glove: 0.003,
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, glove, trim] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#e2c078'];
    hands(s, m, leather(glove, false, 0.5), {}, 0.003, {
      painter: platedFingers(steel, glove),
      size: [16, 30],
    });
    const put = partsOf(s, MODEL, [steel, trim, glove]);
    for (const side of SIDES) {
      s.within(armSpace(side, m.shoulder), () => {
        hide(s, `arm${side}`, -0.475, -0.36);
        put('cuff', `foreArm${side}`, lifted(aroundArm(m), 0.005));
      });
      s.within(handSpace(side, m.shoulder), () => {
        put('knuckles', `hand${side}`, onHand(m, 0.084, 0.003));
      });
    }
  },
};
