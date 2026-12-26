/**
 * What soldiers carry besides armour and arms: a commander's baton, a close
 * helm on the head or under the arm, and swords in their scabbards at the hip.
 * All of it comes from Blender (tools/blender/regalia.py).
 *
 * Depends on: three.js, models.ts, body.ts, piece.ts, skeleton.ts.
 */
import { Vector3, type Matrix4 } from 'three';
import { torsoAt } from '../body';
import { partsOf } from '../models';
import { inHand, moved, pick, turned, type Piece, type Workshop } from '../piece';
import { gripSpace, type Side } from '../skeleton';

const MODEL = 'model.regalia';

/** Where a carried helm sits in the space of the hand that holds it, in metres; how it is turned; and its size. */
const CARRIED = { at: [0, -0.084, -0.128], turned: [-0.105, 0.177, -0.775], size: 0.86 } as const;
/** The space of a book or helm tucked under an arm: its middle is the origin, and +Y points up. */
export function tucked(side: Side, shoulder: number): Matrix4 {
  const { at, turned: turn } = CARRIED;
  return gripSpace(side, shoulder)
    .multiply(moved(...at))
    .multiply(turned(...turn));
}

/** The middle of a helm, in the space of the head. */
const HELM_MIDDLE = 1.56;

/** Where a sword hangs: its angle round the hips, how high, how far back its point reaches, and how far out, in radians. */
const AT_HIP = { angle: 1.42, high: 0.905, back: 0.42, out: 0.1 } as const;

/** Hangs a sword in its scabbard at the left hip, whatever the hook. */
function atHip(shop: Workshop, colours: readonly string[], parts: readonly string[]): void {
  const { sculpt: s, body, bulk, hook } = shop;
  const ring = torsoAt(body, 0.9, bulk + 0.045);
  const { angle, high, back, out } = AT_HIP;
  const put = partsOf(s, MODEL, [pick(colours, 0), pick(colours, 1), colours[2] ?? '#3a2a20']);
  const at = moved(Math.sin(angle) * ring.x, high, Math.cos(angle) * ring.z);
  s.within(at.multiply(turned(back, 0, out)), () => {
    for (const part of parts) put(part, `belt${hook}`);
  });
}

/** What is held in a hand, by id. */
export const REGALIA_HELD: Readonly<Record<string, Piece>> = {
  /** A commander's baton of dark wood with gold ends. Colours: the wood, and the gold. */
  baton: {
    colours: ['#26262c', '#d8a840'],
    hold: 'blade',
    style: 'chop',
    make: (shop, colours) => {
      const [wood, gold] = [pick(colours, 0), pick(colours, 1)];
      inHand(shop, () => {
        partsOf(shop.sculpt, MODEL, [gold, gold, wood])('baton', `grip${shop.side}`);
      });
    },
  },
  /** A close helm carried under the arm. Colours: the steel, and its rivets and rims. */
  carriedHelm: {
    colours: ['#5a5e66', '#8a8f96'],
    hold: 'tuck',
    make: (shop, colours) => {
      const { sculpt: s, side, body } = shop;
      const put = partsOf(s, MODEL, [pick(colours, 0), pick(colours, 1), '#26201e']);
      const { size } = CARRIED;
      const space = tucked(side, body.shoulder)
        .scale(new Vector3(size, size, size))
        .multiply(moved(0, -HELM_MIDDLE, 0));
      s.within(space, () => {
        for (const part of ['helm', 'lining']) put(part, `grip${side}`);
      });
    },
  },
};

/** Headwear, by id. */
export const REGALIA_WORN: Readonly<Record<string, Piece>> = {
  /** A close helm with its visor down. Colours: the steel, and its rivets and rims. */
  closeHelm: {
    colours: ['#5a5e66', '#8a8f96'],
    hair: 'none',
    hides: ['face'],
    make: ({ sculpt: s }, colours) => {
      partsOf(s, MODEL, [pick(colours, 0), pick(colours, 1)])('helm', 'head');
    },
  },
};

/** Swords in their scabbards, for a belt hook, by id. */
export const SHEATHED: Readonly<Record<string, Piece>> = {
  /** A soldier's sword. Colours: hilt, mounts of the scabbard, and leather. */
  sheathedSword: {
    colours: ['#7a8088', '#6a6f78', '#3a2a20'],
    make: (shop, colours) => {
      atHip(shop, colours, ['sheath', 'guard', 'grip', 'pommel']);
    },
  },
  /** A dress sword: a gilt bow over the knuckles, and gilt mounts. Colours: steel, gilt, and leather. */
  dressSword: {
    colours: ['#d8dce2', '#d8a840', '#26272c'],
    make: (shop, colours) => {
      atHip(shop, colours, ['dressSheath', 'bow', 'shell', 'grip', 'crown']);
    },
  },
};
