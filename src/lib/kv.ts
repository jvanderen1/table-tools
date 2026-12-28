/**
 * Saved sheet data. IndexedDB is the store. On the first open, keys already
 * in localStorage are copied across and left there. The AI key uses another
 * prefix and is never copied.
 *
 * Reads are synchronous from a cache filled by `loadStore()` before the app
 * renders. A failed write stays flagged until the page is reloaded.
 */

const PREFIX = "table-tools:";
/** Not a `table-tools:` key, so backups do not include it. */
const COPIED = "meta:copied-from-local-storage";
const DB_NAME = "table-tools";
const DB_STORE = "kv";

type Job = { key: string; value: string | null; retried?: boolean };

export type StoreDriver = {
  readAll(): Promise<[string, string][]>;
  put(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

const cache = new Map<string, string>();
let loaded = false;
let opening: Promise<void> | null = null;
let mode: "local" | "idb" = "local";
let driver: StoreDriver | null = null;
/** Test double. Production leaves this empty and uses IndexedDB. */
let forced: StoreDriver | null = null;
let failed = false;
const listeners = new Set<() => void>();
const changes = new Set<(key: string) => void>();
const replacements = new Set<(key: string) => void>();

/** Local writes wake the sync queue. Remote replacements also hydrate mounted controls. */
export function subscribeWrites(listener: (key: string) => void) {
  changes.add(listener);
  return () => {
    changes.delete(listener);
  };
}

export function onReplacement(key: string, listener: () => void) {
  const notify = (changed: string) => {
    if (key === changed) listener();
  };
  replacements.add(notify);
  return () => {
    replacements.delete(notify);
  };
}

export function replaceSavedValue(key: string, value: string) {
  if (storeGet(key) === value) return;
  storeSet(key, value);
  // Undo entries refer to the previous local value, not the incoming one.
  if (storeGet(key + "-history") != null) storeRemove(key + "-history");
  for (const notify of replacements) notify(key);
}
const queue: Job[] = [];
let drainTail: Promise<void> = Promise.resolve();
let draining = false;

export function loadStore(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (!opening) {
    opening = doLoad().finally(() => {
      opening = null;
    });
  }
  return opening;
}

export function storeGet(key: string): string | null {
  if (loaded) return cache.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storeSet(key: string, value: string) {
  if (loaded && cache.get(key) === value) return;
  cache.set(key, value);
  for (const notify of changes) notify(key);
  if (!loaded || mode === "local") {
    writeLocal(key, value);
    return;
  }
  enqueue({ key, value });
}

export function storeRemove(key: string) {
  cache.delete(key);
  for (const notify of changes) notify(key);
  if (!loaded || mode === "local") {
    try {
      localStorage.removeItem(key);
    } catch {
      if (loaded) markFailed();
    }
    return;
  }
  enqueue({ key, value: null });
}

export function storeKeys(): string[] {
  if (!loaded) {
    try {
      return Object.keys(localStorage)
        .filter((key) => key.startsWith(PREFIX))
        .sort();
    } catch {
      return [];
    }
  }
  return [...cache.keys()].filter((key) => key.startsWith(PREFIX)).sort();
}

export function saveFailed() {
  return failed;
}

export function subscribeSaves(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves when queued database writes have finished. */
export function whenStored(): Promise<void> {
  return drainTail;
}

async function doLoad() {
  try {
    if (forced || indexedDbAvailable()) {
      driver = forced ?? idbDriver();
      mode = "idb";
      for (const [key, value] of await driver.readAll()) adopt(key, value);
      if (!cache.has(COPIED)) {
        const copied = await copyLocalStorage();
        if (copied) {
          cache.set(COPIED, "1");
          await driver.put(COPIED, "1");
        }
      }
    } else {
      loadLocal();
    }
  } catch {
    loadLocal();
    markFailed();
  }
  loaded = true;
  kick();
  await drainTail;
}

/** Drop the in-memory session so a test can open the store again. */
export function resetStoreForTests(next: StoreDriver | null = null) {
  cache.clear();
  loaded = false;
  opening = null;
  mode = "local";
  driver = null;
  forced = next;
  failed = false;
  queue.length = 0;
  draining = false;
  drainTail = Promise.resolve();
}

function indexedDbAvailable() {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

function loadLocal() {
  mode = "local";
  driver = null;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX) && !key.startsWith("table-tools-sync:")) continue;
      const value = localStorage.getItem(key);
      if (value != null) adopt(key, value);
    }
  } catch {
    markFailed();
  }
}

/** Copy each saved key that the database does not already have. */
async function copyLocalStorage(): Promise<boolean> {
  let keys: string[] = [];
  try {
    keys = Object.keys(localStorage);
  } catch {
    markFailed();
    return false;
  }
  let ok = true;
  for (const key of keys) {
    if (!key.startsWith(PREFIX) || cache.has(key)) continue;
    try {
      const value = localStorage.getItem(key);
      if (value == null) continue;
      cache.set(key, value);
      await driver?.put(key, value);
    } catch {
      ok = false;
      markFailed();
    }
  }
  return ok;
}

function adopt(key: string, value: string) {
  if (!cache.has(key)) cache.set(key, value);
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    if (loaded) markFailed();
  }
}

function enqueue(job: Job) {
  queue.push(job);
  kick();
}

function kick() {
  if (!loaded || draining) return;
  draining = true;
  drainTail = (async () => {
    while (queue.length > 0) {
      const job = queue.shift();
      if (!job) break;
      try {
        await runJob(job);
      } catch {
        markFailed();
        // A newer write or deletion for this key supersedes the failed value.
        if (!job.retried && !queue.some((pending) => pending.key === job.key)) {
          queue.unshift({ ...job, retried: true });
        }
      }
    }
    draining = false;
    if (queue.length > 0) kick();
  })();
}

async function runJob(job: Job) {
  if (mode === "local" || !driver) {
    if (job.value == null) localStorage.removeItem(job.key);
    else localStorage.setItem(job.key, job.value);
    return;
  }
  if (job.value == null) await driver.remove(job.key);
  else await driver.put(job.key, job.value);
}

function markFailed() {
  if (failed) return;
  failed = true;
  for (const listener of listeners) listener();
}

function idbDriver(): StoreDriver {
  let dbPromise: Promise<IDBDatabase> | null = null;
  function open(): Promise<IDBDatabase> {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
          reject(request.error ?? new Error("Could not open storage"));
      });
    }
    return dbPromise;
  }
  return {
    async readAll() {
      const db = await open();
      const rows = await requestToPromise(
        db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).getAll(),
      );
      const keys = await requestToPromise(
        db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).getAllKeys(),
      );
      const pairs: [string, string][] = [];
      keys.forEach((key, index) => {
        const value = rows[index];
        if (typeof key === "string" && typeof value === "string")
          pairs.push([key, value]);
      });
      return pairs;
    },
    async put(key, value) {
      const db = await open();
      await transactionDone(db, (store) => store.put(value, key));
    },
    async remove(key) {
      const db = await open();
      await transactionDone(db, (store) => store.delete(key));
    },
  };
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not read storage"));
  });
}

function transactionDone(
  db: IDBDatabase,
  op: (store: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    op(tx.objectStore(DB_STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not write storage"));
    tx.onabort = () => reject(tx.error ?? new Error("Could not write storage"));
  });
}
