/**
 * Hats, hoods, and helmets.
 *
 * Depends on: skull.ts, paint.ts, piece.ts, sculpt.ts.
 */
import { headAt } from '../skull';
import { frosted, furTrim, pelt } from '../fur';
import {
  cloth,
  leather,
  mail as mailPaint,
  metal,
  near,
  plain,
  ramp,
  tone,
  type Painter,
} from '../paint';
import { moved, pick, turned, type Piece } from '../piece';
import { patch, type Finish, type Hang, type Point, type Ring, type Sculpt } from '../sculpt';

/** A shape around the head that leaves the face open. */
interface CowlOptions {
  readonly painter: Painter;
  readonly finish?: Finish;
  /** Space between head and cloth. */
  readonly grow: number;
  /** How far the edge stands in front of the face. */
  readonly forward?: number;
  /** Pulls the crown back and up, for pointed hoods. */
  readonly point?: number;
  /** Colour of the rolled edge around the face. */
  readonly rim?: Painter;
  readonly rimSize?: number;
}

/** Half the opening for the face, in radians, by height above the chin. */
const opening = (y: number): number => {
  const chin = 1.372;
  const brow = 1.672;
  const t = Math.max(0, Math.min(1, (y - chin) / (brow - chin)));
  return (
    0.98 * Math.pow(Math.sin(Math.PI * Math.min(0.94, t * 0.86 + 0.1)), 0.55) * (t > 0.99 ? 0 : 1)
  );
};

/** Makes a hood or coif: closed over the crown, open at the face. */
function cowl(s: Sculpt, options: CowlOptions): void {
  const { painter, finish, grow, forward = 0, point = 0, rim, rimSize = 0.011 } = options;
  const low = 1.34;
  const high = 1.747 + grow;
  const place = (y: number, angle: number): Point => {
    const ring = headAt(Math.min(1.7465, Math.max(1.405, y - grow * near(y, high, 0.2))), grow);
    const front = Math.max(0, Math.cos(angle));
    const tuck = y < 1.4 ? 0.86 : 1;
    const x = Math.sin(angle) * ring.x * tuck;
    const z =
      Math.cos(angle) * (Math.cos(angle) < 0 ? (ring.back ?? ring.z) : ring.z) * tuck +
      forward * front * near(y, 1.58, 0.26);
    const up = Math.max(0, (y - 1.6) / (high - 1.6));
    return [x * (1 - up * point * 1.5), y + up * up * point * 0.5, z - up * up * point];
  };
  s.surface(
    22,
    10,
    (u, v) => {
      const y = low + (high - low) * Math.sin((v * Math.PI) / 2);
      const gap = opening(y);
      const angle = Math.PI + (u - 0.5) * 2 * (Math.PI - gap);
      if (v > 0.99) return [0, high + point * 0.5, -0.012 - point];
      return place(y, angle);
    },
    { hang: ([, y]) => neckHang(y), patch: patch(60, 26, painter, finish) },
  );
  if (!rim) return;
  // A rolled edge gives the cloth its thickness.
  const path: Point[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = 1.36 + 0.318 * Math.sin(t * Math.PI);
    const side = t < 0.5 ? 1 : -1;
    path.push(place(y, side * opening(y) * (Math.abs(t - 0.5) < 0.01 ? 0 : 1)));
  }
  s.tube(path, () => [rimSize, rimSize * 0.9], {
    hang: ([, y]) => neckHang(y),
    patch: patch(4, 40, rim, finish),
    rows: 22,
    around: 5,
    side: [0, 0, 1],
  });
}

/** The head moves the top of a hood, the neck its bottom. */
const neckHang = (y: number): readonly (readonly [string, number])[] => {
  const t = Math.max(0, Math.min(1, (y - 1.33) / 0.05));
  return [
    ['head', t],
    ['neck', 1 - t],
  ];
};

