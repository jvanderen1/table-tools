import { saveFailed, storeGet, storeSet, subscribeWrites } from "../kv";
import { applyLocal, prefix, readLocal, readRevision, sections } from "./data";
import type { Device } from "./session";
import { BASE_KEY } from "./sections";

export const OWNER_KEY = "table-tools-sync:owner";

export function localDevice(uid: string): Device {
  return {
    read() {
      if (saveFailed()) throw new Error("Local storage unavailable");
      return readLocal();
    },
    apply: applyLocal,
    base() {
      const raw = storeGet(BASE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (saved.uid !== uid) throw new Error("Account mismatch");
      return readRevision(saved);
    },
    remember(revision) {
      storeSet(BASE_KEY, JSON.stringify({ uid, schema: 1, ...revision }));
    },
    subscribe(listener) {
      return subscribeWrites((key) => {
        if (sections.some((section) => prefix + section === key)) listener();
      });
    },
  };
}
