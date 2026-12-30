import { DEFAULT_SHEET, MOXIE_MAX, diedOf, normalizeSheet, type Sheet } from "./sheet";

/** A null result also disables the corresponding rest in the preview. */
export function afterRest(
  sheet: Sheet,
  kind: "short" | "long",
  hpMax: number,
): Sheet | null {
  if (diedOf(sheet)) return null;
  if (kind === "long") {
    return {
      ...DEFAULT_SHEET,
      session: sheet.session,
      hp: hpMax,
      exhaustion: Math.max(0, sheet.exhaustion - 1),
    };
  }
  if (sheet.hp <= 0) return null;
  return {
    ...normalizeSheet(sheet),
    initiative: undefined,
    moxie: MOXIE_MAX,
    grappleCount: 0,
    turn: DEFAULT_SHEET.turn,
    swings: [],
    crit: false,
    bloodiedUnbowed: true,
    swagger: true,
    guardedMind: true,
    digDeepActive: false,
    tempHp: 0,
    buffs: [],
  };
}