/** A cape over the shoulders that belongs to a hood or coif. */
function mantle(
  s: Sculpt,
  painter: Painter,
  options: { finish?: Finish; hem?: number; wide?: number },
): void {
  const { finish, hem = 1.16, wide = 0.262 } = options;
  s.surface(
    26,
    6,
    (u, v) => {
      const angle = (u - 0.5) * Math.PI * 2;
      const top = 1.385;
      const y = hem + (top - hem) * v;
      // Slopes off the neck, then falls over the shoulders.
      const t = 1 - v;
      const out = Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.5);
      const ripple = Math.sin(angle * 7 + 1) * 0.007 * t;
      const x = 0.076 + (wide - 0.076) * out + ripple;
      const z = 0.078 + (0.168 - 0.078) * out + ripple;
      return [Math.sin(angle) * x, y - Math.abs(Math.cos(angle)) * 0.03 * t, Math.cos(angle) * z];
    },
    { hang: mantleHang, closed: true, patch: patch(60, 14, painter, finish) },
  );
}
const mantleHang: Hang = ([x, y]) => {
  // The part over each shoulder follows the arm a little.
  const arm = Math.max(0, Math.min(1, (Math.abs(x) - 0.12) / 0.12)) * 0.45;
  const neck = Math.max(0, Math.min(1, (y - 1.35) / 0.035));
  return [
    ['chest', (1 - arm) * (1 - neck)],
    [x > 0 ? 'upperArmL' : 'upperArmR', arm * (1 - neck)],
    ['neck', neck],
  ];
};

/** A deep hood with a short cape. */
const hood: Piece = {
  colours: ['#4f6638', '#a9803c'],
  hair: 'none',
  hides: ['ears'],
  make: ({ sculpt: s, person }, colours) => {
    const [main, trim] = [pick(colours, 0), pick(colours, 1)];
    mantle(s, cloth(main, { folds: 9, depth: 0.8, hem: { colour: trim, pixels: 2 } }), {});
    cowl(s, {
      grow: 0.024,
      forward: 0.034,
      point: 0.045,
      painter: cloth(main, { folds: 6, depth: 0.5, base: 0.56 }),
      rim: cloth(trim, { folds: 1, base: 0.6 }),
      rimSize: 0.013,
    });
    // A little hair shows at the brow.
    if (person.hair.style !== 'bald') fringe(s, person.hair.colour);
  },
};

/** Hair showing at the brow, under a hood. */
function fringe(s: Sculpt, colour: string): void {
  const worn = patch(20, 6, (at) => {
    const strand = ((at.x * 7) % 5) * 0.08;
    if (at.y < 3 && (at.x * 5 + 2) % 7 > at.y * 2) return null;
    return tone(ramp(colour), 0.25 + strand, at, 0);
  });
  s.surface(
    8,
    2,
    (u, v) => {
      const angle = (u - 0.5) * 1.9;
      const y = 1.625 + v * 0.05 - Math.abs(angle) * 0.03;
      const ring = headAt(y, 0.009);
      return [Math.sin(angle) * ring.x, y, Math.cos(angle) * ring.z];
    },
    { hang: 'head', patch: worn },
  );
}

/** A mail hood with a mail cape and a gilded edge. */
const coif: Piece = {
  colours: ['#aab2ba', '#d0a044'],
  hair: 'none',
  hides: ['ears'],
  make: ({ sculpt: s }, colours) => {
    const [steel, trim] = [pick(colours, 0), pick(colours, 1)];
    const finish = { metal: 0.55 };
    mantle(s, mailPaint(steel, 0.46, trim), { finish, hem: 1.225, wide: 0.225 });
    cowl(s, {
      grow: 0.014,
      painter: mailPaint(steel, 0.5),
      finish,
      rim: leather('#6e4526', false, 0.55),
      rimSize: 0.009,
    });
    s.loft(ringBand(1.65, 0.026, 0.02), {
      around: 18,
      hang: 'head',
      patch: patch(40, 3, metal(trim, { base: 0.6 }), { metal: 1 }),
    });
  },
};

/** A linen cap tied under the chin. */
const coifCap: Piece = {
  colours: ['#e2d4b2'],
  hair: 'none',
  hides: ['ears'],
  make: ({ sculpt: s, person }, colours) => {
    const main = pick(colours, 0);
    const seam = ramp(main);
    const painter = cloth(main, {
      folds: 5,
      depth: 0.35,
      base: 0.6,
      over: (at, value) => (Math.abs(at.u - 0.5) < 0.012 ? tone(seam, value - 0.25, at, 0) : null),
    });
    s.surface(
      22,
      8,
      (u, v) => {
        const angle = (u - 0.5) * Math.PI * 2;
        const a = Math.abs(angle);
        const low =
          a < 0.7
            ? 1.655
            : a < 1.35
              ? 1.655 - ((a - 0.7) / 0.65) * 0.185
              : 1.47 - (a - 1.35) * 0.035;
        const y = low + (1.747 - low) * Math.sin((v * Math.PI) / 2);
        const ring = headAt(Math.min(1.7465, y), 0.013);
        if (v > 0.99) return [0, 1.763, -0.01];
        return [
          Math.sin(angle) * ring.x,
          y + 0.013 * v,
          Math.cos(angle) * (Math.cos(angle) < 0 ? (ring.back ?? ring.z) : ring.z),
        ];
      },
      { hang: 'head', closed: true, patch: patch(60, 20, painter) },
    );
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.148, 1.485, 0.045],
          [side * 0.12, 1.425, 0.085],
          [side * 0.05, 1.368, 0.108],
          [side * 0.004, 1.352, 0.11],
        ],
        () => [0.009, 0.004],
        {
          hang: 'head',
          patch: patch(3, 12, plain(main, 0.6)),
          rows: 5,
          around: 4,
          side: [0, 0, 1],
        },
      );
    }
    if (person.hair.style !== 'bald') fringe(s, person.hair.colour);
  },
};

