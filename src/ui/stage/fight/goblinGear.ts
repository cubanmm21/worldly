/**
 * What goblins carry, and what they have taken from farms: sickles and
 * pitchforks, crossbows, pots of fire, cleavers, a blade off a plough, a drum;
 * crow feathers, a cowbell, somebody's straw hat. Each rank of the Rooks has its
 * own, told by the weapon of its body (foes.json).
 *
 * Space: as goblinBody.ts. Things held are sculpted in the closed hand, with +Y
 * along the handle and +Z the way the knuckles point.
 *
 * Depends on: three.js, animal/dogForm.ts (leaf), figure (paint, sculpt,
 * skeleton), pixels.ts, random.ts.
 */
import { Matrix4, Vector3 } from 'three';
import { leaf } from '../animal/dogForm';
import { cloth, plain, ramp, tone, wood, type Painter } from '../figure/paint';
import { patch, type Hang, type Point, type Sculpt } from '../figure/sculpt';
import { gripSpace, JOINT, SIDES, sign, type Side } from '../figure/skeleton';
import { tilingNoise } from '../pixels';
import { hash } from '../random';

/** What a goblin is among the others, which its body, gear, and way of fighting follow. */
export type Rank =
  'digger' | 'slinger' | 'sickle' | 'fork' | 'bow' | 'pots' | 'cleavers' | 'chief' | 'drum';

/** The rank each weapon belongs to. Any other is that of the wild ones, who have their claws. */
const RANKS: Readonly<Record<string, Rank>> = {
  stones: 'slinger',
  sickle: 'sickle',
  pitchfork: 'fork',
  goblinCrossbow: 'bow',
  firePots: 'pots',
  twinCleavers: 'cleavers',
  ploughblade: 'chief',
  drumsticks: 'drum',
};

/** The rank of a goblin with this weapon. */
export const rankOf = (weapon: string | null): Rank => RANKS[weapon ?? ''] ?? 'digger';

/** How far what each holds reaches along its handle, up and down from the fist, in metres. */
export const REACHES: Readonly<Partial<Record<Rank, readonly [up: number, down: number]>>> = {
  sickle: [0.36, 0.1],
  fork: [1.2, 0.72],
  bow: [0.42, 0.24],
  pots: [0.12, 0.06],
  cleavers: [0.34, 0.08],
  chief: [1.06, 0.4],
  drum: [0.26, 0.06],
};
/** Ranks with something in the left hand as well. */
export const BOTH_HANDS: ReadonlySet<Rank> = new Set(['cleavers', 'drum']);

const IRON = '#8b8f96';
const RUST = ramp('#6b4a38');
const BRASS = '#c89a44';
const ROPE = ramp('#a08a5a');

/** Old iron, spotted with rust, with a bright edge along one side. */
const blade = (wide: number, high: number, keen = true): ReturnType<typeof patch> => {
  const shades = ramp(IRON);
  return patch(
    wide,
    high,
    (at) => {
      if (keen && at.u > 0.4 && at.u < 0.6) return tone(shades, 0.95, at, 0);
      const cloud = tilingNoise(at.u * 6, at.v * 6, 6, 23) + (hash(at.x, at.y, 23) - 0.5) * 0.3;
      return cloud > 0.62
        ? tone(RUST, 0.3 + cloud * 0.2, at, 0.1)
        : tone(shades, 0.32 + cloud * 0.35, at, 0.1);
    },
    { metal: 0.75 },
  );
};
const timber = (long: number): ReturnType<typeof patch> => patch(8, long, wood('#7a5a38'));
const rope = (): ReturnType<typeof patch> =>
  patch(40, 5, (at) => tone(ROPE, 0.4 + ((at.x + at.y) % 4 < 2 ? 0.2 : 0), at, 0));
const brassy = (wide = 12, high = 12): ReturnType<typeof patch> =>
  patch(wide, high, (at) => tone(ramp(BRASS), 0.35 + at.v * 0.45, at, 0), { metal: 0.85 });

/** The width of a blade that lies in the plane of the swing. */
const inSwing = (_: Vector3, forward: Vector3): Vector3 =>
  new Vector3(1, 0, 0).cross(forward).normalize();

