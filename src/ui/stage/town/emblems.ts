/**
 * Emblems: the pictures on shop signs, banners, and the notice board, drawn
 * as small pixel pictures.
 *
 * Signs are 16 by 16 pixels and banners 16 by 32, four to a row in one
 * skin. Use `signPart` and `bannerPart` to pick one.
 *
 * Depends on: pixels.ts, random.ts.
 */
import { rgb, type Painting, type Rgb } from '../pixels';
import { hash } from '../random';

/** Pictures as rows of letters, top row first. Letters are colours in `INKS`; "." is the ground. */
const SIGNS = {
  mug: [
    '................',
    '................',
    '....wwwwww......',
    '...wwwwwwww.....',
    '...wwwwwwww.....',
    '...ggggggggkk...',
    '...gyygggggk.k..',
    '...gyygggggk.k..',
    '...gyygggggk.k..',
    '...gyygggggkk...',
    '...gyyggggg.....',
    '...gyyggggg.....',
    '...kkkkkkkk.....',
    '................',
    '................',
    '................',
  ],
  anvil: [
    '................',
    '..........nn....',
    '.........nnnn...',
    '........bnnn....',
    '.......bb.n.....',
    '......bb........',
    '................',
    '..iiiiiiiiiiii..',
    '...iiiiiiiiii...',
    '.....iiiiii.....',
    '......iiii......',
    '......iiii......',
    '.....iiiiii.....',
    '....iiiiiiii....',
    '................',
    '................',
  ],
  herb: [
    '................',
    '.......l........',
    '......lll.......',
    '...l..lvl..l....',
    '..lll.lvl.lll...',
    '..lvl..v..lvl...',
    '...lv..v..vl....',
    '....vv.v.vv.....',
    '..l...vvv...l...',
    '.llvv..v..vvll..',
    '..l..vvvvv..l...',
    '.......v........',
    '....wwwwwww.....',
    '.....wwwww......',
    '................',
    '................',
  ],
  goods: [
    '................',
    '.......bb.......',
    '......b..b......',
    '.......bb.......',
    '..bbbbbbbbbbbb..',
    '..k....b.....k..',
    '.k.k...b....k.k.',
    '.k.k...b....k.k.',
    'yyyyy..b...yyyyy',
    '.yyy...b....yyy.',
    '.......b........',
    '.......b........',
    '.....bbbbb......',
    '....bbbbbbb.....',
    '................',
    '................',
  ],
  loaf: [
    '................',
    '................',
    '................',
    '................',
    '.....yyyyyy.....',
    '...yyyyyyyyyy...',
    '..yywyyywyyywy..',
    '.yyywyyywyyywyy.',
    '.yyyywyyywyyywy.',
    '.ggggggggggggg..',
    '..bbbbbbbbbbb...',
    '................',
    '....g..g..g.....',
    '................',
    '................',
    '................',
  ],
  barrel: [
    '................',
    '....bbbbbbbb....',
    '...bnbbnbbnbb...',
    '..kkkkkkkkkkkk..',
    '..bnbbbnbbbnbb..',
    '..bnbbbnbbbnbb..',
    '..kkkkkkkkkkkk..',
    '..bnbbyybbbnbb..',
    '..bnbbyybbbnbb..',
    '..kkkkkkkkkkkk..',
    '..bnbbbnbbbnbb..',
    '...bnbbnbbnbb...',
    '....bbbbbbbb....',
    '................',
    '................',
    '................',
  ],
  shears: [
    '................',
    '..i..........i..',
    '..ii........ii..',
    '...ii......ii...',
    '....ii....ii....',
    '.....ii..ii.....',
    '......iiii......',
    '.......ii.......',
    '......iiii......',
    '....rrr..rrr....',
    '...r..r..r..r...',
    '...r..r..r..r...',
    '....rr....rr....',
    '................',
    '................',
    '................',
  ],
  saw: [
    '................',
    '................',
    '.bbb............',
    '.b.bb...........',
    '.b..biiiiiii....',
    '.b..biiiiiiiii..',
    '.bbbbiiiiiiiiii.',
    '..bb.i.i.i.i.i..',
    '................',
    '......nn........',
    '.....nnnn.......',
    '..bbbbbbbbbbbb..',
    '..nnnnnnnnnnnn..',
    '................',
    '................',
    '................',
  ],
  cleaver: [
    '................',
    '................',
    '.iiiiiiiiii.....',
    '.iiiiiiiiiii....',
    '.i.iiiiiiiii....',
    '.iiiiiiiiiiibbb.',
    '.iiiiiiiiiiibbb.',
    '.iiiiiiiiii.....',
    '................',
    '....rrrrrr......',
    '...rrwwwrrr.....',
    '...rrwwwrrr.....',
    '....rrrrrr......',
    '................',
    '................',
    '................',
  ],
  hide: [
    '................',
    '..bb......bb....',
    '...bbb..bbb.....',
    '....bbbbbb......',
    '.b..bnnnnb..b...',
    '.bbbbnnnnbbbb...',
    '..bbbnnnnbbb....',
    '....bnnnnb......',
    '....bnnnnb......',
    '..bbbnnnnbbb....',
    '.bbbbnnnnbbbb...',
    '.b..bbbbbb..b...',
    '......bb........',
    '......bb........',
    '................',
    '................',
  ],
} as const;