/** Rings for a band around the head at a height. */
function ringBand(y: number, high: number, grow: number, thick = 0.008): Ring[] {
  const [low, up] = [headAt(y - high / 2, grow), headAt(y + high / 2, grow)];
  const widest = low.x > up.x ? low : up;
  const at = (ring: Ring, at: number, more: number): Ring => ({
    ...ring,
    y: at,
    x: ring.x + more,
    z: ring.z + more,
    back: (ring.back ?? ring.z) + more,
  });
  return [
    at(widest, y - high / 2, -0.004),
    at(widest, y - high / 2, thick),
    at(widest, y + high / 2, thick),
    at(widest, y + high / 2, -0.004),
  ];
}

/** Linen quilted in small squares. */
function padded(hex: string): Painter {
  const main = ramp(hex);
  return (at) =>
    tone(main, at.y % 4 === 0 || at.x % 4 === 0 ? 0.3 : 0.56 + (at.y % 4 === 3 ? 0.14 : 0), at, 0);
}

/** A steel hat with a broad brim, over a quilted cap. */
const kettleHelm: Piece = {
  colours: ['#858c94', '#e2d4b2'],
  hair: 'none',
  hides: ['ears'],
  make: ({ sculpt: s }, colours) => {
    const [steel, linen] = [pick(colours, 0), pick(colours, 1)];
    cowl(s, {
      grow: 0.012,
      painter: padded(linen),
      rim: plain(linen, 0.6),
      rimSize: 0.009,
    });
    const rivets: Painter = (at) => {
      const base = metal(steel, { base: 0.56 })(at);
      if (at.v > 0.52 && at.v < 0.6) return tone(ramp(steel), at.x % 5 === 2 ? 0.98 : 0.22, at, 0);
      return Math.abs(at.u - 0.5) < 0.012 || Math.abs(at.u - 0.5) > 0.488
        ? tone(ramp(steel), 0.9, at, 0)
        : base;
    };
    s.loft(
      [
        { y: 1.632, x: 0.14, z: 0.14, back: 0.15 },
        { y: 1.592, x: 0.215, z: 0.222, back: 0.228 },
        { y: 1.6, x: 0.222, z: 0.23, back: 0.236 },
        { y: 1.645, x: 0.172, z: 0.176, back: 0.186 },
        { y: 1.66, x: 0.162, z: 0.163, back: 0.175 },
        { y: 1.72, x: 0.15, z: 0.15, back: 0.163 },
        { y: 1.775, x: 0.105, z: 0.108, back: 0.118 },
        { y: 1.805, x: 0.045, z: 0.056, back: 0.06 },
        { y: 1.814, x: 0, z: 0 },
      ],
      { around: 22, hang: 'head', patch: patch(60, 26, rivets, { metal: 1 }) },
    );
  },
};

