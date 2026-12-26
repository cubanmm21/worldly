/**
 * What is worn on legs, feet, and hands.
 *
 * Depends on: body.ts, clothes.ts, .ts, models.ts, paint.ts, piece.ts,
 * plate.ts, sculpt.ts, skeleton.ts, wrap.ts.
 */
import { tilingNoise, type Rgb } from '../../pixels';
import { feet, hands, hangLeg, leggings, legRing, sleeves, SOLE, type Measures } from '../body';
import { frosted, FUR_PIXELS, furTrim, pelt } from '../fur';
import { partNames, partsOf } from '../models';
import {
  cloth,
  creases,
  leather,
  near,
  ramp,
  speck,
  tone,
  touched,
  type Dab,
  type Painter,
  type Seam,
} from '../paint';
import { pick, type Piece } from '../piece';
import { patch, ringPoint, type Sculpt } from '../sculpt';
import { JOINT, legSpace, SIDES } from '../skeleton';
import { aroundLeg } from '../wrap';
import { fitting } from './clothes';
import { gauntlets, plateLegs, sabatons } from './plate';

/** Straps of the pieces here that have no colour of their own. */
const [HIDE, DARK_HIDE] = ['#5a3a24', '#3a281c'];

/** Close-fitting woollen hose. */
const hose: Piece = {
  colours: ['#5a5048'],
  make: ({ sculpt, body }, colours) => {
    leggings(sculpt, body, {
      painter: cloth(pick(colours, 0), { folds: 3, depth: 0.45 }),
      grow: 0.004,
    });
  },
};

/** Loose trousers, gathered below the knee and bound with wraps. */
const trousers: Piece = {
  colours: ['#6a5a48', '#a58a68'],
  make: ({ sculpt, body }, colours) => {
    const wrap = ramp(colours[1] ?? '#a58a68');
    leggings(sculpt, body, {
      grow: (y) => 0.006 + near(y, 0.42, 0.2) * 0.03 + (y > 0.42 ? 0.014 : 0),
      painter: cloth(pick(colours, 0), {
        folds: 4,
        depth: 0.9,
        salt: 5,
        over: (at) =>
          at.v < 0.3 ? tone(wrap, (at.y + (at.x >> 2)) % 3 === 0 ? 0.2 : 0.55, at, 0) : null,
      }),
      rows: 11,
    });
  },
};

/** How many times finer than usual leather is painted: about 200 pixels to the metre. */
const FINE = 4;

/** Splinted guards over the shins and caps over the knees, strapped on over hose. */
const greaves: Piece = {
  colours: ['#aab2ba', '#5a4c44'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, under] = [pick(colours, 0), pick(colours, 1)];
    leggings(s, m, {
      painter: cloth(under, { folds: 3, depth: 0.7, woven: 2.5 }),
      grow: 0.006,
      fine: FINE,
    });
    // The straps that hold them, showing behind.
    for (const y of [0.158, 0.286]) {
      leggings(s, m, {
        from: y - 0.009,
        to: y + 0.009,
        grow: 0.0095,
        rows: 1,
        fine: FINE,
        painter: leather(HIDE, false, 0.46, {}),
      });
    }
    const flat = aroundLeg(m);
    const knee = aroundLeg(m, JOINT.knee + 0.004);
    for (const side of SIDES) {
      s.within(legSpace(side), () => {
        fitting(s, 'shin', [steel, HIDE], `shin${side}`, ([x, y, z]) => flat([x, y, z + 0.009]));
        fitting(
          s,
          'knee',
          [steel, HIDE],
          // Half with the thigh and half with the shin, as one stiff cap.
          () => [
            [`thigh${side}`, 0.5],
            [`shin${side}`, 0.5],
          ],
          ([x, y, z]) => knee([x, y, z + 0.011]),
        );
      });
    }
  },
};

/** All legwear, by id. */
export const LEGWEAR: Readonly<Record<string, Piece>> = {
  hose,
  trousers,
  greaves,
  plateLegs,
};

/** Low leather shoes. */
const shoes: Piece = {
  colours: ['#6e4526'],
  make: ({ sculpt, body }, colours) => {
    const hide = leather(pick(colours, 0));
    feet(sculpt, hide, { toe: 0.012 });
    leggings(sculpt, body, { from: 0.075, to: 0.15, grow: 0.012, rows: 3, painter: hide });
  },
};

