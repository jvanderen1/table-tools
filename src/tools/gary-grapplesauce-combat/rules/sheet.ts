/**
 * Gary's combat sheet: the saved shape, how an older save is filled in,
 * and the words on the undo timeline.
 */

import { type Change } from "../../../lib/useUndoableState";
import { validStats, type SessionStats } from "./sessionStats";
import { acBonus, describeBuffs, normalizeBuffs, type ActiveBuff } from "./buffs";
import {
  CONDITION_DEFS,
  EXHAUSTION_DEATH,
  INCAPACITATING_CONDITIONS,
  computeConditionEffects,
  type Ability,
  type AttackTarget,
  type ConditionEffects,
  type ConditionFlags,
} from "./conditions";
import { MOXIE_MAX } from "./cost";
import { DEFAULT_GARY, type GaryStats } from "./stats";
import {
  economyLabel,
  FRESH_TURN,
  normalizeTurn,
  normalizeSwings,
  type Swing,
  type TurnTrack,
} from "./turn";

export { MOXIE_MAX };

export type Sheet = {
  session?: SessionStats;
  /** A turn reset or clearing the dice log must not change encounter order. */
  initiative?: { id: string; total: number };
  moxie: number;
  hp: number;
  tempHp: number;
  /** Remaining uses — true = still available */
  digDeep: boolean;
  digDeepActive: boolean;
  bloodiedUnbowed: boolean;
  swagger: boolean;
  /** Mage Slayer: turn a failed Int/Wis/Cha save into a success. True = still available. */
  guardedMind: boolean;
  /** Once per long rest, after Bloodied But Unbowed while bloodied. */
  downButNotOut: boolean;
  /** Creatures Gary holds, independent of the Grappled condition on Gary. */
  grappleCount: number;
  conditions: ConditionFlags;
  /** 0 = none, 1–6 = Exhaustion level */
  exhaustion: number;
  /** Unspent Pugilist hit dice (d10), max 9 */
  hitDice: number;
  /** Death saving throws while at 0 HP. Three failures is death. */
  deathSuccesses: number;
  deathFailures: number;
  /** Three successes: unconscious, but no longer dying. */
  stable: boolean;
  /** Spells and buffs other creatures have put on Gary. */
  buffs: ActiveBuff[];
  /** To-hit rolls this turn. The first one spends Action, Bonus, or Reaction. */
  swings: Swing[];
  turn: TurnTrack;
  crit: boolean;
};

/** Pugilist d10, one per level. A 2024 Long Rest refills all of them. */
export const HIT_DICE_MAX = 9;
/** Gary can hold one creature per free hand. */
export const MAX_GRAPPLES = 2;
/** Swagger Streak adds 1d10 to a failed Str/Dex/Con/Cha check. */
export const SWAGGER_ABILITIES = new Set<Ability>(["str", "dex", "con", "cha"]);

export function emptyConditions(): ConditionFlags {
  return Object.fromEntries(CONDITION_DEFS.map((c) => [c.id, false])) as ConditionFlags;
}

