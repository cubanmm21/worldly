/**
 * What the Royal Army's officers wear: half-plate in four makes, the heavy
 * cloak that hangs from one shoulder, and the short drape of a lieutenant. The
 * plates come from Blender (tools/blender/halfplate.py) and are laid around the
 * wearer here, as the knight's are (plate.ts). Only the officers wear gold.
 *
 * Depends on: body.ts, models.ts, paint.ts, piece.ts, sculpt.ts, skeleton.ts,
 * wrap.ts, backs.ts, plate.ts.
 */
import { hangSkirt, hangTorso, torsoAt } from '../body';
import { partsOf, type Surface } from '../models';
import { cloth, ramp, tone, type Painter } from '../paint';
import { pick, type Piece, type Workshop } from '../piece';
import { patch, type Point, type Weights } from '../sculpt';
import { armSpace, SIDES } from '../skeleton';
import { aroundArm, aroundHips, aroundNeck, aroundTrunk, lifted, overShoulder } from '../wrap';
import { hangCloak } from './backs';
import { hide, shared, twice } from './plate';

/** The model all of it comes from. */
export const HALFPLATE = 'model.halfplate';
/** The army's colours: blackened steel, deep crimson, and the gold only officers wear. */
export const ARMY = {
  steel: '#4b4c50',
  crimson: '#8e2630',
  gold: '#d8a840',
  hide: '#3c2a20',
  charcoal: '#3b3e46',
} as const;

/** The narrow plates below a shoulder's cap: how far down, how much they turn with the arm, and how far they stand off. */
const LAMES = [
  { down: 0.062, turn: 0.82, off: 0.0095 },
  { down: 0.088, turn: 0.92, off: 0.007 },
  { down: 0.114, turn: 1, off: 0.0045 },
] as const;
/** How far the cap stands off over them, and how much of it turns with the arm. */
const CAP = { off: 0.0135, turns: 0.6 } as const;
/** Tops of the two hoops around the hips, and how far each stands off, in metres. */
const HOOPS = [
  { top: 0.922, off: 0.001 },
  { top: 0.886, off: 0.0045 },
] as const;
/** The plates over the thighs: one in front and one at the side of each. */
const TASSETS = [
  { turn: 0.5, off: 0.011 },
  { turn: 1.5, off: 0.008 },
] as const;
const TASSET_TOP = 0.868;

/** How one make of half-plate differs from another. */
interface Make {
  readonly breast: 'breast' | 'breastChased' | 'breastServed';
  /** How the steel is finished, if not as usual. */
  readonly steel?: Surface;
  /** Whether the shoulders are enamelled in the third colour. */
  readonly enamelled?: boolean;
  /** Whether a pin of rank is worn on the right breast. */
  readonly pin?: boolean;
}

/** Steel under a coat of enamel. */
const ENAMEL: Surface = { metal: 0.45, rough: 0.42 };

