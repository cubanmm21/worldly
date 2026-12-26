/**
 * Samurai armour: a slim cuirass of lacquered plates held by silk cords, seven
 * skirt panels that swing by themselves, square shoulder guards, splints on the
 * forearms, and a tied sash. The plates come from Blender
 * (tools/blender/samurai.py) and are laid around the wearer here.
 *
 * Depends on: body.ts, models.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts,
 * wrap.ts, clothes.ts.
 */
import { Matrix4, Vector3 } from 'three';
import { hangSkirt, hangTorso, offArm, sleeves, type Measures } from '../body';
import { partsOf } from '../models';
import { near, ramp, tone, touched, type Painter } from '../paint';
import { moved, pick, turned, type Piece } from '../piece';
import { along, patch, type Hang, type Point, type Sculpt } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { aroundHips, aroundTrunk, type Wrap } from '../wrap';
import { onBody } from './clothes';

const MODEL = 'model.samurai';
const SASH = '#e8dcc0';
const MIRROR = new Matrix4().makeScale(-1, 1, 1);
/** Half way around the trunk in the flat model, in metres: from the front to the middle of the back. */
const HALF_ROUND = Math.PI * 0.14;

/** The skirt panels: how many, the height of their tops, and how far they stand off. */
const PANELS = { count: 7, top: 0.942, off: 0.006 } as const;
/** The sash: the height of its lower edge, and how far it stands off. The knot sits a little beside the middle. */
const SASH_AT = { low: 0.922, off: 0.011, knot: 0.2 } as const;
/** The length of a shoulder strap in the flat model, in metres. */
const STRAP = 0.26;

/** The same wrap, some metres further off the body. */
const lifted =
  (wrap: Wrap, off: number): Wrap =>
  ([x, y, z]) =>
    wrap([x, y, z + off]);

/** A shoulder guard: a square plate, bent a little around the arm, that leans in to the shoulder at its top. */
const aroundGuard: Wrap = ([x, y, z]) => {
  const top = Math.max(0, 1 + y / 0.06);
  const bend = 0.058 - (x / 0.114) ** 2 * 0.026 - y * 0.07 - top * top * 0.03;
  const turn = (x / 0.114) * 0.42;
  return [bend + z * Math.cos(turn), 0.036 + y + z * top * 0.5, x + z * Math.sin(turn)];
};

/** Over a shoulder, from the chest (Y 0) to the back. */
function overStrap(m: Measures, side: number): Wrap {
  const path: Point[] = [
    onBody(m, 1.222, side * 0.5, 0.013),
    onBody(m, 1.262, side * 0.62, 0.013),
    [side * 0.1, 1.322 + m.under * 0.5, 0.034],
    [side * 0.102, 1.324 + m.under * 0.5, -0.03],
    onBody(m, 1.27, Math.PI - side * 0.62, 0.013),
    onBody(m, 1.236, Math.PI - side * 0.5, 0.013),
  ];
  return ([x, y, z]) => {
    const v = Math.max(0, Math.min(1, y / STRAP));
    const forward = along(path, Math.min(1, v + 0.03)).sub(along(path, Math.max(0, v - 0.03)));
    forward.normalize();
    const across = new Vector3(1, 0, 0).addScaledVector(forward, -forward.x).normalize();
    const off = new Vector3().crossVectors(across, forward);
    const spot = along(path, v).addScaledVector(across, x).addScaledVector(off, z);
    return [spot.x, spot.y, spot.z];
  };
}

/** Lacquered splints side by side on cloth, joined by rows of small cords. */
function splints(lacquer: string, lace: string): Painter {
  const [black, cord] = [ramp(lacquer), ramp(lace)];
  const WIDE = 7;
  const tied = (at: { y: number }): boolean => at.y % 16 < 2;
  return touched(
    (at) => {
      const across = at.x % WIDE;
      if (across === 0) return tone(cord, tied(at) ? 0.6 : 0.2, at, 0);
      if (tied(at) && (across === 1 || across === WIDE - 1)) return tone(cord, 0.62, at, 0);
      return tone(black, across === 1 ? 0.66 : 0.4 + near(across, 3, 2) * 0.08, at, 0);
    },
    (at) => {
      const across = at.x % WIDE;
      const cloth = across === 0;
      return {
        high: cloth ? 0 : 1 + near(across, 3.5, 3) * 0.6,
        metal: 0,
        rough: cloth ? 0.9 : 0.34,
      };
    },
  );
}

