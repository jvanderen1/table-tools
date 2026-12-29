/**
 * Saved sheet data. IndexedDB is the store. On the first open, keys already
 * in localStorage are copied across and left there. The AI key uses another
 * prefix and is never copied.
 *
 * Reads are synchronous from a cache filled by `loadStore()` before the app
 * renders. Other windows announce commits, never unsaved snapshots.
 */

import { ENABLED, BASE_KEY, prefix, sections } from "./sync/sections";
import { onForeground } from "./foreground";

const PREFIX = "table-tools:";
/** Not a `table-tools:` key, so backups do not include it. */
const COPIED = "meta:copied-from-local-storage";
const DB_NAME = "table-tools";
const DB_STORE = "kv";

type Job = {
  key: string;
  value: string | null;
  retried?: boolean;
  parentValue?: string | null;
};
type Guard = { key: string; expected: string | null };
// Same-device tabs share the local layout too. Only sections go into the cloud save.
const sharedKeys = [...sections, "journal", "device-pins"].map((name) => prefix + name);
const committed = new Map<string, string>();
const unsaved = new Set<string>();
const refreshKeys = new Set<string>();
let announce: ((key: string) => void) | undefined;
let onConflict: (() => void) | undefined;

export type StoreChange = { key: string; expected: string | null; value: string | null };
export type StoreDriver = {
  restore?(changes: StoreChange[]): Promise<boolean>;
  /** Check the previous value and write in one transaction. Return a conflicting value. */
  commit?(job: Job, guard: Guard): Promise<string | null | undefined>;
  readAll(keys?: string[]): Promise<[string, string][]>;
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
  if (loaded && cache.get(key) === value && !unsaved.has(key)) return;
  cache.set(key, value);
  for (const notify of changes) notify(key);
  persist({ key, value });
}

export function storeRemove(key: string) {
  cache.delete(key);
  for (const notify of changes) notify(key);
  persist({ key, value: null });
}