/** The leather of a boot's foot: a cap over the toes, a welt along the sole, and creases where the toes bend. */
function vamp(main: string): Painter {
  // Where the sole begins, across the picture.
  const welt = Math.acos(SOLE) / (Math.PI * 2);
  return leather(main, false, 0.5, {
    bend: (at) => creases(at, 0.5, 0.13, 3, 3),
    worn: (at) => near(at.v, 0.86, 0.16) * 0.7,
    seams: (at) => [
      [(at.v - 0.68 - Math.abs(at.u - 0.5) * 0.12) * at.h, at.x],
      [(welt - Math.abs(at.u - 0.5)) * at.w, at.y],
    ],
  });
}

/** Tall boots with a turned-down cuff, and a buckled strap around the ankle. */
const boots: Piece = {
  colours: ['#6e4526', '#8a6038', '#d0a044'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, cuff] = [pick(colours, 0), colours[1] ?? pick(colours, 0)];
    feet(s, vamp(main), { grow: 0.004, fine: FINE });
    leggings(s, m, {
      from: 0.07,
      to: 0.36,
      grow: (y) => 0.012 + near(y, 0.1, 0.05) * 0.004,
      rows: 6,
      fine: FINE,
      painter: leather(main, false, 0.5, {
        // Deep creases over the ankle, softer ones where the shaft sinks.
        bend: (at) => creases(at, 0.2, 0.18, 4, 7) + creases(at, 0.6, 0.24, 3, 8) * 0.5,
        // A seam up the back, where the picture begins and ends.
        seams: (at) => [[Math.min(at.x, at.w - 1 - at.x), at.y]],
      }),
    });
    leggings(s, m, {
      from: 0.318,
      to: 0.385,
      grow: 0.02,
      rows: 2,
      fine: FINE,
      lip: 0.009,
      painter: leather(cuff, false, 0.58, {
        sewn: { low: 3 },
        seams: (at) => [[Math.min(at.x, at.w - 1 - at.x), at.y]],
      }),
    });
    const ankle = 0.1175;
    leggings(s, m, {
      from: ankle - 0.011,
      to: ankle + 0.011,
      grow: 0.0205,
      rows: 1,
      fine: FINE,
      lip: 0.006,
      painter: leather(DARK_HIDE, false, 0.5, {}),
    });
    for (const side of SIDES) {
      // On the outside, a little to the front.
      const angle = side === 'L' ? 1.05 : -1.05;
      const { x: round } = legRing(m, ankle, 0.02);
      s.within(legSpace(side), () => {
        fitting(s, 'buckle', [colours[2] ?? '#d0a044', DARK_HIDE], `foot${side}`, ([x, y, z]) =>
          ringPoint(legRing(m, ankle + y * 0.72, 0.0205 + z * 0.8), angle + (x * 0.72) / round),
        );
      });
    }
  },
};

/** The fur on the shaft of a boot: where it begins and ends, how far a strap climbs in one turn, and half its width, in metres. */
const WOUND = { from: 0.075, to: 0.32, climb: 0.06125, strap: 0.0085 } as const;
/** Turns of the strap, counting the one that starts below the shaft. */
const TURNS = Math.round((WOUND.to - WOUND.from) / WOUND.climb) + 1;
/** How far straps and the fur between them stand off the skin, in metres. */
const SHAFT = { strap: 0.014, fur: 0.026 } as const;

/**
 * The shaft of a fur boot. Its rows climb around the leg like the strap does,
 * so the strap runs along every second row and the fur swells between them.
 */
function woundShaft(s: Sculpt, m: Measures, painter: Painter): void {
  const { from, to, climb } = WOUND;
  const long = to - from + climb;
  const worn = patch(0.42 * FUR_PIXELS, Math.round((long * FUR_PIXELS) / TURNS) * TURNS, painter);
  const thick = (y: number): number => (y < from + 0.02 ? SHAFT.strap : SHAFT.fur);
  for (const side of SIDES) {
    const layer = { around: `leg${side}`, thick };
    s.cover(layer, from, to);
    s.within(legSpace(side), () => {
      s.surface(
        8,
        TURNS * 2,
        (u, v) => {
          const y = Math.max(from, Math.min(to, from + v * long - (1 - u) * climb));
          const swell = Math.sin(v * TURNS * Math.PI) ** 2;
          const more = SHAFT.strap + (SHAFT.fur - SHAFT.strap) * swell;
          return ringPoint(legRing(m, y, more), (u - 0.5) * Math.PI * 2);
        },
        { hang: hangLeg(side), patch: worn, layer },
      );
    });
  }
}

