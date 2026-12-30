import type { Sheet } from "./sheet";
import type { PlanChoice } from "./plan";
import type { ActiveBuff } from "./buffs";
import { economyKey, swingSpends, type Swing } from "./turn";
import { EXHAUSTION_DEATH } from "./conditions";
import { MOXIE_MAX } from "./cost";
import {
  PART_LABEL,
  type ActionApply,
  type ActionPart,
  type CustomAction,
  type GameAction,
} from "./actions";

/** Fields a move reads or changes. */
export type SpendFields = {
  moxie: number;
  grappleCount: number;
  tempHp: number;
  digDeep: boolean;
  digDeepActive: boolean;
  bloodiedUnbowed: boolean;
  swagger: boolean;
  guardedMind: boolean;
  downButNotOut: boolean;
  exhaustion: number;
};

export type SpendTarget = {
  id: string;
  part: ActionPart;
  moxie: number;
  apply: ActionApply;
  auto?: "brace" | "swagger";
};

export function toSpendTarget(action: GameAction | CustomAction): SpendTarget {
  return {
    id: action.id,
    part: action.part,
    moxie: action.moxie,
    apply: "apply" in action ? action.apply : "moxie",
    auto: "auto" in action ? action.auto : undefined,
  };
}

/** True when Use would change the sheet (a cost, a use, or an automatic roll). */
export function changesSheet(target: SpendTarget) {
  if (target.auto) return true;
  if (target.apply !== "moxie") return true;
  return target.part !== "free" || target.moxie > 0;
}

/**
 * Why Use is off, or null when the move can be spent.
 * Action economy inside a play plan (one bonus, and so on) is separate.
 */
export function blockReason(
  target: SpendTarget,
  sheet: SpendFields,
  ctx: { cantAct: boolean; bloodied: boolean },
): string | null {
  if (ctx.cantAct && target.part !== "free") {
    return "You can't use an action, bonus, or reaction right now.";
  }
  if (ctx.cantAct && target.moxie > 0) {
    return "Moxie options are off until you can act.";
  }
  if (target.id === "meat-shield" && !sheet.grappleCount)
    return "Grapple an enemy first.";
  if (target.apply === "dig-deep" && !sheet.digDeep) return "Already used.";
  if (target.apply === "dig-deep-exhaustion") {
    if (sheet.digDeep) return "That use is still ready.";
    if (sheet.exhaustion + 1 >= EXHAUSTION_DEATH) return "That would be Exhaustion 6.";
  }
  if (target.apply === "bloodied-unbowed" && !sheet.bloodiedUnbowed)
    return "Already used.";
  if (target.apply === "swagger" && !sheet.swagger) return "Already used.";
  if (target.apply === "guarded-mind" && !sheet.guardedMind) return "Already used.";
  if (target.apply === "down-but-not-out") {
    if (!sheet.downButNotOut) return "Already used.";
    if (!ctx.bloodied) return "Only while bloodied.";
  }
  const cost = target.apply === "swagger" ? Math.max(target.moxie, 1) : target.moxie;
  if ((target.apply === "moxie" || target.apply === "swagger") && sheet.moxie < cost) {
    return cost === 1 ? "Need 1 Moxie." : `Need ${cost} Moxie.`;
  }
  if (!changesSheet(target)) return "Nothing on the sheet changes.";
  return null;
}

/** A paid move can still be opened to finish a roll or decide its outcome. */
export function moveAvailability(
  target: SpendTarget,
  sheet: Sheet,
  ctx: { cantAct: boolean; bloodied: boolean },
) {
  const part = economyKey(target.part);
  const turn = sheet.turn;
  const paid =
    !!part &&
    (turn.moves[part] === target.id ||
      sheet.swings.some((swing) => swing.choiceId === target.id && swing.spends));
  const pending =
    (target.id === "haymaker" && turn.haymaker) ||
    (target.id === "swagger" && !!turn.swagger);
  const tracked = changesSheet(target);
  const blocked =
    part && (turn[part] || swingSpends(sheet.swings, part))
      ? `${PART_LABEL[target.part]} already used`
      : pending
        ? "Choose the outcome below"
        : tracked
          ? blockReason(target, sheet, ctx)
          : null;
  return { part, paid, pending, tracked, blocked };
}

