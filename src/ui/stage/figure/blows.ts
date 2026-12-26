/**
 * Every blow, as data: how the body drives it, and where the weapon is when it
 * is wound up, when it lands, and when it has swung through. To add a blow, add
 * an entry to `BLOWS`; two or three for each way of fighting, so that blows in a
 * row differ.
 *
 * The order of a blow is the same for all, as it is in real ones: the weight goes
 * back, the front foot steps in, the hips turn, then the chest, and the arm comes
 * last and fastest. The foot is down just before the blow lands.
 *
 * Depends on: keys.ts, piece.ts (ways of fighting).
 */
import { movement, type ArmKey, type FootKey, type Key, type Movement, type Triple } from './keys';
import type { Style } from './piece';

/** Where a hand is, which way the weapon points, and where the elbow points. */
type Hand = readonly [hand: Triple, way: Triple, elbow?: Triple];

/** One blow. */
interface Blow {
  /** When it is wound up, lands, has swung through, and is over, in seconds. */
  readonly times: readonly [number, number, number, number];
  /**
   * How far the body turns back before it, and on after it has landed, to the left if more
   * than 0, in radians. When it lands, the body faces so that it lands straight ahead.
   */
  readonly turn: readonly [number, number];
  /** How far it leans into it, and how deep the knees bend, in metres. */
  readonly lean?: number;
  readonly dip?: number;
  /** How far the foot steps in, in metres. */
  readonly step?: number;
  /** Which foot steps: the front one (left) unless told otherwise. */
  readonly foot?: 'L' | 'R';
  /** The hand that strikes: wound up, landing, and swung through. */
  readonly hand: readonly [Hand, Hand, Hand];
  /** The other hand, when it does something of its own. */
  readonly other?: readonly [Hand, Hand, Hand];
  /** For two hands on a pole: how far apart they are at those moments, in metres. */
  readonly apart?: readonly [number, number, number];
  /** A foot that strikes instead of a hand: where it is when wound up and when it lands. */
  readonly kick?: readonly [FootKey, FootKey];
  /** How far the hands swing out in front of the chest on their way to the blow, in metres. */
  readonly clear?: number;
  /** Whether the fist itself strikes, and not what it holds. */
  readonly fist?: boolean;
}

/** `raise` lifts the point of the weapon, to make up for how far the chest leans. */
const arm = ([hand, [x, y, z], elbow]: Hand, raise = 0): ArmKey => ({
  hand,
  thumb: [x, y + raise, z],
  ...(elbow ? { elbow } : {}),
});

/** The usual foot step in, in metres; knees; and lean. */
const STEP = 0.24;
const DIP = 0.1;
const LEAN = 0.2;
/** A weapon that points this far ahead still points at the target. */
const AHEAD = 0.7;
/** The foot is down this much before the blow lands, in seconds. */
const PLANTED = 0.03;

/** Half the width of the shoulders, about, and how far along a weapon it is aimed, in metres. */
const SHOULDER = 0.17;
const AIMED = { swing: 0.7, thrust: 2.5 } as const;

/** How far the chest must turn to the left for a weapon held so to be straight ahead, in radians. */
function facing([[x, , z], [wayX, wayY, wayZ]]: Hand, along: number): number {
  const far = along / Math.hypot(wayX, wayY, wayZ);
  return Math.atan2(SHOULDER + x + wayX * far, z + wayZ * far);
}