/** Fur with a stitched strap over it, which lies along the picture because the shaft winds with it. */
function strapped(hide: Painter, strap: string): Painter {
  const cord = ramp(strap);
  /** How far a pixel is from the middle of the strap, as a share of half its width. */
  const off = (at: Dab): number => {
    const turn = at.h / TURNS;
    return Math.abs((((at.y + 0.5) / turn + 0.5) % 1) - 0.5) * (WOUND.climb / WOUND.strap);
  };
  return touched(
    (at) => {
      const far = off(at);
      if (far > 1.5) return hide(at);
      // The strap presses a shadow into the fur beside it.
      if (far > 1) return tone(cord, 0.04, at, 0);
      const stitch = far > 0.45 && far < 0.8 && at.x % 4 < 2;
      return tone(cord, (stitch ? 0.86 : far > 0.8 ? 0.36 : 0.54) + speck(at, 4) * 0.06, at, 0);
    },
    (at) => {
      const far = off(at);
      if (far > 1.5) return hide.touch?.(at) ?? {};
      return far > 1 ? { high: 0, rough: 0.9 } : { high: 2.2 - far * far * 0.8, rough: 0.6 };
    },
  );
}

/** Leather in fine pixels: cloudy, rubbed pale here and there, and without a checkered dither. */
function wornHide(hex: string): (at: Dab) => Rgb {
  const main = ramp(hex);
  return (at) => {
    const clouds = tilingNoise(at.u * 5, at.v * 4, 5, 31) - 0.5;
    const rubbed = tilingNoise(at.u * 14, at.v * 9, 14, 17) - 0.5;
    return tone(main, 0.5 + clouds * 0.3 + rubbed * 0.18 + (at.v - 0.5) * 0.08, at, 0);
  };
}

/** Boot leather: a seam across the instep and one around the toe, creases, and a stitched welt over the sole. */
function bootLeather(hex: string): Painter {
  const main = ramp(hex);
  const under = ramp('#3a2a20');
  const hide = wornHide(hex);
  /** How far down the side of the foot a pixel is: 1 on top, -1 beneath. */
  const up = (at: Dab): number => Math.cos((at.u - 0.5) * Math.PI * 2);
  const sole = (at: Dab): boolean => up(at) < -0.32;
  const welt = (at: Dab): boolean => up(at) < -0.08;
  const seam = (at: Dab): number =>
    Math.min(Math.abs(at.v - 0.47 - up(at) * 0.05), Math.abs(at.v - 0.62 - up(at) * 0.17));
  const crease = (at: Dab): number => Math.sin(at.v * 90 + Math.sin(at.u * 14) * 1.4);
  const creased = (at: Dab): boolean => up(at) > 0.2 && at.v > 0.56 && at.v < 0.76;
  return touched(
    (at) => {
      if (sole(at)) return tone(under, 0.34 + speck(at, 3) * 0.08, at, 0);
      if (welt(at)) return tone(main, at.y % 3 === 0 ? 0.86 : 0.26, at, 0);
      const far = seam(at) * at.h;
      if (far < 0.6) return tone(main, 0.12, at, 0);
      if (far > 1 && far < 1.7 && at.x % 3 === 0) return tone(main, 0.8, at, 0);
      if (creased(at) && crease(at) > 0.86) return tone(main, 0.28, at, 0);
      return hide(at);
    },
    (at) => ({
      high: welt(at)
        ? sole(at)
          ? 0.9
          : 1.6
        : seam(at) * at.h < 0.6
          ? -0.9
          : creased(at)
            ? crease(at) * -0.35
            : speck(at, 6) * 0.12,
      rough: welt(at) ? 0.8 : 0.62,
    }),
  );
}

/** How many times finer than cloth the foot of a fur boot is painted. */
const BOOT_FINE = 3;

