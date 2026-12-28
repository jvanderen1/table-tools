import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadStore,
  refreshStore,
  retrySaves,
  onReplacement,
  resetStoreForTests,
  saveFailed,
  storeGet,
  storeRemove,
  storeSet,
  whenStored,
  type StoreDriver,
} from "./kv";

function storage() {
  const bag = new Map<string, string>();
  return new Proxy({} as Storage, {
    ownKeys: () => [...bag.keys()],
    getOwnPropertyDescriptor: (_target, prop) => {
      if (typeof prop === "string" && bag.has(prop)) {
        return { enumerable: true, configurable: true, value: bag.get(prop) };
      }
      return undefined;
    },
    get: (_target, prop) => {
      if (prop === "getItem") return (key: string) => bag.get(key) ?? null;
      if (prop === "setItem")
        return (key: string, value: string) => bag.set(key, String(value));
      if (prop === "removeItem") return (key: string) => bag.delete(key);
      if (prop === "length") return bag.size;
      return undefined;
    },
  });
}

function memoryDriver(failSheetWrites = false) {
  const bag = new Map<string, string>();
  let fail = failSheetWrites;
  const driver: StoreDriver = {
    readAll: async () => [...bag],
    put: async (key, value) => {
      if (fail && key.startsWith("table-tools:")) throw new Error("full");
      bag.set(key, value);
    },
    remove: async (key) => {
      bag.delete(key);
    },
  };
  return {
    bag,
    driver,
    failSheetWrites(next: boolean) {
      fail = next;
    },
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", storage());
  resetStoreForTests();
});

describe("saved sheet store", () => {
  it("copies local storage once and keeps the newer database value", async () => {
    const { bag, driver } = memoryDriver();
    localStorage.setItem("table-tools:sheet", "1");
    localStorage.setItem("table-tools-secret:ai", "secret");
    resetStoreForTests(driver);
    await loadStore();

    expect(storeGet("table-tools:sheet")).toBe("1");
    expect(storeGet("table-tools-secret:ai")).toBeNull();
    expect(localStorage.getItem("table-tools:sheet")).toBe("1");
    expect(bag.get("meta:copied-from-local-storage")).toBe("1");

    storeSet("table-tools:sheet", "2");
    await whenStored();
    expect(bag.get("table-tools:sheet")).toBe("2");
    expect(localStorage.getItem("table-tools:sheet")).toBe("1");

    resetStoreForTests(driver);
    await loadStore();
    expect(storeGet("table-tools:sheet")).toBe("2");
  });

  it.each([
    ["80", "65"],
    ["80", null],
    [null, "65"],
  ])("keeps the latest save after a failed %s followed by %s", async (first, latest) => {
    const key = "table-tools:sheet";
    const { driver, bag } = memoryDriver();
    bag.set(key, "103");
    resetStoreForTests(driver);
    await loadStore();
    const failedWrite = vi
      .spyOn(driver, first === null ? "remove" : "put")
      .mockRejectedValueOnce(new Error("temporary failure"));
    if (first === null) storeRemove(key);
    else storeSet(key, first);
    if (latest === null) storeRemove(key);
    else storeSet(key, latest);
    await whenStored();
    expect(saveFailed()).toBe(false);
    expect(storeGet(key)).toBe(latest);

    resetStoreForTests(driver);
    await loadStore();
    expect(storeGet(key)).toBe(latest);
    expect(failedWrite).toHaveBeenCalledTimes(first && latest ? 2 : 1);
  });

  it("retries a transient failure even when another key is pending", async () => {
    const { driver, bag } = memoryDriver();
    resetStoreForTests(driver);
    await loadStore();
    vi.spyOn(driver, "put").mockRejectedValueOnce(new Error("temporary failure"));
    storeSet("table-tools:sheet", "65");
    storeSet("table-tools:gear", "shield");
    await whenStored();
    expect(bag.get("table-tools:sheet")).toBe("65");
    expect(bag.get("table-tools:gear")).toBe("shield");
    expect(saveFailed()).toBe(false);
  });

  it("keeps the failure flag up when a write does not land", async () => {
    const { driver, failSheetWrites } = memoryDriver();
    resetStoreForTests(driver);
    await loadStore();
    expect(saveFailed()).toBe(false);

    failSheetWrites(true);
    storeSet("table-tools:sheet", "9");
    await whenStored();
    expect(saveFailed()).toBe(true);
    expect(storeGet("table-tools:sheet")).toBe("9");
  });
});

const sheetKey = "table-tools:gary-grapplesauce-combat:sheet";
it("rejects an older window's edit and pending history, then accepts its next edit", async () => {
  const { bag, driver } = memoryDriver();
  bag.set(sheetKey, '{"hp":103,"moxie":5}');
  resetStoreForTests(driver);
  await loadStore();
  vi.resetModules();
  const second = await import("./kv");
  second.resetStoreForTests(driver);
  await second.loadStore();
  const notify = vi.fn();
  const stop = second.onReplacement(sheetKey, notify);
  const damaged = '{"hp":93,"moxie":5}';
  storeSet(sheetKey, damaged);
  storeSet(sheetKey + "-history", "new");
  await whenStored();
  second.storeSet(sheetKey, '{"hp":103,"moxie":4}');
  second.storeSet(sheetKey + "-history", "stale");
  second.storeSet(sheetKey, '{"hp":103,"moxie":3}');
  await second.whenStored();
  expect(notify).toHaveBeenCalledOnce();
  stop();
  expect(bag.get(sheetKey)).toBe(damaged);
  expect(bag.get(sheetKey + "-history")).toBe("new");
  expect(second.storeGet(sheetKey)).toBe(damaged);
  const next = '{"hp":93,"moxie":4}';
  second.storeSet(sheetKey, next);
  await second.whenStored();
  resetStoreForTests(driver);
  await loadStore();
  expect(storeGet(sheetKey)).toBe(next);
});
it("refreshes changed sections and deletions without writing them back", async () => {
  const { bag, driver } = memoryDriver();
  resetStoreForTests(driver);
  await loadStore();
  const write = vi.spyOn(driver, "put");
  const notify = vi.fn();
  const stop = onReplacement(sheetKey, notify);
  bag.set(sheetKey, "updated");
  refreshStore();
  await whenStored();
  expect(storeGet(sheetKey)).toBe("updated");
  refreshStore();
  await whenStored();
  bag.delete(sheetKey);
  refreshStore();
  await whenStored();
  expect(storeGet(sheetKey)).toBeNull();
  expect(notify).toHaveBeenCalledTimes(2);
  expect(write).not.toHaveBeenCalled();
  stop();
});
it("only clears the warning when every failed key reads back correctly", async () => {
  const { driver, bag, failSheetWrites } = memoryDriver();
  resetStoreForTests(driver);
  await loadStore();
  failSheetWrites(true);
  storeSet(sheetKey, "93");
  storeSet("table-tools:gear", "cloak");
  await whenStored();
  failSheetWrites(false);
  const put = driver.put;
  driver.put = async (k, v) => {
    if (k === sheetKey) await put(k, v);
  };
  retrySaves();
  await whenStored();
  expect(bag.get(sheetKey)).toBe("93");
  expect(saveFailed()).toBe(true);
  driver.put = put;
  retrySaves();
  await whenStored();
  expect(bag.get("table-tools:gear")).toBe("cloak");
  expect(saveFailed()).toBe(false);
});
