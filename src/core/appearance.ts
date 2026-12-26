/**
 * What a person looks like and what they wear, as plain data. Core only
 * knows names ("mail", "roundShield") and colours; the figure code in
 * src/ui/stage/figure/ turns them into shapes. See docs/design/figures.md.
 *
 * Depends on: schema.ts, dice.ts.
 */
import type { Dice } from './dice';
import { z } from './schema';

/** Schema for a colour, such as "#a8472f". */
export const colourSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .describe('A colour as #rrggbb');

/** Every hair style, by id. */
export const HAIR_STYLES = [
  'bald',
  'cropped',
  'short',
  'shaggy',
  'bob',
  'long',
  'ponytail',
  'braid',
  'twinBraids',
  'topknot',
  'bun',
  'shavedSides',
  'swept',
] as const;

/** Every beard, by id. */
export const BEARDS = [
  'none',
  'stubble',
  'moustache',
  'goatee',
  'short',
  'full',
  'braided',
] as const;

/** Ways hair goes grey before it is grey altogether. */
export const GREYING = ['temples', 'salted'] as const;

/** Where small old scars can be, on the left of the face. */
export const SCARS = ['cheek', 'jaw'] as const;

/** Every build, from the lightest to the heaviest. */
export const BUILDS = ['slight', 'average', 'sturdy', 'heavy'] as const;

/** Every shape of ear. */
export const EARS = ['round', 'pointed', 'long'] as const;

/** The least and greatest height, as a percentage of the usual 1.75 m. */
const HEIGHTS = [76, 116] as const;
const heightSchema = z.int().min(HEIGHTS[0]).max(HEIGHTS[1]);

/** How many variations each part of the face has. */
export const FACE_VARIATIONS = 4;
const variation = z
  .int()
  .min(0)
  .max(FACE_VARIATIONS - 1);

/** What a person looks like under their clothes. Chosen at creation and saved. */
export const appearanceSchema = z.object({
  build: z.enum(BUILDS).describe('How heavy the body is'),
  form: z.enum(['broad', 'curved']).describe('Broad shoulders, or narrower ones and wider hips'),
  height: heightSchema.describe('Height as a percentage of the usual 1.75 m'),
  ears: z.enum(EARS).default('round').describe('Shape of the ears'),
  skin: colourSchema.describe('Colour of the skin'),
  hair: z.object({
    style: z.enum(HAIR_STYLES).describe('How the hair is worn'),
    colour: colourSchema.describe('Colour of hair, brows, and beard'),
    loose: z
      .literal(true)
      .optional()
      .describe('Strands that came loose fall beside the face, for hair that is tied back.'),
    grey: z
      .enum(GREYING)
      .optional()
      .describe('Going grey at the "temples", or "salted" with grey all over. Not if left out.'),
  }),
  beard: z.enum(BEARDS).describe('How the beard is worn'),
  face: z
    .object({
      eyes: variation.describe('Shape of the eyes'),
      brows: variation.describe('Shape of the brows'),
      nose: variation.describe('Shape of the nose'),
      mouth: variation.describe('Shape of the mouth'),
      eyeColour: colourSchema.describe('Colour of the eyes'),
      mark: z.enum(['none', 'freckles', 'scar', 'lines', 'paint']).describe('A mark on the face'),
      scars: z
        .array(z.enum(SCARS))
        .max(SCARS.length)
        .optional()
        .describe('Old scars beside the mark: a cross on the left "cheek", a cut along the "jaw".'),
      worn: z
        .literal(true)
        .optional()
        .describe('Deep lines and tired eyes, on top of the lines of age.'),
    })
    .describe('Which variation of each part the face has'),
  cloth: z
    .object({
      main: colourSchema.describe('Main colour of the clothes'),
      second: colourSchema.describe('Colour of trim and linings'),
    })
    .describe('The colours this person likes to wear'),
});

/** What a person looks like under their clothes. */
export type Appearance = z.infer<typeof appearanceSchema>;

/** Schema for how a race differs in body from the people around it. */
export const raceLooksSchema = z
  .strictObject({
    height: z
      .tuple([heightSchema, heightSchema])
      .describe('The least and greatest height, as a percentage of the usual 1.75 m.'),
    builds: z.array(z.enum(BUILDS)).min(1).describe('Builds, repeated to make one more common.'),
    ears: z.enum(EARS).describe('Shape of the ears.'),
    skins: z.array(colourSchema).describe('Skin colours. Empty: those of the homeland.'),
    hairs: z.array(colourSchema).describe('Hair colours. Empty: those of the homeland.'),
    eyes: z.array(colourSchema).describe('Eye colours. Empty: those of the homeland.'),
  })
  .describe('How it looks. All races share one frame, so that everything worn fits.');