/** Writes the keys of a blow. A blow of the left hand mirrors one of the right. */
function keysOf(blow: Blow, left: boolean): Key[] {
  const [wind, lands, through, lasts] = blow.times;
  const { lean = LEAN, dip = DIP, step = STEP, foot = 'L', kick } = blow;
  const s = left ? -1 : 1;
  const [back, on] = [blow.turn[0] * s, blow.turn[1] * s];
  const [striking, other] = left ? (['L', 'R'] as const) : (['R', 'L'] as const);
  const hands = (i: 0 | 1 | 2): Pick<Key, 'L' | 'R' | 'joinAt'> => ({
    [striking]: arm(blow.hand[i], i > 0 && blow.hand[i][1][2] > AHEAD ? lean * 0.45 + 0.03 : 0),
    ...(blow.other ? { [other]: arm(blow.other[i]) } : {}),
    ...(blow.apart ? { joinAt: blow.apart[i] } : {}),
  });
  const feet = (stepping: FootKey, standing: FootKey): Pick<Key, 'footL' | 'footR'> =>
    foot === 'L' ? { footL: stepping, footR: standing } : { footR: stepping, footL: standing };
  const mid = (wind + lands) / 2;
  const [windX, windY, windZ] = blow.hand[0][0];
  const rest = through + (lasts - through) * 0.28;
  const down = lands - PLANTED;
  const home = lasts - 0.1;
  const kicking = kick
    ? [
        { at: wind, footR: { ...kick[0], pitch: 0.5 } },
        { at: lands, footR: { ...kick[1], pitch: -0.5 } },
        { at: through, footR: { ...kick[0], pitch: 0.2 } },
        { at: rest + 0.08, footR: { step: [0, 0, 0] as Triple, pitch: 0 } },
      ]
    : [
        { at: wind * 0.75, ...feet({ step: [0, 0, 0] }, { pitch: 0 }) },
        { at: (wind * 0.75 + down) / 2, ...feet({ step: [0, 0.07, step * 0.55] }, {}) },
        { at: down, ...feet({ step: [0, 0, step], pitch: 0 }, { pitch: 0.3 }) },
        { at: through, ...feet({}, { pitch: 0.55 }) },
        { at: rest, ...feet({ step: [0, 0, step] }, { pitch: 0.3 }) },
        { at: (rest + home) / 2, ...feet({ step: [0, 0.045, step * 0.5] }, {}) },
        { at: home, ...feet({ step: [0, 0, 0] }, { pitch: 0 }) },
      ];
  // Whatever swings through, the blow lands straight ahead.
  const thrusts = blow.hand[2][1][2] > AHEAD;
  const along = blow.fist ? 0 : thrusts ? AIMED.thrust : AIMED.swing;
  const landing = kick ? 0 : facing(blow.hand[1], along) * s;
  const [hips, chest] = thrusts && !kick ? [0, 0] : [on * 0.2, on * 0.45];
  const reach = kick ? 0.02 : step * 0.52;
  const keys: Key[] = [
    ...kicking,
    {
      at: wind,
      hips: [-0.015 * s, -0.06 - dip * 0.3, -0.07],
      tilt: [-0.03, 0, 0],
      turn: back * 0.45,
      twist: [-0.08, back * 0.6 - 0.1 * s, 0],
      gaze: 1,
      mouth: 0,
      ...hands(0),
    },
    // The hips are on their way while the arm still hangs back.
    {
      at: mid,
      turn: back * 0.1 + on * 0.1,
      twist: [-0.05, back * 0.55 - 0.1 * s, 0],
      [striking]: { hand: [windX, windY, windZ + (blow.clear ?? 0)] },
    },
    {
      at: lands,
      hips: [0, -0.055 - dip * 0.75, reach],
      tilt: [lean * 0.35, landing * 0.55, 0],
      twist: [lean * 0.45, landing * 0.45, 0],
      mouth: 1,
      ...hands(1),
    },
    {
      at: through,
      hips: [0, -0.055 - dip, reach * 1.12],
      tilt: [lean * 0.45, landing * 0.55 + hips, 0],
      twist: [lean * 0.75, landing * 0.45 + chest, 0],
      ...hands(2),
    },
    // It hangs there for a moment before the body gathers itself.
    {
      at: rest,
      hips: [0, -0.055 - dip * 0.9, reach],
      twist: [lean * 0.65, landing * 0.45 + chest * 0.9, 0],
      mouth: 0,
      ...hands(2),
    },
  ];
  return keys.sort((a, b) => a.at - b.at);
}

/** Pulls the other hand to the chest, out of the way of a cut from the left. */
const ASIDE: readonly [Hand, Hand, Hand] = [
  [
    [0.16, -0.24, 0.14],
    [0, 1, 0.2],
  ],
  [
    [0.2, -0.24, 0.06],
    [0, 1, 0.2],
  ],
  [
    [0.2, -0.24, 0.06],
    [0, 1, 0.2],
  ],
];
/** The other hand leads, and is pulled back as the blow goes out. */
const COUNTER: readonly [Hand, Hand, Hand] = [
  [
    [0.03, -0.12, 0.32],
    [0, 1, 0.2],
  ],
  [
    [0.12, -0.21, 0.16],
    [0, 1, 0.2],
  ],
  [
    [0.16, -0.23, 0.09],
    [0, 1, 0.2],
  ],
];

