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
import { findPlace } from '../core/places';
import { gameData } from '../content/gameData';
import { testCharacter, testContent as withoutStory } from '../core/testFixtures';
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

/** The test content with the story as it is told to players. */
const testContent = { ...withoutStory, chapters: gameData.chapters, cues: gameData.cues };

/** A session over `store`. */
function sessionFor(store: SaveStore): GameSession {
  return new GameSession({ store, content: testContent });
}

/** Walks the hero of a new game to Idony Marsh on the road, who begins to talk. */
function meetIdony(session: GameSession): void {
  const { game } = session;
  const near = testContent.cues['idony-hails']?.when.find((c) => 'near' in c);
  const spot = game && near && 'near' in near && findPlace(game, testContent, near.near);
  if (!spot) throw new Error('No Idony.');
  session.game = { ...game, position: { x: spot.x, z: spot.z } };
  session.act({ type: 'walk', x: spot.x, z: spot.z });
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
    expect(session.game?.chapter).toBe('road');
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
    meetIdony(session);
    session.act(choose('earn'));
    await session.whenSaved();
    const [saveId] = [...store.saves.keys()];
    const saved = parseSave(store.saves.get(saveId ?? '') ?? '', testContent);
    expect(saved.ok && saved.state.scene?.passageId).toBe('earn');

    const later = sessionFor(store);
    await later.continueGame(saveId ?? '');
    expect(later.screen).toBe('playing');
    expect(later.game).toEqual(session.game);
  });

  it('writes saves in order, so the last choice wins', async () => {
    const store = memoryStore();
    const session = sessionFor(store);
    await session.startNewGame(testCharacter, 'seed');
    meetIdony(session);
    session.act(choose('earn'));
    session.act(choose('on'));
    session.act(choose('alone'));
    await session.whenSaved();
    const saved = parseSave([...store.saves.values()][0] ?? '', testContent);
    expect(saved.ok && saved.state.scene?.passageId).toBe('alone');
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
    meetIdony(session);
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
    meetIdony(session);
    session.act(choose('earn'));
    expect(session.game?.scene?.passageId).toBe('earn');
  });
});
