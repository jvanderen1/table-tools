/**
 * Spells and buffs other people put on Gary. They are not conditions:
 * Guidance is one ability check, Bless stays until someone drops it.
 */

import { type Ability, type Roll, type RollEffect } from "./conditions";

export type BuffKind =
  "guidance" | "resistance" | "bless" | "bardic" | "advantage" | "shield";

/** What kind of d20 is about to be rolled. Initiative is a Dexterity check. */
export type RollKind = "check" | "save" | "attack" | "initiative";

export type ActiveBuff = {
  id: string;
  kind: BuffKind;
  /** Sides of the bonus die. Shield stores the AC bonus. Advantage stores 0. */
  die: number;
  ability?: Ability;
  /** once = the next matching roll uses it and clears it. stay = until removed. */
  duration: "once" | "stay";
  /** Paused buffs stay on the sheet and do not change the next roll. */
  armed: boolean;
};

export type BonusDie = {
  buffId: string;
  label: string;
  sides: number;
  face: number;
};

const KINDS = new Set<BuffKind>([
  "guidance",
  "resistance",
  "bless",
  "bardic",
  "advantage",
  "shield",
]);

const ABILITY = new Set<Ability>(["str", "dex", "con", "int", "wis", "cha"]);

const ABILITY_LABEL: Record<Ability, string> = {
  str: "Str",
  dex: "Dex",
  con: "Con",
  int: "Int",
  wis: "Wis",
  cha: "Cha",
};

let buffSerial = 0;

export function makeBuff(
  kind: BuffKind,
  extra?: { die?: number; ability?: Ability },
): ActiveBuff {
  buffSerial += 1;
  const die =
    kind === "bardic"
      ? (extra?.die ?? 8)
      : kind === "shield"
        ? 2
        : kind === "advantage"
          ? 0
          : 4;
  return {
    id: `buff-${Date.now().toString(36)}-${buffSerial.toString(36)}`,
    kind,
    die,
    ability: kind === "advantage" ? (extra?.ability ?? "str") : undefined,
    duration:
      kind === "guidance" || kind === "resistance" || kind === "bardic" ? "once" : "stay",
    armed: true,
  };
}

export function buffName(buff: ActiveBuff): string {
  switch (buff.kind) {
    case "guidance":
      return "Guidance";
    case "resistance":
      return "Resistance";
    case "bless":
      return "Bless";
    case "bardic":
      return `Bardic d${buff.die}`;
    case "advantage":
      return `${ABILITY_LABEL[buff.ability ?? "str"]} advantage`;
    case "shield":
      return `Shield of Faith +${buff.die}`;
  }
}

export function buffRules(kind: BuffKind): string {
  switch (kind) {
    case "guidance":
      return "One ability check +1d4, then it drops off. Initiative counts: it is a Dexterity check. Pause it if the next check should not spend it.";
    case "resistance":
      return "One saving throw +1d4, then it drops off. Pause it to save the die for a different save.";
    case "bless":
      return "Each attack roll and saving throw +1d4 until you clear it. It does not add to ability checks.";
    case "bardic":
      return "One attack, check, or save adds the inspiration die, then it drops off. Pick the ally’s die size.";
    case "advantage":
      return "Advantage on checks with that ability until you clear it. One advantage and any disadvantage still cancel.";
    case "shield":
      return "+2 AC until you clear it.";
  }
}

/** One of each kind. Adding Guidance again replaces the old one. */
export function upsertBuff(buffs: ActiveBuff[], next: ActiveBuff): ActiveBuff[] {
  return [...buffs.filter((buff) => buff.kind !== next.kind), next];
}

export function removeBuff(buffs: ActiveBuff[], id: string): ActiveBuff[] {
  return buffs.filter((buff) => buff.id !== id);
}

export function setBuffArmed(
  buffs: ActiveBuff[],
  id: string,
  armed: boolean,
): ActiveBuff[] {
  return buffs.map((buff) => (buff.id === id ? { ...buff, armed } : buff));
}

