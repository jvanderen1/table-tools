import { ChevronsDown, ChevronsUp, Minus } from "lucide-react";
import { cx } from "../../../lib/cx";
import { useRollLog } from "../rules/rollLog";

const EDGE_OPTIONS = [
  { id: "disadvantage", label: "Disadvantage", icon: ChevronsDown },
  { id: "normal", label: "Straight", icon: Minus },
  { id: "advantage", label: "Advantage", icon: ChevronsUp },
] as const;

/** Three-way switch for one d20. Each control keeps its own setting. */
export function EdgeSwitch({
  id,
  label,
  compact = false,
}: {
  id: string;
  label: string;
  compact?: boolean;
}) {
  const { edgeFor, setEdge } = useRollLog();
  const edge = edgeFor(id);
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(
        "inline-flex shrink-0 rounded-md bg-void/45",
        compact ? "h-6" : "h-7",
      )}
    >
      {EDGE_OPTIONS.map((option, index) => {
        const selected = edge === option.id;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            aria-label={option.label}
            title={option.label}
            className={cx(
              "group relative grid place-items-center",
              compact ? "w-6" : "w-7",
              index === 0 && "rounded-l-md",
              index === EDGE_OPTIONS.length - 1 && "rounded-r-md",
              selected && option.id === "advantage" && "bg-verdant/30 text-verdant",
              selected &&
                option.id === "disadvantage" &&
                "bg-crimson/40 text-crimson-soft",
              selected && option.id === "normal" && "bg-surface text-ink",
              !selected && "text-faint hover:text-ink",
            )}
            onClick={() => setEdge(id, option.id)}
          >
            <Icon className={compact ? "size-3" : "size-3.5"} aria-hidden />
            <span className="pointer-events-none absolute bottom-[calc(100%+4px)] left-1/2 z-20 hidden -translate-x-1/2 rounded bg-surface px-1.5 py-0.5 text-[0.65rem] font-medium whitespace-nowrap text-ink shadow group-hover:block group-focus-visible:block">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
