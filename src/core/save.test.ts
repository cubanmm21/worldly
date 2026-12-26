/**
 * Tests for save files (save.ts): a game must survive saving and loading
 * unchanged, and every kind of bad save text must be refused with a readable
 * error instead of reaching the game.
 *
 * Depends on: vitest, content/gameData.ts, save.ts, state.ts, reducer.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { applyAction } from './reducer';
import { MAX_SAVE_LENGTH, parseSave, serializeSave, type SaveErrorKind } from './save';
import { MAX_SEED_LENGTH, SAVE_FORMAT_VERSION } from './state';
import { newSceneGame, newTestGame, testContent } from './testFixtures';

/** A valid save as a plain object, for tests to modify. */
function validSaveObject(): Record<string, unknown> {
  return JSON.parse(serializeSave(newTestGame('test-seed'))) as Record<string, unknown>;
}

/** Parses `value` (as JSON) and returns the error kind, or 'ok'. */
function kindOf(value: unknown): SaveErrorKind | 'ok' {
  const result = parseSave(JSON.stringify(value), testContent);
  return result.ok ? 'ok' : result.error.kind;
}

describe('serializeSave and parseSave', () => {
  it('round-trips a game unchanged', () => {
    const state = applyAction(
      newSceneGame('ashen-crown'),
      { type: 'choose', choiceId: 'gamble' },
      testContent,
    );
    const result = parseSave(serializeSave(state), testContent);
    expect(result).toEqual({ ok: true, state });
  });

  it('keeps the RNG sequence, so a loaded game continues identically', () => {
    const state = newTestGame('continue');
    const result = parseSave(serializeSave(state), testContent);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.rng).toEqual(state.rng);
  });

  it('knows the goblins by the name they had before', () => {
    const band = (name: string) => ({
      id: `${name}-gang-8-77`,
      kindId: `${name}-gang`,
      x: 1,
      z: 2,
      foes: [{ id: `${name}-gang-8-77-0`, foeId: `${name}-slinger`, x: 1, z: 2 }],
    });
    const save = { ...validSaveObject(), bands: [band('scrattling')] };
    const result = parseSave(JSON.stringify(save), gameData);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.bands).toEqual([band('goblin')]);
  });

  it('refuses to write an invalid state', () => {
    const broken = { ...newTestGame('x'), hour: -1 };
    expect(() => serializeSave(broken)).toThrow();
  });
});

describe('parseSave rejects bad input', () => {
  it('rejects text that is too large without parsing it', () => {
    const result = parseSave(' '.repeat(MAX_SAVE_LENGTH + 1), testContent);
    expect(result.ok || result.error.kind).toBe('too-large');
  });

  it('rejects text that is not JSON', () => {
    const result = parseSave('{"saveFormatVersion": 1,', testContent);
    expect(result.ok || result.error.kind).toBe('not-json');
  });

  it('rejects JSON that is not an object', () => {
    expect(kindOf([1, 2, 3])).toBe('invalid');
    expect(kindOf('a string')).toBe('invalid');
    expect(kindOf(null)).toBe('invalid');
  });

  it('rejects a missing or nonsensical format version', () => {
    const noVersion = validSaveObject();
    delete noVersion['saveFormatVersion'];
    expect(kindOf(noVersion)).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), saveFormatVersion: 0 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), saveFormatVersion: 1.5 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), saveFormatVersion: '1' })).toBe('invalid');
  });

  it('refuses saves from a newer version of the game', () => {
    const result = parseSave(
      JSON.stringify({ ...validSaveObject(), saveFormatVersion: SAVE_FORMAT_VERSION + 1 }),
      testContent,
    );
    expect(result.ok || result.error.kind).toBe('newer-version');
    expect(result.ok || result.error.message).toMatch(/newer version/);
  });

  it('rejects unknown fields', () => {
    expect(kindOf({ ...validSaveObject(), cheat: true })).toBe('invalid');
  });

  it('rejects fields of the wrong type or range', () => {
    expect(kindOf({ ...validSaveObject(), hour: -1 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), hour: 1.5 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), seed: 42 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), seed: 'x'.repeat(MAX_SEED_LENGTH + 1) })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), silver: -5 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), scene: { sceneId: '../x', passageId: 'a' } })).toBe(
      'invalid',
    );
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3] })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3, 2 ** 32] })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3, -1] })).toBe('invalid');
  });

  it('explains which field is wrong', () => {
    const result = parseSave(JSON.stringify({ ...validSaveObject(), hour: 'soon' }), testContent);
    expect(result.ok || result.error.message).toMatch(/hour/);
  });

  it('refuses saves from the early test format', () => {
    const result = parseSave(JSON.stringify({ saveFormatVersion: 1 }), testContent);
    expect(result.ok || result.error.message).toMatch(/early test version/);
  });

  it('refuses saves that name things this version does not have', () => {
    const lost = (change: Record<string, unknown>) => kindOf({ ...validSaveObject(), ...change });
    expect(lost({ placeId: 'atlantis' })).toBe('invalid');
    expect(lost({ party: ['nobody'] })).toBe('invalid');
  });

  it('leaves scenes that this version no longer has, and keeps the campaign', () => {
    const load = (change: Record<string, unknown>) => {
      const result = parseSave(JSON.stringify({ ...validSaveObject(), ...change }), testContent);
      if (!result.ok) throw new Error(result.error.message);
      return result.state;
    };
    expect(load({ scene: { sceneId: 'crossroads', passageId: 'shrine' } }).scene).toBeNull();
    expect(load({ scene: { sceneId: 'courier', passageId: 'gone' } }).scene).toBeNull();
    const waiting = { id: 'courier', sceneId: 'courier', x: 1, z: 1, hails: 15 };
    expect(load({ encounters: [waiting] }).encounters).toEqual([]);
  });
});
