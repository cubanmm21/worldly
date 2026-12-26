/**
 * How finely the world is drawn: the settings a player can choose, and the
 * presets that set them all at once. The numbers and the reasons for them
 * are in docs/design/performance.md.
 *
 * Depends on: nothing.
 */

/** Everything that trades looks for speed. */
export interface Quality {
  /** The most pixels drawn for each point of the screen, along one side. */
  readonly sharpness: number;
  /** The least share of that the game may fall to by itself to stay smooth; 1 to never. */
  readonly leastSharpness: number;
  /** Samples for smooth edges: 2 or 4. */
  readonly samples: number;
  /** Pixels along each side of the shadow map. */
  readonly shadowPixels: number;
  /** Shadows are drawn anew every so many frames. */
  readonly shadowEvery: number;
  /** Lamps that light the ground at once. */
  readonly lamps: number;
  /** The share of grass that is drawn, and how far, in metres. */
  readonly grass: number;
  readonly grassRange: number;
  /** The most loose stones around the hero. */
  readonly stones: number;
  /** How far trees are drawn in full, and at all, in metres. */
  readonly treeRange: number;
  readonly farTreeRange: number;
  /** The share of townsfolk who are about. */
  readonly folk: number;
  /** How far people are drawn in full detail, in metres from the camera. */
  readonly figureRange: number;
  /** How far hair, gear, and cloaks of other people move by themselves, in metres from the camera. */
  readonly looseRange: number;
  /** The share of the flames, smoke, and sparks of a great fire that is drawn. */
  readonly fire: number;
  /** The most frames drawn in a second. */
  readonly mostFrames: number;
  /** Whether bright things glow. */
  readonly glow: boolean;
  /** Whether near and far ground fall out of focus. */
  readonly focusBlur: boolean;
}

/** The presets, from the lightest to the finest. */
export const PRESET_NAMES = ['low', 'medium', 'high', 'ultra'] as const;
/** The name of a preset. */
export type PresetName = (typeof PRESET_NAMES)[number];

/** The settings of each preset. */
export const PRESETS: Readonly<Record<PresetName, Quality>> = {
  low: {
    sharpness: 0.75,
    leastSharpness: 0.65,
    samples: 2,
    shadowPixels: 1024,
    shadowEvery: 2,
    lamps: 2,
    grass: 0.35,
    grassRange: 45,
    stones: 24,
    treeRange: 70,
    farTreeRange: 500,
    folk: 0.5,
    figureRange: 12,
    looseRange: 0,
    fire: 0.45,
    mostFrames: 240,
    glow: true,
    focusBlur: false,
  },
  medium: {
    sharpness: 1,
    leastSharpness: 0.7,
    samples: 2,
    shadowPixels: 2048,
    shadowEvery: 1,
    lamps: 4,
    grass: 0.65,
    grassRange: 58,
    stones: 60,
    treeRange: 100,
    farTreeRange: 700,
    folk: 0.75,
    figureRange: 20,
    looseRange: 18,
    fire: 0.7,
    mostFrames: 240,
    glow: true,
    focusBlur: true,
  },
  high: {
    sharpness: 1.5,
    leastSharpness: 0.7,
    samples: 4,
    shadowPixels: 2048,
    shadowEvery: 1,
    lamps: 7,
    grass: 1,
    grassRange: 72,
    stones: 110,
    treeRange: 135,
    farTreeRange: 900,
    folk: 1,
    figureRange: 34,
    looseRange: 34,
    fire: 1,
    mostFrames: 240,
    glow: true,
    focusBlur: true,
  },
  ultra: {
    sharpness: 2,
    leastSharpness: 1,
    samples: 4,
    shadowPixels: 4096,
    shadowEvery: 1,
    lamps: 7,
    grass: 1,
    grassRange: 95,
    stones: 200,
    treeRange: 180,
    farTreeRange: 1200,
    folk: 1,
    figureRange: 60,
    looseRange: 50,
    fire: 1,
    mostFrames: 240,
    glow: true,
    focusBlur: true,
  },
};
