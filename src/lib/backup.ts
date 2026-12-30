import { storeGet, storeKeys } from "./kv";

const LAST_BACKUP_KEY = "table-tools-meta:last-backup";

// Keep the file format readable by earlier installations.
export type BackupFile = {
  app: "table-tools";
  version: 1;
  exportedAt: string;
  data: Record<string, string>;
};

/** Ask the browser not to evict the origin's storage under pressure or inactivity. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isStoragePersisted(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persisted) return null;
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}

export function savedKeys(): string[] {
  return storeKeys();
}

export function createBackup(): string {
  const data: Record<string, string> = {};
  for (const key of savedKeys()) {
    const value = storeGet(key);
    if (value != null) data[key] = value;
  }
  const file: BackupFile = {
    app: "table-tools",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(file, null, 2);
}

export function backupFileName() {
  return `${new Date().toISOString().slice(0, 10)} Gary Grapplesauce Backup.json`;
}

export function markBackedUp() {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  } catch {
    // ignore
  }
}

export function lastBackupAt(): Date | null {
  const raw = localStorage.getItem(LAST_BACKUP_KEY);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}