/** Short boots of leather and fur, with a strap wound up the shaft and a thick cuff. */
const furBoots: Piece = {
  colours: ['#6e4526', '#a58a68'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [main, hair] = [pick(colours, 0), colours[1] ?? '#a58a68'];
    feet(s, bootLeather(main), { grow: 0.004, fine: BOOT_FINE });
    const coat = pelt({ colour: hair, tips: frosted(hair), long: 18, wide: 8 });
    woundShaft(s, m, strapped(coat, main));
    for (const side of SIDES) {
      s.within(legSpace(side), () => {
        furTrim(
          s,
          (u, t, swell) => {
            const more = SHAFT.strap + 0.008 + Math.cos(t) * 0.016 * swell;
            const ring = legRing(m, WOUND.to, more);
            const y = WOUND.to + 0.004 + Math.sin(t) * 0.022 * swell;
            return ringPoint({ ...ring, y }, (u - 0.5) * Math.PI * 2);
          },
          {
            colour: hair,
            tips: frosted(hair),
            round: 0.46,
            girth: 0.12,
            long: 0.04,
            rings: 2,
            pieces: 8,
            hang: hangLeg(side),
          },
        );
      });
    }
  },
};

/** Straw sandals, tied with rope over split-toed socks. Feet all have one size, so the model needs no fitting. */
const sandals: Piece = {
  colours: ['#c9aa6a', '#e8dcc0'],
  make: ({ sculpt: s, body }, colours) => {
    const [straw, sock] = [pick(colours, 0), colours[1] ?? '#e8dcc0'];
    const rope = ramp(straw);
    const white = cloth(sock, { folds: 2, depth: 0.3, base: 0.62 });
    // Rope is wound twice around the ankle.
    const painter: Painter = (at) =>
      at.v > 0.2 && at.v < 0.5
        ? tone(rope, (at.y + at.x) % 3 === 0 ? 0.25 : 0.6, at, 0)
        : white(at);
    leggings(s, body, { from: 0.06, to: 0.19, grow: 0.0115, rows: 3, painter });
    const put = partsOf(s, 'model.sandals', [straw, sock]);
    for (const side of SIDES) {
      s.within(legSpace(side), () => {
        for (const name of partNames('model.sandals')) put(name, `foot${side}`);
      });
    }
  },
};

/** All footwear, by id. */
export const FOOTWEAR: Readonly<Record<string, Piece>> = {
  shoes,
  boots,
  furBoots,
  sandals,
  sabatons,
};

/** Leather gloves with three lines sewn on the back of the hand, and a short flared cuff. */
const gloves: Piece = {
  colours: ['#6e4526'],
  hides: ['hands'],
  glove: 0.003,
  make: ({ sculpt: s, body: m }, colours) => {
    const main = pick(colours, 0);
    // The back of the hand is a quarter of the way on from the front of the picture.
    const BACK = 0.75;
    const palm = leather(main, false, 0.52, {
      bend: (at) => creases(at, 0.62, 0.14, 2, 5) * 0.8,
      worn: (at) => near(at.u, BACK - 0.5, 0.16) * 0.7,
      seams: (at) =>
        at.v < 0.2 || at.v > 0.6
          ? []
          : [-0.075, 0, 0.075].map((off): Seam => [(at.u - BACK - off) * at.w]),
    });
    const finger = leather(main, false, 0.53, {
      // Folds over both joints, and seams along the sides.
      bend: (at) => creases(at, 0.36, 0.13, 2, 1) + creases(at, 0.7, 0.12, 2, 2),
      worn: (at) => near(at.v, 0.92, 0.14) * 0.8,
      seams: (at) => [[Math.min(Math.abs(at.u - 0.5), 0.5 - Math.abs(at.u - 0.5)) * at.w]],
    });
    hands(s, m, palm, {}, 0.003, { painter: finger, size: [20, 26] }, FINE);
    sleeves(s, m, {
      from: 0.36,
      to: 0.448,
      grow: (d) => 0.02 + (0.448 - d) * 0.14,
      rows: 3,
      fine: FINE,
      lip: 0.006,
      painter: leather(main, false, 0.58, {
        sewn: { high: 6 },
        bend: (at) => creases(at, 0.3, 0.2, 2, 6) * 0.7,
        seams: (at) => [[(at.u - 0.25) * at.w]],
      }),
    });
  },
};

/** Bracers, in metres down the arm: where they begin and end, how wide the metal at both ends is, and how far each stands off. */
const BRACER = { from: 0.29, to: 0.435, band: 0.015, hide: 0.0172, metal: 0.0192 } as const;
/** How many times finer than cloth bracers and their bands are painted. */
const BRACER_FINE = { hide: 4, band: 7 } as const;