/** How a race differs in body from the people around it. */
export type RaceLooks = z.infer<typeof raceLooksSchema>;

/**
 * The layers of clothing on the body, from the skin outward: a base (a tunic,
 * robe, or suit), padding (or mail, under plate), armour, straps, and
 * something over it all. Cloaks go on the back.
 */
export const OUTFIT_LAYERS = ['body', 'padding', 'armour', 'straps', 'over'] as const;

/** One layer of clothing on the body. */
export type OutfitLayer = (typeof OUTFIT_LAYERS)[number];

/** Every place on the body where something can be worn. */
export const OUTFIT_SLOTS = [
  'head',
  ...OUTFIT_LAYERS,
  'legs',
  'feet',
  'hands',
  'back',
  'mainHand',
  'offHand',
  'belt1',
  'belt2',
  'belt3',
  'neck',
  'ring1',
  'ring2',
] as const;

/** A place on the body where something can be worn. */
export type OutfitSlot = (typeof OUTFIT_SLOTS)[number];

/** Something worn: the name of a piece and its colours, most important first. */
export const wornSchema = z.object({
  piece: z.string().min(1).describe('Which piece it is, by id'),
  colours: z.array(colourSchema).max(4).describe('Its colours, most important first'),
});

/** Something worn: the name of a piece and its colours. */
export type Worn = z.infer<typeof wornSchema>;

const slot = wornSchema.nullable();

/** Everything a person wears and holds; null where there is nothing. */
export const outfitSchema = z.object({
  head: slot,
  body: slot,
  padding: slot,
  armour: slot,
  straps: slot,
  over: slot,
  legs: slot,
  feet: slot,
  hands: slot,
  back: slot,
  mainHand: slot,
  offHand: slot,
  belt1: slot,
  belt2: slot,
  belt3: slot,
  neck: slot,
  ring1: slot,
  ring2: slot,
});

/** Everything a person wears and holds. */
export type Outfit = z.infer<typeof outfitSchema>;

/** How the people of one culture tend to look and dress. */
interface Folk {
  readonly skins: readonly string[];
  readonly hairs: readonly string[];
  readonly eyes: readonly string[];
  readonly broadStyles: readonly Appearance['hair']['style'][];
  readonly curvedStyles: readonly Appearance['hair']['style'][];
  /** Chance of a beard of any kind, in percent, for a broad form. */
  readonly bearded: number;
  readonly beards: readonly Appearance['beard'][];
  /** Pairs of colours for clothes: main, then trim. */
  readonly dyes: readonly (readonly [string, string])[];
  /** What townsfolk wear, by form and slot. Colours come from the dyes. */
  readonly bodies: Readonly<Record<Appearance['form'], readonly string[]>>;
  readonly heads: readonly string[];
  readonly legs: string;
  readonly feet: string;
}

const ALDERMARK: Folk = {
  skins: ['#f0c8a2', '#e8b88e', '#dca57c', '#f2d0b0'],
  hairs: ['#6b4426', '#8f5a2c', '#3c2a1e', '#b9863f', '#a4502a', '#8d8578'],
  eyes: ['#4f7a9a', '#5d7a46', '#6a4526'],
  broadStyles: ['short', 'cropped', 'shaggy', 'bob', 'bald'],
  curvedStyles: ['long', 'braid', 'bun', 'bob', 'ponytail'],
  bearded: 45,
  beards: ['stubble', 'short', 'full', 'goatee'],
  dyes: [
    ['#a8472f', '#e2c078'],
    ['#5f7a3c', '#d9b566'],
    ['#4a6a8c', '#e0d2ac'],
    ['#b98234', '#6b3a26'],
    ['#7d5538', '#cfae70'],
  ],
  bodies: { broad: ['tunic', 'tunic', 'longCoat'], curved: ['dress', 'dress', 'tunic'] },
  heads: ['hood', 'feltCap', 'coifCap', '', ''],
  legs: 'hose',
  feet: 'shoes',
};

