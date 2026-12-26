/**
 * Tests for the UI game session (game.svelte.ts): starting, playing,
 * autosaving, continuing, deleting, and handling damaged saves. Uses an
 * in-memory save store and the real game data.
 *
 * Depends on: vitest, game.svelte.ts, core/testFixtures.ts, core/save.ts,
 * platform/saveStore.ts (the interface).
 */
import { describe, expect, it } from 'vitest';
import { TEMPLATE_SEED } from '../core/handwork';
import { parseSave } from '../core/save';
import { OPENING_SCENE_ID } from '../core/state';
import { testCharacter, testContent } from '../core/testFixtures';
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

/** A session over `store`. */
function sessionFor(store: SaveStore): GameSession {
  return new GameSession({ store, content: testContent });
}

/** Puts the hero of a new game in front of the courier, who starts talking. */
function meetCourier(session: GameSession): void {
  const { game } = session;
  const courier = game?.encounters[0];
  if (!game || !courier) throw new Error('No courier.');
  session.game = { ...game, position: { x: courier.x, z: courier.z } };
  session.act({ type: 'meet', encounterId: courier.id });
}

/** Shorthand for a choose action. */
const choose = (choiceId: string) => ({ type: 'choose', choiceId }) as const;

describe('GameSession', () => {
  it('starts a game, saves it, and lists the character', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    expect(await session.startNewGame(testCharacter, 'fixed-seed')).toBe(true);
    expect(session.screen).toBe('playing');
    expect(session.mode).toBe('wild');
    expect(session.game?.encounters.map((e) => e.sceneId)).toEqual([OPENING_SCENE_ID]);
    expect(store.saves.size).toBe(1);

    await session.returnToTitle();
    expect(session.characters).toEqual([
      expect.objectContaining({ ok: true, name: 'Ada Marsh', day: 1 }),
    ]);
  });

  it('plays in the template world, with luck of its own for each campaign', async () => {
    const session = sessionFor(memoryStore());
    await session.startNewGame(testCharacter);
    expect(session.game?.seed).toBe(TEMPLATE_SEED);
    expect(session.game?.luck).toMatch(/^[a-z]+-[a-z]+-\d{3}$/);
  });

  it('rejects an empty name without starting', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    expect(await session.startNewGame({ ...testCharacter, givenName: '  ' }, '')).toBe(false);
    expect(session.problem).toBeDefined();
    expect(session.screen).toBe('title');
    expect(store.saves.size).toBe(0);
  });

  it('autosaves after each choice, and Continue resumes there', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame(testCharacter, 'seed');
    meetCourier(session);
    session.act(choose('how'));
    await session.whenSaved();
    const [saveId] = [...store.saves.keys()];
    const saved = parseSave(store.saves.get(saveId ?? '') ?? '', testContent);
    expect(saved.ok && saved.state.scene?.passageId).toBe('who');

    const later = sessionFor(store);
    await later.continueGame(saveId ?? '');
    expect(later.screen).toBe('playing');
    expect(later.game).toEqual(session.game);
  });

  it('writes saves in order, so the last choice wins', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame(testCharacter, 'seed');
    meetCourier(session);
    session.act(choose('how'));
    session.act(choose('letter'));
    session.act(choose('refuse'));
    await session.whenSaved();
    const saved = parseSave([...store.saves.values()][0] ?? '', testContent);
    expect(saved.ok && saved.state.scene?.passageId).toBe('refuse');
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

  it('keeps a campaign whose save stands at a passage the story no longer has', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame(testCharacter, 'seed');
    meetCourier(session);
    await session.returnToTitle();
    const [saveId, text] = [...store.saves.entries()][0] ?? ['', ''];
    store.saves.set(saveId, text.replace('"passageId":"hail"', '"passageId":"gone"'));
    await session.continueGame(saveId);
    expect(session.problem).toBeUndefined();
    expect(session.mode).toBe('wild');
  });

  it('reports a failed save without losing the game', async () => {
    const session = sessionFor(memoryStore(true));
    expect(await session.startNewGame(testCharacter, 'seed')).toBe(false);
    expect(session.problem).toMatch(/could not be saved.*Disk full/);
    expect(session.screen).toBe('playing');
    meetCourier(session);
    session.act(choose('how'));
    expect(session.game?.scene?.passageId).toBe('who');
  });
});