/** A bow of cord in the middle of the back, with two tassels, from which shoulder guards are held. */
function bow(s: Sculpt, m: Measures, lace: string): void {
  const main = ramp(lace);
  const twisted = patch(
    6,
    40,
    touched(
      (at) => tone(main, (at.y + at.x) % 4 === 0 ? 0.26 : 0.6, at, 0),
      (at) => ({ high: (at.y + at.x) % 4 === 0 ? 0 : 0.8 }),
    ),
  );
  const tassel = patch(
    10,
    20,
    touched(
      (at) => tone(main, at.y > 15 ? 0.8 : at.x % 2 === 0 ? 0.36 : 0.62, at, 0),
      (at) => ({ high: at.y > 15 ? 1.2 : (at.x % 2) * 0.8 }),
    ),
  );
  const at = (x: number, y: number, off = 0.013): Point =>
    onBody(m, y, Math.PI - Math.atan2(x, 0.12), off);
  const cord = (path: Point[], rows: number, hang: Hang = hangTorso): void => {
    s.tube(path, () => [0.0062, 0.0062], { hang, patch: twisted, rows, around: 4 });
  };
  for (const side of [-1, 1]) {
    cord(
      [
        at(0, 1.212, 0.016),
        at(side * 0.03, 1.232),
        at(side * 0.056, 1.215),
        at(side * 0.036, 1.195),
        at(0, 1.206, 0.016),
      ],
      7,
    );
    cord([at(0, 1.21, 0.016), at(side * 0.013, 1.17), at(side * 0.02, 1.135)], 3);
    s.tube(
      [
        at(side * 0.02, 1.138, 0.015),
        at(side * 0.022, 1.11, 0.016),
        at(side * 0.024, 1.075, 0.016),
      ],
      (v) => [0.008 + v * 0.007, 0.006 + v * 0.003],
      { hang: hangTorso, patch: tassel, rows: 3, around: 5 },
    );
  }
  s.ball(at(0, 1.21, 0.018), [0.013, 0.012, 0.008], {
    hang: hangTorso,
    patch: twisted,
    around: 6,
    rows: 3,
  });
}

/** Lacquered plates and bright lacing: cuirass, hanging skirts, and great square shoulder guards. */
export const samuraiArmour: Piece = {
  colours: ['#a83a34', '#33302f', '#d0a044', SASH],
  bulk: 0.016,
  flare: 0.2,
  hips: 0.025,
  *make({ sculpt: s, body: m, covered }, colours) {
    const [lace, lacquer, gold, sash] = [
      pick(colours, 0),
      pick(colours, 1),
      pick(colours, 2),
      colours[3] ?? SASH,
    ];
    const put = partsOf(s, MODEL, [lace, lacquer, gold, sash]);
    const trunk = lifted(aroundTrunk(m), 0.004);
    const behind: Wrap = ([x, y, z]) => trunk([HALF_ROUND - x, y, z]);
    // Nothing shows of what lies wholly under the cuirass.
    s.cover({ around: 'torso', thick: () => Infinity }, 0.93, 1.16);
    const half = (): void => {
      put('laces', hangTorso, trunk);
      put('front', hangTorso, trunk);
      put('laces', hangTorso, behind);
      put('back', hangTorso, behind);
      if (!covered) put('sash', 'hips', lifted(aroundHips(m, SASH_AT.low), SASH_AT.off));
    };
    half();
    s.within(MIRROR, half);
    yield;
    for (const side of [-1, 1]) put('strap', hangTorso, overStrap(m, side));
    bow(s, m, lace);
    for (let i = 0; i < PANELS.count; i++) {
      const turn = (i / PANELS.count) * Math.PI * 2;
      put('kusazuri', hangSkirt, lifted(aroundHips(m, PANELS.top, turn), PANELS.off));
    }
    yield;
    sleeves(s, m, {
      from: 0.27,
      grow: 0.007,
      rows: 4,
      fine: 4,
      painter: splints(lacquer, lace),
    });
    for (const side of SIDES) {
      const space = armSpace(side, m.shoulder)
        .multiply(moved(0.006 + offArm(m) * 0.6, 0.035, 0))
        .multiply(turned(0, 0, -0.08));
      s.within(space, () => {
        put('sode', `upperArm${side}`, aroundGuard);
      });
    }
    if (covered) return;
    const tie = lifted(aroundHips(m, SASH_AT.low + 0.025, SASH_AT.knot), SASH_AT.off + 0.008);
    put('knot', 'hips', tie);
    // The ends hang from the knot, and move just as the panels beneath them do.
    for (const [turn, off, drop] of [
      [0.12, 0.0195, 0],
      [0.27, 0.0165, 0.026],
    ] as const) {
      const wrap = aroundHips(m, SASH_AT.low + 0.02 + drop, turn);
      put('end', hangSkirt, lifted(wrap, off));
    }
  },
};