const SKERRIN: Folk = {
  skins: ['#f4d2b6', '#eec2a0', '#e6b490'],
  hairs: ['#d9ac58', '#c98838', '#b45a2a', '#7a5634', '#e2cc94', '#a7a093'],
  eyes: ['#5b8fb0', '#6f97a0', '#5d7a46'],
  broadStyles: ['shavedSides', 'long', 'shaggy', 'ponytail'],
  curvedStyles: ['twinBraids', 'braid', 'long', 'shavedSides'],
  bearded: 80,
  beards: ['full', 'braided', 'short', 'full'],
  dyes: [
    ['#4d6b82', '#c9a45a'],
    ['#86402c', '#d2b480'],
    ['#6d6a4a', '#b9702f'],
    ['#8a6a44', '#4d6b82'],
  ],
  bodies: { broad: ['tunic'], curved: ['dress', 'tunic'] },
  heads: ['furHat', '', '', ''],
  legs: 'trousers',
  feet: 'furBoots',
};

const KAIHARA: Folk = {
  skins: ['#efc89c', '#e6b888', '#d9a574'],
  hairs: ['#1f1a1e', '#2b2224', '#38292a', '#8b8784'],
  eyes: ['#3d2a20', '#54361f'],
  broadStyles: ['topknot', 'topknot', 'short', 'ponytail'],
  curvedStyles: ['bun', 'long', 'ponytail', 'bob'],
  bearded: 25,
  beards: ['goatee', 'moustache', 'stubble'],
  dyes: [
    ['#3f5a80', '#e8dcc0'],
    ['#8c3b46', '#e6c87c'],
    ['#5c7a5a', '#efe2c4'],
    ['#6d5478', '#dcb8a0'],
    ['#c08a3e', '#5a3830'],
  ],
  bodies: { broad: ['kimono'], curved: ['kimono'] },
  heads: ['strawHat', '', ''],
  legs: 'trousers',
  feet: 'sandals',
};

const VALDORO: Folk = {
  skins: ['#e6b48a', '#d79f74', '#c68a60', '#efc6a0'],
  hairs: ['#35231c', '#5a3524', '#7a4826', '#1f1918', '#9a6a34'],
  eyes: ['#5a3a20', '#4b6a4a', '#7a5a2a'],
  broadStyles: ['bob', 'short', 'shaggy'],
  curvedStyles: ['bun', 'long', 'braid'],
  bearded: 45,
  beards: ['goatee', 'moustache', 'short'],
  dyes: [
    ['#93304a', '#e6bd5c'],
    ['#2f6a6a', '#e4c98a'],
    ['#5b4080', '#e0b860'],
    ['#c4702c', '#4a2a3a'],
  ],
  bodies: { broad: ['doublet', 'doublet', 'robe'], curved: ['dress'] },
  heads: ['feltCap', 'feltCap', ''],
  legs: 'hose',
  feet: 'shoes',
};

const QASIRI: Folk = {
  skins: ['#cf9a6c', '#b87f52', '#a06a42', '#dcae82'],
  hairs: ['#1e1716', '#2e201b', '#46302a'],
  eyes: ['#4a2e18', '#6b4a1e', '#59703c'],
  broadStyles: ['short', 'cropped', 'bob'],
  curvedStyles: ['long', 'braid', 'ponytail'],
  bearded: 80,
  beards: ['short', 'full', 'goatee'],
  dyes: [
    ['#e4d3ac', '#2f7a80'],
    ['#2f6f86', '#e2b04c'],
    ['#a8542e', '#ecd8a4'],
    ['#7a3850', '#dcb060'],
  ],
  bodies: { broad: ['robe'], curved: ['robe', 'dress'] },
  heads: ['turban', 'turban', 'hood', ''],
  legs: 'trousers',
  feet: 'shoes',
};

const ORUUN: Folk = {
  skins: ['#dca674', '#cc9260', '#b97e50', '#e6b888'],
  hairs: ['#1c1818', '#2c2020', '#7d7872'],
  eyes: ['#40281a', '#5a3a1e'],
  broadStyles: ['braid', 'topknot', 'shavedSides'],
  curvedStyles: ['twinBraids', 'braid', 'long'],
  bearded: 50,
  beards: ['moustache', 'goatee', 'moustache'],
  dyes: [
    ['#33688c', '#e0a83c'],
    ['#9a3c2c', '#e4bc58'],
    ['#4f7444', '#d98c34'],
    ['#8a5a34', '#58a0a4'],
  ],
  bodies: { broad: ['deel'], curved: ['deel'] },
  heads: ['furHat', 'furHat', 'feltCap', ''],
  legs: 'trousers',
  feet: 'boots',
};

