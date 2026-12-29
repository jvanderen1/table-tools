import { useSyncExternalStore } from "react";
import { storeGet, storeSet, subscribeWrites } from "../kv";
import {
  validStats,
  type SessionStats,
} from "../../tools/gary-grapplesauce-combat/rules/sessionStats";
import {
  applyLocal,
  readLocal,
  readRevision,
  prefix,
  type Save,
  type Section,
} from "./data";

type Stamp = { id: string; at: number; title: string };
export type Checkpoint = Stamp & { kind: "save"; data: Save };
export type Recap = Stamp & { kind: "recap"; data: SessionStats };
export type JournalEntry = Checkpoint | Recap;
const KEY = prefix + "journal";
export const KEEP = 10;

export function checkedEntry(value: unknown): JournalEntry {
  const entry = value as JournalEntry;
  if (
    !entry ||
    typeof entry.id !== "string" ||
    !/^[a-z0-9-]{8,60}$/i.test(entry.id) ||
    typeof entry.title !== "string" ||
    entry.title.length > 120 ||
    !Number.isSafeInteger(entry.at)
  )
    throw new Error("Invalid journal entry");
  if (entry.kind === "save") {
    const { data } = readRevision({ schema: 1, revision: 1, data: entry.data });
    return { ...entry, data };
  }
  if (entry.kind !== "recap" || !validStats(entry.data)) throw new Error("Invalid recap");
  return entry;
}

export function recentEntries(entries: JournalEntry[]) {
  const seen = new Map(entries.map((e) => [e.id, e]));
  const counts = { save: 0, recap: 0 };
  const completed = new Set<number>();
  return [...seen.values()]
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
    .filter((e) => {
      if (e.kind === "recap") {
        if (completed.has(e.data.started)) return false;
        completed.add(e.data.started);
      }
      return ++counts[e.kind] <= KEEP;
    });
}
function raw() {
  return storeGet(KEY) ?? "[]";
}
export function entries(text = raw()): JournalEntry[] {
  // A damaged record in an imported device backup must not block combat or
  // displace valid checkpoints, including the cloud copy of the same entry.
  let values: unknown;
  try {
    values = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(values)) return [];
  const valid: JournalEntry[] = [];
  for (const row of values) {
    try {
      valid.push(checkedEntry(row));
    } catch {
      continue;
    }
  }
  return recentEntries(valid);
}
export function watchJournal(fn: () => void) {
  return subscribeWrites((key) => {
    if (key === KEY) fn();
  });
}
export function useJournal() {
  return entries(useSyncExternalStore(watchJournal, raw));
}
export function saveEntries(rows: JournalEntry[]) {
  storeSet(KEY, JSON.stringify(recentEntries(rows)));
}
function stamp(title: string) {
  return { id: crypto.randomUUID(), title: title.slice(0, 120), at: Date.now() };
}
function copy(title: string, data: Save): Checkpoint {
  return {
    ...stamp(title.trim() || "Manual save"),
    kind: "save",
    data,
  };
}
export function checkpoint(title: string, data = readLocal()) {
  const saved = copy(title, data);
  saveEntries([saved, ...entries()]);
  return saved;
}

export function saveConflict(local: Save, cloud: Save) {
  const copies = [copy("Conflict · this device", local), copy("Conflict · cloud", cloud)];
  // One journal write, so even an interrupted save cannot persist half the pair.
  saveEntries([...copies, ...entries()]);
  return copies;
}
export function saveRecap(stats: SessionStats) {
  // Ending the same session after an undo replaces the earlier recap locally.
  const row: Recap = { ...stamp(stats.title), kind: "recap", data: stats };
  saveEntries([row, ...entries()]);
  return row;
}
export function restoreSections(saved: Checkpoint, keys: Section[]) {
  const current = readLocal(),
    next = { ...current };
  for (const key of keys) next[key] = saved.data[key];
  if (!keys.some((key) => next[key] !== current[key])) return;
  checkpoint("Before restoring " + saved.title, current);
  applyLocal(current, next);
}
