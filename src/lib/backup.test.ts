import { beforeEach, describe, expect, it, vi } from "vitest";
import { backupFileName, createBackup, savedKeys } from "./backup";

import {
  parseBackup,
  previewBackup,
  previewRecovery,
  restoreBackup,
  hasRecovery,
} from "./restore";
import { loadStore, resetStoreForTests, storeGet, type StoreDriver } from "./kv";
import { defaults, prefix } from "./sync/data";
import { ENABLED, BASE_KEY } from "./sync/sections";

/** Object.keys(localStorage) is how the backup lists saved entries. */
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

beforeEach(() => {
  vi.stubGlobal("localStorage", storage());
  resetStoreForTests();
});

describe("backups", () => {
  it("saves table data and leaves the AI key out", () => {
    localStorage.setItem("table-tools:gary-grapplesauce-combat:sheet", '{"hp":40}');
    localStorage.setItem("table-tools-secret:ai", '{"apiKey":"secret"}');
    const text = createBackup();
    expect(text).toContain("table-tools:gary-grapplesauce-combat:sheet");
    expect(text).not.toContain("secret");
    expect(savedKeys()).toEqual(["table-tools:gary-grapplesauce-combat:sheet"]);
  });

  it("names new files for Gary and reads backups with the original launch settings", () => {
    expect(backupFileName()).toMatch(
      /^\d{4}-\d{2}-\d{2} Gary Grapplesauce Backup\.json$/,
    );
    const data = {
      "table-tools:last-tool": "gary-grapplesauce-combat",
      "table-tools:resume-last-tool": "true",
      [prefix + "tab"]: JSON.stringify("roll/skills"),
    };
    expect(parseBackup(file(data)).data).toEqual(data);
  });

  it("rejects a file that is not a backup", () => {
    expect(() => parseBackup("not json")).toThrow(/valid backup text/);
    expect(() => parseBackup('{"app":"other","data":{}}')).toThrow(
      /Gary Grapplesauce backup/,
    );
    expect(() => parseBackup(file({ other: "x" }))).toThrow(/Unexpected entry/);
  });
});

const sheet = prefix + "sheet",
  gear = prefix + "inventory",
  bio = prefix + "bio";
function file(data: Record<string, string>) {
  return JSON.stringify({
    app: "table-tools",
    version: 1,
    exportedAt: "2026-11-09T00:00:00.000Z",
    data,
  });
}
const incoming = file({
  [sheet]: JSON.stringify({ ...JSON.parse(defaults.sheet), hp: 21 }),
  [bio]: JSON.stringify({ concept: "Champion" }),
});

async function open(fail = false) {
  const db = new Map([
    [sheet, defaults.sheet],
    [gear, defaults.inventory],
    [bio, defaults.bio],
    [ENABLED, "1"],
    [BASE_KEY, "revision"],
  ]);
  const driver: StoreDriver = {
    readAll: async () => [...db],
    put: async (k, v) => {
      db.set(k, v);
    },
    remove: async (k) => {
      db.delete(k);
    },
    restore: async (batch) => {
      if (batch.some((c) => (db.get(c.key) ?? null) !== c.expected)) return false;
      if (fail) throw new Error("Aborted");
      for (const c of batch)
        if (c.value === null) db.delete(c.key);
        else db.set(c.key, c.value);
      return true;
    },
  };
  resetStoreForTests(driver);
  await loadStore();
  return db;
}

it("rejects invalid inner data and empty or unsupported files before preview", () => {
  for (const bad of [
    {},
    { [sheet]: "{" },
    { [gear]: '{"items":[],"coins":{}}' },
    { [sheet]: '{"hp":27}' },
    { [sheet]: defaults.sheet, [sheet + "-history"]: '{"past":[{}],"future":[]}' },
    { [prefix + "journal"]: "[{}]" },
    { [prefix + "custom-actions"]: '[{"id":"x"}]' },
    { [prefix + "dice-motion"]: '"unknown"' },
    { [prefix + "pins"]: "[42]" },
  ]) {
    expect(() => previewBackup(file(bad))).toThrow();
  }
  expect(() => parseBackup(incoming.replace('"version":1', '"version":2'))).toThrow();
});

it("keeps the original turn, Gear and Undo when opening a pre-equipment backup", () => {
  const old = {
    hp: 38,
    moxie: 2,
    tempHp: 0,
    hitDice: 8,
    exhaustion: 0,
    digDeep: true,
    swagger: false,
    conditions: {},
    holdingGrapple: true,
  };
  const item = {
    id: "ring",
    name: "Lucky ring",
    aka: "",
    qty: 1,
    note: "",
    attuned: false,
  };
  const data = parseBackup(
    file({
      [sheet]: JSON.stringify(old),
      [sheet + "-history"]: JSON.stringify({
        past: [{ id: "1", key: "hp", at: 1, label: "Damage", state: { ...old, hp: 47 } }],
        future: [],
      }),
      [prefix + "turn"]: JSON.stringify({ action: true, bonus: false, reaction: false }),
      [prefix + "crit"]: "true",
      [gear]: JSON.stringify({
        items: [item],
        coins: JSON.parse(defaults.inventory).coins,
      }),
    }),
  ).data;
  expect(JSON.parse(data[sheet]!)).toMatchObject({
    hp: 38,
    grappleCount: 1,
    turn: { action: true },
    crit: true,
  });
  expect(JSON.parse(data[sheet + "-history"]!).past[0].state).toMatchObject({
    hp: 47,
    turn: { action: true },
  });
  expect(JSON.parse(data[gear]!).items[0]).toMatchObject({ ...item, effects: [] });
});

it("validates, previews, restores only selected sections, then recovers the original", async () => {
  const db = await open();
  const preview = previewBackup(incoming);
  expect(preview.options[0]?.rows).toContainEqual({
    label: "HP",
    local: "103",
    cloud: "21",
  });
  expect(hasRecovery()).toBe(false);
  await restoreBackup(preview, ["sheet"]);
  expect(JSON.parse(db.get(sheet)!).hp).toBe(21);
  expect(db.get(gear)).toBe(defaults.inventory);
  expect(db.get(bio)).toBe(defaults.bio);
  expect(db.has(BASE_KEY) || db.has(ENABLED)).toBe(false);
  expect(createBackup()).not.toContain("before-restore");
  await restoreBackup(previewRecovery(), ["sheet"]);
  expect(storeGet(sheet)).toBe(defaults.sheet);
  expect(db.get(sheet)).toBe(defaults.sheet);
});

it("preserves a peer edit and the entire save on a stale review or failed write", async () => {
  for (const fail of [true, false]) {
    const db = await open(fail);
    const preview = previewBackup(incoming);
    if (!fail) db.set(bio, '{"concept":"Newer"}');
    const before = new Map(db);
    await expect(restoreBackup(preview, ["sheet", "bio"])).rejects.toThrow();
    expect(db).toEqual(before);
    expect(hasRecovery()).toBe(false);
    expect(storeGet(sheet)).toBe(defaults.sheet);
  }
});

it("leaves local storage untouched when transactions are unavailable", async () => {
  localStorage.setItem(sheet, defaults.sheet);
  await loadStore();
  await expect(restoreBackup(previewBackup(incoming), ["sheet"])).rejects.toThrow(
    /IndexedDB/,
  );
  expect(storeGet(sheet)).toBe(defaults.sheet);
});