/** How each culture looks, by culture id. */
const FOLK: Readonly<Record<string, Folk>> = {
  aldermark: ALDERMARK,
  skerrin: SKERRIN,
  kaihara: KAIHARA,
  valdoro: VALDORO,
  qasiri: QASIRI,
  oruun: ORUUN,
};

/** Leathers and metals used by many outfits. */
const LEATHER = '#6e4526';
const DARK_LEATHER = '#453024';
const STEEL = '#aab2ba';
const IRON = '#858c94';
const BRASS = '#d0a044';
const LINEN = '#e2d4b2';
const WOOD = '#85592f';

/** The look of a culture's people; an unknown culture looks like Aldermark. */
function folkOf(cultureId: string): Folk {
  return (Object.hasOwn(FOLK, cultureId) ? FOLK[cultureId] : undefined) ?? ALDERMARK;
}

/** What someone of a homeland and race can look like. */
export interface LooksOnOffer {
  readonly heights: readonly [number, number];
  readonly builds: readonly Appearance['build'][];
  readonly skins: readonly string[];
  readonly hairs: readonly string[];
  readonly eyes: readonly string[];
  readonly cloths: readonly (readonly [string, string])[];
}

/** What someone of a homeland and race can choose from. Hair and beard styles are open to all. */
export function looksOnOffer(cultureId: string, race?: RaceLooks): LooksOnOffer {
  const folk = folkOf(cultureId);
  const or = (own: readonly string[] | undefined, usual: readonly string[]): readonly string[] =>
    own && own.length > 0 ? own : usual;
  return {
    heights: race?.height ?? [91, 106],
    builds: BUILDS.filter((b) => race?.builds.includes(b) ?? true),
    skins: or(race?.skins, folk.skins),
    hairs: or(race?.hairs, folk.hairs),
    eyes: or(race?.eyes, folk.eyes),
    cloths: folk.dyes,
  };
}

/** A random person of a culture, and of a race if one is given. */
export function randomAppearance(dice: Dice, cultureId: string, race?: RaceLooks): Appearance {
  const folk = folkOf(cultureId);
  const offer = looksOnOffer(cultureId, race);
  const [low, high] = offer.heights;
  const third = Math.floor((high - low) / 3);
  const form = dice.chance(50) ? 'broad' : 'curved';
  const [main, second] = dice.pick(folk.dyes);
  return {
    build: race
      ? dice.pick(race.builds)
      : dice.weighted(BUILDS, (build) => (build === 'average' ? 4 : build === 'heavy' ? 1 : 2)),
    form,
    height: form === 'broad' ? dice.int(low + third, high) : dice.int(low, high - third),
    ears: race?.ears ?? 'round',
    skin: dice.pick(offer.skins),
    hair: {
      style: dice.pick(form === 'broad' ? folk.broadStyles : folk.curvedStyles),
      colour: dice.pick(offer.hairs),
    },
    beard: form === 'broad' && dice.chance(folk.bearded) ? dice.pick(folk.beards) : 'none',
    face: {
      eyes: dice.int(0, FACE_VARIATIONS - 1),
      brows: dice.int(0, FACE_VARIATIONS - 1),
      nose: dice.int(0, FACE_VARIATIONS - 1),
      mouth: dice.int(0, FACE_VARIATIONS - 1),
      eyeColour: dice.pick(offer.eyes),
      mark: dice.weighted(['none', 'freckles', 'scar', 'lines'] as const, (mark) =>
        mark === 'none' ? 7 : 1,
      ),
    },
    cloth: { main, second },
  };
}

/** An outfit with nothing in any slot. */
export function emptyOutfit(): Outfit {
  return {
    head: null,
    body: null,
    padding: null,
    armour: null,
    straps: null,
    over: null,
    legs: null,
    feet: null,
    hands: null,
    back: null,
    mainHand: null,
    offHand: null,
    belt1: null,
    belt2: null,
    belt3: null,
    neck: null,
    ring1: null,
    ring2: null,
  };
}

/** Shorthand for something worn. */
const wear = (piece: string, ...colours: string[]): Worn => ({ piece, colours });

