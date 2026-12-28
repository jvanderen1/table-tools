/**
 * What Gary has already spent this turn. The sheet cannot see the table,
 * so the chips are also a manual toggle.
 */

import { createContext, useContext } from "react";
import { abilityById } from "./ability";

export type Economy = "action" | "bonus" | "reaction";

export type HardKnocks = "damage" | "endanger" | "provoke";

export type TurnTrack = {
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  hardKnocks: HardKnocks | null;
  push: boolean;
  /** Which paid moves may still roll without spending again. */
  moves: Partial<Record<Economy, string>>;
  /** Strike damage lives on each swing. Other damage includes every target. */
  extraDamage?: number;
  moxieSpent?: number;
  haymaker: boolean;
  /** Roll id of the check waiting for a Swagger decision. */
  swagger: string | null;
};

export const FRESH_TURN: TurnTrack = {
  action: false,
  bonus: false,
  reaction: false,
  hardKnocks: null,
  push: false,
  moves: {},
  haymaker: false,
  swagger: null,
};

const KNOCKS = new Set<HardKnocks>(["damage", "endanger", "provoke"]);

function hasTally(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function normalizeTurn(raw: unknown): TurnTrack {
  if (!raw || typeof raw !== "object") return { ...FRESH_TURN };
  const row = raw as Partial<TurnTrack>;
  return {
    action: row.action === true,
    bonus: row.bonus === true,
    reaction: row.reaction === true,
    hardKnocks: row.hardKnocks && KNOCKS.has(row.hardKnocks) ? row.hardKnocks : null,
    push: row.push === true,
    moves: Object.fromEntries(
      (["action", "bonus", "reaction"] as const)
        .filter((part) => row[part] && typeof row.moves?.[part] === "string")
        .map((part) => [part, row.moves![part]]),
    ),
    // Omit empty tallies so opening an older save doesn’t create a sync edit.
    ...(hasTally(row.extraDamage) && { extraDamage: row.extraDamage }),
    ...(hasTally(row.moxieSpent) && { moxieSpent: row.moxieSpent }),
    haymaker: row.haymaker === true,
    swagger: typeof row.swagger === "string" ? row.swagger : null,
  };
}

/** Map a move's part onto the three turn chips. Free moves spend nothing. */
export function economyKey(part: string | undefined): Economy | null {
  if (part === "action" || part === "Action") return "action";
  if (part === "bonus" || part === "Bonus Action" || part === "Bonus") return "bonus";
  if (part === "reaction" || part === "Reaction") return "reaction";
  return null;
}

export type StrikeResult = { id: string; total: number; breakdown: string };

function strikeResult(value: unknown): StrikeResult | undefined {
  if (!value || typeof value !== "object") return;
  const { id, total, breakdown } = value as Partial<StrikeResult>;
  if (
    typeof id === "string" &&
    typeof total === "number" &&
    Number.isFinite(total) &&
    typeof breakdown === "string"
  )
    return { id, total, breakdown };
  return undefined;
}

export type Swing = {
  id: string;
  part: Economy | null;
  choiceId: string;
  call?: "hit" | "miss";
  /** Keep the current strike readable even when the dice log is cleared. */
  roll?: StrikeResult | "table";
  damage?: StrikeResult | "table";
  haymaker?: boolean;
  critical?: boolean;
  shoved?: boolean;
  /** This hit already earned a grapple, even if Gary has since let go. */
  grappled?: boolean;
  /** This is the roll that spent the Action, Bonus, or Reaction. */
  spends: boolean;
};

/** Attack and One-Two are two swings. Everything else is one. */
export function swingMax(choiceId: string) {
  return abilityById(choiceId)?.swings ?? 1;
}

export function normalizeSwings(raw: unknown): Swing[] {
  if (!Array.isArray(raw)) return [];
  const swings: Swing[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<Swing>;
    if (typeof row.id !== "string" || typeof row.choiceId !== "string") continue;
    const part =
      row.part === "action" || row.part === "bonus" || row.part === "reaction"
        ? row.part
        : null;
    const roll = row.roll === "table" ? "table" : strikeResult(row.roll);
    const damage = row.damage === "table" ? "table" : strikeResult(row.damage);
    swings.push({
      id: row.id,
      part,
      choiceId: row.choiceId,
      ...(row.call === "hit" || row.call === "miss" ? { call: row.call } : {}),
      spends: row.spends === true,
      ...(roll && { roll }),
      ...(damage && { damage }),
      ...(row.haymaker === true && { haymaker: true }),
      ...(typeof row.critical === "boolean" && { critical: row.critical }),
      ...(row.shoved === true && { shoved: true }),
      ...(row.grappled === true && { grappled: true }),
    });
  }
  return swings.slice(-24);
}

export function swingSpends(swings: Swing[], part: Economy) {
  return swings.some((swing) => swing.part === part && swing.spends);
}

export function economyLabel(part: Economy): string {
  if (part === "action") return "Action";
  if (part === "bonus") return "Bonus action";
  return "Reaction";
}

export type TurnApi = {
  turn: TurnTrack;
  setTurn: (next: TurnTrack | ((prev: TurnTrack) => TurnTrack)) => void;
  toggle: (part: Economy) => void;
};

export const TurnContext = createContext<TurnApi | null>(null);

export function useTurn(): TurnApi {
  const api = useContext(TurnContext);
  if (!api) throw new Error("useTurn must be used inside TurnContext");
  return api;
}
