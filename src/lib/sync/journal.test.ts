/** @vitest-environment happy-dom */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadStore, resetStoreForTests, storeGet, storeSet, whenStored } from "../kv";
import { defaults, prefix, readLocal } from "./data";
import {
  checkpoint,
  entries,
  restoreSections,
  saveRecap,
  type JournalEntry,
} from "./journal";
import { syncJournal, type JournalCloud } from "./journalSync";
import { beginSession } from "../../tools/gary-grapplesauce-combat/rules/sessionStats";
import { localDevice } from "./device";

beforeEach(async () => {
  vi.useFakeTimers();
  const data = new Map<string, string>();
  resetStoreForTests({
    readAll: async () => [...data],
    put: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  });
  localStorage.clear();
  await loadStore();
});
afterEach(async () => {
  await whenStored();
  resetStoreForTests();
  vi.useRealTimers();
});

it("takes a safety checkpoint before a selective restore and never includes local preferences", () => {
  storeSet(
    prefix + "device-pins",
    JSON.stringify({ active: true, pins: ["move:private"] }),
  );
  storeSet(prefix + "pins", '["move:haymaker"]');
  storeSet(prefix + "sheet-history", "not synced");
  const row = checkpoint("Before the fight");
  const damaged = JSON.stringify({ ...JSON.parse(defaults.sheet), hp: 7 });
  storeSet(prefix + "sheet", damaged);
  storeSet(prefix + "bio", JSON.stringify({ concept: "New" }));
  restoreSections(row, ["sheet"]);
  expect(readLocal().sheet).toEqual(defaults.sheet);
  expect(readLocal().bio).toContain("New");
  expect(storeGet(prefix + "device-pins")).toContain("private");
  expect(row.data.pins).toBe('["move:haymaker"]');
  expect(storeGet(prefix + "sheet-history")).toBeNull();
  expect(entries().find((r) => r.id !== row.id)?.data).toMatchObject({ sheet: damaged });
  expect(JSON.stringify(entries())).not.toMatch(/private|not synced/);
});
it("recovers valid checkpoints from an imported journal with malformed entries", () => {
  const saved = checkpoint("Intact");
  const sheet = JSON.stringify({
    ...JSON.parse(defaults.sheet),
    session: { started: 3 },
  });
  const bad = { ...saved, id: "bad-sheet", data: { ...saved.data, sheet } };
  expect(entries("[")).toEqual([]);
  expect(entries(JSON.stringify([null, bad, saved]))).toEqual([saved]);
});
it("keeps just the latest recap when an undone session ends again", () => {
  const first = beginSession("Reopened");
  saveRecap(first);
  vi.advanceTimersByTime(100);
  const newer = saveRecap({ ...first, spent: 1 });
  expect(entries()).toEqual([newer]);
});
it("preserves both original versions before resolving a conflict", async () => {
  const remote = {
    revision: 4,
    data: {
      ...defaults,
      sheet: JSON.stringify({ ...JSON.parse(defaults.sheet), hp: 44 }),
    },
  };
  expect(
    await localDevice("gary").protect?.({ keys: ["sheet"], local: defaults, remote }),
  ).toBe(true);
  expect(entries().map((e) => e.data)).toEqual(
    expect.arrayContaining([defaults, remote.data]),
  );
});
it("retains ten of each kind across devices, handles offline updates and prunes cloud overflow", async () => {
  const remote: JournalEntry[] = [];
  for (let n = 0; n < 13; n++) {
    vi.advanceTimersByTime(10);
    remote.push(checkpoint("Save " + n));
    saveRecap(beginSession("Session " + n));
  }
  expect(entries()).toHaveLength(20);
  expect(entries().some((r) => r.title === "Save 0")).toBe(false);
  vi.advanceTimersByTime(10);
  const newer = { ...remote[0]!, id: "another-device", title: "Phone", at: Date.now() };
  let send: (rows: JournalEntry[]) => void = () => {};
  const db: JournalCloud = {
    listen(receive) {
      send = receive;
      return () => {};
    },
    write: vi.fn(async () => {}),
  };
  const stop = syncJournal(db, vi.fn());
  await vi.advanceTimersByTimeAsync(20);
  expect(db.write).not.toHaveBeenCalled();
  send([...remote, newer]);
  await vi.advanceTimersByTimeAsync(20);
  expect(entries()[0]?.title).toBe("Phone");
  expect(entries()).toHaveLength(20);
  expect(db.write).toHaveBeenCalledOnce();
  expect(db.write).toHaveBeenCalledWith(
    entries().filter((r) => r.kind === "recap"),
    remote.slice(0, 4).map((e) => e.id),
  );
  const latest = checkpoint("Offline");
  await vi.advanceTimersByTimeAsync(20);
  expect(db.write).toHaveBeenCalledWith([latest], [remote[4]!.id]);
  stop();
  checkpoint("Signed out");
  await vi.advanceTimersByTimeAsync(20);
  expect(db.write).toHaveBeenCalledTimes(2);
});
it("retries a failed upload from the device on reconnection", async () => {
  const cloud: JournalCloud = {
    listen(receive) {
      receive([]);
      return () => {};
    },
    write: vi.fn(async () => {}).mockRejectedValueOnce(new Error("offline")),
  };
  const state = vi.fn();
  const first = checkpoint("Take one");
  const stop = syncJournal(cloud, state);
  await vi.advanceTimersByTimeAsync(30);
  expect(state).toHaveBeenLastCalledWith("error");
  window.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(30);
  expect(cloud.write).toHaveBeenLastCalledWith([first], []);
  expect(state).toHaveBeenLastCalledWith("saved");
  stop();
});