/** Puts into its hands what it fights with. */
export function weapons(s: Sculpt, rank: Rank, shoulder: number): void {
  const hold = (side: Side, make: (hang: Hang) => void): void => {
    s.within(gripSpace(side, shoulder), () => {
      make(`grip${side}`);
    });
  };
  if (rank === 'sickle') hold('R', (hang) => sickle(s, hang));
  if (rank === 'fork') hold('R', (hang) => pitchfork(s, hang));
  if (rank === 'bow') {
    hold('R', (hang) => {
      // Held across the body the palm is up, and so is the groove the bolt lies in.
      s.within(new Matrix4().makeRotationY(-Math.PI / 2), () => crossbow(s, hang));
    });
  }
  if (rank === 'pots') hold('R', (hang) => firePot(s, [0, 0.05, 0.01], hang, 1));
  if (rank === 'chief') hold('R', (hang) => ploughblade(s, hang));
  for (const side of SIDES) {
    if (rank === 'cleavers') hold(side, (hang) => cleaver(s, hang));
    if (rank === 'drum') hold(side, (hang) => drumstick(s, hang));
  }
}

function haft(s: Sculpt, hang: Hang, from: number, to: number, thick = 0.0135): void {
  s.tube(
    [
      [0, from, 0],
      [0, to, 0],
    ],
    () => [thick, thick],
    { hang, around: 6, rows: 1, patch: timber(Math.round((to - from) * 90)) },
  );
}

function sickle(s: Sculpt, hang: Hang): void {
  haft(s, hang, -0.09, 0.1);
  s.tube(
    [
      [0, 0.09, 0],
      [0, 0.17, -0.05],
      [0, 0.29, -0.045],
      [0, 0.37, 0.05],
      [0, 0.36, 0.17],
      [0, 0.28, 0.25],
    ],
    (v) => [0.004 + 0.022 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)), 0.005 - v * 0.003],
    { hang, around: 6, rows: 11, side: inSwing, patch: blade(12, 60) },
  );
}

function pitchfork(s: Sculpt, hang: Hang): void {
  haft(s, hang, -0.72, 0.92, 0.0145);
  const iron = blade(6, 26, false);
  s.tube(
    [
      [0, 0.86, 0],
      [0, 0.96, 0],
    ],
    () => [0.021, 0.021],
    { hang, around: 6, rows: 1, patch: iron },
  );
  for (const aside of [-1, 0, 1]) {
    s.tube(
      [
        [0, 0.94, 0],
        [aside * 0.07, 0.965, 0],
        [aside * 0.082, 1.06, 0.012],
        // One tine is bent.
        [aside * 0.075 + (aside > 0 ? 0.022 : 0), aside === 0 ? 1.22 : 1.19, -0.015],
      ],
      (v) => [0.0095 * (1 - v * 0.75), 0.0095 * (1 - v * 0.75)],
      { hang, around: 5, rows: 5, patch: iron },
    );
  }
}

/** A crossbow made for somebody larger, sawn short. */
function crossbow(s: Sculpt, hang: Hang): void {
  const stock = patch(12, 50, wood('#6a4a2e'));
  s.block([0, 0.08, 0.018], [0.02, 0.3, 0.024], { hang, patch: stock });
  s.block([0, -0.2, -0.006], [0.018, 0.045, 0.05], { hang, patch: stock });
  const arms = blade(8, 50, false);
  s.tube(
    [
      [-0.27, 0.25, 0.034],
      [-0.15, 0.34, 0.034],
      [0, 0.365, 0.034],
      [0.15, 0.34, 0.034],
      [0.27, 0.25, 0.034],
    ],
    (v) => [0.019 - Math.abs(v - 0.5) * 0.02, 0.009],
    { hang, around: 6, rows: 10, side: [0, 0, 1], patch: arms },
  );
  const cord = patch(3, 20, (at) => tone(ROPE, 0.7, at, 0));
  s.tube(
    [
      [-0.265, 0.25, 0.036],
      [0, 0.12, 0.05],
      [0.265, 0.25, 0.036],
    ],
    () => [0.004, 0.004],
    { hang, around: 4, rows: 2, patch: cord },
  );
  // The bolt, with a crow feather for a vane.
  s.tube(
    [
      [0, 0.13, 0.052],
      [0, 0.43, 0.052],
    ],
    (v) => [v > 0.9 ? 0.003 : 0.0065, v > 0.9 ? 0.003 : 0.0065],
    { hang, around: 4, rows: 4, patch: plainPatch('#b8a070') },
  );
  s.tube(
    [
      [0, 0.36, 0.034],
      [0, 0.375, -0.03],
    ],
    () => [0.03, 0.006],
    { hang, around: 6, rows: 1, patch: rope() },
  );
}
const plainPatch = (hex: string, wide = 6, high = 10): ReturnType<typeof patch> =>
  patch(wide, high, plain(hex));