export const DEFAULT_SHEET: Sheet = {
  moxie: MOXIE_MAX,
  hp: DEFAULT_GARY.hpMax,
  tempHp: 0,
  digDeep: true,
  digDeepActive: false,
  bloodiedUnbowed: true,
  swagger: true,
  guardedMind: true,
  downButNotOut: true,
  grappleCount: 0,
  conditions: emptyConditions(),
  exhaustion: 0,
  hitDice: HIT_DICE_MAX,
  deathSuccesses: 0,
  deathFailures: 0,
  stable: false,
  buffs: [],
  swings: [],
  turn: FRESH_TURN,
  crit: false,
};

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function normalizeSheet(
  raw: Partial<Sheet> & { holdingGrapple?: boolean },
): Sheet {
  const { holdingGrapple, ...saved } = raw;
  const count = raw.grappleCount ?? Number(holdingGrapple === true);
  const sheet = {
    ...DEFAULT_SHEET,
    ...saved,
    moxie: clamp(Math.trunc(raw.moxie ?? MOXIE_MAX), 0, MOXIE_MAX),
    tempHp: Math.max(0, raw.tempHp ?? 0),
    turn: normalizeTurn(raw.turn),
    crit: raw.crit === true,
    conditions: { ...emptyConditions(), ...(raw.conditions ?? {}) },
    exhaustion: clamp(raw.exhaustion ?? 0, 0, 6),
    guardedMind: raw.guardedMind ?? true,
    downButNotOut: raw.downButNotOut ?? true,
    grappleCount: Number.isFinite(count) ? clamp(Math.trunc(count), 0, MAX_GRAPPLES) : 0,
    hitDice: clamp(raw.hitDice ?? HIT_DICE_MAX, 0, HIT_DICE_MAX),
    deathSuccesses: clamp(raw.deathSuccesses ?? 0, 0, 3),
    deathFailures: clamp(raw.deathFailures ?? 0, 0, 3),
    stable: raw.stable ?? false,
    buffs: normalizeBuffs(raw.buffs),
    swings: normalizeSwings(raw.swings),
  };
  if (!canHoldGrapple(sheet)) sheet.grappleCount = 0;
  if (!sheet.grappleCount || sheet.turn.lockRoll || hasTurnActivity(sheet))
    delete sheet.turn.lockReady;
  if (
    typeof sheet.initiative?.id !== "string" ||
    !Number.isSafeInteger(sheet.initiative.total)
  ) {
    delete sheet.initiative;
  }
  if (!validStats(sheet.session)) delete sheet.session;
  return sheet;
}

export function canHoldGrapple(sheet: Sheet) {
  return (
    sheet.hp > 0 &&
    !diedOf(sheet) &&
    !INCAPACITATING_CONDITIONS.some((id) => sheet.conditions[id])
  );
}

/** Record a failed save once per hit. An escape frees a hand, not the old hit. */
export function grappleOnHit(sheet: Sheet, id: string): Sheet {
  const strike = sheet.swings.find((swing) => swing.id === id);
  if (
    strike?.call !== "hit" ||
    strike.grappled ||
    strike.targetHeld ||
    sheet.grappleCount >= MAX_GRAPPLES ||
    !canHoldGrapple(sheet)
  )
    return sheet;
  return {
    ...sheet,
    grappleCount: sheet.grappleCount + 1,
    swings: sheet.swings.map((swing) =>
      swing === strike ? { ...swing, grappled: true } : swing,
    ),
  };
}

/** Half cover applies once against creatures outside the grapple. */
export function meatShieldCover(sheet: Sheet) {
  return sheet.grappleCount > 0 ? 2 : 0;
}

/** Half cover only applies against attackers Gary isn't holding. */
export function armorClass(sheet: Sheet, gary: GaryStats) {
  const shield = acBonus(sheet.buffs);
  const base = gary.ac + shield;
  const cover = meatShieldCover(sheet);
  return { ...gary.acParts, shield, base, covered: cover ? base + cover : null };
}

export function activeConditions(sheet: Sheet) {
  return CONDITION_DEFS.filter((c) => sheet.conditions?.[c.id]);
}

const SHEET_NUMBERS: [keyof Sheet, string][] = [
  ["hp", "HP"],
  ["tempHp", "Temp HP"],
  ["moxie", "Moxie"],
  ["grappleCount", "Grapples"],
  ["exhaustion", "Exhaustion"],
  ["hitDice", "Hit dice"],
  ["deathSuccesses", "Death successes"],
  ["deathFailures", "Death failures"],
];
const SHEET_FLAGS: [keyof Sheet, string, on: string, off: string][] = [
  ["digDeep", "Dig Deep", "restored", "used"],
  ["digDeepActive", "Dig Deep", "on", "off"],
  ["bloodiedUnbowed", "Unbowed", "ready", "used"],
  ["swagger", "Swagger", "ready", "used"],
  ["guardedMind", "Guarded Mind", "ready", "used"],
  ["downButNotOut", "Down But Not Out", "ready", "used"],
  ["crit", "Critical damage", "on", "off"],
  ["stable", "Death saves", "stable", "dying"],
];

