/**
 * What Gary has already spent this turn. The sheet cannot see the table,
 * so the chips are also a manual toggle.
 */

import { createContext, useContext } from "react";

export type Economy = "action" | "bonus" | "reaction";

export type HardKnocks = "damage" | "endanger" | "provoke";

export type TurnTrack = {
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  hardKnocks: HardKnocks | null;
  push: boolean;
};

export const FRESH_TURN: TurnTrack = {
  action: false,
  bonus: false,
  reaction: false,
  hardKnocks: null,
  push: false,
};

const KNOCKS = new Set<HardKnocks>(["damage", "endanger", "provoke"]);

export function normalizeTurn(raw: unknown): TurnTrack {
  if (!raw || typeof raw !== "object") return { ...FRESH_TURN };
  const row = raw as Partial<TurnTrack>;
  return {
    action: row.action === true,
    bonus: row.bonus === true,
    reaction: row.reaction === true,
    hardKnocks: row.hardKnocks && KNOCKS.has(row.hardKnocks) ? row.hardKnocks : null,
    push: row.push === true,
  };
}

/** Map a move's part onto the three turn chips. Free moves spend nothing. */
export function economyKey(part: string | undefined): Economy | null {
  if (part === "action" || part === "Action") return "action";
  if (part === "bonus" || part === "Bonus Action" || part === "Bonus") return "bonus";
  if (part === "reaction" || part === "Reaction") return "reaction";
  return null;
}

export function economyLabel(part: Economy): string {
  if (part === "action") return "Action";
  if (part === "bonus") return "Bonus action";
  return "Reaction";
}

export type TurnApi = {
  turn: TurnTrack;
  setTurn: (next: TurnTrack | ((prev: TurnTrack) => TurnTrack)) => void;
  mark: (part: Economy) => void;
  toggle: (part: Economy) => void;
  reset: () => void;
};

export const TurnContext = createContext<TurnApi | null>(null);

export function useTurn(): TurnApi {
  const api = useContext(TurnContext);
  if (!api) throw new Error("useTurn must be used inside TurnContext");
  return api;
}