const UP_ELBOW: Triple = [0.9, 0.1, -0.2];
const OUT_ELBOW: Triple = [0.8, -0.4, -0.5];
/** Below a shaft: a fist cannot point it along the forearm, so the forearm comes from beneath. */
const UNDER_ELBOW: Triple = [0.25, -1, -0.3];
const BACK_ELBOW: Triple = [0.45, -0.2, -1];

/** Down from the right shoulder to the left hip. */
const cut: Blow = {
  times: [0.27, 0.42, 0.54, 1.02],
  turn: [-0.6, 0.75],
  other: COUNTER,
  hand: [
    [[0.17, 0.15, -0.02], [0.2, 0.7, -0.7], UP_ELBOW],
    [[-0.03, -0.03, 0.42], [-0.15, 0.4, 0.9], OUT_ELBOW],
    [[-0.25, -0.27, 0.24], [-0.8, -0.42, 0.35], OUT_ELBOW],
  ],
};
/** Flat, from the left shoulder out to the right. */
const backhand: Blow = {
  times: [0.27, 0.42, 0.54, 1.0],
  turn: [0.5, -0.6],
  other: ASIDE,
  hand: [
    [
      [-0.22, 0.02, 0.27],
      [-0.7, 0.62, -0.25],
      [0.6, 0.2, 0.3],
    ],
    [[0.02, -0.05, 0.43], [-0.05, 0.12, 1], OUT_ELBOW],
    [[0.32, -0.12, 0.18], [0.92, -0.12, 0.3], BACK_ELBOW],
  ],
};
/** Straight ahead, from the hip. */
const thrust: Blow = {
  times: [0.25, 0.4, 0.47, 0.95],
  turn: [-0.65, 0.6],
  other: COUNTER,
  step: 0.3,
  lean: 0.24,
  hand: [
    [[0.13, -0.24, -0.06], [-0.2, 0.12, 1], BACK_ELBOW],
    [[-0.09, -0.02, 0.43], [-0.1, 0.02, 1], OUT_ELBOW],
    [[-0.09, -0.03, 0.43], [-0.1, 0.0, 1], OUT_ELBOW],
  ],
};

