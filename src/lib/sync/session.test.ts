/** @vitest-environment happy-dom */
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { localDevice } from "./device";
import { loadStore, resetStoreForTests, retrySaves, storeSet, whenStored } from "../kv";
import {
  prefix,
  defaults,
  readRevision,
  reconcile,
  type Save,
  type Revision,
} from "./data";
import { startSession, type Device, type Progress, type Cloud } from "./session";

function sheet(hp: number) {
  return JSON.stringify({ ...JSON.parse(defaults.sheet), hp });
}

function device(initial = defaults, baseline: Revision | null = null) {
  let notify = () => {};
  let current = initial;
  const port: Device = {
    read: () => current,
    apply: (_, merged) => {
      current = merged;
    },
    remember: (next) => {
      baseline = next;
    },
    base: () => baseline,
    subscribe: (listener) => {
      notify = listener;
      return () => {
        notify = () => {};
      };
    },
  };
  return {
    ...port,
    edit(next: Partial<Save>) {
      current = { ...current, ...next };
      notify();
    },
  };
}

function server(initial: Revision | null = null) {
  const listeners = new Set<(snapshot: Revision | null) => void>();
  let latest = initial;
  const publish = (next: Revision) => {
    latest = next;
    for (const notify of listeners) notify(latest);
  };
  const db: Cloud = {
    watch(fn) {
      listeners.add(fn);
      fn(latest);
      return () => listeners.delete(fn);
    },
    async commit(expected, data) {
      if (latest && latest.revision !== expected) return { saved: false, latest };
      const next = { revision: expected + 1, data };
      publish(next);
      return { saved: true, latest: next };
    },
  };
  return { ...db, publish, read: () => latest };
}

