import { useSyncExternalStore } from "react";
import { storeGet, storeSet, subscribeWrites } from "../../lib/kv";
import { meta } from "./meta";

export type PortraitMode = "off" | "portrait" | "full";
const key = `table-tools:${meta.id}:reactions`;
const idleKey = `table-tools:${meta.id}:idle`;

function read(): PortraitMode {
  const value = storeGet(key);
  return value === "portrait" || value === "full" ? value : "off";
}
function subscribe(listener: () => void) {
  return subscribeWrites((changed) => {
    if (changed === key || changed === idleKey) listener();
  });
}
export function usePortraitMode() {
  return useSyncExternalStore(subscribe, read);
}
export function setPortraitMode(mode: PortraitMode) {
  storeSet(key, mode);
}

export function useIdleMotion() {
  return useSyncExternalStore(subscribe, () => storeGet(idleKey) !== "off");
}
export function setIdleMotion(on: boolean) {
  storeSet(idleKey, on ? "on" : "off");
}

const reduced = "(prefers-reduced-motion: reduce)";
function subscribeMotion(listener: () => void) {
  const media = globalThis.matchMedia?.(reduced);
  media?.addEventListener("change", listener);
  return () => media?.removeEventListener("change", listener);
}
export function useStillPoses() {
  return useSyncExternalStore(
    subscribeMotion,
    () => globalThis.matchMedia?.(reduced).matches ?? false,
  );
}