/** The blows of every way of fighting. */
const BLOWS: Readonly<Record<Style, readonly Blow[]>> = {
  sword: [cut, backhand, thrust],
  curved: [
    // A cut that is drawn along the target and wheels on past the hip.
    {
      times: [0.25, 0.4, 0.54, 1.0],
      turn: [-0.6, 0.95],
      other: COUNTER,
      hand: [
        [[0.12, 0.2, -0.03], [-0.15, 0.55, -0.8], UP_ELBOW],
        [[-0.01, 0.0, 0.43], [-0.1, 0.45, 0.9], OUT_ELBOW],
        [[-0.28, -0.22, 0.17], [-0.9, -0.2, -0.1], OUT_ELBOW],
      ],
    },
    // Rising from the left hip over the right shoulder.
    {
      times: [0.26, 0.41, 0.55, 1.02],
      turn: [0.45, -0.7],
      other: ASIDE,
      lean: 0.08,
      dip: 0.13,
      hand: [
        [
          [-0.24, -0.24, 0.22],
          [-0.9, -0.1, 0.1],
          [0.7, 0, 0.2],
        ],
        [[0.0, -0.04, 0.43], [-0.15, 0.2, 1], OUT_ELBOW],
        [[0.26, 0.15, 0.14], [0.6, 0.75, -0.2], UP_ELBOW],
      ],
    },
    backhand,
  ],
  fence: [
    // A lunge: the back foot passes far ahead, and the free hand flies back.
    {
      times: [0.24, 0.42, 0.5, 1.08],
      turn: [-0.45, 0.85],
      foot: 'R',
      step: 0.98,
      dip: 0.06,
      lean: 0.22,
      hand: [
        [[0.05, -0.17, 0.12], [-0.12, 0.12, 1], BACK_ELBOW],
        [[-0.05, 0.03, 0.44], [-0.04, -0.04, 1], OUT_ELBOW],
        [[-0.05, 0.03, 0.44], [-0.04, -0.06, 1], OUT_ELBOW],
      ],
      other: [
        [
          [0.05, -0.15, 0.28],
          [0, 1, 0.2],
        ],
        [
          [0.3, -0.06, -0.1],
          [0, 1, 0.1],
        ],
        [
          [0.32, -0.04, -0.14],
          [0, 1, 0.1],
        ],
      ],
    },
    // A quick one to the belly, off the front foot.
    { ...thrust, times: [0.18, 0.31, 0.37, 0.8], step: 0.2, turn: [-0.35, 0.45], dip: 0.14 },
    // A flick of the wrist from above.
    {
      times: [0.2, 0.33, 0.42, 0.85],
      turn: [-0.25, 0.4],
      step: 0.18,
      lean: 0.12,
      hand: [
        [[0.05, 0.0, 0.2], [0.05, 0.95, -0.3], OUT_ELBOW],
        [[-0.05, 0.0, 0.43], [-0.1, 0.25, 1], OUT_ELBOW],
        [[-0.17, -0.12, 0.38], [-0.45, -0.15, 0.9], OUT_ELBOW],
      ],
    },
  ],
  chop: [
    // Straight down, with the whole back.
    {
      times: [0.32, 0.48, 0.6, 1.14],
      turn: [-0.45, 0.5],
      lean: 0.42,
      dip: 0.15,
      other: COUNTER,
      hand: [
        [
          [0.13, 0.25, -0.02],
          [0.08, 0.5, -0.86],
          [0.9, 0.3, 0.1],
        ],
        [[-0.04, -0.02, 0.42], [-0.08, 0.5, 0.86], OUT_ELBOW],
        [[-0.14, -0.33, 0.3], [-0.3, -0.35, 0.9], OUT_ELBOW],
      ],
    },
    // Flat, from the right, like felling a tree.
    {
      times: [0.3, 0.46, 0.58, 1.1],
      turn: [-0.75, 0.85],
      other: COUNTER,
      hand: [
        [
          [0.27, 0.03, -0.1],
          [0.55, 0.55, -0.6],
          [0.6, -0.2, -0.8],
        ],
        [[0.0, -0.09, 0.42], [-0.15, 0.12, 1], OUT_ELBOW],
        [[-0.27, -0.14, 0.24], [-0.95, -0.02, 0.2], OUT_ELBOW],
      ],
    },
    // Back up from the left hip.
    {
      times: [0.3, 0.45, 0.58, 1.08],
      turn: [0.5, -0.65],
      other: ASIDE,
      lean: 0.1,
      dip: 0.14,
      hand: [
        [
          [-0.23, -0.2, 0.24],
          [-0.9, 0.05, 0.2],
          [0.7, 0, 0.2],
        ],
        [[0.0, -0.05, 0.43], [-0.15, 0.3, 0.95], OUT_ELBOW],
        [[0.26, 0.1, 0.16], [0.6, 0.78, 0], UP_ELBOW],
      ],
    },
  ],
  knife: [
    // Low and fast, under the ribs.
    {
      ...thrust,
      times: [0.17, 0.28, 0.34, 0.76],
      turn: [-0.5, 0.65],
      dip: 0.14,
      hand: [
        [[0.12, -0.27, -0.03], [-0.15, 0.2, 1], BACK_ELBOW],
        [[-0.12, -0.13, 0.42], [-0.1, 0.25, 1], OUT_ELBOW],
        [[-0.12, -0.1, 0.42], [-0.1, 0.3, 1], OUT_ELBOW],
      ],
    },
    // A slash across.
    {
      times: [0.18, 0.29, 0.39, 0.8],
      turn: [-0.45, 0.7],
      other: COUNTER,
      lean: 0.14,
      hand: [
        [[0.2, 0.06, 0.1], [0.4, 0.85, -0.2], UP_ELBOW],
        [[-0.04, 0.0, 0.42], [-0.2, 0.25, 0.95], OUT_ELBOW],
        [[-0.27, -0.13, 0.22], [-0.95, 0.05, 0.2], OUT_ELBOW],
      ],
    },
    // Back again, at the throat.
    { ...backhand, times: [0.18, 0.29, 0.38, 0.8], turn: [0.4, -0.5], lean: 0.12 },
  ],
  great: [
    // From over the right shoulder down to the left.
    {
      times: [0.4, 0.58, 0.72, 1.38],
      turn: [-0.65, 0.75],
      lean: 0.32,
      dip: 0.15,
      clear: 0.08,
      step: 0.32,
      hand: [
        [[0.02, 0.12, 0.23], [0.6, 0.62, -0.5], UP_ELBOW],
        [[-0.14, -0.05, 0.44], [-0.1, 0.42, 0.9], OUT_ELBOW],
        [[-0.2, -0.27, 0.34], [-0.8, -0.35, 0.5], OUT_ELBOW],
      ],
    },
    // Flat, from the left.
    {
      times: [0.4, 0.57, 0.71, 1.36],
      turn: [0.6, -0.7],
      lean: 0.18,
      dip: 0.14,
      clear: 0.08,
      step: 0.3,
      hand: [
        [
          [-0.28, -0.05, 0.28],
          [-0.75, 0.55, -0.35],
          [0.7, 0, 0.3],
        ],
        [[-0.13, -0.1, 0.44], [-0.05, 0.15, 1], OUT_ELBOW],
        [[0.06, -0.12, 0.35], [0.9, 0.0, 0.42], OUT_ELBOW],
      ],
    },
    // Straight down from over the head.
    {
      times: [0.42, 0.6, 0.74, 1.42],
      turn: [-0.2, 0.3],
      lean: 0.44,
      dip: 0.17,
      step: 0.34,
      hand: [
        [
          [-0.1, 0.29, 0.17],
          [0.42, 0.62, -0.68],
          [0.9, 0.3, 0.3],
        ],
        [[-0.14, -0.03, 0.41], [-0.02, 0.5, 0.86], OUT_ELBOW],
        [[-0.13, -0.24, 0.34], [0.06, -0.12, 1], OUT_ELBOW],
      ],
    },
  ],
  katana: [
    // Down through the shoulder, and stopped dead.
    {
      times: [0.34, 0.48, 0.58, 1.2],
      turn: [-0.5, 0.6],
      lean: 0.18,
      dip: 0.16,
      step: 0.32,
      hand: [
        [
          [-0.02, 0.22, 0.13],
          [0.42, 0.6, -0.68],
          [0.9, 0.2, 0.2],
        ],
        [[-0.14, -0.05, 0.41], [-0.12, 0.38, 0.92], OUT_ELBOW],
        [[-0.2, -0.24, 0.31], [-0.6, -0.12, 0.8], OUT_ELBOW],
      ],
    },
    // Rising from the left.
    {
      times: [0.32, 0.46, 0.6, 1.18],
      turn: [0.45, -0.55],
      lean: 0.05,
      dip: 0.17,
      step: 0.28,
      hand: [
        [
          [-0.26, -0.2, 0.26],
          [-0.85, 0.1, -0.05],
          [0.7, -0.1, 0.2],
        ],
        [[-0.13, -0.09, 0.41], [-0.08, 0.22, 1], OUT_ELBOW],
        [[0.03, 0.06, 0.27], [0.62, 0.75, 0.1], UP_ELBOW],
      ],
    },
    // A thrust at the throat.
    {
      times: [0.28, 0.42, 0.5, 1.08],
      turn: [-0.45, 0.4],
      lean: 0.16,
      step: 0.36,
      hand: [
        [[-0.05, -0.2, 0.14], [-0.15, 0.22, 1], BACK_ELBOW],
        [[-0.15, -0.05, 0.42], [-0.03, 0.12, 1], OUT_ELBOW],
        [[-0.15, -0.05, 0.42], [-0.03, 0.1, 1], OUT_ELBOW],
      ],
    },
  ],
  // The butt passes outside the arm, so the body stays side on and the point aims a little inwards.
  spear: [
    // Under the arm, from the hip.
    {
      ...thrust,
      times: [0.3, 0.46, 0.54, 1.05],
      turn: [-0.55, 0.1],
      step: 0.32,
      hand: [
        [[0.15, -0.24, -0.04], [-0.24, 0.12, 1], BACK_ELBOW],
        [[0.05, -0.1, 0.38], [-0.24, 0.09, 1], UNDER_ELBOW],
        [[0.05, -0.1, 0.39], [-0.24, 0.07, 1], UNDER_ELBOW],
      ],
    },
    // Low, at the legs.
    {
      ...thrust,
      times: [0.3, 0.46, 0.54, 1.08],
      turn: [-0.55, 0.1],
      step: 0.32,
      dip: 0.17,
      lean: 0.3,
      hand: [
        [[0.17, -0.16, -0.04], [-0.24, 0.0, 1], BACK_ELBOW],
        [[0.06, -0.12, 0.41], [-0.24, -0.22, 1], UNDER_ELBOW],
        [[0.06, -0.12, 0.41], [-0.24, -0.24, 1], UNDER_ELBOW],
      ],
    },
    // High, over the rim of a shield.
    {
      ...thrust,
      times: [0.32, 0.47, 0.55, 1.08],
      turn: [-0.55, 0.1],
      step: 0.28,
      hand: [
        [
          [0.22, 0.0, -0.05],
          [-0.24, 0.04, 1],
          [0.9, -0.3, -0.6],
        ],
        [[0.06, 0.06, 0.42], [-0.24, 0.05, 1], UNDER_ELBOW],
        [[0.06, 0.05, 0.42], [-0.24, 0.09, 1], UNDER_ELBOW],
      ],
    },
  ],
  // Arms are too short to hold a shaft beside the body with both hands, so it runs across the
  // belly, and the body stays side on. The step and the back hand drive it.
  pike: [
    // Straight ahead, the shaft sliding through the front hand.
    {
      times: [0.32, 0.48, 0.57, 1.12],
      turn: [-0.4, -0.2],
      lean: 0.2,
      step: 0.38,
      apart: [0.42, 0.24, 0.24],
      hand: [
        [[0.15, -0.28, -0.06], [-0.66, 0.14, 0.75], BACK_ELBOW],
        [[0.02, -0.22, 0.2], [-0.6, 0.06, 0.8], BACK_ELBOW],
        [[0.02, -0.22, 0.21], [-0.6, 0.04, 0.8], BACK_ELBOW],
      ],
    },
    // Low, at the legs.
    {
      times: [0.32, 0.48, 0.57, 1.14],
      turn: [-0.4, -0.2],
      lean: 0.28,
      dip: 0.17,
      step: 0.38,
      apart: [0.42, 0.24, 0.24],
      hand: [
        [
          [0.16, -0.18, -0.04],
          [-0.66, 0.02, 0.75],
          [0.8, 0, -0.8],
        ],
        [[0.03, -0.18, 0.21], [-0.6, -0.2, 0.78], BACK_ELBOW],
        [[0.03, -0.18, 0.22], [-0.6, -0.24, 0.78], BACK_ELBOW],
      ],
    },
    // A sweep across with the shaft.
    {
      times: [0.34, 0.5, 0.63, 1.2],
      turn: [-0.6, 0.05],
      lean: 0.16,
      dip: 0.14,
      apart: [0.36, 0.28, 0.3],
      hand: [
        [[0.14, -0.28, 0.02], [-0.5, 0.42, 0.75], BACK_ELBOW],
        [[0.04, -0.23, 0.2], [-0.6, 0.14, 0.8], BACK_ELBOW],
        [[0.04, -0.24, 0.23], [-0.82, 0.05, 0.55], BACK_ELBOW],
      ],
    },
  ],
  staff: [
    // The upper end comes down.
    {
      times: [0.32, 0.47, 0.58, 1.12],
      turn: [-0.4, 0.0],
      lean: 0.26,
      dip: 0.13,
      apart: [0.32, 0.28, 0.28],
      hand: [
        [[0.12, -0.26, 0.12], [-0.42, 0.88, 0.3], OUT_ELBOW],
        [[0.04, -0.24, 0.19], [-0.6, 0.25, 0.78], BACK_ELBOW],
        [[0.04, -0.25, 0.21], [-0.62, -0.02, 0.78], BACK_ELBOW],
      ],
    },
    // Swung flat from the right.
    {
      times: [0.32, 0.48, 0.6, 1.14],
      turn: [-0.6, -0.05],
      dip: 0.12,
      apart: [0.34, 0.28, 0.3],
      hand: [
        [[0.14, -0.28, 0.03], [-0.5, 0.5, 0.7], BACK_ELBOW],
        [[0.04, -0.23, 0.2], [-0.6, 0.2, 0.78], BACK_ELBOW],
        [[0.04, -0.24, 0.23], [-0.82, 0.12, 0.55], BACK_ELBOW],
      ],
    },
    // Straight ahead, at the belly.
    {
      times: [0.28, 0.43, 0.5, 1.02],
      turn: [-0.35, -0.25],
      step: 0.32,
      apart: [0.4, 0.24, 0.24],
      hand: [
        [[0.15, -0.28, -0.05], [-0.66, 0.14, 0.75], BACK_ELBOW],
        [[0.02, -0.22, 0.2], [-0.6, 0.06, 0.8], BACK_ELBOW],
        [[0.02, -0.22, 0.21], [-0.6, 0.05, 0.8], BACK_ELBOW],
      ],
    },
  ],
  fists: [
    // The right fist, straight, with the hip behind it.
    {
      times: [0.18, 0.3, 0.36, 0.78],
      turn: [-0.4, 0.8],
      step: 0.18,
      fist: true,
      hand: [
        [[0.07, -0.15, 0.09], [-0.2, 0.95, 0.3], BACK_ELBOW],
        [[-0.12, 0.03, 0.43], [-0.9, 0.4, 0.1], OUT_ELBOW],
        [[-0.12, 0.02, 0.43], [-0.9, 0.4, 0.1], OUT_ELBOW],
      ],
    },
    // A hook to the jaw.
    {
      times: [0.2, 0.33, 0.43, 0.84],
      turn: [-0.55, 0.85],
      step: 0.16,
      fist: true,
      hand: [
        [
          [0.2, -0.14, 0.06],
          [-0.3, 0.9, 0.2],
          [0.7, -0.4, -0.7],
        ],
        [
          [-0.1, 0.03, 0.34],
          [-0.2, 0.95, 0.2],
          [1, 0.1, -0.2],
        ],
        [
          [-0.26, 0.02, 0.22],
          [0.1, 0.95, 0.2],
          [1, 0.2, 0],
        ],
      ],
    },
    // A kick to the belly.
    {
      times: [0.24, 0.38, 0.5, 0.95],
      turn: [-0.2, 0.55],
      lean: -0.28,
      dip: 0.03,
      kick: [
        { step: [-0.03, 0.42, 0.2], knee: [0.2, 0.5, 1] },
        { step: [-0.1, 0.66, 0.74], knee: [0.1, 0.6, 1] },
      ],
      hand: [
        [[0.03, -0.12, 0.24], [-0.2, 0.95, 0.3], OUT_ELBOW],
        [[0.12, -0.24, 0.1], [-0.2, 0.7, 0.7], OUT_ELBOW],
        [[0.08, -0.2, 0.16], [-0.2, 0.9, 0.4], OUT_ELBOW],
      ],
    },
  ],
};

