/**
 * The outer layers: straps of leather worn over clothes and armour, and
 * garments worn over everything.
 *
 * Depends on: three.js, body.ts, paint.ts, piece.ts, clothes.ts, sculpt.ts.
 */
import { Vector3 } from 'three';
import { hangTorso, skirt, torso, type Measures } from '../body';
import {
  cloth,
  leather,
  near,
  ramp,
  tone,
  type Dab,
  type LeatherOptions,
  type Painter,
} from '../paint';
import { pick, type Piece } from '../piece';
import { patch, type Point, type Sculpt } from '../sculpt';
import { belt, buckle, flatFace, onBody, strip } from './clothes';

const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;

/** The top of a shoulder, a little above what is worn there. */
const shoulderTop = (x: number, bulk: number): Point => [x, 1.322 + bulk * 0.6, 0.008];

/** A place on the body: height above the ground, and angle round from the front. */
type Place = readonly [number, number];

/** A line drawn over the body through some places, close enough to follow every curve. */
function over(m: Measures, places: readonly Place[], grow: number): Point[] {
  const steps = 4;
  const points: Point[] = [];
  places.forEach(([y, angle], i) => {
    const next = places[i + 1];
    if (!next) {
      points.push(onBody(m, y, angle, grow));
      return;
    }
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      points.push(onBody(m, y + (next[0] - y) * t, angle + (next[1] - angle) * t, grow));
    }
  });
  return points;
}

/** How broad straps are worked: a line of stitches along both edges. */
const STRAP: LeatherOptions = { sewn: { sides: 4 } };

/** A flat strap that lies on the body along a line. */
function lay(
  s: Sculpt,
  line: readonly Point[],
  wide: number,
  painter: Painter,
  rows: number,
): void {
  s.tube(line, () => [wide, 0.006], {
    hang: hangTorso,
    patch: patch(18, 180, painter),
    rows,
    around: 6,
    square: 5,
    across: flatFace(1 / 6),
    // Its width runs across the way it goes, flat against the body, with its face outwards.
    side: (at, forward) =>
      new Vector3(at.x, Math.max(0, at.y - 1.24) * 2.5, at.z).cross(forward).negate().normalize(),
  });
}

/** Two straps crossing at a ring on the chest, on a broad belt, with buckles. */
const harness: Piece = {
  colours: ['#6e4526', '#d0a044'],
  bulk: 0.004,
  open: true,
  make: ({ sculpt: s, body: m }, colours) => {
    const [hide, brass] = [pick(colours, 0), pick(colours, 1)];
    const strap = leather(hide, false, 0.5, STRAP);
    const middle = 1.15;
    for (const x of [-1, 1]) {
      // Over the shoulder and down to the ring, then under the arm and round.
      lay(
        s,
        [
          ...over(
            m,
            [
              [middle, x * 0.08],
              [1.21, x * 0.42],
              [1.27, x * 0.75],
            ],
            0.009,
          ),
          shoulderTop(x * 0.102, m.under),
          ...over(
            m,
            [
              [1.26, Math.PI - x * 0.6],
              [middle, Math.PI],
            ],
            0.009,
          ),
        ],
        0.014,
        strap,
        20,
      );
      lay(
        s,
        over(
          m,
          [0.08, 0.6, 1.1, 1.6, 2.2, 2.7, Math.PI].map((angle): Place => [
            middle - near(angle, 1.6, 1.4) * 0.05,
            x * angle,
          ]),
          0.008,
        ),
        0.012,
        strap,
        16,
      );
    }
    const [, y, z] = onBody(m, middle, 0, 0.016);
    s.ball([0, y, z], [0.03, 0.03, 0.01], {
      hang: hangTorso,
      patch: patch(
        8,
        8,
        (at) => tone(ramp(brass), Math.hypot(at.u - 0.5, at.v - 0.5) < 0.2 ? 0.2 : 0.75, at, 0),
        { metal: 0.8 },
      ),
      around: 10,
      rows: 5,
    });
    belt(s, m, 0.01, hide, { high: 0.05, metal: brass });
  },
};

/** One broad strap from the right shoulder to the left hip, with a buckle. */
const baldric: Piece = {
  colours: ['#4a3020', '#d0a044'],
  bulk: 0.004,
  open: true,
  make: ({ sculpt: s, body: m }, colours) => {
    const [hide, brass] = [pick(colours, 0), pick(colours, 1)];
    lay(
      s,
      [
        ...over(
          m,
          [
            [0.97, 1.75],
            [1.05, 0.95],
            [1.14, 0.12],
            [1.23, -0.62],
            [1.27, -0.8],
          ],
          0.012,
        ),
        shoulderTop(-0.104, m.under),
        ...over(
          m,
          [
            [1.24, Math.PI + 0.75],
            [1.08, Math.PI - 0.35],
            [0.97, 1.85],
          ],
          0.012,
        ),
      ],
      0.019,
      leather(hide, false, 0.56, STRAP),
      26,
    );
    buckle(s, m, 1.14, 0.017, brass, { angle: 0.12, size: 1.05, hide });
  },
};