/** What each class sets out in, given the culture's two favourite colours. */
const CLASS_OUTFITS: Readonly<Record<string, (main: string, second: string) => Partial<Outfit>>> = {
  fighter: (main) => ({
    head: wear('kettleHelm', IRON, LINEN),
    body: wear('tunic', '#c9b48a', main, LEATHER),
    padding: wear('gambeson', main, LEATHER),
    legs: wear('hose', '#5a5048'),
    feet: wear('boots', LEATHER),
    hands: wear('gloves', LEATHER),
    mainHand: wear('spear', WOOD, STEEL),
    offHand: wear('heaterShield', main, '#e6d3a0', IRON),
    belt1: wear('knife', DARK_LEATHER, BRASS),
    belt2: wear('pouch', LEATHER),
  }),
  ranger: (main, second) => ({
    head: wear('hood', '#4f6638', '#a9803c'),
    body: wear('tunic', '#4f6638', '#a9803c', LEATHER),
    padding: wear('jerkin', '#8a6a3e', LEATHER),
    straps: wear('baldric', DARK_LEATHER, BRASS),
    legs: wear('hose', '#5a4a34'),
    feet: wear('boots', LEATHER),
    hands: wear('bracers', LEATHER, second),
    back: wear('quiver', LEATHER, main),
    offHand: wear('bow', WOOD, '#d8c8a0'),
    belt1: wear('knife', DARK_LEATHER, '#c9b48a'),
    belt2: wear('boneCharm', '#e6dcc0', main),
  }),
  scholar: (_main, second) => ({
    head: null,
    body: wear('longCoat', '#4a4f63', '#8a5a3c', second),
    legs: wear('hose', '#4a4038'),
    feet: wear('boots', LEATHER),
    hands: wear('gloves', '#8a6a48'),
    back: wear('satchel', LEATHER, '#8c3b46', '#3f6a5a'),
    mainHand: wear('staff', WOOD, BRASS),
    belt1: wear('book', '#5a3040', BRASS),
    belt2: wear('pouch', '#7a6a3c', BRASS),
    neck: wear('amulet', '#b9bfc4', '#5a7aa8'),
    ring1: wear('ring', '#b9bfc4'),
  }),
  cutpurse: (main) => ({
    head: wear('hood', '#4a4252', '#8a3b3a'),
    body: wear('tunic', '#6a5a5c', '#3c3440', DARK_LEATHER),
    legs: wear('hose', '#383238'),
    feet: wear('boots', DARK_LEATHER),
    hands: wear('gloves', DARK_LEATHER),
    back: wear('cloak', '#4a4252', main),
    mainHand: wear('dagger', STEEL, BRASS, DARK_LEATHER),
    belt1: wear('pouch', LEATHER, BRASS),
    belt2: wear('knife', DARK_LEATHER, IRON),
    belt3: wear('pouch', '#8a3b3a', BRASS),
    ring1: wear('ring', BRASS),
  }),
  wanderer: (main, second) => ({
    body: wear('tunic', main, second, LEATHER),
    legs: wear('trousers', '#5a5048'),
    feet: wear('boots', LEATHER, DARK_LEATHER),
    back: wear('capelet', second, main),
    mainHand: wear('staff', WOOD, LEATHER),
    belt1: wear('pouch', LEATHER, BRASS),
    belt2: wear('knife', DARK_LEATHER, IRON),
  }),
  physic: (main, second) => ({
    head: wear('coifCap', LINEN),
    body: wear('robe', '#3f5a5c', second, main),
    legs: wear('hose', '#4a4440'),
    feet: wear('shoes', LEATHER),
    back: wear('pack', LEATHER, '#9c7f4c'),
    mainHand: wear('staff', WOOD, BRASS),
    belt1: wear('pouch', LEATHER, BRASS),
    belt2: wear('pouch', '#7a6a3c', BRASS),
    neck: wear('amulet', '#b9bfc4', '#4f8a6a'),
  }),
  minstrel: (main, second) => ({
    head: wear('feltCap', main, '#f0e4c4'),
    body: wear('doublet', second, main),
    legs: wear('hose', main),
    feet: wear('boots', LEATHER),
    back: wear('cloak', '#4a6a72', second),
    mainHand: wear('staff', WOOD, second),
    belt1: wear('charmBell', BRASS, main),
    belt2: wear('pouch', LEATHER, BRASS),
    neck: wear('beads', '#b8482e', '#e2c078'),
    ring1: wear('jewelRing', BRASS, '#3a7a8a'),
  }),
  guardian: (main, second) => ({
    head: wear('greatHelm', STEEL, BRASS),
    body: wear('armingCoat', main, DARK_LEATHER),
    padding: wear('mail', STEEL, second),
    armour: wear('plate', STEEL, second),
    legs: wear('plateLegs', STEEL, '#4a4440', second),
    feet: wear('sabatons', STEEL, second),
    hands: wear('gauntlets', STEEL, LEATHER, second),
    mainHand: wear('mace', STEEL, WOOD, BRASS),
    offHand: wear('heaterShield', main, second, STEEL),
  }),
  reaver: (main) => ({
    head: wear('norseHelm', '#5a5652', IRON),
    body: wear('tunic', main, '#6b5a48'),
    padding: wear('mail', '#5a5652', IRON),
    straps: wear('harness', DARK_LEATHER, IRON),
    legs: wear('trousers', '#4a4038', DARK_LEATHER),
    feet: wear('furBoots', DARK_LEATHER, '#6b5a48'),
    hands: wear('bracers', DARK_LEATHER, IRON),
    back: wear('furCloak', '#4a3d34', '#5a2a24'),
    mainHand: wear('axe', STEEL, WOOD, IRON),
    offHand: wear('axe', STEEL, WOOD, IRON),
    belt1: wear('boneCharm', '#e6dcc0', main),
  }),
  outrider: (_main, second) => ({
    head: wear('feltCap', '#6b4a34', '#e6dcc0'),
    body: wear('deel', '#7a6a44', second),
    padding: wear('jerkin', LEATHER, DARK_LEATHER),
    straps: wear('baldric', DARK_LEATHER, BRASS),
    legs: wear('trousers', '#5a4a34', LEATHER),
    feet: wear('boots', LEATHER, second),
    hands: wear('bracers', LEATHER, BRASS),
    back: wear('quiver', LEATHER, '#a8472f'),
    mainHand: wear('sabre', STEEL, BRASS, LEATHER),
    offHand: wear('bow', WOOD, '#d8c8a0'),
    belt1: wear('pouch', LEATHER, BRASS),
  }),
  warden: (_main, second) => ({
    head: wear('hood', '#3f4f3c', '#8a7a4a'),
    body: wear('tunic', '#4f6638', second),
    armour: wear('scale', LEATHER, '#a9803c'),
    straps: wear('harness', DARK_LEATHER, BRASS),
    legs: wear('trousers', '#4a4a34', LEATHER),
    feet: wear('furBoots', LEATHER, '#7a6a50'),
    hands: wear('bracers', LEATHER, IRON),
    back: wear('furCloak', '#6b5a44', '#3f4f3c'),
    mainHand: wear('spear', WOOD, STEEL, '#4f6638'),
    belt1: wear('knife', DARK_LEATHER, IRON),
    belt2: wear('boneCharm', '#e6dcc0', '#4f6638'),
  }),
  sage: (_main, second) => ({
    head: wear('circlet', '#b9bfc4', '#5a7aa8'),
    body: wear('robe', '#4a4568', second, '#8a7aa0'),
    over: wear('overRobe', '#33344a', '#b9bfc4'),
    legs: wear('hose', '#3a3440'),
    feet: wear('shoes', DARK_LEATHER),
    back: wear('cloak', '#33344a', second),
    mainHand: wear('staff', '#6b4a30', '#b9bfc4'),
    belt1: wear('book', '#33344a', '#b9bfc4'),
    neck: wear('amulet', '#b9bfc4', '#8a7ac0'),
    ring1: wear('jewelRing', '#b9bfc4', '#5a7aa8'),
  }),
  alchemist: (_main, second) => ({
    head: wear('coifCap', '#c9b48a'),
    body: wear('longCoat', '#7a5a34', '#4f6a4a', second),
    legs: wear('hose', '#4a4038'),
    feet: wear('boots', LEATHER),
    hands: wear('gloves', DARK_LEATHER),
    back: wear('satchel', DARK_LEATHER, '#4f6a4a', '#a8803c'),
    mainHand: wear('dagger', STEEL, BRASS, LEATHER),
    belt1: wear('pouch', '#4f6a4a', BRASS),
    belt2: wear('pouch', '#8c3b46', BRASS),
    belt3: wear('book', LEATHER, BRASS),
  }),
  shadow: () => ({
    head: wear('hood', '#2f2d3a', '#4a4660'),
    body: wear('underSuit', '#3a3644', '#4a4660', '#2c2a32'),
    padding: wear('jerkin', '#33282a', '#4a4660'),
    straps: wear('harness', '#5a4640', IRON),
    legs: wear('hose', '#2c2a32'),
    feet: wear('boots', '#33282a'),
    hands: wear('gloves', '#33282a'),
    back: wear('cloak', '#2f2d3a', '#4a4660'),
    mainHand: wear('dagger', STEEL, IRON, '#33282a'),
    offHand: wear('dagger', STEEL, IRON, '#33282a'),
    belt1: wear('knife', '#33282a', IRON),
    belt2: wear('pouch', '#33282a', IRON),
  }),
  surgeon: (main) => ({
    head: wear('coifCap', LINEN),
    body: wear('longCoat', '#6a3038', '#e2d4b2', IRON),
    legs: wear('hose', '#3a3438'),
    feet: wear('boots', DARK_LEATHER),
    hands: wear('gloves', '#c9b48a'),
    back: wear('satchel', LEATHER, main, LINEN),
    mainHand: wear('dagger', STEEL, IRON, DARK_LEATHER),
    belt1: wear('pouch', LEATHER, BRASS),
    belt2: wear('knife', DARK_LEATHER, STEEL),
  }),
  herald: (main, second) => ({
    head: wear('feltCap', main, '#f0e4c4'),
    body: wear('doublet', main, second),
    over: wear('surcoat', main, second, BRASS),
    legs: wear('hose', second),
    feet: wear('boots', LEATHER),
    hands: wear('gloves', '#d8bd8c'),
    back: wear('capelet', second, main),
    mainHand: wear('spear', WOOD, BRASS, main),
    belt1: wear('charmBell', BRASS, main),
    neck: wear('amulet', BRASS, '#a8302c'),
    ring1: wear('jewelRing', BRASS, '#a8302c'),
  }),
  knight: (main, second) => ({
    head: wear('coif', STEEL, BRASS),
    body: wear('armingCoat', main, DARK_LEATHER),
    padding: wear('mail', STEEL, second),
    armour: wear('plate', STEEL, second),
    legs: wear('plateLegs', STEEL, '#5a4c44', second),
    feet: wear('sabatons', STEEL, second),
    hands: wear('gauntlets', STEEL, LEATHER, second),
    back: wear('cloak', main, second),
    mainHand: wear('longsword', STEEL, BRASS, LEATHER),
    offHand: wear('heaterShield', main, second, STEEL),
    ring1: wear('jewelRing', BRASS, '#a8302c'),
  }),
  huskarl: (main) => ({
    head: wear('norseHelm', IRON, BRASS),
    body: wear('tunic', main, '#e2d2a6'),
    padding: wear('mail', IRON, BRASS),
    straps: wear('baldric', LEATHER, BRASS),
    legs: wear('trousers', '#6a5a48', LEATHER),
    feet: wear('furBoots', LEATHER, '#a58a68'),
    hands: wear('bracers', LEATHER, BRASS),
    back: wear('furCloak', '#7a5f46', main),
    mainHand: wear('axe', STEEL, WOOD, BRASS),
    offHand: wear('roundShield', main, '#e2d2a6', IRON),
    neck: wear('torc', BRASS),
    belt1: wear('boneCharm', '#e6dcc0', '#86402c'),
    ring1: wear('ring', BRASS),
  }),
  samurai: (main) => ({
    head: wear('kabuto', '#3a3238', main === '#8c3b46' ? main : '#a83a34', BRASS),
    body: wear('underSuit', '#3f4a68', '#e8dcc0', '#33302f'),
    armour: wear('samuraiArmour', '#a83a34', '#33302f', BRASS, '#e8dcc0'),
    legs: wear('greaves', '#3a3238', '#3f4a68'),
    feet: wear('sandals', '#c9aa6a', '#e8dcc0'),
    hands: wear('bracers', '#3a3238', BRASS),
    mainHand: wear('katana', STEEL, BRASS, '#33405e'),
    belt1: wear('knife', '#33302f', BRASS),
  }),
  duellist: (main, second) => ({
    head: wear('feltCap', '#3a2a34', '#f0e4c4'),
    body: wear('doublet', main, second),
    legs: wear('hose', '#3a2a34'),
    feet: wear('boots', DARK_LEATHER),
    hands: wear('gloves', '#d8bd8c'),
    back: wear('capelet', '#3a2a34', main),
    mainHand: wear('rapier', STEEL, BRASS, DARK_LEATHER),
    offHand: wear('buckler', STEEL, BRASS),
    belt1: wear('pouch', LEATHER, BRASS),
    neck: wear('amulet', BRASS, '#b03040'),
    ring1: wear('jewelRing', BRASS, '#4060a0'),
  }),
  faris: (main, second) => ({
    head: wear('turban', '#efe4c8', '#2f7a80', BRASS),
    body: wear('underSuit', '#2f6f86', '#efe4c8', BRASS),
    padding: wear('mail', '#b9bfc4', BRASS),
    armour: wear('scale', BRASS, '#8a4a2a'),
    legs: wear('trousers', '#efe4c8', second),
    feet: wear('boots', '#8a4a2a'),
    hands: wear('bracers', BRASS, '#2f6f86'),
    back: wear('cloak', '#a8542e', main),
    mainHand: wear('sabre', STEEL, BRASS, '#5a2a2a'),
    offHand: wear('roundShield', '#a8542e', BRASS, BRASS),
    neck: wear('amulet', BRASS, '#2f9a90'),
  }),
  keshik: (main, second) => ({
    head: wear('furHat', '#9a3c2c', '#6b4a34', BRASS),
    body: wear('deel', '#33688c', second),
    armour: wear('lamellar', '#8a5638', second),
    legs: wear('trousers', '#5a4636'),
    feet: wear('boots', LEATHER, second),
    hands: wear('bracers', LEATHER, BRASS),
    back: wear('quiver', '#9a3c2c', second),
    offHand: wear('bow', '#7a3f28', '#e6d3a0'),
    belt1: wear('knife', DARK_LEATHER, BRASS),
    belt2: wear('charmBell', BRASS, main),
  }),
};