/** A riveted dome with a guard around the eyes and mail behind. */
const norseHelm: Piece = {
  colours: ['#858c94', '#d0a044'],
  hair: 'below',
  make: ({ sculpt: s }, colours) => {
    const [steel, brass] = [pick(colours, 0), pick(colours, 1)];
    const gold = ramp(brass);
    dome(s, steel, 0.022, 1.628, 1.79);
    s.loft(ringBand(1.632, 0.034, 0.022), {
      around: 20,
      hang: 'head',
      patch: patch(
        48,
        4,
        (at) => tone(gold, at.x % 4 === 1 && at.y === 1 ? 0.98 : 0.35 + at.y * 0.14, at, 0),
        { metal: 1 },
      ),
    });
    // Bands over the crown, front to back and side to side.
    const strap = patch(
      4,
      30,
      (at) => tone(gold, at.y % 4 === 1 && (at.x === 1 || at.x === 2) ? 0.98 : 0.55, at, 0),
      { metal: 1 },
    );
    const over = (turn: number): Point[] =>
      Array.from({ length: 9 }, (_, i) => {
        const t = (i / 8) * Math.PI;
        return [
          Math.sin(turn) * Math.cos(t) * 0.158,
          1.638 + Math.sin(t) * 0.158,
          Math.cos(turn) * Math.cos(t) * 0.164 - 0.006,
        ];
      });
    s.tube(over(0), () => [0.017, 0.007], {
      hang: 'head',
      patch: strap,
      rows: 12,
      around: 4,
      side: [1, 0, 0],
    });
    s.tube(over(Math.PI / 2), () => [0.017, 0.007], {
      hang: 'head',
      patch: strap,
      rows: 12,
      around: 4,
      side: [0, 0, 1],
    });
    s.ball([0, 1.808, -0.006], [0.016, 0.022, 0.016], {
      hang: 'head',
      patch: patch(6, 6, metal(brass, { base: 0.6 }), { metal: 1 }),
      around: 6,
      rows: 4,
    });
    // The eye guard: a bow under each eye, meeting at the nose.
    const guard = patch(4, 20, metal(brass, { base: 0.62 }), { metal: 1 });
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.006, 1.628, 0.166],
          [side * 0.012, 1.57, 0.172],
          [side * 0.026, 1.5, 0.168],
          [side * 0.07, 1.478, 0.152],
          [side * 0.112, 1.5, 0.12],
          [side * 0.134, 1.555, 0.095],
          [side * 0.138, 1.625, 0.09],
        ],
        () => [0.011, 0.006],
        { hang: 'head', patch: guard, rows: 9, around: 4, side: [0.3, 1, 0.3] },
      );
    }
    s.tube(
      [
        [0, 1.64, 0.168],
        [0, 1.55, 0.176],
        [0, 1.468, 0.186],
      ],
      (v) => [0.012 + v * 0.006, 0.007],
      { hang: 'head', patch: guard, rows: 4, around: 5 },
    );
    // Mail hangs from the back edge.
    s.surface(
      14,
      4,
      (u, v) => {
        const angle = Math.PI + (u - 0.5) * 3.5;
        const y = 1.36 + v * 0.27;
        const wide = 0.168 + (1 - v) * 0.014 + Math.sin(angle * 9) * 0.004 * (1 - v);
        return [Math.sin(angle) * wide, y, Math.cos(angle) * (wide + 0.008)];
      },
      { hang: 'head', patch: patch(34, 14, mailPaint(steel, 0.46, brass), { metal: 0.55 }) },
    );
  },
};

/** A smooth steel dome from a height up to its top. */
function dome(
  s: Sculpt,
  steel: string,
  grow: number,
  low: number,
  high: number,
  painter = metal(steel, { base: 0.58 }),
  square = 2,
): void {
  const base = headAt(1.6, grow);
  const rings: Ring[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = (i / 6) * (Math.PI / 2);
    const k = i === 6 ? 0 : Math.pow(Math.cos(t), 0.92);
    rings.push({
      y: low + (high - low) * Math.sin(t),
      x: base.x * k,
      z: base.z * k,
      back: (base.back ?? base.z) * k,
      square,
    });
  }
  s.loft(rings, { around: 20, hang: 'head', patch: patch(54, 18, painter, { metal: 1 }) });
}