/** Makes half-plate over whatever is worn beneath. Colours: steel, trim, cloth or enamel, and gold. */
const halfplate = (make: Make): Piece => ({
  colours: [ARMY.steel, ARMY.crimson, ARMY.crimson, ARMY.gold],
  bulk: 0.018,
  flare: 0.1,
  hips: 0.034,
  *make({ sculpt: s, body: m, covered }, colours) {
    const [steel, trim, crimson] = [pick(colours, 0), pick(colours, 1), pick(colours, 2)];
    const gold = colours[3] ?? ARMY.gold;
    const finish: Record<number, Surface> = make.steel ? { 0: make.steel } : {};
    // Only gold trim shines as gold; crimson trim is painted on.
    const painted = trim === crimson ? { ...finish, 1: ENAMEL } : finish;
    const put = partsOf(s, HALFPLATE, [steel, trim, crimson, gold, ARMY.hide], painted);
    const onShoulder = make.enamelled
      ? partsOf(s, HALFPLATE, [crimson, trim, crimson, gold, ARMY.hide], { 0: ENAMEL })
      : put;
    const trunk = aroundTrunk(m);
    hide(s, 'torso', 0.92, 1.19);
    hide(s, 'neck', 1.27, 1.34);
    twice(s, () => {
      put('back', hangTorso, trunk);
      put(make.breast, hangTorso, lifted(trunk, 0.004));
      for (const { top, off } of HOOPS) put('hoop', 'hips', lifted(aroundHips(m, top), off));
      for (const { turn, off } of TASSETS) {
        const weights = hangSkirt as (point: Point, u: number, v: number) => Weights;
        const at: Point = [Math.sin(turn) * 0.15, 0.78, Math.cos(turn) * 0.12];
        // The bones are chosen before mirroring, so each half has to ask for its own.
        put(
          'tasset',
          ([x]) => weights([(x < 0 ? -1 : 1) * at[0], at[1], at[2]], 0, 0),
          lifted(aroundHips(m, TASSET_TOP, turn), off),
        );
      }
      put('gorget', 'chest', aroundNeck(m, 1.283));
      if (!covered) put('belt', 'hips', lifted(aroundHips(m, 0.925), 0.0045));
    });
    if (make.pin) {
      put('pin', hangTorso, ([x, y, z]) => trunk([x - 0.092, 1.176 + y + x * 0.12, z + 0.016]));
    }
    for (const side of SIDES) {
      yield;
      const [upper, fore] = [`upperArm${side}`, `foreArm${side}`];
      hide(s, `arm${side}`, -0.1, 0.1);
      hide(s, `arm${side}`, -0.42, -0.285);
      s.within(armSpace(side, m.shoulder), () => {
        for (const { down, turn, off } of LAMES) {
          onShoulder(
            'lame',
            shared([upper, turn], ['chest', 1 - turn]),
            lifted(aroundArm(m, down), off),
          );
        }
        onShoulder(
          'cap',
          shared([upper, CAP.turns], ['chest', 1 - CAP.turns]),
          lifted(overShoulder(m), CAP.off),
        );
        put('vambrace', fore, lifted(aroundArm(m), 0.002));
      });
    }
  },
});

/** Half-plate in four makes, by id. */
export const OFFICERS_ARMOUR: Readonly<Record<string, Piece>> = {
  /** As issued: blackened steel with painted trim, and a pin of rank. */
  officerPlate: halfplate({ breast: 'breast', pin: true }),
  /** The same after years of use: dents beaten out, scratches left. */
  servedPlate: halfplate({ breast: 'breastServed', pin: true, steel: { metal: 1, rough: 0.52 } }),
  /** Polished until it is a mirror. */
  paradePlate: halfplate({ breast: 'breast', pin: true, steel: { metal: 1, rough: 0.1 } }),
  /** A captain's: a gold crest chased on the breast, and enamelled shoulders. */
  captainPlate: halfplate({ breast: 'breastChased', enamelled: true }),
};

/** A cloth that hangs from the left shoulder: how far round it reaches at its top and lower down, in radians from the front. */
interface OneShoulder {
  readonly hem: number;
  readonly flare: number;
  readonly thick: number;
  readonly waves: number;
  /** Its edge in front, and behind. Beyond half a turn is behind the right shoulder. */
  readonly front: readonly [number, number];
  readonly back: readonly [number, number];
  /** How much lower its top is at the far end, and its hem in front, in metres. */
  readonly drop: number;
  readonly rise: number;
}

/** Where the cloth is highest: beside the neck. */
const TOP = 1.375;

