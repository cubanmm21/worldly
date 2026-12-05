/**
 * Save storage for the browser version, using IndexedDB, the browser's
 * built-in database. It holds far more than localStorage (whose limit is about
 * 5 MB) and does not block the page while writing.
 *
 * Saves live in the database "worldly", object store "saves": the key is the
 * save ID and the value is the save text.
 *
 * Depends on: saveStore.ts (the interface and ID rule); the browser's
 * IndexedDB (tests pass in `fake-indexeddb` instead).
 */
import { assertValidSaveId, type SaveStore } from './saveStore';

/** Name of the IndexedDB database. */
const DATABASE_NAME = 'worldly';
/** Version of the database layout. Goes up only if the object stores change. */
const DATABASE_VERSION = 1;
/** Name of the object store holding saves. */
const STORE_NAME = 'saves';

/**
 * Creates a save store backed by IndexedDB. `factory` is the IndexedDB to
 * use; it defaults to the browser's own and is replaced in tests.
 */
export function createBrowserSaveStore(factory: IDBFactory = indexedDB): SaveStore {
  // Opened on first use and then reused.
  let database: Promise<IDBDatabase> | undefined;
  const open = (): Promise<IDBDatabase> => (database ??= openDatabase(factory));

  /** Runs one request in a transaction on the saves store and returns its result. */
  async function run<T>(
    mode: IDBTransactionMode,
    makeRequest: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const request = makeRequest(transaction.objectStore(STORE_NAME));
      // Resolve only once the transaction has committed, so a write is on
      // disk before the caller moves on.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('Save storage failed.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Save storage was interrupted.'));
    });
  }

  return {
    async list() {
      const keys = await run('readonly', (store) => store.getAllKeys());
      return keys.filter((key): key is string => typeof key === 'string').sort();
    },

    async read(id) {
      assertValidSaveId(id);
      // Values are always strings when written by this store; anything else
      // (written by another program) is treated as no save.
      const value: unknown = await run('readonly', (store) => store.get(id));
      return typeof value === 'string' ? value : null;
    },

    async write(id, text) {
      assertValidSaveId(id);
      await run('readwrite', (store) => store.put(text, id));
    },

    async delete(id) {
      assertValidSaveId(id);
      await run('readwrite', (store) => store.delete(id));
    },
  };
}

/** Opens the database, creating the saves store the first time. */
function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open save storage.'));
    request.onblocked = () =>
      reject(new Error('Save storage is in use by another Worldly tab. Close it and try again.'));
  });
}