/** The rim of a shield, driven into somebody. */
const BASH: Blow = {
  times: [0.24, 0.38, 0.47, 0.92],
  turn: [-0.3, 0.55],
  step: 0.28,
  lean: 0.26,
  hand: [
    [
      [0.02, -0.17, 0.16],
      [0, 1, 0.05],
    ],
    [
      [-0.06, -0.06, 0.41],
      [0, 1, 0.12],
    ],
    [
      [-0.1, -0.08, 0.38],
      [0, 1, 0.1],
    ],
  ],
};

/** Kicks by somebody with both hands on a weapon, which is held out of the way: a sword, a shaft. */
const [SWORD_KICK, SHAFT_KICK] = (
  [
    [[-0.06, 0.0, 0.33], [-0.3, 0.9, 0.3], OUT_ELBOW],
    [[-0.02, -0.06, 0.3], [-0.85, 0.5, 0.15], OUT_ELBOW],
  ] as const
).map((held: Hand): Blow => ({ ...(BLOWS.fists[2] as Blow), hand: [held, held, held] })) as [
  Blow,
  Blow,
];

const known = new Map<Blow, Movement[]>();
function made(blow: Blow, left: boolean): Movement {
  const both = known.get(blow) ?? [];
  known.set(blow, both);
  const [, lands, , lasts] = blow.times;
  return (both[left ? 1 : 0] ??= movement(lasts, lands, keysOf(blow, left)));
}
const choose = (blows: readonly Blow[], variant: number): Blow =>
  blows[Math.abs(Math.floor(variant)) % blows.length] as Blow;

/** How many blows a way of fighting has. */
export const blowsOf = (style: Style): number => BLOWS[style].length;

/** A blow of the right hand, or of both. */
export const blowOf = (style: Style, variant: number): Movement =>
  made(choose(BLOWS[style], variant), false);

/** A kick, for whoever has both hands on a weapon. */
export const kick = (shaft: boolean): Movement => made(shaft ? SHAFT_KICK : SWORD_KICK, false);

/** A blow of the left hand: with a weapon, with a shield, or with a bare fist. */
export function offBlowOf(style: Style, shield: boolean, variant: number): Movement {
  if (shield) return made(BASH, true);
  // The left foot would have to kick from the front, so bare hands only punch.
  const blows = style === 'fists' ? BLOWS.fists.slice(0, 2) : BLOWS[style];
  return made(choose(blows, variant), true);
}