const close: (() => void)[] = [];
function connect(store: Device, db: Cloud) {
  let state: Progress = { status: "syncing" };
  const session = startSession(store, db, (next) => {
    state = next;
  });
  close.push(session.stop);
  return {
    ...session,
    state: () => state,
    conflict: () => {
      if (state.status !== "conflict") throw new Error("Missing conflict");
      return state.conflict;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const stop of close.splice(0)) stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const settle = () => vi.advanceTimersByTimeAsync(400);

it("seeds the first sign-in and propagates edits between a laptop and phone without echo writes", async () => {
  const original = { ...defaults, sheet: sheet(44), "custom-actions": '[{"id":"jab"}]' };
  const db = server();
  const laptop = device(original);
  const phone = device();
  connect(laptop, db);
  await settle();
  expect(db.read()).toEqual({ revision: 1, data: original });
  const mobile = connect(phone, db);
  await settle();
  expect(phone.read()).toEqual(original);
  phone.edit({ sheet: sheet(41) });
  phone.edit({ sheet: sheet(40) });
  await settle();
  expect(laptop.read().sheet).toBe(sheet(40));
  expect(laptop.base()).toEqual(phone.base());
  expect(db.read()?.revision).toBe(2);
  expect(mobile.state().status).toBe("synced");
  mobile.stop();
  phone.edit({ sheet: sheet(21) });
  await settle();
  expect(db.read()?.revision).toBe(2);
});

it("reconciles offline edits across reload and keeps unrelated changes", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const base = { revision: 1, data: defaults };
  const db = server(base);
  const phone = device(defaults, base);
  const offline = connect(phone, db);
  phone.edit({ sheet: sheet(60) });
  await settle();
  expect(offline.state().status).toBe("offline");
  expect(db.read()).toBe(base);
  offline.stop();
  const bio = '{"concept":"New biography"}';
  db.publish({ revision: 2, data: { ...defaults, bio } });
  const resumed = connect(phone, db);
  online.mockReturnValue(true);
  window.dispatchEvent(new Event("online"));
  await settle();
  expect(db.read()?.data).toMatchObject({ bio, sheet: sheet(60) });
  expect(phone.read()).toEqual(db.read()?.data);
  expect(resumed.state().status).toBe("synced");
});

it("protects both existing saves at first sign-in and refuses decisions on an outdated comparison", async () => {
  const db = server({ revision: 1, data: { ...defaults, sheet: sheet(10) } });
  const phone = device({ ...defaults, sheet: sheet(50) });
  const sync = connect(phone, db);
  await settle();
  const review = sync.conflict();
  expect(review.keys).toEqual(["sheet"]);
  expect(phone.read().sheet).toBe(sheet(50));
  db.publish({ revision: 2, data: { ...defaults, sheet: sheet(11) } });
  sync.resolve(review, { sheet: "local" });
  await settle();
  expect(db.read()?.data.sheet).toBe(sheet(11));
  sync.resolve(sync.conflict(), { sheet: "cloud" });
  await settle();
  expect(phone.read().sheet).toBe(sheet(11));
  expect(sync.state().status).toBe("synced");
});

it("handles a server race in a write, then keeps a newer local edit made while the write was in flight", async () => {
  const db = server({ revision: 1, data: defaults });
  const phone = device();
  const commit = vi.fn(db.commit).mockImplementationOnce(async () => {
    phone.edit({ sheet: sheet(33) });
    return {
      saved: false,
      latest: { revision: 2, data: { ...defaults, sheet: sheet(12) } },
    };
  });
  const sync = connect(phone, { ...db, commit });
  await settle();
  phone.edit({ sheet: sheet(34) });
  await settle();
  expect(sync.conflict().local.sheet).toBe(sheet(33));
  db.publish(sync.conflict().remote);
  sync.resolve(sync.conflict(), { sheet: "local" });
  await settle();
  expect(db.read()).toMatchObject({ revision: 3, data: { sheet: sheet(33) } });
  expect(sync.state().status).toBe("synced");
});

it("keeps later edits queued when a successful write was already sent", async () => {
  const db = server();
  const phone = device();
  const commit = vi.fn(db.commit).mockImplementationOnce(async (rev, save) => {
    phone.edit({ sheet: sheet(78) });
    return db.commit(rev, save);
  });
  const sync = connect(phone, { ...db, commit });
  await settle();
  expect(db.read()).toMatchObject({ revision: 2, data: { sheet: sheet(78) } });
  expect(sync.state().status).toBe("synced");
});

it("merges distinct rolls by id and time, but asks before overwriting a clear", () => {
  const first = { id: "a", at: 1 },
    second = { id: "b", at: 2 },
    third = { id: "c", at: 3 };
  const rolls = (...rows: (typeof first)[]) => ({
    ...defaults,
    "roll-log": JSON.stringify(rows),
  });
  const combined = reconcile(rolls(first), rolls(second, first), rolls(third, first));
  expect(combined.merged).toEqual(rolls(third, second, first));
  expect(reconcile(rolls(first), defaults, rolls(second, first)).conflicts).toEqual([
    "roll-log",
  ]);
  expect(reconcile(rolls(first), rolls(third), rolls(second, first)).conflicts).toEqual([
    "roll-log",
  ]);
});

it("keeps a permission error visible and preserves subsequent offline edits for retry", async () => {
  const db = server();
  const phone = device();
  const sync = connect(phone, {
    ...db,
    watch(_, fail) {
      fail({ code: "permission-denied" });
      return () => {};
    },
  });
  phone.edit({ sheet: sheet(51) });
  await settle();
  expect(sync.state().status).toBe("error");
  expect(db.read()).toBeNull();
  sync.stop();
  connect(phone, db);
  await settle();
  expect(db.read()?.data.sheet).toBe(sheet(51));
});

it("rejects malformed, partial and unknown cloud schemas", () => {
  const value = { revision: 1, schema: 1, data: defaults };
  expect(readRevision(value).data).toEqual(defaults);
  expect(() => readRevision({ ...value, schema: 2 })).toThrow();
  expect(() =>
    readRevision({ ...value, data: { ...defaults, inventory: "{}" } }),
  ).toThrow();
  expect(() =>
    readRevision({ ...value, data: { ...defaults, secret: '{"key":"no"}' } }),
  ).toThrow();
});

it("holds local writes if only the Firestore cache is reachable", async () => {
  const db = server({ revision: 1, data: defaults });
  const phone = device();
  let unavailable = () => {};
  const sync = connect(phone, {
    ...db,
    watch(receive, fail, usingCache) {
      unavailable = usingCache;
      return db.watch(receive, fail, usingCache);
    },
  });
  await settle();
  unavailable();
  phone.edit({ sheet: sheet(31) });
  await settle();
  expect(sync.state().status).toBe("offline");
  expect(db.read()?.revision).toBe(1);
  db.publish({ revision: 1, data: defaults });
  await settle();
  expect(db.read()?.data.sheet).toBe(sheet(31));
  expect(sync.state().status).toBe("synced");
});

it("requires a choice for every conflict and merges separately chosen versions", async () => {
  const bio = JSON.stringify({ concept: "Brawler" });
  const db = server({ revision: 4, data: { ...defaults, bio, sheet: sheet(53) } });
  const phone = device({
    ...defaults,
    bio: JSON.stringify({ concept: "Farmer" }),
    sheet: sheet(44),
  });
  const sync = connect(phone, db);
  await settle();
  sync.resolve(sync.conflict(), { sheet: "local" });
  await settle();
  expect(db.read()?.revision).toBe(4);
  sync.resolve(sync.conflict(), { sheet: "local", bio: "cloud" });
  await settle();
  expect(phone.read()).toMatchObject({ bio, sheet: sheet(44) });
  expect(db.read()?.data).toEqual(phone.read());
});

it("resumes the same session after a verified device retry, without another edit", async () => {
  const data = new Map<string, string>();
  let failed = true;
  resetStoreForTests({
    async readAll() {
      return [...data];
    },
    async put(k, v) {
      if (failed && k === prefix + "sheet") throw new Error("device full");
      data.set(k, v);
    },
    async remove(k) {
      data.delete(k);
    },
  });
  try {
    await loadStore();
    const cloud = server();
    const session = connect(localDevice("player"), cloud);
    storeSet(prefix + "sheet", sheet(93));
    await whenStored();
    await settle();
    expect(session.state().status).toBe("error");
    expect(cloud.read()).toBeNull();
    failed = false;
    retrySaves();
    await whenStored();
    await settle();
    expect(data.get(prefix + "sheet")).toBe(sheet(93));
    expect(cloud.read()?.data.sheet).toBe(sheet(93));
    expect(session.state().status).toBe("synced");
  } finally {
    await whenStored();
    resetStoreForTests();
  }
});

it("shares ordered favorites without overwriting another device's combat edit", async () => {
  const db = server({ revision: 1, data: defaults });
  const laptop = device(),
    phone = device();
  connect(laptop, db);
  const mobile = connect(phone, db);
  await settle();
  const pins = JSON.stringify(["move:haymaker", "roll:survival"]);
  laptop.edit({ pins });
  phone.edit({ sheet: sheet(70) });
  await settle();
  expect(laptop.read()).toEqual({ ...defaults, sheet: sheet(70), pins });
  expect(phone.read()).toEqual(laptop.read());
  expect(mobile.state().status).toBe("synced");
  phone.edit({ pins: "[]" });
  await settle();
  expect(laptop.read().pins).toBe("[]");
});

it("asks before replacing an existing customized list on first sync", async () => {
  const cloud = { ...defaults, pins: '["move:haymaker"]' };
  const db = server({ revision: 1, data: cloud });
  const phone = device({ ...defaults, pins: '["roll:survival"]' });
  const sync = connect(phone, db);
  await settle();
  expect(sync.conflict().keys).toEqual(["pins"]);
  sync.resolve(sync.conflict(), { pins: "cloud" });
  await settle();
  expect(phone.read()).toEqual(cloud);
  expect(db.read()?.revision).toBe(1);
});

it("does not replace either version when recovery copies cannot be saved", async () => {
  const cloud = server({ revision: 3, data: { ...defaults, sheet: sheet(10) } });
  const local = device({ ...defaults, sheet: sheet(37) });
  const sync = connect({ ...local, protect: async () => false }, cloud);
  await settle();
  sync.resolve(sync.conflict(), { sheet: "cloud" });
  await settle();
  expect(sync.state().status).toBe("error");
  expect(local.read().sheet).toBe(sheet(37));
  expect(cloud.read()?.revision).toBe(3);
  expect(cloud.read()?.data.sheet).toBe(sheet(10));
});

it("rechecks both sides if an edit arrives while saving recovery copies", async () => {
  const cloud = server({ revision: 3, data: { ...defaults, sheet: sheet(10) } });
  const local = device({ ...defaults, sheet: sheet(37) });
  const sync = connect(
    {
      ...local,
      protect: async () => {
        local.edit({ sheet: sheet(22) });
        return true;
      },
    },
    cloud,
  );
  await settle();
  sync.resolve(sync.conflict(), { sheet: "cloud" });
  await settle();
  expect(sync.conflict().local.sheet).toBe(sheet(22));
  expect(local.read().sheet).toBe(sheet(22));
  expect(cloud.read()?.revision).toBe(3);
});

it("holds a live roll on the second device until settlement, even with independent edits", async () => {
  const row = { id: "a", at: 20, total: 19, revealing: true };
  const done = { id: "a", at: 20, total: 19 };
  const other = { id: "b", at: 21, total: 7 };
  const rolls = (...rows: object[]) => ({
    ...defaults,
    "roll-log": JSON.stringify(rows),
  });
  const db = server({ revision: 1, data: defaults });
  const phone = device();
  const display = device();
  connect(phone, db);
  connect(display, db);
  await settle();
  phone.edit(rolls(row));
  await settle();
  expect(display.read()).toEqual(rolls(row));
  phone.edit(rolls(done));
  await settle();
  expect(display.read()).toEqual(rolls(done));
  for (const [a, b] of [
    [rolls(done), rolls(other, row)],
    [rolls(other, row), rolls(done)],
  ] as const) {
    expect(reconcile(rolls(row), a, b)).toEqual({
      merged: rolls(other, done),
      conflicts: [],
    });
  }
  expect(reconcile(rolls(row), rolls(done), defaults)).toEqual({
    merged: defaults,
    conflicts: [],
  });
});
