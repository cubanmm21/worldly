/**
 * Tests for scene logic (scene.ts): finding the current passage and deciding
 * where a choice leads, including weighted random outcomes.
 *
 * Depends on: vitest, scene.ts, rng.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { seedRng, type RngState } from './rng';
import { currentPassage, resolveChoice, STORY_ID_PATTERN, type Choice } from './scene';
import { newTestGame, testScene, testScenes } from './testFixtures';

describe('currentPassage', () => {
  it('finds the passage the game is at', () => {
    expect(currentPassage(newTestGame('s'), testScenes)).toBe(testScene.passages['start']);
  });

  it('returns undefined for an unknown scene or passage', () => {
    expect(currentPassage({ ...newTestGame('s'), passageId: 'nowhere' }, testScenes)).toBe(
      undefined,
    );
    expect(currentPassage({ ...newTestGame('s'), sceneId: 'nowhere' }, testScenes)).toBe(undefined);
  });
});

describe('resolveChoice', () => {
  const coin: Choice = {
    id: 'gamble',
    text: 'Toss a coin',
    random: [
      { passage: 'heads', weight: 1 },
      { passage: 'tails', weight: 3 },
    ],
  };

  it('goes to a fixed passage without using the RNG', () => {
    const rng = seedRng('x');
    expect(resolveChoice({ id: 'a', text: 'A', goto: 'left' }, rng)).toEqual(['left', rng]);
  });

  it('gives the same random outcome for the same RNG state', () => {
    const rng = seedRng('same');
    expect(resolveChoice(coin, rng)).toEqual(resolveChoice(coin, rng));
  });

  it('picks random outcomes in proportion to their weights', () => {
    let rng: RngState = seedRng('weights');
    const counts: Record<string, number> = { heads: 0, tails: 0 };
    for (let i = 0; i < 8000; i++) {
      const [passage, next] = resolveChoice(coin, rng);
      counts[passage] = (counts[passage] ?? 0) + 1;
      rng = next;
    }
    // Expected about 2000 heads and 6000 tails; the bounds are loose.
    expect(counts['heads']).toBeGreaterThan(1800);
    expect(counts['heads']).toBeLessThan(2200);
    expect(counts['tails']).toBe(8000 - (counts['heads'] ?? 0));
  });

  it('throws for a choice with nowhere to go', () => {
    expect(() => resolveChoice({ id: 'a', text: 'A', random: [] }, seedRng('x'))).toThrow(
      /nowhere to go/,
    );
  });
});

describe('STORY_ID_PATTERN', () => {
  it('accepts lowercase words joined by dashes, up to 64 characters', () => {
    for (const id of ['crossroads', 'search-the-shrine', 'a1', 'a'.repeat(64)]) {
      expect(STORY_ID_PATTERN.test(id)).toBe(true);
    }
    for (const id of ['', 'Crossroads', 'a--b', '-a', 'a-', 'a b', 'a.b', 'a'.repeat(65)]) {
      expect(STORY_ID_PATTERN.test(id)).toBe(false);
    }
  });
});
