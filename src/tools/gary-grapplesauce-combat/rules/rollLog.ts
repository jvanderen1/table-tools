import { createContext, useContext } from "react";
import { type DieFace } from "../../../ui/diceGeometry";

export type { DieFace };
export type RollFlag = "crit" | "miss" | "fail";
export type RollEdge = "normal" | "advantage" | "disadvantage";

export type RollLogEntry = {
  id: string;
  at: number;
  /** Transient. Save the result immediately, but let other displays wait for the dice. */
  revealing?: true;
  /** A natural 1 or 20 on an attack can cue Gary on the table display. */
  attack?: true;
  /** What was rolled, e.g. "Athletics" or "Unarmed damage" */
  label: string;
  /** Dice notation, e.g. "1d20 + 13" */
  expression: string;
  /** Faces rolled, e.g. "d20 (14) + 13" */
  breakdown: string;
  total: number;
  /** Shown instead of the total, e.g. "Fail" or "Miss" */
  result?: string;
  flag?: RollFlag;
  /** Physical dice. The on-screen throw lands on these; omitted on older log rows. */
  faces?: DieFace[];
};

/** One face per die. When `kept` is set, the other faces are the ones advantage drops. */
export function dieFaces(sides: number, values: number[], kept?: number): DieFace[] {
  const index = kept == null ? -1 : values.indexOf(kept);
  return values.map((value, i) => ({
    sides,
    value,
    ...(index >= 0 && i !== index ? { dropped: true } : {}),
  }));
}

export type NewRoll = Omit<RollLogEntry, "id" | "at" | "revealing">;

export function revealRoll(log: RollLogEntry[], id: string) {
  const index = log.findIndex((row) => row.id === id && row.revealing);
  if (index === -1) return log;
  const row = { ...log[index]! };
  delete row.revealing;
  return log.with(index, row);
}

export const ROLL_LOG_MAX = 50;

export type RollLogApi = {
  log: RollLogEntry[];
  /** The roll whose dice are still moving. Totals stay hidden until they stop. */
  pendingId: string | null;
  /** Logs the roll and returns its id. Match it to `pendingId` to hold the total. */
  record: (roll: NewRoll) => string;
  clear: () => void;
  /** Advantage or disadvantage armed on one d20 control. Clears after that roll. */
  edgeFor: (id: string) => RollEdge;
  setEdge: (id: string, next: RollEdge) => void;
};

export const RollLogContext = createContext<RollLogApi | null>(null);

export function useRollLog(): RollLogApi {
  const api = useContext(RollLogContext);
  if (!api) throw new Error("useRollLog must be used inside RollLogContext");
  return api;
}

export function rollId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
