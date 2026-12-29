import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import {
  ACTIONS,
  ruleBits,
  type ActionPart,
  type CustomAction,
  type GameAction,
} from "../rules/actions";
import { CostChips } from "./CostChips";
import { actionChips, type UsageSheet } from "../rules/cost";
import { Button, Eyebrow, Stack, Text, fieldClass } from "../../../ui";
import { onIntent } from "../../../lib/pages";
import { Explain } from "./Tip";

const BROWSER_PARTS: { id: ActionPart; label: string }[] = [
  { id: "action", label: "Action" },
  { id: "bonus", label: "Bonus" },
  { id: "reaction", label: "Reaction" },
  { id: "free", label: "Anytime" },
];

/** Grouped list of everything Gary can do, on the Play tab. */
export function ActionBrowser({
  customActions,
  sheet,
  onPick,
  onEdit,
  prepareEditor,
}: {
  customActions: CustomAction[];
  sheet: UsageSheet;
  onPick: (action: GameAction | CustomAction) => void;
  onEdit: () => void;
  prepareEditor: () => void;
}) {
  const [search, setSearch] = useState("");
  const items = [...ACTIONS, ...customActions].filter((action) =>
    action.name.toLowerCase().includes(search.toLowerCase().trim()),
  );
  return (
    <Stack gap={12}>
      <input
        type="search"
        className={fieldClass}
        aria-label="Find a move"
        placeholder="Find a move"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {items.length === 0 && <Text>No moves match that name.</Text>}
      {BROWSER_PARTS.map((part) => {
        const matches = items.filter((action) => action.part === part.id);
        if (!matches.length) return null;
        return (
          <Stack key={part.id} gap={0}>
            <Eyebrow>{part.label}</Eyebrow>
            {matches.map((action) => (
              <div key={action.id} className="flex items-center border-b border-line">
                <button
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-2 text-left text-sm font-semibold hover:bg-raised"
                  onClick={() => onPick(action)}
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-1">
                    <span className="wrap-anywhere">{action.name}</span>
                    <CostChips labels={actionChips(action, sheet)} />
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                </button>
                <Explain
                  label={action.name}
                  text={ruleBits(action)
                    .map((bit) => `${bit.label}. ${bit.text}`)
                    .join("\n")}
                  iconOnly
                />
              </div>
            ))}
          </Stack>
        );
      })}
      <Button icon={Plus} {...onIntent(prepareEditor)} onClick={onEdit}>
        Manage moves and playbooks
      </Button>
    </Stack>
  );
}