export function hasTurnActivity({ turn, swings, crit }: Sheet) {
  return !!(
    turn.action ||
    turn.bonus ||
    turn.reaction ||
    turn.hardKnocks ||
    turn.push ||
    turn.haymaker ||
    turn.swagger ||
    turn.lockRoll ||
    turn.extraDamage ||
    turn.moxieSpent ||
    swings.length ||
    crit
  );
}

export function turnDamage({ turn, swings }: Sheet) {
  let dealt = turn.extraDamage ?? 0;
  let manual = 0;
  for (const { damage, tableTotal } of swings) {
    if (damage === "table") {
      if (tableTotal == null) manual++;
      else dealt += tableTotal;
    } else if (damage) dealt += Math.max(0, damage.total);
  }
  return { dealt, manual };
}

/** Plain-language summary of one sheet change, for the undo timeline. */
export function describeSheetChange(prev: Sheet, next: Sheet): Change {
  const parts: string[] = [];
  const keys: string[] = [];
  if (prev.initiative?.id !== next.initiative?.id) {
    parts.push(next.initiative ? "Rolled initiative" : "Initiative cleared");
    keys.push("initiative");
  }
  for (const [k, label] of SHEET_NUMBERS) {
    if (prev[k] !== next[k]) {
      parts.push(`${label} ${prev[k]} → ${next[k]}`);
      keys.push(k);
    }
  }
  for (const [k, label, on, off] of SHEET_FLAGS) {
    if (prev[k] !== next[k]) {
      parts.push(`${label} ${next[k] ? on : off}`);
      keys.push(k);
    }
  }
  for (const c of CONDITION_DEFS) {
    if (!!prev.conditions[c.id] !== !!next.conditions[c.id]) {
      parts.push(`${c.label} ${next.conditions[c.id] ? "on" : "off"}`);
      keys.push(c.id);
    }
  }
  const buffChange = describeBuffs(prev.buffs ?? [], next.buffs ?? []);
  if (buffChange) {
    parts.push(buffChange);
    keys.push("buffs");
  }
  const before = prev.turn;
  const after = next.turn;
  for (const part of ["action", "bonus", "reaction"] as const) {
    if (before[part] !== after[part]) {
      parts.push(`${economyLabel(part)} ${after[part] ? "used" : "ready"}`);
      keys.push(part);
    }
  }
  for (const [key, label] of [
    ["hardKnocks", "Hard Knocks"],
    ["push", "Tavern push"],
    ["haymaker", "Haymaker"],
    ["swagger", "Swagger"],
  ] as const) {
    if (before[key] !== after[key]) {
      const pending = key === "haymaker" || key === "swagger";
      parts.push(
        `${label} ${pending ? (after[key] ? "pending" : "resolved") : after[key] ? "used" : "ready"}`,
      );
      keys.push(`turn-${key}`);
    }
  }
  const extraDamage = (after.extraDamage ?? 0) - (before.extraDamage ?? 0);
  if (extraDamage > 0) {
    parts.push(`Damage ${extraDamage}`);
    keys.push("extra-damage");
  } else if (
    (before.extraDamage || before.moxieSpent) &&
    !after.extraDamage &&
    !after.moxieSpent &&
    !prev.swings.length
  ) {
    parts.push("Reset turn");
    keys.push("turn-reset");
  }
  const prevSwings = prev.swings ?? [];
  const nextSwings = next.swings ?? [];
  if (prevSwings.length !== nextSwings.length) {
    if (nextSwings.length === 0) parts.push("Reset turn");
    else if (nextSwings.length > prevSwings.length) {
      const added = nextSwings[nextSwings.length - 1];
      parts.push(added?.spends ? "First attack" : "Extra attack");
    } else parts.push("Attack roll removed");
    keys.push(`swings:${nextSwings.length}:${nextSwings.at(-1)?.id ?? "clear"}`);
  }
  if (prevSwings.length === nextSwings.length) {
    for (const [i, swing] of nextSwings.entries()) {
      const before = prevSwings[i];
      if (swing.damage && !before?.damage && swing.tableTotal == null) {
        parts.push(
          swing.damage === "table" ? "Damage at table" : `Damage ${swing.damage.total}`,
        );
        keys.push(`damage:${swing.id}`);
      }
      if (swing.tableTotal !== before?.tableTotal) {
        parts.push(
          swing.tableTotal == null
            ? "Table total cleared"
            : `Table damage ${swing.tableTotal}`,
        );
        keys.push(`table-total:${swing.id}`);
      }
      if (swing.shoved && !before?.shoved) {
        parts.push("Shove");
        keys.push(`shove:${swing.id}`);
      }
      if (
        swing.critical !== before?.critical &&
        !swing.damage &&
        prev.crit === next.crit
      ) {
        parts.push(swing.critical ? "Critical hit" : "Normal hit");
        keys.push(`critical:${swing.id}`);
      }
    }
    const called = nextSwings.find(
      (swing, index) => swing.call !== prevSwings[index]?.call,
    );
    if (called) {
      parts.push(called.call === "hit" ? "Attack hit" : "Attack missed");
      keys.push(`call:${called.id}`);
    }
  }
  if (!parts.length && JSON.stringify(prev.session) !== JSON.stringify(next.session))
    return {
      label: next.session
        ? prev.session
          ? "Session tally"
          : "Start session"
        : "End session",
    };
  if (parts.length === 0) return null;
  const label =
    parts.length > 3
      ? `${parts.slice(0, 3).join(", ")} +${parts.length - 3} more`
      : parts.join(", ");
  return { label, key: keys.join("|") };
}