/** A stoppered pot of pitch with a rag in its neck. `lit` is how brightly the rag burns. */
function firePot(s: Sculpt, [x, y, z]: Point, hang: Hang, lit = 0): void {
  const clay = ramp('#a4583a');
  s.ball([x, y, z], [0.054, 0.056, 0.054], {
    hang,
    around: 9,
    rows: 6,
    patch: patch(34, 20, (at) => {
      // Pitch has run down it.
      const run = 0.62 + hash(Math.floor(at.u * 11), 5) * 0.25;
      return at.v > run ? [30, 24, 26] : tone(clay, 0.35 + at.v * 0.35, at, 0.15);
    }),
  });
  s.tube(
    [
      [x, y + 0.045, z],
      [x, y + 0.082, z],
    ],
    () => [0.02, 0.02],
    { hang, around: 7, rows: 1, patch: plainPatch('#8a4a32', 14, 5) },
  );
  s.tube(
    [
      [x, y + 0.075, z],
      [x + 0.008, y + 0.115, z + 0.01],
      [x - 0.004, y + 0.15, z + 0.004],
    ],
    (v) => [0.017 * (1 - v * 0.8), 0.014 * (1 - v * 0.8)],
    {
      hang,
      around: 5,
      rows: 3,
      patch: patch(
        8,
        12,
        (at) =>
          lit > 0 && at.v > 0.3
            ? at.v > 0.7
              ? [255, 232, 140]
              : [255, 140, 44]
            : tone(ramp('#cbb890'), 0.5, at),
        { glow: lit },
      ),
    },
  );
}

function cleaver(s: Sculpt, hang: Hang): void {
  haft(s, hang, -0.08, 0.09);
  s.surface(
    8,
    5,
    leaf(
      {
        path: [
          [0, 0.08, 0.03],
          [0, 0.2, 0.034],
          [0, 0.33, 0.03],
        ],
        side: [0, 0, 1],
        wide: (v) => (v < 0.12 ? 0.02 : 0.058 + v * 0.012),
        thick: 0.005,
        cup: 0,
      },
      5,
    ),
    { hang, closed: true, patch: blade(30, 28, false) },
  );
}

/** The share of a plough, bound to a shaft: as long as she is, and never meant to be lifted. */
function ploughblade(s: Sculpt, hang: Hang): void {
  haft(s, hang, -0.4, 0.62, 0.0165);
  const rows = 8;
  s.surface(
    10,
    rows,
    leaf(
      {
        path: [
          [0, 0.4, 0.03],
          [0.004, 0.6, 0.075],
          [0.014, 0.82, 0.085],
          [0, 1.06, 0.0],
        ],
        side: [0, 0, 1],
        wide: (v) => 0.018 + 0.12 * Math.sin(Math.PI * Math.min(1, 0.22 + v * 0.78)) ** 0.7,
        thick: 0.012,
        // Curled over, as it was to turn the earth.
        cup: 0.22,
      },
      rows,
    ),
    { hang, closed: true, patch: blade(56, 80, false) },
  );
  for (const y of [0.42, 0.52]) {
    s.tube(
      [
        [0, y, 0],
        [0, y + 0.05, 0.006],
      ],
      () => [0.029, 0.031],
      { hang, around: 7, rows: 1, patch: rope() },
    );
  }
}

function drumstick(s: Sculpt, hang: Hang): void {
  haft(s, hang, -0.06, 0.22, 0.011);
  // A knob of bone.
  s.ball([0, 0.235, 0], [0.026, 0.03, 0.026], {
    hang,
    around: 6,
    rows: 4,
    patch: plainPatch('#d8ccaa'),
  });
}