/** A closed helm with a flat crown, a dark slit, and a brass cross. */
const greatHelm: Piece = {
  colours: ['#aab2ba', '#d0a044'],
  hair: 'none',
  hides: ['face'],
  make: ({ sculpt: s }, colours) => {
    const [steel, brass] = [pick(colours, 0), pick(colours, 1)];
    const main = ramp(steel);
    const shiny = metal(steel, { base: 0.55 });
    const slit = (y: number): boolean => Math.abs(y - 1.543) < 0.011;
    const painter: Painter = (at) => {
      const y = 1.335 + at.v * 0.455;
      const a = Math.abs(at.u - 0.5) * 2;
      if (slit(y) && a > 0.03 && a < 0.36) return [16, 12, 18];
      if (y > 1.4 && y < 1.5 && a > 0.07 && a < 0.27 && at.y % 3 === 0 && at.x % 3 === 0)
        return [24, 18, 24];
      if (Math.abs(y - 1.6) < 0.007) return tone(main, 0.2, at, 0);
      if (Math.abs(y - 1.625) < 0.008) return tone(main, at.x % 4 === 0 ? 1 : 0.6, at, 0);
      return shiny(at);
    };
    s.loft(
      [
        { y: 1.335, x: 0.15, z: 0.175, back: 0.15 },
        { y: 1.42, x: 0.162, z: 0.192, back: 0.17 },
        { y: 1.54, x: 0.17, z: 0.19, back: 0.182 },
        { y: 1.62, x: 0.17, z: 0.178, back: 0.182 },
        { y: 1.735, x: 0.146, z: 0.146, back: 0.156 },
        { y: 1.772, x: 0.128, z: 0.128, back: 0.136 },
        { y: 1.79, x: 0, z: 0 },
      ],
      { around: 22, hang: 'head', patch: patch(64, 42, painter, { metal: 1 }) },
    );
    const gold = patch(4, 24, metal(brass, { base: 0.62 }), { metal: 1 });
    s.tube(
      [
        [0, 1.345, 0.178],
        [0, 1.43, 0.195],
        [0, 1.54, 0.193],
        [0, 1.63, 0.18],
        [0, 1.74, 0.148],
      ],
      () => [0.013, 0.007],
      { hang: 'head', patch: gold, rows: 8, around: 4 },
    );
    for (const y of [1.522, 1.566]) {
      s.tube(
        [-1.15, -0.6, 0, 0.6, 1.15].map((a): Point => [
          Math.sin(a) * 0.171,
          y,
          Math.cos(a) * 0.194,
        ]),
        () => [0.0075, 0.006],
        { hang: 'head', patch: gold, rows: 10, around: 4, side: [0, 1, 0] },
      );
    }
    mantle(s, mailPaint(steel, 0.44, brass), { finish: { metal: 0.55 }, hem: 1.21, wide: 0.24 });
  },
};

/** A ridged bowl with a flaring neck guard and a golden crest. */
const kabuto: Piece = {
  colours: ['#3a3238', '#a83a34', '#d0a044'],
  hair: 'none',
  hides: ['ears'],
  make: ({ sculpt: s }, colours) => {
    const [iron, lace, gold] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const main = ramp(iron);
    const cord = ramp(lace);
    const bright = ramp(gold);
    dome(s, iron, 0.028, 1.632, 1.812, (at) => {
      if (at.y < 2) return tone(bright, 0.5 + at.y * 0.25, at, 0);
      const rib = at.x % 5 === 0;
      return tone(
        main,
        rib ? 0.95 : 0.4 + near(at.v, 0.55, 0.25) * 0.24 - (at.x % 5 === 1 ? 0.2 : 0),
        at,
        0.2,
      );
    });
    s.ball([0, 1.815, -0.006], [0.026, 0.014, 0.026], {
      hang: 'head',
      patch: patch(6, 4, metal(gold, { base: 0.62 }), { metal: 1 }),
      around: 8,
      rows: 3,
    });
    // The neck guard: three flaring rows of laced plates, open at the face.
    const guard = patch(
      54,
      6,
      (at) => {
        if (at.x < 1 || at.x >= at.w - 1) return tone(bright, 0.62, at, 0);
        if (at.y === 5) return tone(main, 0.8, at, 0);
        if (at.y === 0) return tone(main, 0.25, at, 0);
        return tone(cord, 0.42 + at.y * 0.09 - (at.x % 2) * 0.18, at, 0);
      },
      { metal: 0.25 },
    );
    for (let i = 2; i >= 0; i--) {
      const top = 1.638 - i * 0.056;
      const open = 0.98 - i * 0.05;
      s.surface(
        18,
        2,
        (u, v) => {
          const angle = Math.PI + (u - 0.5) * 2 * (Math.PI - open);
          const wide = 0.17 + i * 0.026 + (1 - v) * 0.036;
          return [Math.sin(angle) * wide, top - (1 - v) * 0.075, Math.cos(angle) * (wide + 0.004)];
        },
        { hang: 'head', patch: guard },
      );
    }
    // Turned-back wings beside the brow.
    const wing = patch(
      7,
      9,
      (at) =>
        at.x === 0 || at.y === 0 || at.x === 6 || at.y === 8
          ? tone(bright, 0.62, at, 0)
          : tone(cord, 0.5 + at.v * 0.2, at, 0),
      { metal: 0.25 },
    );
    for (const side of [-1, 1]) {
      s.surface(
        3,
        3,
        (u, v) => {
          const curl = u * 1.5;
          return [
            side * (0.15 + Math.sin(curl) * 0.055),
            1.57 + v * 0.085 + u * 0.012,
            0.1 + (1 - Math.cos(curl)) * -0.012 + u * 0.022,
          ];
        },
        { hang: 'head', patch: wing },
      );
    }
    // The peak over the brow.
    s.surface(
      10,
      2,
      (u, v) => {
        const angle = (u - 0.5) * 2.1;
        const out = (1 - v) * 0.05;
        return [
          Math.sin(angle) * (0.166 + out * 0.6),
          1.64 - (1 - v) * 0.022,
          Math.cos(angle) * (0.164 + out),
        ];
      },
      {
        hang: 'head',
        patch: patch(
          20,
          4,
          (at) => (at.y === 0 ? tone(bright, 0.7, at, 0) : tone(main, 0.5, at, 0)),
          { metal: 0.6 },
        ),
      },
    );
    // Horns of gilt, rising from a small disc.
    const horn = patch(5, 18, metal(gold, { base: 0.68 }), { metal: 1 });
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.012, 1.672, 0.182],
          [side * 0.07, 1.712, 0.2],
          [side * 0.112, 1.79, 0.2],
          [side * 0.112, 1.88, 0.185],
          [side * 0.086, 1.945, 0.172],
        ],
        (v) => [0.024 * (1 - v * 0.72) * (v < 0.1 ? 0.8 : 1), 0.005],
        { hang: 'head', patch: horn, rows: 9, around: 4, side: [0, 1, 0] },
      );
    }
    s.ball([0, 1.684, 0.182], [0.027, 0.027, 0.012], {
      hang: 'head',
      patch: patch(6, 6, metal(gold, { base: 0.66 }), { metal: 1 }),
      around: 8,
      rows: 4,
    });
    // Cords tied under the chin.
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.15, 1.5, 0.05],
          [side * 0.112, 1.425, 0.095],
          [side * 0.03, 1.365, 0.125],
          [0, 1.356, 0.126],
        ],
        () => [0.0085, 0.0085],
        {
          hang: 'head',
          patch: patch(3, 12, plain(lace, 0.6)),
          rows: 5,
          around: 5,
          side: [0, 0, 1],
        },
      );
    }
    s.ball([0, 1.35, 0.128], [0.018, 0.016, 0.012], {
      hang: 'head',
      patch: patch(4, 4, plain(lace, 0.6)),
      around: 6,
      rows: 3,
    });
  },
};

