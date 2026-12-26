/**
 * Tests for what grows and what is met in the region: haunts.ts, and the
 * stretches of stretches.ts, with the real game data.
 *
 * Depends on: vitest, haunts.ts, land.ts, handwork.ts, walking through reducer.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { TEMPLATE_SEED } from './handwork';
import { chancesAt } from './haunts';
import { landOf } from './land';
import { applyAction } from './reducer';
import { createGame, type GameState } from './state';
import { newTestGame, testCharacter, testContent } from './testFixtures';

const game = createGame(
  { seed: TEMPLATE_SEED, luck: 'haunts', character: testCharacter },
  testContent,
);
const land = landOf(game);
/** The game in a chapter, with the hero somewhere on the map of the region. */
const inChapter = (chapter: string, at: [number, number], hour = game.hour): GameState => ({
  ...game,
  chapter,
  hour,
  position: land.onMap(at),
  inTown: false,
  bands: [],
  encounters: [],
});
const chances = (chapter: string, at: [number, number]): ReturnType<typeof chancesAt> => {
  const state = inChapter(chapter, at);
  return chancesAt(state, testContent, state.position);
};

describe('what turns up by chance in the region', () => {
  const WOOD: [number, number] = [120, 560];

  it('is nothing while the story walks there', () => {
    for (const chapter of ['road', 'march', 'wood', 'recon', 'walk', 'hill']) {
      expect(chances(chapter, WOOD), chapter).toEqual({ quiet: true });
    }
  });

  it('is what haunts the place, and no other band elsewhere', () => {
    expect(chances('muster', WOOD)).toEqual({
      quiet: false,
      bands: ['wolf-pack', 'old-wolf-pack'],
    });
    expect(chances('muster', [60, -480])).toEqual({ quiet: false, bands: ['bandit-pair'] });
    expect(chances('muster', [330, 60])).toEqual({ quiet: false, bands: [] });
  });

  it('is anything in other worlds, and once the edge is lifted', () => {
    const other = newTestGame('another world');
    expect(chancesAt(other, testContent, other.position)).toEqual({
      quiet: false,
      bands: undefined,
    });
    const after = { ...inChapter('march', WOOD), flags: { 'prologue-over': 1 } } as GameState;
    expect(chancesAt(after, testContent, after.position)).toMatchObject({ bands: undefined });
  });

  it('never stands in a place made by hand, however long one walks', () => {
    let state = inChapter('muster', [100, 520]);
    let met = 0;
    for (let i = 0; i < 400; i++) {
      const to = land.onMap([100 + (i % 2) * 8, 520]);
      if (!land.canWalk(state.position.x, state.position.z, to.x, to.z)) break;
      state = applyAction(state, { type: 'walk', ...to }, testContent);
      met += state.bands.length;
      for (const b of state.bands) {
        expect(['wolf-pack', 'old-wolf-pack']).toContain(b.kindId);
        expect(land.siteAt(b.x, b.z)).toBeUndefined();
      }
      state = { ...state, bands: [], encounters: [], scene: null };
    }
    expect(met).toBeGreaterThan(0);
  });
});

describe('the stretches of the region', () => {
  const growthAt = (at: [number, number]): string | undefined => {
    const { x, z } = land.onMap(at);
    const wild = land.groundAt(x, z).wild;
    return [...wild].sort((a, b) => b[1] - a[1])[0]?.[0];
  };

  it('make the wood heavier the farther north one goes', () => {
    const line: [number, number][] = [
      [120, 440],
      [120, 535],
      [120, 660],
      [120, 800],
    ];
    expect(line.map(growthAt)).toEqual(['light-wood', 'high-wood', 'old-wood', 'dark-wood']);
    const gloom = line.map((at) => {
      const { x, z } = land.onMap(at);
      return land.gloomAt(x, z);
    });
    expect([...gloom].sort((a, b) => a - b)).toEqual(gloom);
    expect(gloom[3]).toBeGreaterThan(0.9);
  });

  it('leave the land of the village as it was', () => {
    const { x, z } = land.onMap([60, 60]);
    expect(land.groundAt(x, z).wild).toEqual([]);
    expect(land.gloomAt(x, z)).toBe(0);
  });
});
