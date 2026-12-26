/**
 * Armour of many small plates: a coat of scales, and laced lamellar. Bands of
 * two rows, a shoulder guard, and a length of binding come from Blender
 * (tools/blender/rows.py), laid flat. Here bands are stacked around the trunk,
 * the skirts, and the arms, each edge standing off the next band, and their
 * cut ends are bound with leather.
 *
 * Depends on: body.ts, models.ts, paint.ts, piece.ts, pixels.ts, sculpt.ts,
 * skeleton.ts, wrap.ts, clothes.ts.
 */
import { hangSkirt, hangTorso, type Measures } from '../body';
import { partsOf, type Surface } from '../models';
import { leather } from '../paint';
import { pick, type Piece } from '../piece';
import { rgb } from '../../pixels';
import { patch, type Hang, type Point, type Sculpt } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { aroundArm, aroundHips, aroundTrunk, lifted, overShoulder, type Wrap } from '../wrap';
import { belt, onBody } from './clothes';

/** Half the way around the trunk and an arm in the flat models, in metres, as in rows.py. */
const HALF = { trunk: Math.PI * 0.14, arm: Math.PI * 0.055 } as const;
/** How long one piece of binding is, in metres. */
const BINDING = (Math.PI * 0.14) / 2;
/** How far skirts of plates spread for each metre below the hips, at least. More, and they would push through cloaks. */
const SPREAD = 0.13;

/** A chest is wider than the flat models take it to be: this keeps a disc round. */
const DISC = 0.78;

/** Headwear that lies over the shoulders. Shoulder caps would push through it, and nobody could see them. */
const MANTLED: ReadonlySet<string> = new Set(['hood', 'coif', 'greatHelm']);

/** Dull leather, for scales whose colour is a hide's and not a metal's. */
const DULL: Surface = { metal: 0, rough: 0.62 };
/** Whether a colour is that of leather: a dark brown. Brass and gilt are much brighter. */
const isHide = (hex: string): boolean => {
  const [r, , b] = rgb(hex);
  return r < 160 && r - b > 40;
};

type Put = ReturnType<typeof partsOf>;
/** Half the opening of a skirt in front, in radians, at its top and at its hem. */
type Opening = readonly [number, number];

/** Lays `count` lengths of binding end to end along a line. `t` runs along it from 0 to 1, `y` across it. */
function bind(
  put: Put,
  hang: Hang,
  count: number,
  line: (t: number, y: number, z: number) => Point,
): void {
  for (let i = 0; i < count; i++) {
    put('binding', hang, ([x, y, z]) => line((i + x / BINDING) / count, y, z));
  }
}

/**
 * Around the hips from one side of an opening in front to the other. `part` is
 * how much of the way round X covers, -1 to 1, and `down` how far below `top` Y 0 lies.
 */
function skirtWrap(
  m: Measures,
  skirt: { readonly top: number; readonly hem: number; readonly open: Opening },
): (turn: number, y: number, z: number) => Point {
  const around = aroundHips(m, 0, 0, SPREAD);
  const { top, hem, open } = skirt;
  return (turn, y, z) => {
    const down = Math.max(0, (top - y) / (top - hem));
    const gap = open[0] + (open[1] - open[0]) * down;
    return around([(1 + turn * (1 - gap / Math.PI)) * HALF.trunk, y, z]);
  };
}

/**
 * A riding coat of overlapping scales, closed in front with toggles. `shoulders`
 * puts something else over them than a cap of scales.
 */
export const scaleCoat = (
  shoulders?: (s: Sculpt, m: Measures, colours: readonly string[]) => void,
): Piece => ({
  colours: ['#c09a4a', '#6e4526', '#d0a044'],
  bulk: 0.016,
  flare: SPREAD,
  *make({ sculpt: s, body: m, outfit, covered }, colours) {
    const [plates, hide] = [pick(colours, 0), colours[1] ?? '#6e4526'];
    const put = partsOf(
      s,
      'model.scale',
      [plates, hide, colours[2] ?? '#d0a044'],
      isHide(plates) ? { 0: DULL } : {},
    );
    const trunk = lifted(aroundTrunk(m), 0.007);
    s.cover({ around: 'torso', thick: () => Infinity }, 0.9, 1.25);
    // From the bottom up, 7.5 cm each.
    for (let i = 0; i < 5; i++) {
      put('trunk', hangTorso, ([x, y, z]) => trunk([x, 0.93 + i * 0.075 + y, z]));
    }
    bind(put, hangTorso, 4, (t, y, z) => trunk([(t * 2 - 1) * HALF.trunk, 1.306 + y, z]));
    // The opening down the front, and what holds it shut.
    bind(put, hangTorso, 2, (t, y, z) => trunk([y, 1.306 - t * 0.35, z + 0.005]));
    for (const high of [1.03, 1.105, 1.18]) {
      put('clasp', hangTorso, ([x, y, z]) => trunk([x, high + y, z + 0.011]));
    }
    yield;
    const skirt = { top: 0.96, hem: 0.6, open: [0.02, 0.24] } as const;
    const lay = skirtWrap(m, skirt);
    const off = 0.009;
    for (let i = 0; i < 5; i++) {
      put('skirt', hangSkirt, ([x, y, z]) =>
        lay(x / HALF.trunk, skirt.hem - 0.004 + i * 0.075 + y, z + off),
      );
    }
    bind(put, hangSkirt, 4, (t, y, z) => lay(t * 2 - 1, skirt.hem + y, z + off + 0.004));
    for (const x of [1, -1]) {
      bind(put, hangSkirt, 2, (t, y, z) =>
        lay(
          x * (-1 + (y + 0.008) / HALF.trunk),
          skirt.top - t * (skirt.top - skirt.hem),
          z + off + 0.004,
        ),
      );
    }
    const mantled = MANTLED.has(outfit.head?.piece ?? '');
    for (const side of SIDES) {
      const upper = `upperArm${side}`;
      s.cover({ around: `arm${side}`, thick: () => Infinity }, -0.142, mantled ? 0 : 0.1);
      s.within(armSpace(side, m.shoulder), () => {
        const arm = lifted(aroundArm(m), 0.009);
        for (const low of [-0.148, -0.084, -0.03]) {
          put('sleeve', upper, ([x, y, z]) => arm([x, low + y, z + (low + 0.148) * 0.03]));
        }
        bind(put, upper, 2, (t, y, z) => arm([(t * 2 - 1) * HALF.arm, -0.146 + y, z + 0.003]));
        if (!mantled && !shoulders) put('cap', upper, lifted(overShoulder(m), 0.006));
      });
    }
    if (!mantled) shoulders?.(s, m, colours);
    if (!covered)
      belt(s, m, 0.022, hide, {
        high: 0.046,
        ...(shoulders ? { metal: colours[2] ?? '#8a8f96' } : {}),
      });
  },
});

