/**
 * Tests for the narrative engine: conditions, effects, skill tests, and
 * drawing scenes for a moment.
 *
 * Depends on: vitest, scene.ts, conditions.ts, effects.ts, reducer.ts,
 * turn.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { conditionLabels, holds, type Condition } from './conditions';
import { applyEffects } from './applyEffects';
import type { Effect } from './effects';
import { applyAction } from './reducer';
import { seedRng } from './rng';
import { pickScene, viewPassage, type Scene } from './scene';
import type { GameState } from './state';
import { newSceneGame, newTestGame, testContent, testScene } from './testFixtures';
import { clockAt } from './time';
import { playTurn } from './turn';

/** Makes a choice in the test scene. */
const choose = (state: GameState, choiceId: string) =>
  applyAction(state, { type: 'choose', choiceId }, testContent);
/** Applies effects to a game. */
const affect = (state: GameState, ...effects: Effect[]) =>
  playTurn(state, testContent, (turn) => applyEffects(turn, effects));

describe('passages and choices', () => {
  it('fills in placeholders and hides closed choices', () => {
    const view = viewPassage(newSceneGame('view'), testContent);
    expect(view?.text).toBe('You stand at the start, Ada.');
    expect(view?.title).not.toContain('{');
    expect(view?.choices.map((c) => c.id)).not.toContain('secret');
  });

  it('applies passage effects, opening choices that need them', () => {
    const left = choose(newSceneGame('left'), 'go-left');
    expect(left.scene?.passageId).toBe('left');
    expect(left.notices).toEqual(['You gain 5 silver.']);
    const back = viewPassage(choose(left, 'back'), testContent);
    expect(back?.choices.map((c) => c.id)).toContain('secret');
  });

  it('passes the hours a choice takes, and leaves the scene on end', () => {
    const game = newSceneGame('time');
    expect(choose(game, 'wait-long').hour).toBe(game.hour + 5);
    expect(choose(game, 'leave').scene).toBeNull();
  });

  it('shows the odds of a test, and rolls to one passage or the other', () => {
    const climb = viewPassage(newSceneGame('t'), testContent)?.choices.find(
      (c) => c.id === 'climb',
    );
    // Athletics 1 + Might 4 against 15: a roll of 10 or more.
    expect(climb?.test).toEqual({ who: 'Ada', skill: 'Athletics', chance: 55 });
    const ends = new Set(
      Array.from({ length: 40 }, (_, i) => {
        const game = { ...newSceneGame('t'), rng: seedRng(`roll ${i}`) };
        return choose(game, 'climb').scene?.passageId;
      }),
    );
    expect(ends).toEqual(new Set(['heads', 'tails']));
  });

  it('refuses a choice that is closed or missing', () => {
    expect(() => choose(newSceneGame('x'), 'secret')).toThrow(/no choice/);
    expect(() => choose(newSceneGame('x'), 'nope')).toThrow(/no choice/);
  });
});

describe('conditions', () => {
  it('label a choice with what opened it', () => {
    const state = newTestGame('labels');
    const labels = (...when: Condition[]) => conditionLabels(when, state, testContent);
    expect(labels({ skill: { id: 'lore', min: 3 } })).toEqual(['Lore 3']);
    // Of several ways in, only one that this character has.
    expect(labels({ any: [{ class: 'samurai' }, { trait: 'kind' }] })).toEqual(['Kind']);
    expect(labels({ flag: 'secret' }, { time: 'day' })).toEqual([]);
  });

  it.each<[Condition, boolean]>([
    [{ flag: 'key' }, false],
    [{ not: { flag: 'key' } }, true],
    [{ any: [{ flag: 'key' }, { silver: 10 }] }, true],
    [{ skill: { id: 'survival', min: 2 } }, true],
    [{ skill: { id: 'lore', min: 2 } }, false],
    [{ attribute: { id: 'grit', min: 5 } }, true],
    [{ trait: 'kind' }, true],
    [{ class: 'samurai' }, false],
    [{ background: 'merchant' }, true],
    [{ culture: 'aldermark' }, true],
    [{ placeKind: ['village'] }, true],
    [{ inRealm: true }, true],
    [{ time: 'day' }, true],
    [{ season: ['autumn', 'winter'] }, false],
    [{ silver: 61 }, false],
    [{ day: 2 }, false],
  ])('%j is %s at the start', (condition, expected) => {
    expect(holds(condition, newTestGame('conditions'), testContent)).toBe(expected);
  });
});

describe('effects', () => {
  it('never takes money below zero or health below 1', () => {
    const after = affect(newTestGame('e'), { silver: -1000 }, { health: -100 });
    expect(after.silver).toBe(0);
    expect(after.characters['player']?.health).toBe(1);
  });

  it('remembers and forgets flags', () => {
    const set = affect(newTestGame('e'), { setFlag: 'met-widow' });
    expect(set.flags).toEqual({ 'met-widow': 0 });
    expect(affect(set, { clearFlag: 'met-widow' }).flags).toEqual({});
  });

  it('gives experience and practice', () => {
    const after = affect(newTestGame('e'), { xp: 100 }, { practise: { skill: 'lore', amount: 4 } });
    expect(after.characters['player']?.level).toBe(2);
    expect(after.characters['player']?.skills.lore.rank).toBe(1);
  });
});

describe('pickScene', () => {
  const event = (extra: Partial<NonNullable<Scene['event']>>): Scene => ({
    ...testScene,
    event: { on: 'arrive', weight: 1, ...extra },
  });
  /** Whether the only scene in the game is picked for a moment. */
  const draws = (state: GameState, scene: Scene) => {
    const content = { ...testContent, scenes: { [scene.id]: scene } };
    let picked: string | undefined;
    playTurn(state, content, (turn) => {
      picked = pickScene(turn, 'arrive');
    });
    return picked === scene.id;
  };

  it('needs the right moment and conditions', () => {
    const game = newTestGame('draw');
    expect(draws(game, event({}))).toBe(true);
    expect(draws(game, event({ on: 'road' }))).toBe(false);
    expect(draws(game, event({ when: [{ day: 5 }] }))).toBe(false);
  });

  it('waits before repeating, and never repeats a scene marked once', () => {
    const game = { ...newTestGame('draw'), hour: 24 * 6, sceneHistory: { [testScene.id]: 24 } };
    expect(draws(game, event({}))).toBe(false);
    expect(draws(game, event({ cooldownDays: 5 }))).toBe(true);
    expect(draws({ ...game, hour: 24 * 100 }, event({ once: true }))).toBe(false);
  });
});

describe('the clock', () => {
  it('starts at dusk in spring and turns the seasons', () => {
    expect(clockAt(0)).toMatchObject({ day: 1, hour: 17, season: 'spring', isNight: false });
    expect(clockAt(4).isNight).toBe(true);
    expect(clockAt(12).isNight).toBe(false);
    expect(clockAt(24 * 30)).toMatchObject({ season: 'summer', dayOfSeason: 1 });
    expect(clockAt(24 * 120)).toMatchObject({ season: 'spring', year: 2 });
  });
});
