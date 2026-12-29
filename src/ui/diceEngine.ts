import { useEffect } from "react";
import { cacheDice, diceCached } from "../lib/offline";
import { readDicePrefs } from "../lib/dicePrefs";
import { onIntent } from "../lib/pages";
import { isSupportedSides, type DieFace } from "./diceGeometry";

// DiceBox truncates after 30 terms. Bound synchronous physics work on phones
// as well, and never send a partial throw (percentile dice use two terms).
export const MAX_ANIMATED_DICE = 20;
export function animatedDice(faces?: DieFace[]) {
  let count = 0;
  for (const { sides } of faces ?? []) {
    if (sides !== 100 && !isSupportedSides(sides)) return 0;
    count += sides === 100 ? 2 : 1;
    if (count > MAX_ANIMATED_DICE) return 0;
  }
  return count;
}

export async function loadDiceBox() {
  // Missing ES modules can stay failed for the lifetime of the page. Skip
  // the import entirely until this build's pair is available or we reconnect.
  if (!navigator.onLine && !(await diceCached())) throw new Error("Dice are offline");
  return import("@3d-dice/dice-box-threejs/src/DiceBox.js");
}

function canPrefetch() {
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  return (
    navigator.onLine !== false &&
    !connection?.saveData &&
    !connection?.effectiveType?.endsWith("2g")
  );
}

export function useOfflineDice(motion: boolean) {
  useEffect(() => {
    const service = navigator.serviceWorker;
    if (!motion || !service) return;
    let pending: AbortController | undefined;
    function warm() {
      pending?.abort();
      if (!service.controller || !canPrefetch()) return;
      pending = new AbortController();
      void cacheDice(pending.signal, canPrefetch);
    }
    warm();
    service.addEventListener("controllerchange", warm);
    window.addEventListener("online", warm);
    return () => {
      pending?.abort();
      service.removeEventListener("controllerchange", warm);
      window.removeEventListener("online", warm);
    };
  }, [motion]);
}

let prepared = false;
export function prepareDice() {
  if (prepared || readDicePrefs().mode !== "cinematic" || !canPrefetch()) return;
  prepared = true;
  void loadDiceBox().catch(() => {
    prepared = false;
  });
}

export const diceIntent = onIntent(prepareDice);