export function normalizeBuffs(raw: unknown): ActiveBuff[] {
  if (!Array.isArray(raw)) return [];
  const buffs: ActiveBuff[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<ActiveBuff>;
    if (typeof row.id !== "string" || !row.kind || !KINDS.has(row.kind)) continue;
    const die =
      typeof row.die === "number" && row.die >= 0 && row.die <= 12 ? row.die : 4;
    buffs.push({
      id: row.id,
      kind: row.kind,
      die,
      ability:
        row.kind === "advantage" && row.ability && ABILITY.has(row.ability)
          ? row.ability
          : undefined,
      duration: row.duration === "stay" ? "stay" : "once",
      armed: row.armed !== false,
    });
  }
  return buffs;
}

export function acBonus(buffs: ActiveBuff[]): number {
  return buffs.reduce(
    (sum, buff) => (buff.kind === "shield" && buff.armed ? sum + buff.die : sum),
    0,
  );
}

export function describeBuffs(prev: ActiveBuff[], next: ActiveBuff[]): string | null {
  const added = next.filter((buff) => !prev.some((old) => old.id === buff.id));
  const removed = prev.filter((buff) => !next.some((item) => item.id === buff.id));
  const toggled = next.filter((buff) => {
    const old = prev.find((item) => item.id === buff.id);
    return old != null && old.armed !== buff.armed;
  });
  const parts = [
    ...added.map((buff) => `${buffName(buff)} on`),
    ...removed.map((buff) => `${buffName(buff)} off`),
    ...toggled.map((buff) => `${buffName(buff)} ${buff.armed ? "armed" : "paused"}`),
  ];
  if (parts.length === 0) return null;
  return parts.join(", ");
}

/** 2024: any advantage and any disadvantage cancel, no matter how many of each. */
export function rollMode(effect: RollEffect, extraAdvantage: boolean): Roll {
  const advantage = effect.advantage.length + (extraAdvantage ? 1 : 0);
  const disadvantage = effect.disadvantage.length;
  if (advantage > 0 && disadvantage > 0) return "normal";
  if (advantage > 0) return "advantage";
  if (disadvantage > 0) return "disadvantage";
  return "normal";
}

function applies(buff: ActiveBuff, kind: RollKind, ability?: Ability): boolean {
  if (!buff.armed) return false;
  switch (buff.kind) {
    case "guidance":
      return kind === "check" || kind === "initiative";
    case "resistance":
      return kind === "save";
    case "bless":
      return kind === "attack" || kind === "save";
    case "bardic":
      return (
        kind === "attack" || kind === "check" || kind === "save" || kind === "initiative"
      );
    case "advantage":
      return (
        (kind === "check" || kind === "initiative") && buff.ability === (ability ?? "str")
      );
    default:
      return false;
  }
}

export function grantsAdvantage(
  buffs: ActiveBuff[],
  kind: RollKind,
  ability?: Ability,
): boolean {
  return buffs.some((buff) => buff.kind === "advantage" && applies(buff, kind, ability));
}

/** Preview the same dice we would roll, without consuming one-use buffs. */
export function bonusDice(buffs: ActiveBuff[], kind: RollKind, ability?: Ability) {
  return buffs.filter(
    (buff) =>
      buff.kind !== "advantage" &&
      buff.kind !== "shield" &&
      buff.die >= 2 &&
      applies(buff, kind, ability),
  );
}

/**
 * Roll each matching bonus die, or read its physical face by ID. Returning
 * undefined leaves that bonus unused.
 * Once-buffs that were used leave the list. Pass `skipOnce` for a natural 1 or
 * natural 20 on an attack: those hit or miss on their own, so a one-shot die stays.
 */
export function takeBuffs(
  buffs: ActiveBuff[],
  kind: RollKind,
  ability: Ability | undefined,
  roll: (sides: number, id: string) => number | undefined,
  skipOnce = false,
): { dice: BonusDie[]; next: ActiveBuff[] } {
  const dice: BonusDie[] = [];
  const used = new Set<string>();
  for (const buff of bonusDice(buffs, kind, ability)) {
    if (buff.duration === "once" && skipOnce) continue;
    const face = roll(buff.die, buff.id);
    if (face === undefined) continue;
    dice.push({
      buffId: buff.id,
      label: buffName(buff),
      sides: buff.die,
      face,
    });
    if (buff.duration === "once") used.add(buff.id);
  }
  if (used.size === 0) return { dice, next: buffs };
  return { dice, next: buffs.filter((buff) => !used.has(buff.id)) };
}
