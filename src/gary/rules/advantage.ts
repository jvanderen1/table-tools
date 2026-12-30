import { grantsAdvantage, rollMode, type ActiveBuff, type RollKind } from "./buffs";
import type { Ability, RollEffect } from "./conditions";
import { withEdge } from "./d20";
import { reasonText } from "./format";
import type { RollEdge } from "./rollLog";

/** Only the visible Strike knows which creature and one-roll modifiers apply.
 * null means the roll is already committed, undefined means no active strike. */
export type StrikePreview =
  { mode: RollEffect["roll"]; bonus: number; extra: string } | null | undefined;

export function edgeFrame(edge: RollEdge) {
  if (edge === "advantage") {
    return "border-verdant bg-verdant/15 text-verdant shadow-[0_0_18px_-6px_var(--color-verdant)]";
  }
  if (edge === "disadvantage") {
    return "border-crimson bg-crimson/20 text-crimson-soft shadow-[0_0_18px_-6px_var(--color-crimson)]";
  }
  return "border-line text-ink";
}

/** Condition advantage, plus an armed ally buff, plus the switch on this control. */
export function effectWithBuff(
  effect: RollEffect,
  buffs: ActiveBuff[] | undefined,
  kind: RollKind,
  ability?: Ability,
): RollEffect {
  if (!buffs || !grantsAdvantage(buffs, kind, ability)) return effect;
  return { ...effect, advantage: [...effect.advantage, { label: "Ally advantage" }] };
}

export function shownMode(effect: RollEffect, manual: RollEdge): RollEffect["roll"] {
  return rollMode(withEdge(effect, manual), false);
}

export function modeNote(effect: RollEffect, manual: RollEdge): string {
  const combined = withEdge(effect, manual);
  const mode = rollMode(combined, false);
  if (mode === "advantage") return `Advantage: ${reasonText(combined.advantage)}`;
  if (mode === "disadvantage")
    return `Disadvantage: ${reasonText(combined.disadvantage)}`;
  if (combined.advantage.length > 0 && combined.disadvantage.length > 0) {
    return "Advantage and disadvantage cancel";
  }
  return "";
}
