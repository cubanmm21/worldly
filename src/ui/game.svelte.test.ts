/**
 * Tests for the UI game session (game.svelte.ts): starting, playing,
 * autosaving, continuing, deleting, and handling damaged saves. Uses an
 * in-memory save store and the test scene from core.
 *
 * Depends on: vitest, game.svelte.ts, core/testFixtures.ts, core/save.ts,
 * platform/saveStore.ts (the interface).
 */
import { describe, expect, it } from 'vitest';
import { parseSave } from '../core/save';
import { testScene, testScenes } from '../core/testFixtures';
import type { SaveStore } from '../platform/saveStore';
import { GameSession } from './game.svelte';

/** A save store kept in a Map, with an optional failing write. */
function memoryStore(failWrites = false): SaveStore & { saves: Map<string, string> } {
  const saves = new Map<string, string>();
  return {
    saves,
    list: () => Promise.resolve([...saves.keys()].sort()),
    read: (id) => Promise.resolve(saves.get(id) ?? null),
    write: (id, text) => {
      if (failWrites) return Promise.reject(new Error('Disk full.'));
      saves.set(id, text);
      return Promise.resolve();
    },
    delete: (id) => {
      saves.delete(id);
      return Promise.resolve();
    },
  };
}

/** A session over `store`, using the test scene. */
function sessionFor(store: SaveStore): GameSession {
  return new GameSession({ store, scenes: testScenes, startScene: testScene });
}

describe('GameSession', () => {
  it('starts a game, saves it, and lists the character', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    expect(await session.startNewGame('Ada', 'fixed-seed')).toBe(true);
    expect(session.screen).toBe('playing');
    expect(session.passage).toBe(testScene.passages['start']);
    expect(store.saves.size).toBe(1);

    await session.returnToTitle();
    expect(session.characters).toEqual([
      expect.objectContaining({ ok: true, name: 'Ada', place: testScene.title, turn: 0 }),
    ]);
  });

  it('picks a random seed when the seed is blank', async () => {
    const session = sessionFor(memoryStore());
    await session.startNewGame('Ada', '   ');
    expect(session.game?.seed).toMatch(/^[a-z]+-[a-z]+-\d{3}$/);
  });

  it('rejects an empty name without starting', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    expect(await session.startNewGame('  ', '')).toBe(false);
    expect(session.problem).toBeDefined();
    expect(session.screen).toBe('title');
    expect(store.saves.size).toBe(0);
  });

  it('autosaves after each choice, and Continue resumes there', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame('Ada', 'seed');
    session.choose('go-left');
    await session.whenSaved();
    const [saveId] = [...store.saves.keys()];
    const saved = parseSave(store.saves.get(saveId ?? '') ?? '');
    expect(saved.ok && saved.state.passageId).toBe('left');

    const later = sessionFor(store);
    await later.continueGame(saveId ?? '');
    expect(later.screen).toBe('playing');
    expect(later.game).toEqual(session.game);
  });

  it('writes saves in order, so the last choice wins', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame('Ada', 'seed');
    session.choose('go-left');
    session.choose('back');
    session.choose('wait-long');
    await session.whenSaved();
    const saved = parseSave([...store.saves.values()][0] ?? '');
    expect(saved.ok && saved.state.turn).toBe(7);
  });

  it('lists damaged saves with a readable problem, and can delete them', async () => {
    const store = memoryStore();
    store.saves.set('broken', '{ not json');
    store.saves.set('lost', JSON.stringify({ saveFormatVersion: 1 }));
    const session = sessionFor(store);
    await session.refresh();
    expect(session.characters).toMatchObject([
      { saveId: 'broken', ok: false, problem: /damaged/ },
      { saveId: 'lost', ok: false },
    ]);

    await session.continueGame('broken');
    expect(session.screen).toBe('title');
    expect(session.problem).toMatch(/damaged/);

    await session.deleteCharacter('broken');
    expect(session.characters.map((c) => c.saveId)).toEqual(['lost']);
  });

  it('refuses a save at a passage the story no longer has', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame('Ada', 'seed');
    const [saveId, text] = [...store.saves.entries()][0] ?? ['', ''];
    store.saves.set(saveId, text.replace('"passageId":"start"', '"passageId":"gone"'));
    await session.returnToTitle();
    expect(session.characters[0]).toMatchObject({ ok: false, problem: /does not exist/ });
  });

  it('reports a failed save without losing the game', async () => {
    const session = sessionFor(memoryStore(true));
    expect(await session.startNewGame('Ada', 'seed')).toBe(false);
    expect(session.problem).toMatch(/could not be saved.*Disk full/);
    expect(session.screen).toBe('playing');
    session.choose('go-left');
    expect(session.passage).toBe(testScene.passages['left']);
  });
});
