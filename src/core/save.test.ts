/**
 * Tests for save files (save.ts): a game must survive saving and loading
 * unchanged, and every kind of bad save text must be refused with a readable
 * error instead of reaching the game.
 *
 * Depends on: vitest, save.ts, state.ts, reducer.ts.
 */
import { describe, expect, it } from 'vitest';
import { applyAction } from './reducer';
import { MAX_SAVE_LENGTH, parseSave, serializeSave, type SaveErrorKind } from './save';
import { createGame, MAX_SEED_LENGTH, SAVE_FORMAT_VERSION } from './state';

/** A valid save as a plain object, for tests to modify. */
function validSaveObject(): Record<string, unknown> {
  return JSON.parse(serializeSave(createGame('test-seed'))) as Record<string, unknown>;
}

/** Parses `value` (as JSON) and returns the error kind, or 'ok'. */
function kindOf(value: unknown): SaveErrorKind | 'ok' {
  const result = parseSave(JSON.stringify(value));
  return result.ok ? 'ok' : result.error.kind;
}

describe('serializeSave and parseSave', () => {
  it('round-trips a game unchanged', () => {
    const state = applyAction(createGame('ashen-crown'), { type: 'wait' });
    const result = parseSave(serializeSave(state));
    expect(result).toEqual({ ok: true, state });
  });

  it('keeps the RNG sequence, so a loaded game continues identically', () => {
    const state = createGame('continue');
    const result = parseSave(serializeSave(state));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.rng).toEqual(state.rng);
  });

  it('refuses to write an invalid state', () => {
    const broken = { ...createGame('x'), turn: -1 };
    expect(() => serializeSave(broken)).toThrow();
  });
});

describe('parseSave rejects bad input', () => {
  it('rejects text that is too large without parsing it', () => {
    const result = parseSave(' '.repeat(MAX_SAVE_LENGTH + 1));
    expect(result.ok || result.error.kind).toBe('too-large');
  });

  it('rejects text that is not JSON', () => {
    const result = parseSave('{"saveFormatVersion": 1,');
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
    );
    expect(result.ok || result.error.kind).toBe('newer-version');
    expect(result.ok || result.error.message).toMatch(/newer version/);
  });

  it('rejects unknown fields', () => {
    expect(kindOf({ ...validSaveObject(), cheat: true })).toBe('invalid');
  });

  it('rejects fields of the wrong type or range', () => {
    expect(kindOf({ ...validSaveObject(), turn: -1 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), turn: 1.5 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), seed: 42 })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), seed: 'x'.repeat(MAX_SEED_LENGTH + 1) })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3] })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3, 2 ** 32] })).toBe('invalid');
    expect(kindOf({ ...validSaveObject(), rng: [1, 2, 3, -1] })).toBe('invalid');
  });

  it('explains which field is wrong', () => {
    const result = parseSave(JSON.stringify({ ...validSaveObject(), turn: 'soon' }));
    expect(result.ok || result.error.message).toMatch(/turn/);
  });
});

describe('createGame', () => {
  it('rejects seeds longer than the limit', () => {
    expect(() => createGame('x'.repeat(MAX_SEED_LENGTH + 1))).toThrow(RangeError);
    expect(createGame('x'.repeat(MAX_SEED_LENGTH)).seed).toHaveLength(MAX_SEED_LENGTH);
  });
});
