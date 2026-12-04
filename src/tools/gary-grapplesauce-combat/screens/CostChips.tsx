import { Chip, type ChipTone } from "../../../ui";
import { spendChip, type CostChip } from "../rules/cost";

export function CostChips({ labels }: { labels: Array<string | CostChip> }) {
  const chips = labels.map((item) =>
    typeof item === "string"
      ? { label: item, tone: spendChip(item) ? ("spend" as const) : ("plain" as const) }
      : item,
  );
  return (
    <span className="flex shrink-0 flex-nowrap items-center gap-1">
      {chips.map((chip) => (
        <Chip key={chip.label} tone={chip.tone as ChipTone}>
          {chip.label}
        </Chip>
      ))}
    </span>
  );
}
