import { type ConditionId } from "./conditions";
import { activeConditions, diedOf, exhaustionForEffects, type Sheet } from "./sheet";

export type Stance =
  | "ready"
  | "bloodied"
  | "down"
  | "guard"
  | "dazed"
  | "stone"
  | "sick"
  | "wary"
  | "bound"
  | "charmed"
  | "hidden"
  | "blind"
  | "listening";
export type Reaction =
  | "punch"
  | "brace"
  | "grapple"
  | "hurt"
  | "recover"
  | "rally"
  | "stagger"
  | "fall"
  | "miss";

const conditions: Record<ConditionId, Stance> = {
  unconscious: "down",
  petrified: "stone",
  paralyzed: "stone",
  stunned: "dazed",
  incapacitated: "dazed",
  poisoned: "sick",
  blinded: "blind",
  frightened: "wary",
  restrained: "bound",
  grappled: "bound",
  prone: "bloodied",
  charmed: "charmed",
  invisible: "hidden",
  deafened: "listening",
};

export function stanceFor(sheet: Sheet, bloodiedAt: number): Stance {
  if (diedOf(sheet) || sheet.hp === 0) return "down";
  for (const id of Object.keys(conditions) as ConditionId[]) {
    if (sheet.conditions[id]) return conditions[id];
  }
  if (sheet.hp <= bloodiedAt || exhaustionForEffects(sheet) > 0) return "bloodied";
  if (sheet.grappleCount || sheet.digDeepActive) return "guard";
  return "ready";
}

export function stanceLabel(sheet: Sheet, bloodiedAt: number) {
  if (diedOf(sheet)) return "Dead";
  if (sheet.hp === 0) return sheet.stable ? "Stable · Unconscious" : "Unconscious";
  const active: string[] = activeConditions(sheet).map((c) => c.label);
  if (sheet.hp <= bloodiedAt) active.push("Bloodied");
  if (sheet.exhaustion) active.push(`Exhaustion ${sheet.exhaustion}`);
  if (sheet.grappleCount)
    active.push(
      `Holding ${sheet.grappleCount} ${sheet.grappleCount === 1 ? "enemy" : "enemies"}`,
    );
  if (sheet.digDeepActive) active.push("Dig Deep");
  return active.join(" · ") || "Ready to fight";
}

// Another move can interrupt a strike before the player calls its result.
export function changedStrike(before: Sheet, after: Sheet) {
  return after.swings.findLastIndex((swing, index) => {
    const old = before.swings[index];
    return (
      !old ||
      swing.id !== old.id ||
      swing.call !== old.call ||
      swing.shoved !== old.shoved
    );
  });
}

/** Pick one response for a complete sheet edit. Never reveal a hidden die result. */
export function reactionFor(
  before: Sheet,
  after: Sheet,
  label?: string,
  strike = changedStrike(before, after),
): Reaction | null {
  if (diedOf(after) || after.hp === 0 || after.conditions.unconscious) {
    return before.hp > 0 && !diedOf(before) && !before.conditions.unconscious
      ? "fall"
      : null;
  }
  if (after.conditions.petrified || after.conditions.paralyzed)
    return before.conditions.petrified || before.conditions.paralyzed ? null : "stagger";
  if (label === "Long rest complete" || label === "Short rest complete") return "recover";
  if (!before.hp || diedOf(before) || before.conditions.unconscious) return "recover";
  const gained = activeConditions(after).find((c) => !before.conditions[c.id]);
  if (gained || after.exhaustion > before.exhaustion) return "stagger";
  if (after.hp < before.hp || (after.tempHp < before.tempHp && after.hp === before.hp))
    return "hurt";
  if (
    after.hp > before.hp ||
    after.tempHp > before.tempHp ||
    after.exhaustion < before.exhaustion ||
    activeConditions(before).some((c) => !after.conditions[c.id])
  )
    return "recover";
  if (after.grappleCount > before.grappleCount) return "grapple";
  const swing = after.swings[strike];
  const last = before.swings[strike];
  if (swing && swing.id !== last?.id) return "punch";
  if (swing?.call && swing.call !== last?.call)
    return swing.call === "miss" ? "miss" : "punch";
  if (swing?.shoved && !last?.shoved) return "grapple";
  if (
    (after.digDeepActive && !before.digDeepActive) ||
    (after.turn.haymaker && !before.turn.haymaker)
  )
    return "rally";
  if (after.moxie < before.moxie || (after.turn.reaction && !before.turn.reaction))
    return "brace";
  if (after.moxie > before.moxie) return "rally";
  return null;
}