/** The same by name. Names come from save files, and a Map only knows the ones put into it. */
const OUTFIT_OF_CLASS = new Map(Object.entries(CLASS_OUTFITS));

/** What a new character of a class and culture wears. */
export function startingOutfit(
  classId: string,
  cultureId: string,
  cloth?: Appearance['cloth'],
): Outfit {
  const folk = folkOf(cultureId);
  // Safe: every culture lists at least one pair of dyes.
  const [usual, usualTrim] = folk.dyes[0] as readonly [string, string];
  const [main, second] = [cloth?.main ?? usual, cloth?.second ?? usualTrim];
  const dress = OUTFIT_OF_CLASS.get(classId);
  // Checked as a function, not just as present: CodeQL only accepts a call by name this way.
  const outfit =
    typeof dress === 'function'
      ? dress(main, second)
      : {
          body: wear('tunic', main, second, LEATHER),
          legs: wear(folk.legs, '#5a5048'),
          feet: wear(folk.feet, LEATHER),
        };
  return { ...emptyOutfit(), ...outfit };
}

/** Everyday clothes for someone who lives in a town of this culture. */
export function townsfolkOutfit(
  dice: Dice,
  cultureId: string,
  form: Appearance['form'] = 'broad',
): Outfit {
  const folk = folkOf(cultureId);
  const [main, second] = dice.pick(folk.dyes);
  const [other] = dice.pick(folk.dyes);
  const body = dice.pick(folk.bodies[form]);
  const head = dice.pick(folk.heads);
  const headColours: Readonly<Record<string, readonly string[]>> = {
    coifCap: [LINEN],
    strawHat: ['#d8b468', main],
    furHat: [other, '#75553a', BRASS],
    turban: [LINEN, main, BRASS],
  };
  return {
    ...emptyOutfit(),
    head: head === '' ? null : wear(head, ...(headColours[head] ?? [other, second])),
    body: wear(body, main, second, LEATHER),
    legs: wear(folk.legs, dice.pick(['#5a5048', '#6a5638', '#4a4a50'])),
    feet: wear(folk.feet, dice.pick([LEATHER, DARK_LEATHER])),
    belt1: dice.chance(60) ? wear('pouch', LEATHER, BRASS) : null,
    belt2: dice.chance(20) ? wear('boneCharm', '#e6dcc0', other) : null,
    neck: dice.chance(25) ? wear('beads', other, second) : null,
    ring1: dice.chance(20) ? wear('ring', BRASS) : null,
  };
}
