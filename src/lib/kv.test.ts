import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadStore,
  resetStoreForTests,
  saveFailed,
  storeGet,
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