/** A sleeveless coat of arms worn over armour, in two colours that swap at the middle. */
const surcoat: Piece = {
  colours: ['#a8472f', '#e2c078', '#d0a044'],
  bulk: 0.008,
  flare: 0.2,
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, second, metalColour] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const edge = ramp(second);
    // Folds follow the body; the colour depends on the side.
    const halves = (flip: boolean) => {
      const [one, two] = [cloth(main, { folds: 8 }), cloth(second, { folds: 8 })];
      return (at: Dab) => (at.u > 0.5 === flip ? one(at) : two(at));
    };
    const [high, low] = [halves(true), halves(false)];
    torso(s, m, {
      from: 0.92,
      to: 1.315,
      grow: 0.008,
      painter: (at) => {
        const a = around(at);
        if (at.v > 0.95 || (at.v > 0.82 && a < 0.1)) return tone(edge, 0.7, at, 0);
        return high(at);
      },
    });
    skirt(s, m, {
      hem: 0.42,
      flare: 0.07,
      grow: 0.008,
      waves: [0.016, 7],
      open: [0.01, 0.22],
      painter: (at) => (at.y < 2 ? tone(edge, 0.6, at, 0) : low(at)),
    });
    belt(s, m, 0.012, '#5a3a24', { metal: metalColour });
  },
};

/** A long sleeveless robe worn open, with broad facings and square shoulders. */
const overRobe: Piece = {
  colours: ['#33344a', '#e2c078'],
  bulk: 0.012,
  open: true,
  flare: 0.17,
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    const edge = ramp(trim);
    const open = 0.5;
    const wide = Math.PI - open;
    s.surface(24, 9, (u, v) => onBody(m, 0.9 + v * 0.42, Math.PI + (u - 0.5) * 2 * wide, 0.012), {
      hang: hangTorso,
      patch: patch(48, 21, cloth(main, { folds: 6 })),
    });
    for (const x of [-1, 1]) {
      strip(
        s,
        [0.9, 1.0, 1.1, 1.2, 1.27, 1.325].map((y) => onBody(m, y, x * open, 0.016)),
        0.026,
        (at) => tone(edge, 0.45 + at.v * 0.2 + (at.y % 4 === 0 ? 0.2 : 0), at, 0),
        { thick: 0.007, rows: 10 },
      );
    }
    skirt(s, m, {
      top: 0.92,
      hem: 0.16,
      grow: 0.012,
      flare: 0.12,
      waves: [0.016, 7],
      open: [open, 0.75],
      painter: cloth(main, {
        folds: 8,
        depth: 1,
        hem: { colour: trim, pixels: 3 },
        over: (at, value) => (at.x < 3 || at.x >= at.w - 3 ? tone(edge, value, at, 0) : null),
      }),
    });
  },
};

/** Two straps that cross on the chest and the back, buckled, and a belt slung low to the left. */
export function crossed(s: Sculpt, m: Measures, hide: string, metal: string): void {
  const strap = leather(hide, false, 0.5, STRAP);
  for (const x of [-1, 1]) {
    const off = x > 0 ? 0.0105 : 0.008;
    const line = [
      ...over(
        m,
        [
          [0.98, x * -1.5],
          [1.06, x * -0.8],
          [1.14, x * -0.06],
          [1.23, x * 0.58],
          [1.27, x * 0.78],
        ],
        off,
      ),
      shoulderTop(x * 0.104, m.under),
      ...over(
        m,
        [
          [1.24, Math.PI - x * 0.75],
          [1.1, Math.PI + x * 0.3],
          [0.98, Math.PI + x * 1.4],
        ],
        off,
      ),
    ];
    lay(s, line, 0.0125, strap, 22);
    buckle(s, m, 1.195, off + 0.006, metal, { angle: x * 0.33, size: 0.6, hide });
  }
  lay(
    s,
    over(
      m,
      Array.from({ length: 9 }, (_, i): Place => {
        const angle = (i / 8) * Math.PI * 2;
        return [0.9 - Math.sin(angle) * 0.03, angle];
      }),
      0.03,
    ),
    0.017,
    strap,
    26,
  );
  buckle(s, m, 0.893, 0.036, metal, { angle: 0.2, size: 0.8, hide });
}

/** Straps, by id. */
export const STRAPS: Readonly<Record<string, Piece>> = { harness, baldric };
/** Garments worn over everything else, by id. */
export const OVERS: Readonly<Record<string, Piece>> = { surcoat, overRobe };
