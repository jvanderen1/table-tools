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
import { loadStore, resetStoreForTests, storeGet, storeSet, whenStored } from "../kv";
import { usePersistentState } from "../usePersistentState";
import { useUndoableState } from "../useUndoableState";
import { defaults, prefix } from "./data";
import { compare } from "./compare";
import { localDevice, OWNER_KEY } from "./device";
import { pauseForRestore } from "./index";

beforeEach(async () => {
  localStorage.clear();
  const bag = new Map<string, string>();
  resetStoreForTests({
    readAll: async () => [...bag],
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

it("only syncs player data and leaves account metadata out of backups", () => {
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
  pauseForRestore();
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
