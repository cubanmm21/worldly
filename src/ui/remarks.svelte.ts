/**
 * The settings for remarks, the short words above people's heads: how often
 * people speak unasked, how large the words are, and whether the camera turns
 * to what they speak of. Remembered on this
 * computer. A person who is greeted always answers.
 *
 * Depends on: platform/preferences.ts, core/remarks.ts, core/schema.ts
 * (checking what was remembered), Svelte 5 runes.
 */
import { PACES } from '../core/remarks';
import { z } from '../core/schema';
import { loadPreference, savePreference } from '../platform/preferences';

/** How often people speak unasked. */
export const OFTEN = ['off', ...PACES] as const;
/** How large the words are. */
export const WORD_SIZES = ['small', 'medium', 'large'] as const;

const choicesSchema = z.strictObject({
  often: z.enum(OFTEN),
  size: z.enum(WORD_SIZES),
  // Missing in what was remembered before there was such a thing.
  cinematic: z.boolean().default(true),
});
/** What the player chose about remarks. */
export type RemarkChoices = z.infer<typeof choicesSchema>;

/** What was remembered, or the usual choices if there is nothing sensible. */
export function choicesFrom(remembered: unknown): RemarkChoices {
  const parsed = choicesSchema.safeParse(remembered);
  return parsed.success ? parsed.data : { often: 'normal', size: 'medium', cinematic: true };
}

/** Holds the player's choices. */
class Remarks {
  choices = $state<RemarkChoices>(choicesFrom(loadPreference('remarks')));

  /** Changes some choices, and remembers all of them. */
  set(changes: Partial<RemarkChoices>): void {
    this.choices = { ...this.choices, ...changes };
    savePreference('remarks', this.choices);
  }
}

/** The settings for remarks of this computer. */
export const remarks = new Remarks();
