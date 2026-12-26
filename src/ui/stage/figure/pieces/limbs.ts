/**
 * What is worn on legs, feet, and hands.
 *
 * Depends on: body.ts, paint.ts, piece.ts, skeleton.ts.
 */
import { feet, hands, leggings, legSize, sleeves } from '../body';
import { cloth, fur, leather, metal, near, plain, ramp, tone, type Painter } from '../paint';
import { pick, type Piece } from '../piece';
import { patch } from '../sculpt';
import { JOINT, legSpace, SIDES } from '../skeleton';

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

/** Steel or lacquered plates over the shins and knees. */
const greaves: Piece = {
  colours: ['#aab2ba', '#5a4c44'],
  make: ({ sculpt: s, body: m }, colours) => {
    const [steel, under] = [pick(colours, 0), pick(colours, 1)];
    leggings(s, m, { painter: cloth(under, { folds: 3, depth: 0.7 }), grow: 0.008 });
    const main = ramp(steel);
    const shiny = metal(steel, { base: 0.56 });
    leggings(s, m, {
      from: 0.09,
      to: 0.38,
      grow: 0.014,
      rows: 5,
      finish: { metal: 0.9 },
      painter: (at) => (Math.abs(at.u - 0.5) < 0.03 ? tone(main, 0.95, at, 0) : shiny(at)),
    });
    const knee = patch(14, 10, metal(steel, { base: 0.62 }), { metal: 0.9 });
    for (const side of SIDES) {
      s.within(legSpace(side), () => {
        const r = legSize(m, JOINT.knee);
        s.ball([0, JOINT.knee + 0.004, 0.018], [r + 0.014, 0.056, r + 0.012], {
          hang: ([, y]) => [
            [`thigh${side}`, y > JOINT.knee ? 0.6 : 0.4],
            [`shin${side}`, y > JOINT.knee ? 0.4 : 0.6],
          ],
          patch: knee,
          around: 10,
          rows: 6,
        });
      });
    }
  },
};

/** All legwear, by id. */
export const LEGWEAR: Readonly<Record<string, Piece>> = { hose, trousers, greaves };

/** Low leather shoes. */
const shoes: Piece = {
  colours: ['#6e4526'],
  make: ({ sculpt, body }, colours) => {
    const hide = leather(pick(colours, 0));
    feet(sculpt, hide, { toe: 0.012 });
    leggings(sculpt, body, { from: 0.075, to: 0.15, grow: 0.012, rows: 3, painter: hide });
  },
};

/** Tall boots with a turned-down cuff. */
const boots: Piece = {
  colours: ['#6e4526', '#8a6038'],
  make: ({ sculpt, body }, colours) => {
    const [main, cuff] = [pick(colours, 0), colours[1] ?? pick(colours, 0)];
    feet(sculpt, leather(main), { grow: 0.004 });
    leggings(sculpt, body, {
      from: 0.07,
      to: 0.36,
      grow: (y) => 0.012 + near(y, 0.1, 0.05) * 0.004,
      rows: 6,
      painter: leather(main),
    });
    leggings(sculpt, body, {
      from: 0.32,
      to: 0.385,
      grow: 0.02,
      rows: 2,
      painter: leather(cuff, true, 0.58),
    });
    leggings(sculpt, body, {
      from: 0.105,
      to: 0.13,
      grow: 0.02,
      rows: 2,
      painter: plain('#3a281c'),
    });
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

/** Straw sandals over split-toed socks. */
const sandals: Piece = {
  colours: ['#c9aa6a', '#e8dcc0'],
  make: ({ sculpt, body }, colours) => {
    const [straw, sock] = [pick(colours, 0), colours[1] ?? '#e8dcc0'];
    const strap = ramp(straw);
    const white = cloth(sock, { folds: 2, depth: 0.3, base: 0.62 });
    const painter: Painter = (at) =>
      at.y === 9 || at.y === 5 ? tone(strap, 0.4, at, 0) : white(at);
    feet(sculpt, painter, { sole: straw });
    leggings(sculpt, body, { from: 0.075, to: 0.19, grow: 0.008, rows: 3, painter: white });
  },
};

/** Jointed steel shoes. */
const sabatons: Piece = {
  colours: ['#aab2ba'],
  make: ({ sculpt, body }, colours) => {
    const steel = pick(colours, 0);
    const main = ramp(steel);
    const lames: Painter = (at) =>
      tone(main, at.y % 3 === 0 ? 0.2 : 0.55 + near(at.u, 0.5, 0.2) * 0.35, at, 0);
    feet(sculpt, lames, { finish: { metal: 1 }, grow: 0.006, toe: 0.02 });
    leggings(sculpt, body, {
      from: 0.075,
      to: 0.14,
      grow: 0.016,
      rows: 2,
      painter: metal(steel),
      finish: { metal: 1 },
    });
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

/** Leather gloves with a short flared cuff. */
const gloves: Piece = {
  colours: ['#6e4526'],
  hides: ['hands'],
  make: ({ sculpt, body }, colours) => {
    const hide = leather(pick(colours, 0), false, 0.55);
    hands(sculpt, body, hide, {}, 0.003);
    sleeves(sculpt, body, {
      from: 0.36,
      to: 0.448,
      grow: (d) => 0.02 + (0.448 - d) * 0.14,
      rows: 3,
      painter: leather(pick(colours, 0), true, 0.58),
    });
  },
};

/** Steel gauntlets with flared cuffs. */
const gauntlets: Piece = {
  colours: ['#aab2ba', '#6e4526'],
  hides: ['hands'],
  make: ({ sculpt, body }, colours) => {
    const steel = pick(colours, 0);
    hands(sculpt, body, metal(steel, { base: 0.6 }), { metal: 0.9 }, 0.005);
    sleeves(sculpt, body, {
      from: 0.34,
      to: 0.45,
      grow: (d) => 0.02 + (0.45 - d) * 0.2,
      rows: 4,
      painter: metal(steel, { base: 0.6 }),
      finish: { metal: 1 },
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
