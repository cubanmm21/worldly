/**
 * Tests for the browser save store (browserSaveStore.ts) and the save ID rule
 * (saveStore.ts). Tests run in Node, which has no IndexedDB, so each test
 * gets a fresh in-memory one from `fake-indexeddb`.
 *
 * Depends on: vitest, fake-indexeddb, browserSaveStore.ts, saveStore.ts.
 */
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBrowserSaveStore } from './browserSaveStore';
import { isValidSaveId, type SaveStore } from './saveStore';

describe('isValidSaveId', () => {
  it('accepts lowercase letters, digits, and dashes, up to 64 characters', () => {
    expect(isValidSaveId('ada-the-bold-2')).toBe(true);
    expect(isValidSaveId('a'.repeat(64))).toBe(true);
  });

  it('rejects anything that could become a path or is empty or too long', () => {
    for (const id of ['', '../escape', 'a/b', 'a\\b', 'Ada', 'a b', 'a.json', 'a'.repeat(65)]) {
      expect(isValidSaveId(id)).toBe(false);
    }
  });
});

describe('browser save store', () => {
  let store: SaveStore;

  beforeEach(() => {
    store = createBrowserSaveStore(new IDBFactory());
  });

  it('starts empty', async () => {
    expect(await store.list()).toEqual([]);
    expect(await store.read('nobody')).toBeNull();
  });

  it('writes, reads, lists, and deletes saves', async () => {
    await store.write('zed', 'save text for zed');
    await store.write('ada', 'save text for ada');
    expect(await store.list()).toEqual(['ada', 'zed']);
    expect(await store.read('ada')).toBe('save text for ada');

    await store.delete('ada');
    expect(await store.list()).toEqual(['zed']);
    expect(await store.read('ada')).toBeNull();
  });

  it('replaces a save with the same ID', async () => {
    await store.write('ada', 'first');
    await store.write('ada', 'second');
    expect(await store.read('ada')).toBe('second');
    expect(await store.list()).toEqual(['ada']);
  });

  it('ignores deleting a save that does not exist', async () => {
    await expect(store.delete('nobody')).resolves.toBeUndefined();
  });

  it('keeps saves between store instances on the same database', async () => {
    const factory = new IDBFactory();
    await createBrowserSaveStore(factory).write('ada', 'kept');
    expect(await createBrowserSaveStore(factory).read('ada')).toBe('kept');
  });

  it('rejects invalid IDs', async () => {
    await expect(store.write('../escape', 'x')).rejects.toThrow(RangeError);
    await expect(store.read('Ada')).rejects.toThrow(RangeError);
    await expect(store.delete('')).rejects.toThrow(RangeError);
  });
});