/** Hangs a cloth from the left shoulder, pinned on the breast with a gold sun. */
function oneShoulder(shop: Workshop, painter: Painter, shape: OneShoulder, gold: string): void {
  const { sculpt: s, body: m, bulk } = shop;
  const { hem, flare, thick, waves, front, back, drop, rise } = shape;
  const wide = m.shoulder + 0.098 + bulk * 0.6 + thick;
  const deep = (torsoAt(m, 1.2).back ?? 0.1) + bulk + 0.024 + thick;
  const ahead = torsoAt(m, 1.2).z + bulk + 0.02 + thick;
  const place = (u: number, v: number): Point => {
    const t = Math.pow(1 - v, 1.3);
    const top = TOP - drop * Math.max(0, (u - 0.45) / 0.55) ** 1.5;
    const low = hem + rise * Math.max(0, 1 - u / 0.4);
    const y = top - (top - low) * t;
    const shoulder = Math.max(0, Math.min(1, (TOP - y) / 0.13));
    const round = Math.sin(shoulder * Math.PI * 0.5);
    const away = Math.min(1, Math.max(0, (TOP - y) / 0.32));
    const from = front[0] + (front[1] - front[0]) * away;
    const to = back[0] + (back[1] - back[0]) * away;
    const angle = from + (to - from) * u;
    const fall = Math.max(0, (1.3 - y) / 1.1);
    // Folds gather where the pin holds them, and open towards the hem.
    const ripple =
      Math.sin(u * (to - from) * 6.3) * (waves * Math.pow(fall, 0.7) + 0.004 * (1 - fall));
    const z = Math.cos(angle) < 0 ? deep : ahead;
    const x = 0.074 + (wide - 0.074) * round + flare * fall + ripple;
    // It lies over whatever guards the shoulder.
    const over = Math.max(0, Math.sin(angle)) * round * Math.max(0, 1 - Math.abs(y - 1.3) / 0.13);
    return [
      Math.sin(angle) * (x + over * 0.016),
      y - 0.02 * Math.max(0, Math.cos(angle)) * round + over * 0.022,
      Math.cos(angle) * (0.082 + (z - 0.082) * round + flare * 0.62 * fall + ripple * 1.3),
    ];
  };
  s.surface(18, 10, place, {
    hang: hangCloak,
    patch: patch(((back[1] - front[1]) / (Math.PI * 2)) * 260, (TOP - hem) * 150, painter),
  });
  const trunk = aroundTrunk(m);
  partsOf(s, HALFPLATE, [gold, gold, gold, gold])('sun', 'chest', ([x, y, z]) =>
    trunk([x * 1.12 + front[0] * 0.14 + 0.012, 1.246 + y * 1.12, z + 0.034 + thick - y * 0.35]),
  );
}

/** Heavy wool, with a line of gold near its edge if it has any. */
function wool(main: string, edge: string | undefined, folds: number, salt: number): Painter {
  const line = edge === undefined ? null : ramp(edge);
  return cloth(main, {
    folds,
    depth: 1,
    salt,
    woven: 4,
    hem: { colour: main, pixels: 6 },
    over: (at, value) => {
      if (!line) return null;
      const off = Math.min(at.x, at.w - 1 - at.x, at.y);
      return off > 3 && off < 7 ? tone(line, value + 0.1, at, 0) : null;
    },
  });
}

/** Cloths that hang from the left shoulder, by id. Colours: the wool, and the gold of the pin. */
export const OFFICERS_CLOTHS: Readonly<Record<string, Piece>> = {
  /** The captain's heavy cloak, to the calves, pinned with a gold sun. */
  sunCloak: {
    colours: [ARMY.crimson, ARMY.gold],
    cloak: 0.036,
    make: (shop, colours) => {
      oneShoulder(
        shop,
        wool(pick(colours, 0), undefined, 7, 21),
        {
          hem: 0.2,
          flare: 0.09,
          thick: 0.006,
          waves: 0.024,
          front: [0.5, 1.45],
          back: [Math.PI + 0.7, Math.PI + 1.25],
          drop: 0.1,
          rise: 0,
        },
        pick(colours, 1),
      );
    },
  },
  /** A lieutenant's short drape over the left shoulder, with a pin in the shape of a sun. */
  shoulderDrape: {
    colours: [ARMY.crimson, ARMY.gold],
    cloak: 0.03,
    make: (shop, colours) => {
      oneShoulder(
        shop,
        wool(pick(colours, 0), undefined, 5, 23),
        {
          hem: 0.93,
          flare: 0.05,
          thick: 0.002,
          waves: 0.026,
          front: [0.55, 1.12],
          back: [Math.PI - 0.1, Math.PI - 0.35],
          drop: 0.05,
          rise: 0.1,
        },
        pick(colours, 1),
      );
    },
  },
};
