import { ChevronDown } from "lucide-react";
import { cx } from "../../../lib/cx";
import { useRollLog, type RollEdge } from "../rules/rollLog";
import type { RollEffect } from "../rules/conditions";
import { modeNote, shownMode } from "../rules/advantage";

const names = {
  normal: "Normal roll",
  advantage: "Advantage",
  disadvantage: "Disadvantage",
};
const shortNames = { normal: "Normal", advantage: "Adv", disadvantage: "Disadv" };

/** Show the effective mode. A manual source can cancel an automatic one. */
export function EdgeSwitch({
  id,
  label,
  effect,
  compact = false,
}: {
  id: string;
  label: string;
  effect?: RollEffect;
  compact?: boolean;
}) {
  const { edgeFor, setEdge } = useRollLog();
  const manual = edgeFor(id);
  const mode = effect ? shownMode(effect, manual) : manual;
  const reason = effect ? modeNote(effect, manual) : "";
  const natural = effect ? shownMode(effect, "normal") : "normal";
  return (
    <>
      {!compact && (
        <div
          role="group"
          aria-label={label + " roll mode"}
          className="hidden shrink-0 items-center gap-0.5 rounded-lg bg-void/60 p-0.5 sm:flex lg:hidden xl:flex"
          title={reason || undefined}
        >
          {(["normal", "advantage", "disadvantage"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={choice === manual}
              aria-label={
                choice === "normal" ? names[natural] + " (automatic)" : "Add " + choice
              }
              onClick={() => setEdge(id, choice)}
              className={cx(
                "min-h-11 min-w-11 rounded-md px-1.5 text-xs font-medium",
                manual === choice
                  ? "bg-raised text-gold-soft"
                  : "text-muted hover:text-ink",
              )}
            >
              {choice === "normal"
                ? natural === "normal"
                  ? "Auto"
                  : shortNames[natural] + " · Auto"
                : shortNames[choice]}
            </button>
          ))}
        </div>
      )}
      <label
        className={cx(
          "relative flex h-11 shrink-0 cursor-pointer items-center justify-between gap-0.5 rounded-md bg-void/60 px-1.5 text-[0.8125rem] font-medium",
          !compact && "sm:hidden lg:flex xl:hidden",
          compact ? "w-20 min-[380px]:w-[7.75rem]" : "w-[7.75rem]",
          mode === "advantage"
            ? "text-verdant"
            : mode === "disadvantage"
              ? "text-crimson-soft"
              : "text-ink",
          manual !== "normal" && "ring-1 ring-inset ring-gold/70",
          "focus-within:outline-2 focus-within:outline-gold",
        )}
        title={reason || undefined}
      >
        {compact && (
          <span aria-hidden className="min-[380px]:hidden">
            {shortNames[mode]}
          </span>
        )}
        <span aria-hidden className={compact ? "hidden min-[380px]:inline" : undefined}>
          {names[mode]}
        </span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
        <select
          className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
          aria-label={`${label} mode, ${names[mode]}${reason ? ". " + reason : ""}`}
          value={manual}
          onChange={(event) => setEdge(id, event.target.value as RollEdge)}
        >
          <option value="normal">{names[natural]} (automatic)</option>
          <option value="advantage">Add advantage</option>
          <option value="disadvantage">Add disadvantage</option>
        </select>
      </label>
    </>
  );
}
