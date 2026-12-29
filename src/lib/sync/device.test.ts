/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  DEFAULT_SHEET,
  normalizeSheet,
} from "../../tools/gary-grapplesauce-combat/rules/sheet";
import {
  DEFAULT_INVENTORY,
  normalizeInventory,
} from "../../tools/gary-grapplesauce-combat/rules/inventoryData";
import { DEFAULT_BIO } from "../../tools/gary-grapplesauce-combat/rules/bio";
import { createBackup } from "../backup";
import {
  restoreAtomically,
  loadStore,
  resetStoreForTests,
  storeGet,
  storeSet,
  whenStored,
} from "../kv";
import { usePersistentState } from "../usePersistentState";
import { useUndoableState } from "../useUndoableState";
import { useFavoritePins } from "../../tools/gary-grapplesauce-combat/rules/useFavoritePins";
import { cloudData, defaults, prefix, readRevision, reconcile } from "./data";
import { BASE_KEY } from "./sections";
import { compare } from "./compare";
import { localDevice, OWNER_KEY } from "./device";
import { withSyncPaused } from "./index";

beforeEach(async () => {
  localStorage.clear();
  const bag = new Map<string, string>();
  resetStoreForTests({
    readAll: async () => [...bag],
    restore: async (changes) => {
      if (changes.some((c) => (bag.get(c.key) ?? null) !== c.expected)) return false;
      for (const { key, value } of changes) {
        if (value === null) bag.delete(key);
        else bag.set(key, value);
      }
      return true;
    },
    put: async (k, v) => {
      bag.set(k, v);
    },
    remove: async (k) => {
      bag.delete(k);
    },
  });
  await loadStore();
});

afterEach(async () => {
  cleanup();
  await whenStored();
  resetStoreForTests();
});

it("only syncs player data and leaves account metadata out of backups", async () => {
  const client = localDevice("player");
  const listener = vi.fn();
  const unsubscribe = client.subscribe(listener);
  for (const key of [
    "table-tools-ai:key",
    prefix + "voice-log",
    prefix + "sheet-history",
    prefix + "last-tab",
    prefix + "damage-ui",
    "table-tools:dice-prefs",
  ])
    storeSet(key, "device-only");
  client.remember({ revision: 2, data: defaults });
  storeSet(OWNER_KEY, "player");
  expect(client.read()).toEqual(defaults);
  expect(listener).not.toHaveBeenCalled();
  expect(createBackup()).not.toContain("table-tools-sync:");
  expect(() => localDevice("second").base()).toThrow("Account mismatch");
  storeSet(prefix + "bio", JSON.stringify(DEFAULT_BIO));
  expect(listener).toHaveBeenCalledOnce();
  unsubscribe();
  storeSet("table-tools-sync:enabled", "1");
  await withSyncPaused(() =>
    restoreAtomically([
      {
        key: prefix + "bio",
        expected: defaults.bio,
        value: JSON.stringify({ ...DEFAULT_BIO, concept: "Restored" }),
      },
    ]),
  );
  expect(client.base()).toBeNull();
  expect(storeGet("table-tools-sync:enabled")).toBeNull();
  expect(storeGet(OWNER_KEY)).toBe("player");
});

it("hydrates mounted controls, clears affected undo entries and never sends an echo", () => {
  const describe = () => ({ label: "Edit" });
  const client = localDevice("player");
  const { result } = renderHook(() => ({
    sheet: useUndoableState("gary-grapplesauce-combat:sheet", DEFAULT_SHEET, {
      normalize: normalizeSheet,
      describe,
    }),
    gear: useUndoableState("gary-grapplesauce-combat:inventory", DEFAULT_INVENTORY, {
      normalize: normalizeInventory,
      describe,
    }),
    bio: usePersistentState("gary-grapplesauce-combat:bio", DEFAULT_BIO),
  }));
  expect(client.read()).toEqual(defaults);
  act(() => {
    result.current.sheet.set({ ...DEFAULT_SHEET, hp: 80 });
    result.current.gear.set({ ...DEFAULT_INVENTORY, items: [] });
  });
  expect(result.current.sheet.past).toHaveLength(1);
  const data = {
    ...client.read(),
    sheet: JSON.stringify({ ...DEFAULT_SHEET, hp: 66 }),
    bio: JSON.stringify({ ...DEFAULT_BIO, concept: "Wizard" }),
  };
  const wake = vi.fn();
  const unsub = client.subscribe(wake);
  act(() => client.apply(client.read(), data));
  expect(result.current.sheet.value.hp).toBe(66);
  expect(result.current.sheet.past).toHaveLength(0);
  expect(result.current.gear.past).toHaveLength(1);
  expect(result.current.bio[0].concept).toBe("Wizard");
  expect(client.read()).toEqual(data);
  expect(wake).toHaveBeenCalledTimes(2);
  act(() => client.apply(client.read(), data));
  expect(wake).toHaveBeenCalledTimes(2);
  unsub();
});

