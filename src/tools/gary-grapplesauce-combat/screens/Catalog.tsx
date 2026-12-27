import { useState } from "react";
import { BookOpen, ChevronRight, Plus, Trash2 } from "lucide-react";
import {
  ACTION_PARTS,
  ACTIONS,
  PART_LABEL,
  ruleBits,
  type ActionPart,
  type CustomAction,
  type GameAction,
} from "../rules/actions";
import { PLAYBOOKS, type CustomPlaybook, type PlaybookWhen } from "../rules/playbooks";
import { CostChips } from "./CostChips";
import { actionChips, type UsageSheet } from "../rules/cost";
import { Button, Drawer, Eyebrow, Stack, Text, fieldClass } from "../../../ui";
import { Explain } from "./Tip";
import { Select } from "./fields";

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const WHEN: { id: PlaybookWhen; label: string }[] = [
  { id: "turn", label: "My turn" },
  { id: "reaction", label: "Reaction" },
  { id: "check", label: "Failed roll" },
];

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
}: {
  customActions: CustomAction[];
  sheet: UsageSheet;
  onPick: (action: GameAction | CustomAction) => void;
  onEdit: () => void;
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
      <Button icon={Plus} onClick={onEdit}>
        Manage moves and playbooks
      </Button>
    </Stack>
  );
}