/** The coat as riders wear it. */
export const scale: Piece = scaleCoat();

/** Rows of small upright plates laced to each other, with shoulder guards and a skirt split for riding. */
export const lamellar: Piece = {
  colours: ['#8a5638', '#e0a83c', '#4a3020', '#d0a044'],
  bulk: 0.018,
  flare: SPREAD,
  *make({ sculpt: s, body: m, covered }, colours) {
    const [plates, trim] = [pick(colours, 0), pick(colours, 1)];
    const hide = colours[2] ?? '#4a3020';
    const put = partsOf(s, 'model.lamellar', [plates, hide, colours[3] ?? '#d0a044', trim]);
    const trunk = lifted(aroundTrunk(m), 0.01);
    s.cover({ around: 'torso', thick: () => Infinity }, 0.9, 1.21);
    for (let i = 0; i < 4; i++) {
      put('trunk', hangTorso, ([x, y, z]) => trunk([x, 0.9 + i * 0.092 + y, z]));
    }
    bind(put, hangTorso, 4, (t, y, z) => trunk([(t * 2 - 1) * HALF.trunk, 1.27 + y, z + 0.002]));
    // Straps over the shoulders carry its weight.
    const strap = patch(8, 74, leather(hide, true));
    for (const x of [-1, 1]) {
      const at = (y: number, angle: number, grow: number): Point => onBody(m, y, x * angle, grow);
      s.tube(
        [
          at(1.262, 0.62, 0.012),
          at(1.296, 0.86, 0.009),
          at(1.316, Math.PI / 2, 0.007),
          at(1.296, Math.PI - 0.86, 0.009),
          at(1.262, Math.PI - 0.62, 0.012),
        ],
        () => [0.013, 0.004],
        { hang: hangTorso, patch: strap, rows: 8, around: 4, side: [1, 0, 0] },
      );
    }
    put('mirror', hangTorso, ([x, y, z]) => trunk([x * DISC, 1.175 + y, z + 0.006]));
    yield;
    const skirt = { top: 0.95, hem: 0.56, open: [0.16, 0.42] } as const;
    const lay = skirtWrap(m, skirt);
    const off = 0.012;
    const long = skirt.top - skirt.hem;
    // Two panels, split in front and behind.
    const [front, back] = [-1, -0.035];
    for (const side of [1, -1]) {
      const across = (t: number): number => side * (front + (back - front) * t);
      for (let i = 0; i < 4; i++) {
        put('skirt', hangSkirt, ([x, y, z]) =>
          lay(across(x / HALF.trunk + 0.5), skirt.hem + i * 0.092 + y, z + off),
        );
      }
      bind(put, hangSkirt, 2, (t, y, z) => lay(across(t), skirt.hem + y, z + off + 0.004));
      bind(put, hangSkirt, 2, (t, y, z) =>
        lay(side * (front + (y + 0.008) / HALF.trunk), skirt.top - t * long, z + off + 0.004),
      );
      bind(put, hangSkirt, 2, (t, y, z) =>
        lay(side * (back + (y - 0.008) / HALF.trunk), skirt.top - t * long, z + off + 0.004),
      );
    }
    for (const side of SIDES) {
      s.within(armSpace(side, m.shoulder), () => {
        const over = overShoulder(m);
        // It hangs clear of the arm towards its lower edge.
        const guard: Wrap = ([x, y, z]) => over([x, y, z + 0.012 + Math.max(0, -y) * 0.12]);
        put('guard', `upperArm${side}`, guard);
      });
    }
    if (!covered) belt(s, m, 0.026, hide, { y: 0.945 });
  },
};