/** Re-using Dig Deep costs 1 Exhaustion; reaching level 6 kills Gary. */
export function canDigDeepAgain(exhaustion: number) {
  return exhaustion + 1 < EXHAUSTION_DEATH;
}

export function digDeepAgainNote(exhaustion: number) {
  return canDigDeepAgain(exhaustion)
    ? `again costs 1 Exhaustion (→ ${exhaustion + 1}).`
    : `again would be Exhaustion ${EXHAUSTION_DEATH}: Gary dies. Don’t.`;
}

/** Dig Deep ignores Exhaustion below 6. Level 6 is still death. */
export function exhaustionForEffects(sheet: Sheet) {
  const level = sheet.exhaustion ?? 0;
  if (sheet.digDeepActive && level < EXHAUSTION_DEATH) return 0;
  return level;
}

export function diedOf(sheet: Sheet): "exhaustion" | "saves" | null {
  if ((sheet.exhaustion ?? 0) >= EXHAUSTION_DEATH) return "exhaustion";
  if ((sheet.deathFailures ?? 0) >= 3) return "saves";
  return null;
}

/** At 0 HP Gary is Unconscious even if that condition box is off. */
export function effectsFor(
  sheet: Sheet,
  gary: GaryStats,
  target?: AttackTarget,
): ConditionEffects {
  const conditions =
    sheet.hp <= 0
      ? { ...sheet.conditions, unconscious: true as const }
      : sheet.conditions;
  const effects = computeConditionEffects(
    conditions,
    exhaustionForEffects(sheet),
    gary.speed,
    target,
  );
  if (diedOf(sheet)) return { ...effects, dead: true };
  return effects;
}

/** Healing that raises HP off 0 ends the death saves and the unconsciousness. */
export function wake(sheet: Sheet, hp: number): Sheet {
  if (sheet.hp > 0 || hp <= 0) return { ...sheet, hp };
  return {
    ...sheet,
    hp,
    deathSuccesses: 0,
    deathFailures: 0,
    stable: false,
    conditions: { ...sheet.conditions, unconscious: false },
  };
}

export function isBloodied(hp: number, gary: GaryStats) {
  return hp > 0 && hp <= gary.bloodiedAt;
}
