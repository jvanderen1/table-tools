import { type RollEffect } from "../rules/conditions";
import { type ActiveBuff, buffName } from "../rules/buffs";
import { reasonText, signed } from "../rules/format";
import { useGary } from "../rules/stats";

export function AttackBreakdown({
  effect,
  mode,
  penalty,
  dice,
  grappler,
}: {
  effect: RollEffect;
  mode: RollEffect["roll"];
  penalty: number;
  dice: ActiveBuff[];
  grappler: boolean;
}) {
  const gary = useGary();
  const gear = gary.attack - gary.mods.str - gary.proficiency;
  const parts = [
    ["Strength", signed(gary.mods.str)],
    ["Proficiency", signed(gary.proficiency)],
    ...(gear ? [["Equipped gear", signed(gear)]] : []),
    ...(penalty ? [["Exhaustion", signed(-penalty)]] : []),
    ...dice.map((d) => [buffName(d), "+1d" + d.die]),
  ];
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-baseline justify-between gap-2 text-lg font-semibold text-gold-soft">
        <span>
          {mode === "normal"
            ? "Normal roll"
            : mode === "advantage"
              ? "Advantage"
              : "Disadvantage"}
        </span>
        <span className="text-right tabular-nums">
          {signed(gary.attack - penalty)}
          {dice.map((d) => " + d" + d.die).join("")}
        </span>
      </div>
      <dl className="divide-y divide-line">
        {parts.map(([label, value]) => (
          <div key={label} className="flex justify-between py-2">
            <dt>{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {grappler && (
        <p className="text-muted">Grappled gives no penalty against your grappler.</p>
      )}
      {effect.advantage.length > 0 && (
        <p>
          <strong className="text-verdant">Advantage</strong> ·{" "}
          {reasonText(effect.advantage)}
        </p>
      )}
      {effect.disadvantage.length > 0 && (
        <p>
          <strong className="text-crimson-soft">Disadvantage</strong> ·{" "}
          {reasonText(effect.disadvantage)}
        </p>
      )}
      {mode === "normal" &&
        effect.advantage.length > 0 &&
        effect.disadvantage.length > 0 && (
          <p>Advantage and disadvantage cancel. Roll one d20.</p>
        )}
    </div>
  );
}