/** Tooled leather, laced along the inside of the arm, with two straps around it and a stud on each. */
function lacedLeather(hex: string, metalHex: string): Painter {
  const [main, stud] = [ramp(hex), ramp(metalHex)];
  const hide = wornHide(hex);
  /** Pixels from the lacing, which faces the body, and from the stud beside the outside of the arm. */
  const lace = (at: Dab): number => at.x + 0.5 - at.w * 0.25;
  const strap = (at: Dab): number => Math.min(Math.abs(at.v - 0.33), Math.abs(at.v - 0.67)) * at.h;
  const knob = (at: Dab): number => Math.hypot(at.x + 0.5 - at.w * 0.66, strap(at));
  /** Pixels from a lozenge tooled on the outside of the arm. */
  const lozenge = (at: Dab): number =>
    Math.abs(Math.abs(at.x + 0.5 - at.w * 0.8) * 1.15 + Math.abs(at.v - 0.5) * at.h - 10);
  type Part = 'gap' | 'cord' | 'eyelet' | 'stud' | 'strap' | 'edge' | 'tooled' | 'hide';
  const part = (at: Dab): Part => {
    const off = Math.abs(lace(at));
    if (off < 6) {
      // Cords cross between the eyelets on both sides of the gap.
      const step = at.y % 8;
      if (off > 4 && step === 0) return 'eyelet';
      if (off < 5 && Math.abs(off - Math.abs(step - 4) * 1.15) < 0.75) return 'cord';
      return off < 1.5 ? 'gap' : 'hide';
    }
    if (knob(at) < 1.9) return 'stud';
    const far = strap(at);
    if (far < 2.2) return 'strap';
    if (far < 3.2) return 'edge';
    return lozenge(at) < 0.8 ? 'tooled' : 'hide';
  };
  const SHADES = {
    gap: 0.02,
    cord: 0.72,
    eyelet: 0.8,
    stud: 0.9,
    strap: 0.36,
    edge: 0.1,
    tooled: 0.2,
  };
  const HIGH = { gap: -1.5, cord: 1.2, eyelet: 0.8, stud: 2.4, strap: 1.3, edge: 0, tooled: -0.8 };
  return touched(
    (at) => {
      const kind = part(at);
      if (kind === 'hide') return hide(at);
      const metallic = kind === 'stud' || kind === 'eyelet';
      return tone(metallic ? stud : main, SHADES[kind] + speck(at, 7) * 0.05, at, 0);
    },
    (at) => {
      const kind = part(at);
      if (kind === 'stud' || kind === 'eyelet') return { high: HIGH[kind], metal: 1, rough: 0.4 };
      return { high: kind === 'hide' ? speck(at, 6) * 0.12 : HIGH[kind], rough: 0.64 };
    },
  );
}

/** A narrow band of metal with a bright edge and rivets. */
function rivetedBand(hex: string): Painter {
  const main = ramp(hex);
  const rivet = (at: Dab): boolean => at.x % 14 < 2 && Math.abs(at.v - 0.5) < 0.25;
  return touched(
    (at) => tone(main, rivet(at) ? 0.95 : at.y === 0 || at.y === at.h - 1 ? 0.68 : 0.42, at, 0),
    (at) => ({ high: rivet(at) ? 1.4 : at.v > 0.2 && at.v < 0.8 ? 0 : 0.6, metal: 1, rough: 0.42 }),
  );
}

/** Laced leather guards around the forearms, bound in metal at both ends. */
const bracers: Piece = {
  colours: ['#6e4526', '#d0a044'],
  make: ({ sculpt, body }, colours) => {
    const [main, metalHex] = [pick(colours, 0), pick(colours, 1)];
    const { from, to, band } = BRACER;
    sleeves(sculpt, body, {
      from,
      to,
      grow: BRACER.hide,
      rows: 3,
      fine: BRACER_FINE.hide,
      painter: lacedLeather(main, metalHex),
    });
    const bound = rivetedBand(metalHex);
    for (const start of [from - 0.002, to + 0.002 - band]) {
      sleeves(sculpt, body, {
        from: start,
        to: start + band,
        grow: BRACER.metal,
        rows: 1,
        fine: BRACER_FINE.band,
        painter: bound,
      });
    }
  },
};

/** All handwear, by id. */
export const HANDWEAR: Readonly<Record<string, Piece>> = { gloves, gauntlets, bracers };