function persist(job: Job) {
  const parent = job.key.endsWith("-history") ? job.key.slice(0, -8) : "";
  if (sharedKeys.includes(parent)) job.parentValue = storeGet(parent);
  if (!loaded || mode === "local") {
    try {
      const guard = guardFor(job);
      if (guard) {
        const actual = localStorage.getItem(guard.key);
        if (actual !== guard.expected) {
          conflict(job, guard, actual);
          return;
        }
      }
      if (job.value === null) localStorage.removeItem(job.key);
      else localStorage.setItem(job.key, job.value);
      if (unsaved.has(job.key) && localStorage.getItem(job.key) !== job.value) return;
      saved(job);
    } catch {
      if (loaded) markFailed(job.key);
    }
    return;
  }
  queue.push(job);
  kick();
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

export function hasRetryableSaves() {
  return unsaved.size > 0;
}

export function saveFailed() {
  return failed || unsaved.size > 0;
}

export function subscribeSaves(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves when queued database writes have finished. */
export function whenStored(): Promise<void> {
  return drainTail;
}

/** Restore only after the preview still matches both memory and durable storage.
 * localStorage has no multi-key transaction. Never start a partial replacement. */
export async function restoreAtomically(changes: StoreChange[]) {
  await whenStored();
  if (saveFailed()) throw new Error("Finish saving this device’s changes first.");
  if (!driver?.restore)
    throw new Error(
      "This browser can’t restore safely. Enable IndexedDB or open the file on another device.",
    );
  const stale = new Error("Your save changed. Review the backup again.");
  const batch = [
    ...changes,
    ...[ENABLED, BASE_KEY].map((key) => ({ key, expected: storeGet(key), value: null })),
  ];
  if (batch.some(({ key, expected }) => storeGet(key) !== expected)) throw stale;
  if (!(await driver.restore(batch))) throw stale;
  // Never notify sync subscribers about a partially applied file. The caller
  // reloads this window, and peers check the opt-in flag before reading changes.
  for (const { key, value } of batch) {
    update(cache, key, value);
    if (sharedKeys.includes(key)) update(committed, key, value);
  }
  announce?.(ENABLED);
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
  for (const key of sharedKeys) update(committed, key, cache.get(key) ?? null);
  loaded = true;
  kick();
  await drainTail;
}

/** Drop the in-memory session so a test can open the store again. */
export function resetStoreForTests(next: StoreDriver | null = null) {
  committed.clear();
  unsaved.clear();
  refreshKeys.clear();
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
      // Two freshly opened tabs can both see an unfinished migration.
      if (driver?.commit) {
        const existing = await driver.commit({ key, value }, { key, expected: null });
        if (existing != null) cache.set(key, existing);
      } else await driver?.put(key, value);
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

function update(map: Map<string, string>, key: string, value: string | null) {
  if (value === null) map.delete(key);
  else map.set(key, value);
}

/** A peer's undo history belongs to its own edits. Never replay our old steps on it. */
function receive(key: string, value: string | null) {
  update(committed, key, value);
  if (storeGet(key) === value) return;
  update(cache, key, value);
  cache.delete(key + "-history");
  for (const notify of replacements) notify(key);
  for (const notify of changes) notify(key);
}

function guardFor(job: Job): Guard | undefined {
  if (!loaded) return;
  if (job.parentValue !== undefined)
    return { key: job.key.slice(0, -8), expected: job.parentValue };
  if (sharedKeys.includes(job.key))
    return { key: job.key, expected: committed.get(job.key) ?? null };
  return undefined;
}

function conflict(job: Job, guard: Guard, actual: string | null) {
  if (job.key === guard.key && job.value === actual) {
    saved(job, false);
    return;
  }
  if (job.key !== guard.key) {
    // A late history write cannot attach itself to a different sheet.
    recovered(job.key);
    refreshStore();
    return;
  }
  const history = job.key + "-history";
  for (let i = queue.length - 1; i >= 0; i--) {
    const key = queue[i]?.key;
    if (key === job.key || key === history) queue.splice(i, 1);
  }
  receive(job.key, actual);
  recovered(job.key);
  recovered(history);
  onConflict?.();
}

function saved({ key, value }: Job, broadcast = true) {
  if (sharedKeys.includes(key)) {
    update(committed, key, value);
    if (broadcast) announce?.(key);
  }
  recovered(key);
}

function recovered(key: string) {
  if (unsaved.delete(key) && !saveFailed()) for (const listener of listeners) listener();
}

function markFailed(key?: string) {
  const wasFailed = saveFailed();
  if (key) unsaved.add(key);
  else failed = true; // A failed initial read or migration requires a fresh open.
  if (!wasFailed) for (const listener of listeners) listener();
}

export function retrySaves() {
  for (const key of [...unsaved]) {
    if (!queue.some((job) => job.key === key)) persist({ key, value: storeGet(key) });
  }
}

export function refreshStore(keys = sharedKeys) {
  for (const key of keys) refreshKeys.add(key);
  kick();
}

/** Read the database again after a notification, including when a frozen tab resumes. */
export function watchWindows(conflictNotice: () => void) {
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel("table-tools:saved");
    channel.onmessage = ({ data }) => {
      if (data === ENABLED) refreshStore();
      else if (typeof data === "string" && sharedKeys.includes(data))
        refreshStore([data]);
    };
  } catch {
    /* Storage events and focus still work in restricted browsers. */
  }
  const signal = "table-tools-meta:changed";
  announce = (key) => {
    try {
      if (channel) channel.postMessage(key);
      else localStorage.setItem(signal, String(Math.random()));
    } catch {
      /* Foreground refresh and the transaction guard still protect edits. */
    }
  };
  onConflict = conflictNotice;
  const storage = (event: StorageEvent) => {
    if (
      event.key === signal ||
      (mode === "local" && event.key && sharedKeys.includes(event.key))
    )
      refreshStore();
  };
  const stop = onForeground(() => {
    retrySaves();
    refreshStore();
  });
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener("storage", storage);
    stop();
    channel?.close();
    announce = undefined;
    onConflict = undefined;
  };
}

async function refresh() {
  const keys = [...refreshKeys];
  refreshKeys.clear();
  // A restore in another tab resets the sync baseline in the same transaction.
  const optedIn = driver && storeGet(ENABLED);
  const values = driver
    ? new Map(await driver.readAll(optedIn ? [ENABLED, ...keys] : keys))
    : null;
  if (optedIn && !values?.has(ENABLED) && !queue.some((j) => j.key === ENABLED)) {
    receive(ENABLED, null);
    receive(BASE_KEY, null);
  }
  for (const key of keys) {
    // A user can still edit while IndexedDB is reading.
    if (unsaved.has(key) || queue.some((job) => job.key === key)) continue;
    receive(key, values ? (values.get(key) ?? null) : localStorage.getItem(key));
  }
}

function kick() {
  if (!loaded || draining) return;
  draining = true;
  drainTail = (async () => {
    while (queue.length || refreshKeys.size) {
      const job = queue.shift();
      if (!job) {
        try {
          await refresh();
        } catch {
          /* Keep the live cache until the next focus. */
        }
        continue;
      }
      try {
        await runJob(job);
      } catch {
        markFailed(job.key);
        if (!job.retried && !queue.some((pending) => pending.key === job.key)) {
          queue.unshift({ ...job, retried: true });
        }
      }
    }
    draining = false;
  })();
}

async function runJob(job: Job) {
  if (!driver) return;
  const guard = guardFor(job);
  if (guard && driver.commit) {
    const actual = await driver.commit(job, guard);
    if (actual !== undefined) return conflict(job, guard, actual);
  } else {
    if (guard) {
      const actual = new Map(await driver.readAll()).get(guard.key) ?? null;
      if (actual !== guard.expected) return conflict(job, guard, actual);
    }
    if (job.value == null) await driver.remove(job.key);
    else await driver.put(job.key, job.value);
  }
  if (unsaved.has(job.key)) {
    const readBack = new Map(await driver.readAll([job.key])).get(job.key) ?? null;
    if (readBack !== job.value) throw new Error("Save verification failed");
  }
  saved(job);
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
    async restore(changes) {
      const db = await open();
      let matches = true;
      await transactionDone(db, (store) => {
        let remaining = changes.length;
        for (const change of changes) {
          const read = store.get(change.key);
          read.onsuccess = () => {
            if ((read.result ?? null) !== change.expected) matches = false;
            if (--remaining || !matches) return;
            // All requests belong to this readwrite transaction. An error
            // aborts the checkpoint, sync reset and every restored section.
            for (const { key, value } of changes) {
              if (value === null) store.delete(key);
              else store.put(value, key);
            }
          };
        }
      });
      return matches;
    },
    async commit(job, guard) {
      const db = await open();
      let conflict: string | null | undefined;
      await transactionDone(db, (store) => {
        const read = store.get(guard.key);
        read.onsuccess = () => {
          const actual = read.result ?? null;
          if (actual !== guard.expected) {
            conflict = actual;
            return;
          }
          if (job.value === null) store.delete(job.key);
          else store.put(job.value, job.key);
        };
      });
      return conflict;
    },
    async readAll(only) {
      const db = await open();
      const store = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE);
      const [rows, keys] = await Promise.all([
        only
          ? Promise.all(only.map((key) => requestToPromise(store.get(key))))
          : requestToPromise(store.getAll()),
        only ?? requestToPromise(store.getAllKeys()),
      ]);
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