/** Wound cloth over a small cap, with a tail behind and a jewel in front. */
const turban: Piece = {
  colours: ['#efe4c8', '#2f7a80', '#d0a044'],
  hair: 'none',
  make: ({ sculpt: s, person }, colours) => {
    const [main, cap, gold] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#d0a044'];
    const wrap = patch(54, 7, cloth(main, { folds: 11, depth: 0.8, base: 0.6 }));
    s.loft(
      [
        { y: 1.68, x: 0.12, z: 0.12, back: 0.13 },
        { y: 1.77, x: 0.1, z: 0.1, back: 0.108 },
        { y: 1.825, x: 0.055, z: 0.055, back: 0.06 },
        { y: 1.852, x: 0, z: 0 },
      ],
      { around: 14, hang: 'head', patch: patch(36, 12, cloth(cap, { folds: 6, depth: 0.5 })) },
    );
    // Rolls of cloth, each tilted its own way.
    const rolls = [
      [1.64, 0.148, 0.034, 0.1, 0.16],
      [1.668, 0.142, 0.036, 0.16, -0.24],
      [1.7, 0.13, 0.036, 0.05, 0.24],
      [1.738, 0.106, 0.034, 0.14, -0.14],
    ] as const;
    for (const [y, radius, thick, back, lean] of rolls) {
      s.within(moved(0, y, -0.006).multiply(turned(-back, 0, lean)), () => {
        s.loft(
          Array.from({ length: 7 }, (_, i): Ring => {
            const t = (i / 6) * Math.PI - Math.PI / 2;
            const out = Math.cos(t) * thick;
            return {
              y: Math.sin(t) * thick * 1.02,
              x: radius + out - 0.01,
              z: radius + out - 0.006,
              back: radius + out + 0.004,
            };
          }),
          { around: 18, hang: 'head', patch: wrap },
        );
      });
    }
    // The tail, on the hair bones so it swings.
    s.tube(
      [
        [0.03, 1.66, -0.16],
        [0.045, 1.55, -0.196],
        [0.05, 1.4, -0.196],
        [0.04, 1.24, -0.185],
      ],
      (v) => [0.036 + v * 0.02, 0.008],
      {
        hang: ([, y]) =>
          y > 1.56
            ? [['head', 1]]
            : y > 1.4
              ? [
                  ['hair1', (y - 1.4) / 0.16],
                  ['hair2', 1 - (y - 1.4) / 0.16],
                ]
              : [
                  ['hair2', (y - 1.24) / 0.16],
                  ['hair3', 1 - (y - 1.24) / 0.16],
                ],
        patch: patch(9, 22, cloth(main, { folds: 2, hem: { colour: cap, pixels: 3 } })),
        rows: 7,
        around: 6,
      },
    );
    jewel(s, [0, 1.7, 0.182], gold, person.cloth.second);
  },
};

