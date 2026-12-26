/**
 * The graphics settings: what the player chose, remembered on this computer,
 * and turned into the numbers the stage draws by.
 *
 * Each part of the picture has the same four levels as the presets, so a
 * preset is simply every part at one level.
 *
 * Depends on: platform/preferences.ts, core/schema.ts (checking what was
 * remembered), stage/quality.ts, Svelte 5 runes.
 */
import { z } from '../core/schema';
import { loadPreference, savePreference } from '../platform/preferences';
import { PRESET_NAMES, PRESETS, type PresetName, type Quality } from './stage/quality';

/** The parts of the picture that have a level, and the settings each stands for. */
const PARTS = {
  sharpness: ['sharpness', 'samples'],
  shadows: ['shadowPixels', 'shadowEvery'],
  lamps: ['lamps'],
  grass: ['grass', 'grassRange', 'stones'],
  trees: ['treeRange', 'farTreeRange'],
  people: ['folk', 'figureRange', 'looseRange'],
} as const satisfies Record<string, readonly (keyof Quality)[]>;
/** A part of the picture that has a level. */
export type Part = keyof typeof PARTS;
/** Every part, in the order it is offered. */
export const PART_NAMES = Object.keys(PARTS) as Part[];
/** The limits on frames a second that are offered. The last is as good as none. */
export const FRAME_LIMITS = [30, 60, 240] as const;

const level = z.enum(PRESET_NAMES);
const choicesSchema = z.strictObject({
  sharpness: level,
  shadows: level,
  lamps: level,
  grass: level,
  trees: level,
  people: level,
  glow: z.boolean(),
  focusBlur: z.boolean(),
  steady: z.boolean(),
  mostFrames: z.union(FRAME_LIMITS.map((n) => z.literal(n))),
});
/** What the player chose. */
export type Choices = z.infer<typeof choicesSchema>;

/** The choices that a preset stands for. */
export function choicesOf(preset: PresetName): Choices {
  const { glow, focusBlur, leastSharpness } = PRESETS[preset];
  return {
    ...(Object.fromEntries(PART_NAMES.map((part) => [part, preset])) as Record<Part, PresetName>),
    glow,
    focusBlur,
    steady: leastSharpness < 1,
    mostFrames: 240,
  };
}

/** The settings for the stage that choices stand for. */
export function qualityOf(choices: Choices): Quality {
  const parts = PART_NAMES.map((part) => {
    const from = PRESETS[choices[part]];
    return Object.fromEntries(PARTS[part].map((key) => [key, from[key]]));
  });
  return {
    ...PRESETS[choices.sharpness],
    ...parts.reduce((all, one) => ({ ...all, ...one }), {}),
    glow: choices.glow,
    focusBlur: choices.focusBlur,
    // Ultra by itself never gives up sharpness, so it has no limit of its own.
    leastSharpness: choices.steady
      ? Math.min(PRESETS[choices.sharpness].leastSharpness, PRESETS.high.leastSharpness)
      : 1,
    mostFrames: choices.mostFrames,
  };
}

/** The preset that choices match, if any. The limit on frames is nobody's preset. */
export function presetOf(choices: Choices): PresetName | undefined {
  return PRESET_NAMES.find((name) => {
    const preset = choicesOf(name);
    return (Object.keys(preset) as (keyof Choices)[]).every(
      (key) => key === 'mostFrames' || preset[key] === choices[key],
    );
  });
}

/** The preset for a computer that takes this many milliseconds to draw a frame of the usual one. */
export function presetFor(frame: number): PresetName {
  if (frame <= 13) return 'high';
  return frame <= 22 ? 'medium' : 'low';
}

const remembered = choicesSchema.safeParse(loadPreference('graphics'));

/** Holds the player's choices. */
class Graphics {
  choices = $state<Choices>(remembered.success ? remembered.data : choicesOf('high'));
  /** Whether the settings suit this computer: the player chose them, or it was measured. */
  settled = $state(remembered.success);
  readonly quality = $derived(qualityOf(this.choices));
  readonly preset = $derived(presetOf(this.choices));

  /** Changes some choices, and remembers all of them. */
  set(changes: Partial<Choices>): void {
    this.choices = { ...this.choices, ...changes };
    this.settled = true;
    savePreference('graphics', this.choices);
  }

  /** Changes to a preset, keeping the limit on frames. */
  use(preset: PresetName): void {
    this.set({ ...choicesOf(preset), mostFrames: this.choices.mostFrames });
  }

  /** Chooses for the player, from how long a frame took on this computer. */
  suit(frame: number): void {
    if (!this.settled) this.use(presetFor(frame));
  }
}

/** The graphics settings of this computer. */
export const graphics = new Graphics();
