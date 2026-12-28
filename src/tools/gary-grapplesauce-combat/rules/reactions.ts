import { INCAPACITATING_CONDITIONS, type ConditionId } from "./conditions";
import { activeConditions, diedOf, exhaustionForEffects, type Sheet } from "./sheet";

export type Stance =
  | "ready"
  | "bloodied"
  | "exhausted"
  | "down"
  | "dead"
  | "guard"
  | "dazed"
  | "stone"
  | "paralyzed"
  | "incapacitated"
  | "prone"
  | "grappled"
  | "sick"
  | "wary"
  | "bound"
  | "charmed"
  | "hidden"
  | "blind"
  | "listening";
export type GaryCondition = {
  stance: Stance;
  bloodied: boolean;
  exhaustion: number;
};
export type Reaction =
  | "settle"
  | "punch"
  | "brace"
  | "grapple"
  | "hurt"
  | "recover"
  | "rally"
  | "stagger"
  | "fall"
  | "miss";

// The first active condition determines the pose. Health and fatigue can
// still affect the face and breathing when the body needs a different pose.
const conditions: Record<ConditionId, Stance> = {
  unconscious: "down",
  petrified: "stone",
  paralyzed: "paralyzed",
  stunned: "dazed",
  incapacitated: "incapacitated",
  prone: "prone",
  restrained: "bound",
  grappled: "grappled",
  poisoned: "sick",
  blinded: "blind",
  frightened: "wary",
  charmed: "charmed",
  invisible: "hidden",
  deafened: "listening",
};
const priority = Object.keys(conditions) as ConditionId[];

export function conditionFor(sheet: Sheet, bloodiedAt: number): GaryCondition {
  const bloodied = sheet.hp > 0 && sheet.hp <= bloodiedAt;
  const exhaustion = exhaustionForEffects(sheet);
  const active = priority.find((id) => sheet.conditions[id]);
  let stance: Stance = "ready";
  if (diedOf(sheet)) stance = "dead";
  else if (sheet.hp <= 0) stance = "down";
  else if (active) stance = conditions[active];
  else if (exhaustion > 0) stance = "exhausted";
  else if (bloodied) stance = "bloodied";
  else if (sheet.grappleCount || sheet.digDeepActive) stance = "guard";
  return { stance, bloodied, exhaustion };
}

export function stanceFor(sheet: Sheet, bloodiedAt: number): Stance {
  return conditionFor(sheet, bloodiedAt).stance;
}

export function stanceLabel(sheet: Sheet, bloodiedAt: number) {
  const { stance, bloodied, exhaustion } = conditionFor(sheet, bloodiedAt);
  if (stance === "dead") return "Dead";
  if (sheet.hp <= 0) return sheet.stable ? "Stable · Unconscious" : "Unconscious";
  const active: string[] = activeConditions(sheet).map((c) => c.label);
  if (bloodied) active.push("Bloodied");
  if (sheet.exhaustion)
    active.push(`Exhaustion ${sheet.exhaustion}${exhaustion ? "" : " (ignored)"}`);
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

function down(sheet: Sheet) {
  return sheet.hp <= 0 || !!diedOf(sheet) || sheet.conditions.unconscious;
}

function incapacitated(sheet: Sheet) {
  return INCAPACITATING_CONDITIONS.some((id) => sheet.conditions[id]);
}

/** Pick one response for a complete sheet edit. The viewer waits for the dice to land. */
export function reactionFor(
  before: Sheet,
  after: Sheet,
  label?: string,
  strike = changedStrike(before, after),
): Reaction | null {
  if (down(after)) return down(before) ? null : "fall";
  if (incapacitated(after))
    return down(before) || incapacitated(before) ? null : "stagger";
  if (label === "Long rest complete" || label === "Short rest complete") return "recover";
  if (down(before)) return "recover";
  const gained = activeConditions(after).find((c) => !before.conditions[c.id]);
  const exhaustionChange = exhaustionForEffects(after) - exhaustionForEffects(before);
  if (gained || exhaustionChange > 0) return "stagger";
  if (after.hp < before.hp || (after.tempHp < before.tempHp && after.hp === before.hp))
    return "hurt";
  if (
    after.hp > before.hp ||
    after.tempHp > before.tempHp ||
    (exhaustionChange < 0 && !after.digDeepActive) ||
    activeConditions(before).some((c) => !after.conditions[c.id])
  )
    return "recover";
  if (after.grappleCount > before.grappleCount) return "grapple";
  const swing = after.swings[strike];
  const last = before.swings[strike];
  if (swing && (swing.id !== last?.id || swing.call !== last.call)) {
    // Starting a paid strike can also spend Moxie or a reaction. Neither is
    // an outcome, so stay in guard until the player or the dice decide it.
    if (!swing.call) return null;
    return swing.call === "miss" ? "miss" : "punch";
  }
  if (swing?.shoved && !last?.shoved) return "grapple";
  // A standalone Haymaker has no swing. Resetting the turn clears it too.
  if (label === "Haymaker hit") return "punch";
  if (label === "Haymaker missed") return "miss";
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