/** One black feather with a torn edge, from `at` to `tip`. */
export function feather(
  s: Sculpt,
  at: Point,
  tip: Point,
  hang: Hang,
  salt = 0,
  wide = 0.026,
): void {
  const rows = 4;
  const [dx, dy, dz] = [tip[0] - at[0], tip[1] - at[1], tip[2] - at[2]];
  const long = Math.hypot(dx, dy, dz);
  const side = new Vector3(dy, -dx, 0.3 * long).normalize();
  s.surface(
    6,
    rows,
    leaf(
      {
        path: [at, [at[0] + dx * 0.5, at[1] + dy * 0.5 + long * 0.06, at[2] + dz * 0.5], tip],
        side: [side.x, side.y, side.z],
        wide: (v) => 0.004 + wide * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.86)) ** 0.8,
        thick: 0.003,
        cup: 0.15,
      },
      rows,
    ),
    {
      hang,
      closed: true,
      patch: patch(
        20,
        Math.max(12, Math.round(long * 150)),
        (at2) => {
          const across = Math.sin((at2.u - 0.5) * Math.PI * 2);
          if (Math.abs(across) < 0.14) return [92, 88, 96];
          const barb = (at2.y * 2 + Math.round(Math.abs(across) * 6) + salt) % 7;
          if (Math.abs(across) > 0.55 && barb === 0) return null;
          // Black, with the blue of a crow where it catches the light.
          return barb < 3 ? [42, 46, 66] : [24, 24, 34];
        },
        { metal: 0.3 },
      ),
    },
  );
}

/**
 * The drum: the bone it hangs on, which no goblin uses for a skirt; its middle, from the
 * hips; half its height; how far it leans to whoever beats it; and how far to the side it
 * comes to rest when that one falls.
 */
export const DRUM = {
  bone: 'skirtA2',
  middle: [0, 0.99 - JOINT.pelvis, 0.4],
  half: 0.15,
  lean: 0.55,
  aside: -0.62,
} as const;

/** A drum as wide as Nib is, on a rope around the neck. */
export function drum(s: Sculpt): void {
  // On its bone as if that sat at the hips, where goblin.ts keeps it.
  const { half, lean, bone } = DRUM;
  const middle: Point = [0, 0.99, 0.4];
  const wide = 0.27;
  // Its axis leans toward whoever beats it.
  const on = (angle: number, share: number, up: number): Point => {
    const [x, z] = [Math.sin(angle) * wide * share, Math.cos(angle) * wide * share];
    return [
      middle[0] + x,
      middle[1] + up * Math.cos(lean) + z * Math.sin(lean),
      middle[2] - up * Math.sin(lean) + z * Math.cos(lean),
    ];
  };
  const staves = ramp('#7c3a2a');
  const hide = ramp('#d6c19a');
  s.surface(
    16,
    4,
    (u, v) => on((u - 0.5) * Math.PI * 2, 1 + Math.sin(v * Math.PI) * 0.08, (v - 0.5) * 2 * half),
    {
      hang: bone,
      closed: true,
      patch: patch(150, 34, (at) => {
        // Cords zigzag between two hoops, over painted staves.
        if (at.v < 0.12 || at.v > 0.88) return tone(ramp('#5a3a22'), 0.5, at);
        const zig = Math.abs(((at.u * 10) % 1) * 2 - 1);
        if (Math.abs(zig - (at.v - 0.12) / 0.76) < 0.07) return tone(ROPE, 0.7, at, 0);
        return tone(staves, at.x % 9 === 0 ? 0.15 : 0.5, at, 0.2);
      }),
    },
  );
  const skin = patch(60, 20, (at) => {
    // A rook, drawn with a finger, by somebody who had seen one once.
    const far = 1 - at.v;
    const wing = Math.abs(far - 0.45 - Math.abs(Math.sin(at.u * Math.PI * 2)) * 0.2) < 0.08;
    return wing && Math.abs(Math.cos(at.u * Math.PI * 2)) < 0.75
      ? tone(ramp('#6a2a22'), 0.4, at, 0.1)
      : tone(hide, 0.45 + far * 0.2, at, 0.2);
  });
  for (const end of [1, -1]) {
    s.surface(16, 2, (u, v) => on((u - 0.5) * Math.PI * 2 * end, 1.02 - v * 1.02, end * half), {
      hang: bone,
      closed: true,
      patch: skin,
    });
  }
  s.tube(
    [
      [0.2, 1.1, 0.26],
      [0.13, 1.32, 0.05],
      [0, 1.38, -0.12],
      [-0.13, 1.32, 0.05],
      [-0.2, 1.1, 0.26],
    ],
    () => [0.014, 0.01],
    { hang: 'chest', around: 5, rows: 10, patch: rope() },
  );
  for (const side of SIDES) {
    const x = sign(side) * 0.25;
    for (const i of [0, 1]) {
      feather(s, [x, 1.0, 0.36], [x * 1.25, 0.76 + i * 0.05, 0.36 + i * 0.09], bone, i);
    }
  }
}