/** Apply one legal spend. Brace temp HP is the number already rolled, if any. */
export function applySpend<T extends SpendFields>(
  sheet: T,
  spend: { apply: ActionApply; cost: number; auto?: "brace" | "swagger" },
  ctx: { bloodied: boolean; braceTemp?: number },
): T {
  switch (spend.apply) {
    case "moxie":
      return {
        ...sheet,
        moxie: clamp(sheet.moxie - spend.cost, 0, MOXIE_MAX),
        tempHp:
          spend.auto === "brace" && ctx.braceTemp != null
            ? Math.max(sheet.tempHp, ctx.braceTemp)
            : sheet.tempHp,
      };
    case "bloodied-unbowed":
      return {
        ...sheet,
        moxie: MOXIE_MAX,
        bloodiedUnbowed: false,
        tempHp: ctx.bloodied ? Math.max(sheet.tempHp, 36) : sheet.tempHp,
      };
    case "dig-deep":
      return { ...sheet, digDeep: false, digDeepActive: true };
    case "dig-deep-exhaustion":
      if (sheet.exhaustion + 1 >= EXHAUSTION_DEATH) return sheet;
      return { ...sheet, digDeep: true, exhaustion: sheet.exhaustion + 1 };
    case "swagger":
      return { ...sheet, moxie: clamp(sheet.moxie - 1, 0, MOXIE_MAX) };
    case "guarded-mind":
      return { ...sheet, guardedMind: false };
    case "down-but-not-out":
      return { ...sheet, downButNotOut: false };
    default:
      return sheet;
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** A move and its first roll are one undo step, including every consumed buff. */
export function recordMove(
  sheet: Sheet,
  choice: PlanChoice,
  ctx: {
    bloodied: boolean;
    braceTemp?: number;
    swaggerRoll?: string;
    swing?: Swing;
    buffs?: ActiveBuff[];
    critical?: boolean;
  },
): Sheet {
  const part = economyKey(choice.part);
  const turn = { ...sheet.turn };
  if (part && !ctx.swing) {
    turn[part] = true;
    turn.moves = { ...turn.moves, [part]: choice.id };
  }
  if (choice.id === "haymaker") turn.haymaker = true;
  if (choice.apply === "swagger" && ctx.swaggerRoll) turn.swagger = ctx.swaggerRoll;
  return {
    ...applySpend(sheet, choice, ctx),
    turn,
    buffs: ctx.buffs ?? sheet.buffs,
    crit: ctx.swing ? !!ctx.critical : sheet.crit,
    swings: ctx.swing ? [...sheet.swings, ctx.swing] : sheet.swings,
  };
}

export function resolveSwagger(sheet: Sheet, rollId: string, failed: boolean): Sheet {
  if (sheet.turn.swagger !== rollId) return sheet;
  return {
    ...sheet,
    moxie: Math.min(MOXIE_MAX, sheet.moxie + Number(failed)),
    swagger: !failed,
    turn: { ...sheet.turn, swagger: null },
  };
}

/** Attach a declared Haymaker to exactly one strike, even if another move interrupts it. */
export function startStrike(
  sheet: Sheet,
  choice: PlanChoice,
  swing: Swing,
  buffs: ActiveBuff[],
): Sheet {
  const haymaker = sheet.turn.haymaker;
  const strike = { ...swing, haymaker };
  const next = swing.spends
    ? recordMove(sheet, choice, {
        bloodied: false,
        swing: strike,
        buffs,
        critical: strike.critical,
      })
    : { ...sheet, swings: [...sheet.swings, strike], buffs, crit: !!strike.critical };
  if (!haymaker) return next;
  return {
    ...next,
    moxie: Math.min(MOXIE_MAX, next.moxie + Number(strike.call === "hit")),
    turn: { ...next.turn, haymaker: false },
  };
}

export function callStrike(sheet: Sheet, id: string, call: "hit" | "miss"): Sheet {
  const strike = sheet.swings.find((item) => item.id === id);
  if (!strike || strike.call) return sheet;
  return {
    ...sheet,
    moxie: Math.min(MOXIE_MAX, sheet.moxie + (strike.haymaker && call === "hit" ? 1 : 0)),
    swings: sheet.swings.map((item) => (item.id === id ? { ...item, call } : item)),
  };
}
