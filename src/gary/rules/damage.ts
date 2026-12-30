/**
 * How a typed hit becomes hit points: resistance, temporary HP,
 * massive damage, and death saves.
 */

import { wake, type Sheet } from "./sheet";

export const DAMAGE_TYPES = [
  "bludgeoning",
  "piercing",
  "slashing",
  "acid",
  "cold",
  "fire",
  "force",
  "lightning",
  "necrotic",
  "poison",
  "psychic",
  "radiant",
  "thunder",
] as const;

export type DamageType = (typeof DAMAGE_TYPES)[number];
export type Effectiveness = "auto" | "normal" | "resistant" | "immune" | "vulnerable";

export function isWeaponPhysical(type: DamageType) {
  return type === "bludgeoning" || type === "piercing" || type === "slashing";
}

/** Dig Deep covers all bludgeoning, piercing, and slashing. Petrified covers everything. */
export function autoResistReason(
  sheet: Sheet,
  type: DamageType,
  _magical: boolean,
): string | null {
  if (sheet.conditions.petrified) return "Petrified";
  if (sheet.digDeepActive && isWeaponPhysical(type)) return "Dig Deep";
  return null;
}

export function resolveEffectiveness(
  type: DamageType,
  sheet: Sheet,
  mode: Effectiveness,
  magical: boolean,
): Exclude<Effectiveness, "auto"> {
  if (mode !== "auto") return mode;
  return autoResistReason(sheet, type, magical) ? "resistant" : "normal";
}

export function modifyDamage(raw: number, eff: Exclude<Effectiveness, "auto">): number {
  if (eff === "immune") return 0;
  if (eff === "resistant") return Math.floor(raw / 2);
  if (eff === "vulnerable") return raw * 2;
  return raw;
}

export function applyIncomingDamage(
  hp: number,
  tempHp: number,
  finalDamage: number,
): { hp: number; tempHp: number; absorbedByTemp: number; toHp: number } {
  let remaining = finalDamage;
  let nextTemp = tempHp;
  let absorbedByTemp = 0;
  if (nextTemp > 0 && remaining > 0) {
    absorbedByTemp = Math.min(nextTemp, remaining);
    nextTemp -= absorbedByTemp;
    remaining -= absorbedByTemp;
  }
  return {
    hp: Math.max(0, hp - remaining),
    tempHp: nextTemp,
    absorbedByTemp,
    toHp: remaining,
  };
}

export type HitLanding = {
  hp: number;
  tempHp: number;
  absorbedByTemp: number;
  toHp: number;
  /** Damage that reached HP is at least his maximum. */
  massive: boolean;
  /** Failures added for a hit while already at 0. Massive damage does not use this. */
  failuresAdded: number;
};

/** Numbers for the note, taken from the sheet the button saw. */
export function previewHit(
  sheet: Pick<Sheet, "hp" | "tempHp" | "deathFailures">,
  finalDamage: number,
  hpMax: number,
  critWhileDown: boolean,
): HitLanding {
  const after = applyIncomingDamage(sheet.hp, sheet.tempHp, finalDamage);
  const massive = after.toHp >= hpMax && after.toHp > 0;
  const alreadyDown = sheet.hp <= 0;
  const failuresAdded =
    finalDamage > 0 &&
    after.hp === 0 &&
    !massive &&
    alreadyDown &&
    sheet.deathFailures < 3
      ? critWhileDown
        ? 2
        : 1
      : 0;
  return { ...after, massive, failuresAdded };
}

/** Write a landing onto the latest sheet. A hit that leaves him up clears nothing extra. */
export function commitHit(sheet: Sheet, landing: HitLanding): Sheet {
  if (landing.toHp === 0 && landing.absorbedByTemp === 0) return sheet;
  const next: Sheet = { ...sheet, hp: landing.hp, tempHp: landing.tempHp };
  if (landing.hp > 0) return wake(next, landing.hp);
  next.conditions = { ...sheet.conditions, unconscious: true };
  if (landing.massive) {
    return { ...next, deathFailures: 3, stable: false };
  }
  if (landing.failuresAdded > 0) {
    const base = sheet.stable ? 0 : sheet.deathFailures;
    return {
      ...next,
      stable: false,
      deathSuccesses: sheet.stable ? 0 : sheet.deathSuccesses,
      deathFailures: Math.min(3, base + landing.failuresAdded),
    };
  }
  return next;
}

export type DeathTally = {
  successes: number;
  failures: number;
  stable: boolean;
};

/**
 * Count one death save. A natural 20 does not add a success;
 * the caller wakes him at 1 HP instead.
 */
export function deathSaveTally(
  successes: number,
  failures: number,
  face: number,
  total: number,
): DeathTally {
  if (face === 20) return { successes: 0, failures: 0, stable: false };
  const passed = total >= 10;
  const addSuccess = passed ? 1 : 0;
  const addFailure = face === 1 ? 2 : passed ? 0 : 1;
  const nextSuccesses = Math.min(3, successes + addSuccess);
  const nextFailures = Math.min(3, failures + addFailure);
  return {
    successes: nextSuccesses,
    failures: nextFailures,
    stable: nextSuccesses >= 3 && nextFailures < 3,
  };
}

/** Apply one counted save. A natural 20 wakes him and clears the track. */
export function applyDeathSave(sheet: Sheet, face: number, total: number): Sheet {
  if (face === 20) return wake(sheet, Math.max(sheet.hp, 1));
  const tally = deathSaveTally(sheet.deathSuccesses, sheet.deathFailures, face, total);
  return {
    ...sheet,
    deathSuccesses: tally.successes,
    deathFailures: tally.failures,
    stable: tally.stable,
    conditions: { ...sheet.conditions, unconscious: true },
  };
}