/** The pictures signs can carry. */
export type SignPicture = keyof typeof SIGNS;

/**
 * Banner pictures, 12 letters wide: one for each culture, the royal army's sun,
 * and the Adventurers' Company's lantern on the road. They fill the skin.
 */
const BANNERS = {
  aldermark: [
    '.....yy.....',
    '..y.yyyy.y..',
    '..yyyyyyyy..',
    '...yyyyyy...',
    '............',
    '....yyyy....',
    '...yyyyyy...',
    '...yy..yy...',
    '...yyyyyy...',
    '....yyyy....',
    '...yyyyyy...',
    '..yy.yy.yy..',
    '..y..yy..y..',
    '....yyyy....',
  ],
  skerrin: [
    '.....w......',
    '.....ww.....',
    '.....www....',
    '.....wwww...',
    '.....wwwww..',
    '.....w......',
    'w....w....w.',
    'ww...w...ww.',
    '.wwwwwwwww..',
    '..wwwwwww...',
    '............',
    '.w.w.w.w.w..',
    'w.w.w.w.w.w.',
    '............',
  ],
  kaihara: [
    '....rrrr....',
    '..rrrrrrrr..',
    '.rrrrrrrrrr.',
    '.rrrrrrrrrr.',
    'rrrrrrrrrrrr',
    'rrrrrrrrrrrr',
    '.rrrrrrrrrr.',
    '.rrrrrrrrrr.',
    '..rrrrrrrr..',
    '....rrrr....',
    '............',
    '.kkkkkkkkkk.',
    '............',
    '...kkkkkk...',
  ],
  valdoro: [
    '.....yy.....',
    '....yyyy....',
    '....yyyy....',
    '.....yy.....',
    '.yy..yy..yy.',
    'yyyy.yy.yyyy',
    'yy.yyyyyy.yy',
    '....yyyy....',
    '...yyyyyy...',
    '.....yy.....',
    '....yyyy....',
    '...yy..yy...',
    '............',
    '............',
  ],
  qasiri: [
    '.....yy.....',
    '.y...yy...y.',
    '..yy.yy.yy..',
    '..yyyyyyyy..',
    '...yywwyy...',
    'yyyywwwwyyyy',
    'yyyywwwwyyyy',
    '...yywwyy...',
    '..yyyyyyyy..',
    '..yy.yy.yy..',
    '.y...yy...y.',
    '.....yy.....',
    '............',
    '.w.w.w.w.w..',
  ],
  oruun: [
    '.....yy.....',
    '...y.yy.y...',
    '...yyyyyy...',
    '....yyyy....',
    '............',
    '...yyyyyy...',
    '..yyyyyyyy..',
    '..yyyyyyyy..',
    '...yyyyyy...',
    '............',
    'yy........yy',
    '.yy......yy.',
    '..yyyyyyyy..',
    '....yyyy....',
  ],
  army: [
    '.....yy.....',
    '.y...yy...y.',
    '..y.yyyy.y..',
    '...yyyyyy...',
    '..yyyyyyyy..',
    'yyyyyyyyyyyy',
    'yyyyyyyyyyyy',
    '..yyyyyyyy..',
    '...yyyyyy...',
    '..y.yyyy.y..',
    '.y...yy...y.',
    '.....yy.....',
    '............',
    'yyyyyyyyyyyy',
  ],
  company: [
    '.....ww.....',
    '....w..w....',
    '....wwww....',
    '...wwwwww...',
    '...wyyyyw...',
    '...wyyyyw...',
    '...wyyyyw...',
    '...wyyyyw...',
    '...wwwwww...',
    '....wwww....',
    '............',
    '.....ww.....',
    '...www......',
    '.....wwww...',
  ],
} as const;

