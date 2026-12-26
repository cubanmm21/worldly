/**
 * What the army's nameless scouts wear: a deep hood with a scarf wound over
 * it, a fitted coat of dark leather sewn from many pieces, and straps crossing
 * on the chest. Good work, and nothing on it that says whose.
 *
 * Depends on: body.ts, paint.ts, piece.ts, sculpt.ts, clothes.ts, headwear.ts,
 * overs.ts, soldiers.ts.
 */
import { skirt, sleeves, torso } from '../body';
import { cloth, creases, leather, near, type Dab, type LeatherOptions, type Seam } from '../paint';
import { pick, type Piece } from '../piece';
import { belt, collar } from './clothes';
import { cowl, FINE, mantle, whipped } from './headwear';
import { crossed } from './overs';
import { wound } from './soldiers';

const around = (at: Dab): number => Math.abs(at.u - 0.5) * 2;
/** Dull metal: buckles that do not catch the light. */
const DULL = '#5a5a5c';

/** A close coat of dark leather in sewn panels, with layered shoulders, a standing collar, and split tails. */
const scoutCoat: Piece = {
  colours: ['#37302c', '#29231f', DULL],
  bulk: 0.013,
  flare: 0.13,
  *make({ sculpt: s, body: m, covered }, colours) {
    const [hide, strap] = [pick(colours, 0), pick(colours, 1)];
    const panel = (options: LeatherOptions, base = 0.5) => leather(hide, false, base, options);
    torso(s, m, {
      to: 1.31,
      grow: 0.013,
      fine: FINE,
      painter: panel({
        bend: (at) => creases(at, 0.36, 0.15, 3, 14) * (0.35 + around(at) * 0.65),
        worn: (at) => near(around(at), 0.24, 0.16) * near(at.v, 0.72, 0.22) * 0.4,
        // It closes left of the middle; long seams shape the waist and cross the back.
        seams: (at) => {
          const a = around(at);
          const half = at.w / 2;
          const slant = (at.v - 0.36) * 0.36;
          const list: Seam[] = [
            [(at.u - 0.54 - near(at.v, 0.95, 0.4) * 0.03) * at.w, at.y],
            [(0.5 - a) * half, at.y],
            [(a - 0.24 - slant) * half, at.y],
          ];
          if (at.u < 0.5 && a > 0.24 + slant && a < 0.5) list.push([at.y - at.h * 0.62, at.x]);
          if (a > 0.5) list.push([at.y - at.h * (0.74 - (a - 0.5) * 0.2), at.x]);
          return list;
        },
      }),
    });
    sleeves(s, m, {
      grow: (d) => 0.011 + near(d, 0.27, 0.08) * 0.004,
      fine: FINE,
      painter: panel({
        sewn: { low: 4 },
        bend: (at) => creases(at, 0.4, 0.2, 4, 15),
        seams: (at) => [
          [(at.u - 0.16) * at.w, at.y],
          [at.y - at.h * 0.24, at.x],
        ],
      }),
    });
    yield;
    // Caps over the shoulders, each lying on the next.
    for (const cap of [
      { to: 0.098, grow: 0.0155, rows: 4 },
      { to: 0.066, grow: 0.0195, rows: 4 },
      { to: 0.034, grow: 0.0235, rows: 3 },
    ]) {
      sleeves(s, m, {
        ...cap,
        fine: FINE,
        painter: panel({ sewn: { low: 5 }, worn: (at) => near(at.v, 0.4, 0.3) * 0.35 }, 0.54),
      });
    }
    skirt(s, m, {
      hem: 0.4,
      flare: 0.075,
      grow: 0.013,
      waves: [0.008, 7],
      open: [0.03, 0.34],
      fine: FINE,
      lip: 0.005,
      painter: panel({
        sewn: { low: 4, sides: 4 },
        bend: (at) => creases(at, 0.86, 0.2, 2, 19) * 0.5,
        seams: (at) => [0.2, 0.36, 0.5, 0.64, 0.8].map((u): Seam => [(at.u - u) * at.w, at.y]),
      }),
    });
    if (!covered) {
      belt(s, m, 0.016, strap, { metal: colours[2] ?? DULL });
    }
    collar(s, leather(hide, false, 0.5, { sewn: { high: 4 } }), {
      high: 1.394,
      wide: 0.072,
      fine: FINE,
      open: 0.3,
    });
  },
};

/** Two straps crossing on the chest, and a second belt that hangs lower on one side. */
const crossStraps: Piece = {
  colours: ['#241f1c', DULL],
  bulk: 0.004,
  open: true,
  make: ({ sculpt: s, body: m }, colours) => {
    crossed(s, m, pick(colours, 0), colours[1] ?? DULL);
  },
};

/** A deep hood that keeps the eyes in the shade, and a scarf wound over it. Colours: hood, and scarf. */
const scoutHood: Piece = {
  colours: ['#2c2927', '#4a4540'],
  hair: 'none',
  hides: ['ears'],
  make: (shop, colours) => {
    const { sculpt: s } = shop;
    const [main, scarf] = [pick(colours, 0), pick(colours, 1)];
    const wool = cloth(main, { folds: 9, depth: 0.8, woven: 5, salt: 51 });
    mantle(s, wool, { fine: FINE, hem: 1.2, wide: 0.25 });
    cowl(s, {
      grow: 0.028,
      forward: 0.095,
      point: 0.055,
      painter: cloth(main, {
        folds: 6,
        depth: 0.7,
        woven: 5,
        salt: 52,
        seams: (at) => [[at.x - at.w / 2, at.y]],
      }),
      rim: whipped(main),
      rimSize: 0.014,
      fine: FINE,
      rimFine: FINE,
    });
    // Over the hood's cape, up to the chin.
    wound({ ...shop, bulk: shop.bulk + 0.055 }, scarf, {
      low: 1.292,
      high: 1.402,
      out: 0.062,
      turns: 2,
      dip: 0.03,
    });
  },
};

/** Armour, by id. */
export const SCOUTS_ARMOUR: Readonly<Record<string, Piece>> = { scoutCoat };
/** Straps, by id. */
export const SCOUTS_STRAPS: Readonly<Record<string, Piece>> = { crossStraps };
/** Headwear, by id. */
export const SCOUTS_HEAD: Readonly<Record<string, Piece>> = { scoutHood };