/** A small jewel in a setting. */
function jewel(s: Sculpt, [x, y, z]: Point, gold: string, gem: string): void {
  s.ball([x, y, z], [0.02, 0.026, 0.01], {
    hang: 'head',
    patch: patch(6, 6, metal(gold, { base: 0.66 }), { metal: 1 }),
    around: 8,
    rows: 4,
  });
  s.ball([x, y, z + 0.006], [0.011, 0.015, 0.009], {
    hang: 'head',
    patch: patch(
      4,
      4,
      (at) => tone(ramp(gem), at.x === 1 && at.y === 2 ? 1 : 0.35 + at.v * 0.3, at, 0),
      { metal: 0.6 },
    ),
    around: 6,
    rows: 4,
  });
}

/** A pointed felt hat with a thick fur brim and ear flaps. */
const furHat: Piece = {
  colours: ['#9a3c2c', '#6b4a34', '#d0a044'],
  hair: 'below',
  make: ({ sculpt: s }, colours) => {
    const [felt, hide, gold] = [pick(colours, 0), pick(colours, 1), colours[2] ?? '#d0a044'];
    const trim = ramp(gold);
    s.loft(
      [
        { y: 1.64, x: 0.15, z: 0.15, back: 0.162 },
        { y: 1.735, x: 0.128, z: 0.128, back: 0.14 },
        { y: 1.81, x: 0.076, z: 0.078, back: 0.085 },
        { y: 1.87, x: 0.028, z: 0.03 },
        { y: 1.895, x: 0, z: 0 },
      ],
      {
        around: 16,
        steps: 1,
        hang: 'head',
        patch: patch(
          48,
          24,
          cloth(felt, {
            folds: 4,
            depth: 0.3,
            over: (at, value) => (at.x % 12 === 0 ? tone(trim, value, at, 0) : null),
          }),
        ),
      },
    );
    s.ball([0, 1.902, 0], [0.022, 0.022, 0.022], {
      hang: 'head',
      patch: patch(6, 6, metal(gold, { base: 0.62 }), { metal: 1 }),
      around: 8,
      rows: 5,
    });
    furTrim(
      s,
      (u, t, swell) => {
        const angle = (u - 0.5) * Math.PI * 2;
        const lump = (1 + Math.sin(angle * 9) * 0.05 + Math.sin(angle * 14 + 2) * 0.05) * swell;
        const out = Math.cos(t) * 0.036 * lump;
        const lift = Math.sin(t) * 0.044 * lump + Math.max(0, Math.cos(angle)) * 0.014;
        return [
          Math.sin(angle) * (0.15 + out),
          1.662 + lift,
          Math.cos(angle) * (0.152 + out) - 0.006,
        ];
      },
      {
        colour: hide,
        tips: frosted(hide),
        round: 0.95,
        girth: 0.26,
        long: 0.042,
        rings: 4,
        pieces: 22,
        hang: 'head',
      },
    );
    for (const side of [-1, 1]) {
      s.ball([side * 0.158, 1.545, -0.03], [0.026, 0.085, 0.055], {
        hang: 'head',
        patch: patch(60, 40, pelt({ colour: hide, tips: frosted(hide) })),
        around: 8,
        rows: 6,
      });
    }
  },
};