/** Everyone who has a banner of their own. */
export type BannerPicture = keyof typeof BANNERS;

const INKS: Readonly<Record<string, Rgb>> = {
  w: rgb('#f4eedd'),
  g: rgb('#b87a35'),
  y: rgb('#f0c552'),
  k: rgb('#33261c'),
  n: rgb('#8b8d92'),
  b: rgb('#4a3423'),
  i: rgb('#3b3d42'),
  l: rgb('#5d8a3c'),
  v: rgb('#3f6630'),
  r: rgb('#b43a2c'),
};
const BOARD = rgb('#e2cfa2');
const BOARD_EDGE = rgb('#6b4b2e');
/** Banner cloth is white here; the coat's tint colours it, and darkens the picture a little. */
const CLOTH = rgb('#ffffff');

/** Every picture of a sign. */
export const SIGN_NAMES = Object.keys(SIGNS) as SignPicture[];
/** Everyone who has a banner. */
export const BANNER_NAMES = Object.keys(BANNERS) as BannerPicture[];

/** Paints rows of letters with their top left at x, top. */
function draw(p: Painting, rows: readonly string[], x: number, top: number): void {
  rows.forEach((row, down) => {
    [...row].forEach((letter, across) => {
      const ink = INKS[letter];
      if (ink) p.set(x + across, top - down, ink, 220);
    });
  });
}

/** Paints every shop sign into one skin. */
export function paintSigns(p: Painting): void {
  p.rect(0, 0, 64, 64, BOARD, 128);
  SIGN_NAMES.forEach((name, i) => {
    const [x, y] = [(i % 4) * 16, Math.floor(i / 4) * 16];
    p.rect(x, y, 16, 16, BOARD_EDGE, 200);
    for (let dy = 1; dy < 15; dy++) {
      for (let dx = 1; dx < 15; dx++) {
        const worn = 0.93 + hash(x + dx, dy) * 0.07;
        p.set(x + dx, y + dy, [BOARD[0] * worn, BOARD[1] * worn, BOARD[2] * worn], 128);
      }
    }
    draw(p, SIGNS[name], x, y + 15);
  });
}

/** Where a shop sign's picture is in the `signs` skin. */
export function signPart(name: SignPicture): readonly [number, number, number, number] {
  const i = SIGN_NAMES.indexOf(name);
  return [(i % 4) * 16, Math.floor(i / 4) * 16, 16, 16];
}

/** Paints every banner into one skin. */
export function paintBanners(p: Painting): void {
  BANNER_NAMES.forEach((name, i) => {
    const x = (i % 4) * 16;
    const y = Math.floor(i / 4) * 32;
    for (let dy = 0; dy < 32; dy++) {
      for (let dx = 0; dx < 16; dx++) {
        const edge = dx === 0 || dx === 15 || dy < 2 || dy > 29;
        const fold = 0.9 + 0.1 * Math.sin(dx * 0.9);
        const c = edge ? rgb('#ecd9a0') : CLOTH;
        p.set(x + dx, y + dy, [c[0] * fold, c[1] * fold, c[2] * fold], 128);
      }
    }
    draw(p, BANNERS[name], x + 2, y + 24);
  });
}

/** Where a banner's picture is in the `banners` skin. */
export function bannerPart(name: BannerPicture): readonly [number, number, number, number] {
  const i = BANNER_NAMES.indexOf(name);
  return [(i % 4) * 16, Math.floor(i / 4) * 32, 16, 32];
}

/** Paints a board covered in pinned notices, 36 by 20 pixels from the corner. */
export function paintPapers(p: Painting): void {
  p.rect(0, 0, 64, 64, rgb('#7b5b3c'), 100);
  for (let y = 0; y < 64; y += 5) p.rect(0, y, 64, 1, rgb('#5d4229'), 40);
  const sheets = [
    [2, 8, 8, 10],
    [12, 3, 9, 13],
    [22, 9, 6, 8],
    [29, 4, 6, 9],
    [3, 1, 7, 6],
    [22, 1, 6, 6],
    [29, 14, 5, 5],
  ] as const;
  sheets.forEach(([x, y, w, h], i) => {
    p.rect(x, y, w, h, i % 3 === 1 ? rgb('#e3cf9c') : rgb('#f2e8cd'), 200);
    for (let line = y + 2; line < y + h - 2; line += 2) {
      p.rect(x + 1, line, w - 2 - Math.floor(hash(i, line) * 3), 1, rgb('#8d7a5c'), 200);
    }
    p.set(x + (w >> 1), y + h - 1, rgb('#b03a2a'), 255);
  });
}
