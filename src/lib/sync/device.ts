import {
  saveFailed,
  storeGet,
  storeSet,
  subscribeWrites,
  subscribeSaves,
  whenStored,
} from "../kv";
import { applyLocal, defaults, prefix, readLocal, readRevision, sections } from "./data";
import type { Device } from "./session";
import { BASE_KEY } from "./sections";
import { saveConflict, entries } from "./journal";

export const OWNER_KEY = "table-tools-sync:owner";

export function localDevice(uid: string): Device {
  return {
    settled: whenStored,
    blocked: saveFailed,
    read() {
      if (saveFailed()) throw new Error("Local storage unavailable");
      return readLocal();
    },
    apply: applyLocal,
    async protect({ local, remote }) {
      const copies = saveConflict(local, remote.data);
      await whenStored();
      const saved = entries();
      return (
        !saveFailed() && copies.every((copy) => saved.some((row) => row.id === copy.id))
      );
    },
    base() {
      const raw = storeGet(BASE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (saved.uid !== uid) throw new Error("Account mismatch");
      const base = readRevision(saved);
      // An older client could cache a cloud list it never applied to its local pins.
      // Compare those pins as a first sync so an upgrade cannot erase either edit.
      if (!Object.hasOwn(saved.data, "pins")) base.data.pins = defaults.pins;
      return base;
    },
    remember(revision) {
      storeSet(BASE_KEY, JSON.stringify({ uid, schema: 1, ...revision }));
    },
    subscribe(listener) {
      const writes = subscribeWrites((key) => {
        if (sections.some((section) => prefix + section === key)) listener();
      });
      const saves = subscribeSaves(listener);
      return () => {
        writes();
        saves();
      };
    },
  };
}
