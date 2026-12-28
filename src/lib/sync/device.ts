import {
  saveFailed,
  storeGet,
  storeSet,
  subscribeWrites,
  subscribeSaves,
  whenStored,
} from "../kv";
import { applyLocal, prefix, readLocal, readRevision, sections } from "./data";
import type { Device } from "./session";
import { BASE_KEY } from "./sections";
import { checkpoint } from "./journal";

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
    protect({ local, remote }) {
      checkpoint("Conflict · cloud", remote.data);
      checkpoint("Conflict · this device", local);
    },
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
