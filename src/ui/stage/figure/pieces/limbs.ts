/**
 * What is worn on legs, feet, and hands.
 *
 * Depends on: body.ts, clothes.ts, models.ts, paint.ts, piece.ts, plate.ts,
 * sculpt.ts, skeleton.ts, wrap.ts.
 */
import { feet, hands, leggings, legRing, sleeves, SOLE } from '../body';
import { partNames, partsOf } from '../models';
import { cloth, creases, fur, leather, near, ramp, tone, type Painter, type Seam } from '../paint';
import { pick, type Piece } from '../piece';
import { ringPoint } from '../sculpt';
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
  colours: ['#6e4526', '#8a6038'],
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
        fitting(s, 'buckle', ['#d0a044', DARK_HIDE], `foot${side}`, ([x, y, z]) =>
          ringPoint(legRing(m, ankle + y * 0.72, 0.0205 + z * 0.8), angle + (x * 0.72) / round),
        );
      });
    }
  },
};

/** Short boots wrapped in fur and cords. */
const furBoots: Piece = {
  colours: ['#6e4526', '#a58a68'],
  make: ({ sculpt, body }, colours) => {
    const [main, pelt] = [pick(colours, 0), colours[1] ?? '#a58a68'];
    const cord = ramp('#4a3020');
    const furry = fur(pelt);
    feet(sculpt, leather(main), { grow: 0.004 });
    leggings(sculpt, body, {
      from: 0.07,
      to: 0.34,
      grow: (y) => 0.016 + near(y, 0.31, 0.06) * 0.022,
      rows: 7,
      painter: (at) =>
        Math.abs(((at.x + at.y * 1.6) % 10) - 5) < 1 && at.v < 0.75
          ? tone(cord, 0.5, at, 0)
          : furry(at),
    });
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

/** Leather or metal guards around the forearms. */
const bracers: Piece = {
  colours: ['#6e4526', '#d0a044'],
  make: ({ sculpt, body }, colours) => {
    const [main, stud] = [pick(colours, 0), ramp(pick(colours, 1))];
    const hide = leather(main, false, 0.52);
    sleeves(sculpt, body, {
      from: 0.29,
      to: 0.435,
      grow: 0.019,
      rows: 4,
      painter: (at) =>
        at.y <= 0 || at.y >= at.h - 1
          ? tone(stud, 0.66, at, 0)
          : at.x % 5 === 2 && at.y % 3 === 1
            ? tone(stud, 0.85, at, 0)
            : hide(at),
    });
  },
};

/** All handwear, by id. */
export const HANDWEAR: Readonly<Record<string, Piece>> = { gloves, gauntlets, bracers };
