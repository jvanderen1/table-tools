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

export function loadDiceBox() {
  return import("@3d-dice/dice-box-threejs/src/DiceBox.js");
}

let prepared = false;
export function prepareDice() {
  if (prepared || !readDicePrefs().motion) return;
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (
    connection?.saveData ||
    connection?.effectiveType?.endsWith("2g") ||
    navigator.onLine === false
  )
    return;
  prepared = true;
  void loadDiceBox().catch(() => {
    prepared = false;
  });
}

export const diceIntent = onIntent(prepareDice);
