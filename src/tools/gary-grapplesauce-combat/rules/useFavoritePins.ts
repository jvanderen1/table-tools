import { usePersistentState } from "../../../lib/usePersistentState";
import { defaultPins, validPins } from "../../../lib/sync/sections";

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