it("compares only changed fields with readable labels", () => {
  expect(
    compare(
      "sheet",
      defaults.sheet,
      JSON.stringify({ ...DEFAULT_SHEET, hp: 8, grappleCount: 2 }),
    ),
  ).toEqual([
    { label: "HP", local: String(DEFAULT_SHEET.hp), cloud: "8" },
    { label: "Enemies held", local: "0", cloud: "2" },
  ]);
  const inv = JSON.parse(defaults.inventory);
  inv.items[0].qty++;
  expect(compare("inventory", defaults.inventory, JSON.stringify(inv))).toEqual([
    { label: inv.items[0].name + " · Quantity", local: "1", cloud: "2" },
  ]);
});

it("reads existing saves and round trips ordered pins through the v1 Firestore sheet", () => {
  const read = (data: unknown) => readRevision({ schema: 1, revision: 1, data }).data;
  const legacy = cloudData(defaults);
  expect(Object.keys(legacy).sort()).toEqual(
    [
      "sheet",
      "inventory",
      "bio",
      "roll-log",
      "custom-actions",
      "custom-playbooks",
    ].sort(),
  );
  expect(read(legacy)).toEqual(defaults);
  for (const pins of ['["item:abc","move:custom-jab","roll:athletics"]', "[]"]) {
    const save = { ...defaults, pins };
    const wire = cloudData(save);
    expect(Object.keys(wire)).toEqual(Object.keys(legacy));
    expect(read(wire)).toEqual(save);
    expect(read(save)).toEqual(save);
  }
  expect(() => read({ ...defaults, pins: "[{}]" })).toThrow();
  expect(() => read({ ...defaults, pins: '["move:attack","move:attack"]' })).toThrow();
  expect(() =>
    read({ ...legacy, sheet: JSON.stringify({ ...DEFAULT_SHEET, favorites: ["bad"] }) }),
  ).toThrow();
  expect(compare("pins", '["move:compression-lock"]', '["roll:athletics"]')).toEqual([
    { label: "Favorite 1", local: "Compression Lock", cloud: "Athletics" },
  ]);
});

it("upgrades an older PWA that copied cloud favorites into the combat sheet", () => {
  const client = localDevice("player");
  const remote = { ...defaults, pins: '["move:haymaker"]' };
  const data = cloudData(remote);
  storeSet(BASE_KEY, JSON.stringify({ uid: "player", schema: 1, revision: 2, data }));
  storeSet(prefix + "sheet", data.sheet);
  expect(client.read()).toEqual(defaults);
  const base = client.base()!.data;
  expect(reconcile(base, client.read(), remote)).toEqual({
    merged: remote,
    conflicts: [],
  });
  storeSet(prefix + "pins", '["roll:survival"]');
  expect(reconcile(base, client.read(), remote).conflicts).toEqual(["pins"]);
  client.remember({ revision: 3, data: remote });
  expect(client.base()!.data).toEqual(remote);
});

it("preserves existing pins, keeps a separate device layout, and follows shared changes on return", async () => {
  const device = localDevice("player");
  const legacy = ["roll:survival", "move:haymaker"];
  storeSet(prefix + "pins", JSON.stringify(legacy));
  const first = renderHook(useFavoritePins);
  expect(first.result.current.pins).toEqual(legacy);
  const wake = vi.fn();
  const unsubscribe = device.subscribe(wake);
  act(() => first.result.current.setPersonal(true));
  expect(first.result.current.pins).toEqual(legacy);
  act(() => first.result.current.setPins(["move:dodge"]));
  await whenStored();
  expect(device.read().pins).toBe(JSON.stringify(legacy));
  expect(wake).not.toHaveBeenCalled();
  expect(JSON.stringify(cloudData(device.read()))).not.toContain("move:dodge");
  act(() => device.apply(device.read(), { ...defaults, pins: '["roll:arcana"]' }));
  expect(first.result.current.pins).toEqual(["move:dodge"]);
  first.unmount();
  const { result } = renderHook(useFavoritePins);
  expect(result.current.personal).toBe(true);
  act(() => result.current.setPersonal(false));
  expect(result.current.pins).toEqual(["roll:arcana"]);
  act(() => result.current.setPersonal(true));
  expect(result.current.pins).toEqual(["move:dodge"]);
  unsubscribe();
});
