import { useSyncExternalStore } from "react";
import { storeGet, storeSet, subscribeWrites } from "../../../lib/kv";
import { usePersistentState } from "../../../lib/usePersistentState";
import { defaultPins, validPins } from "../../../lib/sync/sections";

// Visibility is local. Never erase a shared order or switch a private layout.
const visibilityKey = "table-tools:gary-grapplesauce-combat:show-favorites";
function subscribe(listener: () => void) {
  return subscribeWrites((key) => {
    if (key === visibilityKey) listener();
  });
}
export function useShowFavorites() {
  return useSyncExternalStore(subscribe, () => storeGet(visibilityKey) === "on");
}
export function setShowFavorites(show: boolean) {
  storeSet(visibilityKey, show ? "on" : "off");
}

type Layout = { active: boolean; pins: string[] };

/** The original pins key becomes the shared list. A private copy never enters a cloud save. */
export function useFavoritePins() {
  const [shared, setShared] = usePersistentState(
    "gary-grapplesauce-combat:pins",
    defaultPins,
  );
  const [local, setLocal] = usePersistentState<Layout | null>(
    "gary-grapplesauce-combat:device-pins",
    null,
  );
  const personal = !!local?.active;
  const saved = personal ? local.pins : shared;
  const pins = validPins(saved) ? saved : defaultPins;

  function setPins(next: string[]) {
    if (personal) setLocal({ active: true, pins: next });
    else setShared(next);
  }

  function setPersonal(active: boolean) {
    setLocal({ active, pins: validPins(local?.pins) ? local.pins : pins });
  }

  return { pins, setPins, personal, setPersonal };
}