/** A soft wide cap worn at a slant, with a feather. */
const feltCap: Piece = {
  colours: ['#93304a', '#f0e4c4'],
  hair: 'below',
  make: ({ sculpt: s }, colours) => {
    const [main, plume] = [pick(colours, 0), pick(colours, 1)];
    s.within(moved(0, 1.672, -0.01).multiply(turned(-0.13, 0, -0.16)), () => {
      s.loft(
        [
          { y: -0.03, x: 0.15, z: 0.147, back: 0.158 },
          { y: -0.034, x: 0.162, z: 0.16, back: 0.17 },
          { y: 0.006, x: 0.163, z: 0.161, back: 0.171 },
          { y: 0.01, x: 0.158, z: 0.156, back: 0.166 },
          { y: 0.03, x: 0.196, z: 0.176, back: 0.2, cx: 0.018 },
          { y: 0.064, x: 0.196, z: 0.172, back: 0.198, cx: 0.026 },
          { y: 0.09, x: 0.12, z: 0.11, back: 0.13, cx: 0.024 },
          { y: 0.094, x: 0, z: 0, cx: 0.02 },
        ],
        {
          around: 20,
          hang: 'head',
          patch: patch(
            56,
            20,
            cloth(main, { folds: 9, depth: 0.7, hem: { colour: plume, pixels: 2 } }),
          ),
        },
      );
      // A feather with a ragged edge, sweeping back.
      const quill = ramp(plume);
      s.surface(
        2,
        8,
        (u, v) => {
          const bend = v * 1.25;
          const wide = 0.05 * Math.sin(Math.min(1, v * 1.25 + 0.12) * Math.PI) + 0.004;
          const across = (u - 0.5) * 2;
          return [
            0.165 + v * 0.022 + Math.abs(across) * 0.012,
            0.02 + Math.sin(bend) * 0.2 + across * wide * Math.cos(bend),
            0.07 - v * 0.32 - across * wide * 0.5,
          ];
        },
        {
          hang: 'head',
          patch: patch(9, 22, (at) => {
            const edge = Math.min(at.x, 8 - at.x);
            if (edge === 0 && (at.y + at.x) % 3 === 0) return null;
            return tone(quill, at.x === 4 ? 0.3 : 0.6 + ((at.x + at.y) % 3) * 0.12, at, 0);
          }),
        },
      );
      s.ball([0.166, 0.0, 0.055], [0.01, 0.016, 0.016], {
        hang: 'head',
        patch: patch(4, 4, metal('#d0a044', { base: 0.65 }), { metal: 1 }),
        around: 6,
        rows: 4,
      });
    });
  },
};

/** A wide woven straw cone tied under the chin. */
const strawHat: Piece = {
  colours: ['#d8b468', '#8c3b46'],
  hair: 'below',
  make: ({ sculpt: s }, colours) => {
    const [straw, cord] = [pick(colours, 0), pick(colours, 1)];
    const main = ramp(straw);
    s.loft(
      [
        { y: 1.63, x: 0.13, z: 0.13 },
        { y: 1.585, x: 0.282, z: 0.282 },
        { y: 1.592, x: 0.292, z: 0.292 },
        { y: 1.69, x: 0.19, z: 0.19 },
        { y: 1.775, x: 0.085, z: 0.085 },
        { y: 1.818, x: 0.02, z: 0.02 },
        { y: 1.825, x: 0, z: 0 },
      ],
      {
        around: 24,
        hang: 'head',
        patch: patch(84, 26, (at) => {
          const weave = (at.x + (at.y >> 1) * 2) % 4 < 2 ? 0.1 : -0.08;
          const ring = at.y % 5 === 0 ? -0.22 : 0;
          return tone(
            main,
            0.56 + weave + ring + (at.v - 0.5) * 0.12 - (at.v < 0.3 ? 0.2 : 0),
            at,
            0.2,
          );
        }),
      },
    );
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.15, 1.6, 0.03],
          [side * 0.142, 1.46, 0.055],
          [side * 0.05, 1.365, 0.108],
          [0, 1.35, 0.112],
        ],
        () => [0.007, 0.007],
        {
          hang: 'head',
          patch: patch(3, 12, plain(cord, 0.6)),
          rows: 5,
          around: 4,
          side: [0, 0, 1],
        },
      );
    }
  },
};

/** A thin gold band with a gem at the brow. */
const circlet: Piece = {
  colours: ['#d0a044', '#3a7a8a'],
  hair: 'all',
  make: ({ sculpt: s }, colours) => {
    const [gold, gem] = [pick(colours, 0), pick(colours, 1)];
    s.within(
      moved(0, 1.648, 0)
        .multiply(turned(0.06, 0, 0))
        .multiply(moved(0, -1.648, 0)),
      () => {
        s.loft(ringBand(1.648, 0.02, 0.026), {
          around: 20,
          hang: 'head',
          patch: patch(48, 3, metal(gold, { base: 0.66 }), { metal: 1 }),
        });
      },
    );
    jewel(s, [0, 1.65, 0.172], gold, gem);
  },
};

/** All headwear, by id. */
export const HEADWEAR: Readonly<Record<string, Piece>> = {
  hood,
  coif,
  coifCap,
  kettleHelm,
  norseHelm,
  greatHelm,
  kabuto,
  turban,
  furHat,
  feltCap,
  strawHat,
  circlet,
};