/** A row of pots on the belt, and a leather apron with holes burnt in it. */
export function potBelt(s: Sculpt): void {
  for (const [x, z] of [
    [0.15, 0.02],
    [0.1, -0.1],
    [-0.15, 0.0],
  ] as const) {
    firePot(s, [x, 0.8, z], 'hips');
  }
}

/** A bucket of bolts on the back. */
export function quiver(s: Sculpt): void {
  const at = (v: number): Point => [-0.06 + v * 0.13, 1.02 + v * 0.3, -0.2];
  s.tube([at(0), at(1)], () => [0.05, 0.04], {
    hang: 'chest',
    around: 8,
    rows: 2,
    patch: patch(30, 36, cloth('#6a4a30', { folds: 2, depth: 0.4 })),
  });
  for (let i = 0; i < 5; i++) {
    const [x, y, z] = at(0.95);
    const aside = (i - 2) * 0.017;
    feather(
      s,
      [x + aside, y, z + (i % 2) * 0.02],
      [x + 0.05 + aside * 1.8, y + 0.13 + hash(i, 3) * 0.03, z],
      'chest',
      i,
      0.012,
    );
  }
}

/** A farmer's straw hat, with holes torn in it for ears. `y` is the height of its brim above the head bone. */
export function strawHat(s: Sculpt): void {
  const straw = ramp('#d2b060');
  const woven = (torn: number): Painter => {
    return (at) => {
      if (torn > 0 && at.v < torn * hash(Math.floor(at.x / 3), 7)) return null;
      const braid = (at.x + Math.floor(at.y / 2) * 3) % 6 < 3;
      return tone(straw, (braid ? 0.6 : 0.42) - (at.y % 4 === 0 ? 0.14 : 0), at, 0.12);
    };
  };
  const ring =
    (rows: readonly (readonly [reach: number, y: number])[]) =>
    (u: number, v: number): Point => {
      const angle = (u - 0.5) * Math.PI * 2;
      const [reach, y] = rows[Math.round(v * (rows.length - 1))] ?? [0, 0];
      // Pushed back on the head, and never quite straight.
      const [x, z] = [Math.sin(angle) * reach, Math.cos(angle) * reach * 1.06];
      return [x, y + z * 0.2 + x * 0.08 + Math.sin(angle * 3) * reach * 0.03, z - 0.04];
    };
  s.surface(
    18,
    3,
    ring([
      [0.3, 0.2],
      [0.24, 0.21],
      [0.18, 0.224],
      [0.142, 0.226],
    ]),
    { hang: 'head', closed: true, patch: patch(150, 26, woven(0.4)) },
  );
  s.surface(
    16,
    4,
    ring([
      [0.146, 0.222],
      [0.14, 0.27],
      [0.125, 0.33],
      [0.08, 0.356],
      [0, 0.36],
    ]),
    { hang: 'head', closed: true, patch: patch(96, 34, woven(0)) },
  );
  s.surface(
    16,
    1,
    ring([
      [0.15, 0.226],
      [0.148, 0.256],
    ]),
    { hang: 'head', closed: true, patch: patch(60, 5, plain('#8c3a2a')) },
  );
}