export function ActionCatalog({
  open,
  onClose,
  customActions,
  setCustomActions,
  customPlaybooks,
  setCustomPlaybooks,
  sheet,
}: {
  open: boolean;
  onClose: () => void;
  customActions: CustomAction[];
  setCustomActions: (
    next: CustomAction[] | ((prev: CustomAction[]) => CustomAction[]),
  ) => void;
  customPlaybooks: CustomPlaybook[];
  setCustomPlaybooks: (
    next: CustomPlaybook[] | ((prev: CustomPlaybook[]) => CustomPlaybook[]),
  ) => void;
  sheet?: UsageSheet;
}) {
  const [name, setName] = useState("");
  const [part, setPart] = useState<ActionPart>("action");
  const [summary, setSummary] = useState("");
  const [moxie, setMoxie] = useState("0");
  const [bookTitle, setBookTitle] = useState("");
  const [bookBlurb, setBookBlurb] = useState("");
  const [bookWhen, setBookWhen] = useState<PlaybookWhen>("turn");
  const [bookIds, setBookIds] = useState<string[]>([]);

  const all: (GameAction | CustomAction)[] = [...ACTIONS, ...customActions];

  function addAction() {
    const trimmed = name.trim();
    if (!trimmed) return;
    const cost = Math.max(0, Math.min(5, Number.parseInt(moxie || "0", 10) || 0));
    setCustomActions((prev) => [
      { id: newId("custom"), name: trimmed, part, summary: summary.trim(), moxie: cost },
      ...prev,
    ]);
    setName("");
    setSummary("");
    setMoxie("0");
  }

  function removeAction(id: string) {
    setCustomActions((prev) => prev.filter((action) => action.id !== id));
    setCustomPlaybooks((prev) =>
      prev.map((book) => ({
        ...book,
        actionIds: book.actionIds.filter((x) => x !== id),
      })),
    );
    setBookIds((ids) => ids.filter((x) => x !== id));
  }

  function addPlaybook() {
    const title = bookTitle.trim();
    if (!title || bookIds.length === 0) return;
    setCustomPlaybooks((prev) => [
      {
        id: newId("book"),
        title,
        blurb: bookBlurb.trim() || "Custom playbook.",
        when: bookWhen,
        actionIds: bookIds,
      },
      ...prev,
    ]);
    setBookTitle("");
    setBookBlurb("");
    setBookIds([]);
  }

  return (
    <Drawer open={open} onClose={onClose} title="Actions" icon={BookOpen}>
      <Stack gap={16}>
        <Text tone="secondary">
          Every move Gary can make lives here. Playbooks only point at this list. Add your
          own when the sheet grows.
        </Text>

        <div className="flex flex-col gap-1.5">
          <Eyebrow tone="faint">Add an action</Eyebrow>
          <input
            className={fieldClass}
            placeholder="Name"
            aria-label="New action name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-1.5">
            <Select
              aria-label="When it is used"
              value={part}
              onChange={(e) => setPart(e.target.value as ActionPart)}
            >
              {ACTION_PARTS.map((id) => (
                <option key={id} value={id}>
                  {PART_LABEL[id]}
                </option>
              ))}
            </Select>
            <input
              className={`${fieldClass} text-center tabular-nums`}
              inputMode="numeric"
              aria-label="Moxie cost"
              value={moxie}
              onChange={(e) => setMoxie(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <textarea
            className={`${fieldClass} min-h-16 resize-none`}
            placeholder="What it does"
            aria-label="Action summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <Button
            variant="primary"
            icon={Plus}
            disabled={name.trim() === ""}
            onClick={addAction}
          >
            Add action
          </Button>
        </div>

        <ul className="m-0 flex h-64 list-none flex-col divide-y divide-line overflow-y-auto rounded-lg bg-well/50 px-3">
          {all.map((action) => {
            const custom = customActions.some((item) => item.id === action.id);
            return (
              <li
                key={action.id}
                className="flex min-h-12 shrink-0 items-start gap-2 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">
                    {action.name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <CostChips labels={actionChips(action, sheet)} />
                    {custom ? (
                      <span className="inline-flex h-5 items-center rounded-full border border-line bg-well/80 px-1.5 text-[0.62rem] font-semibold tracking-wide text-muted">
                        Yours
                      </span>
                    ) : null}
                  </div>
                  {action.summary ? (
                    <p className="mt-0.5 text-xs leading-snug text-muted">
                      {action.summary}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-faint hover:text-crimson-soft disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label={`Remove ${action.name}`}
                  disabled={!custom}
                  onClick={() => removeAction(action.id)}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col gap-1.5">
          <Eyebrow tone="faint">Add a playbook</Eyebrow>
          <input
            className={fieldClass}
            placeholder="Name, e.g. Hold the door"
            aria-label="New playbook name"
            value={bookTitle}
            onChange={(e) => setBookTitle(e.target.value)}
          />
          <input
            className={fieldClass}
            placeholder="One line on when to use it"
            aria-label="Playbook summary"
            value={bookBlurb}
            onChange={(e) => setBookBlurb(e.target.value)}
          />
          <Select
            aria-label="Playbook shows up when"
            value={bookWhen}
            onChange={(e) => setBookWhen(e.target.value as PlaybookWhen)}
          >
            {WHEN.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
          <div className="flex h-36 flex-col gap-1 overflow-y-auto rounded-lg border border-line p-1.5">
            {all.map((action) => {
              const on = bookIds.includes(action.id);
              return (
                <label
                  key={action.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-verdant"
                    checked={on}
                    onChange={() =>
                      setBookIds((ids) =>
                        on ? ids.filter((id) => id !== action.id) : [...ids, action.id],
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 truncate">{action.name}</span>
                </label>
              );
            })}
          </div>
          <Button
            variant="secondary"
            icon={Plus}
            disabled={bookTitle.trim() === "" || bookIds.length === 0}
            onClick={addPlaybook}
          >
            Add playbook
          </Button>
        </div>

        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {[...customPlaybooks, ...PLAYBOOKS].map((book) => {
            const custom = customPlaybooks.some((item) => item.id === book.id);
            return (
              <li
                key={book.id}
                className="flex min-h-11 items-center gap-2 border-b border-line py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-ink">{book.title}</div>
                  <div className="truncate text-xs text-faint">
                    {book.actionIds.length} actions{custom ? " · yours" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-faint hover:text-crimson-soft disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label={`Remove ${book.title}`}
                  disabled={!custom}
                  onClick={() =>
                    setCustomPlaybooks((prev) =>
                      prev.filter((item) => item.id !== book.id),
                    )
                  }
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </Stack>
    </Drawer>
  );
}
