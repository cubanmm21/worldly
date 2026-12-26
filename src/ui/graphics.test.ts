/**
 * Tests that graphics choices and presets agree with each other.
 *
 * Depends on: vitest, graphics.svelte.ts, stage/quality.ts.
 */
import { describe, expect, it } from 'vitest';
import { choicesOf, presetFor, presetOf, qualityOf } from './graphics.svelte';
import { PRESET_NAMES, PRESETS } from './stage/quality';

describe('graphics', () => {
  it('turns every preset into exactly its own settings and back', () => {
    for (const name of PRESET_NAMES) {
      expect(presetOf(choicesOf(name))).toBe(name);
      expect(qualityOf(choicesOf(name))).toEqual(PRESETS[name]);
    }
  });

  it('mixes levels part by part', () => {
    const quality = qualityOf({ ...choicesOf('high'), grass: 'low', steady: false });
    expect(quality.grassRange).toBe(PRESETS.low.grassRange);
    expect(quality.shadowPixels).toBe(PRESETS.high.shadowPixels);
    expect(quality.leastSharpness).toBe(1);
    expect(presetOf({ ...choicesOf('high'), grass: 'low' })).toBeUndefined();
  });

  it('gives slower computers lighter presets', () => {
    expect([5, 18, 60].map(presetFor)).toEqual(['high', 'medium', 'low']);
  });
});