/** A cooking pot upside down, with its handle for a chin strap. */
export function potHelmet(s: Sculpt): void {
  const rows = [
    [0.162, 0.19],
    [0.166, 0.2],
    [0.158, 0.21],
    [0.156, 0.3],
    [0.13, 0.34],
    [0, 0.345],
  ] as const;
  s.surface(
    16,
    5,
    (u, v) => {
      const angle = (u - 0.5) * Math.PI * 2;
      const [reach, y] = rows[Math.round(v * 5)] ?? [0, 0];
      const z = Math.cos(angle) * reach;
      return [Math.sin(angle) * reach, y + z * 0.16, z - 0.03];
    },
    { hang: 'head', closed: true, patch: blade(90, 36, false) },
  );
  for (const side of SIDES) {
    s.ball([sign(side) * 0.163, 0.24, -0.02], [0.016, 0.016, 0.016], {
      hang: 'head',
      around: 6,
      rows: 3,
      patch: brassy(6, 6),
    });
  }
}

/** The collar and straps of a plough horse, with brasses, and a mantle of crow feathers over them. */
export function harness(s: Sculpt, round: (angle: number, y: number, out: number) => Point): void {
  const hide = ramp('#5a3522');
  const strap = patch(80, 10, (at) =>
    at.y % 9 === 1 || at.y % 9 === 8 ? tone(ROPE, 0.6, at, 0) : tone(hide, 0.45, at, 0.2),
  );
  // The collar: thick as an arm, lower in front than behind.
  s.tube(
    Array.from({ length: 13 }, (_, i): Point => {
      const angle = (i / 12) * Math.PI * 2;
      return round(angle, 1.25 - Math.cos(angle) * 0.09, 0.035);
    }),
    () => [0.042, 0.036],
    { hang: 'chest', around: 7, rows: 16, capped: false, patch: strap },
  );
  for (const y of [1.0, 1.06]) {
    s.surface(12, 1, (u, v) => round((u - 0.5) * Math.PI * 2, y + v * 0.032, 0.018), {
      hang: 'chest',
      closed: true,
      patch: strap,
    });
  }
  for (const [angle, y] of [
    [0, 1.13],
    [0, 1.03],
    [0.7, 1.05],
    [-0.7, 1.05],
  ] as const) {
    const [x, h, z] = round(angle, y, 0.045);
    s.ball([x, h, z], [0.034, 0.034, 0.012], {
      hang: 'chest',
      around: 9,
      rows: 4,
      patch: brassy(),
    });
  }
  for (let i = 0; i < 11; i++) {
    const angle = Math.PI + (i - 5) * 0.36;
    const from = round(angle, 1.27, 0.05);
    const to = round(angle, 1.0 - hash(i, 5) * 0.08, 0.11);
    feather(s, from, to, 'chest', i, 0.04);
  }
}

/** What it is proudest of, on a string: a cowbell, a horseshoe, or a spoon. `at` is where the string ends. */
export function keepsake(s: Sculpt, which: number, [x, y, z]: Point): void {
  const hang = 'chest';
  if (which === 0) {
    s.tube(
      [
        [x, y, z + 0.016],
        [x, y - 0.03, z + 0.026],
        [x, y - 0.09, z + 0.034],
      ],
      (v) => [0.02 + v * 0.02, 0.014 + v * 0.014],
      { hang, around: 8, rows: 3, square: 3, patch: brassy(24, 14) },
    );
  } else if (which === 1) {
    s.tube(
      Array.from({ length: 9 }, (_, i): Point => {
        const angle = -2.4 + (i / 8) * 4.8;
        return [x + Math.sin(angle) * 0.042, y - 0.045 + Math.cos(angle) * 0.046, z + 0.016];
      }),
      () => [0.013, 0.006],
      { hang, around: 5, rows: 10, side: [0, 0, 1], patch: blade(6, 40, false) },
    );
  } else {
    haftAt(s, hang, [x, y, z + 0.012], [x, y - 0.1, z + 0.026]);
    s.ball([x, y - 0.125, z + 0.028], [0.026, 0.036, 0.01], {
      hang,
      around: 7,
      rows: 4,
      patch: plainPatch('#a07a4c'),
    });
  }
}

function haftAt(s: Sculpt, hang: Hang, from: Point, to: Point): void {
  s.tube([from, to], () => [0.008, 0.007], { hang, around: 5, rows: 1, patch: timber(12) });
}
