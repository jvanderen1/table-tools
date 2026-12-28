import { useState, useSyncExternalStore } from "react";
import {
  Dices,
  Backpack,
  Star,
  Swords,
  ArrowUp,
  Search,
  ChevronRight,
} from "lucide-react";
import { Drawer, Button, Stack, Text, fieldClass } from "../../../ui";
import { storeGet, subscribeWrites } from "../../../lib/kv";
import { usePersistentState } from "../../../lib/usePersistentState";
import { prefix } from "../../../lib/sync/data";
import { ACTIONS, PART_LABEL, type CustomAction } from "../rules/actions";
import { ABILITIES, ABILITY_NAME } from "../rules/conditions";
import { useGary } from "../rules/stats";
import type { Inventory, InventoryItem } from "../rules/inventoryData";
import { cx } from "../../../lib/cx";
import type { Page } from "../pages";

type Entry = {
  key: string;
  name: string;
  detail: string;
  page: Page;
  id: string;
  item?: InventoryItem;
};
function iconFor(entry: Entry) {
  return entry.item ? Backpack : entry.page === "play" ? Swords : Dices;
}
function watchCustom(fn: () => void) {
  return subscribeWrites((key) => {
    if (key === prefix + "custom-actions") fn();
  });
}
function custom() {
  return storeGet(prefix + "custom-actions") ?? "[]";
}
function readMoves(input: string): CustomAction[] {
  try {
    const value = JSON.parse(input);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
const starting = ["roll:athletics", "move:haymaker", "move:compression-lock"];
export function Favorites({
  inventory,
  onUse,
  run,
  open,
  show,
}: {
  inventory: Inventory;
  onUse: (item: InventoryItem) => void;
  run: (page: Page, id: string) => void;
  open: boolean;
  show: (open: boolean) => void;
}) {
  const [pins, setPins] = usePersistentState<string[]>(
    "gary-grapplesauce-combat:pins",
    starting,
  );
  const [manage, edit] = useState(false);
  const [query, search] = useState("");
  const [selected, select] = useState("");
  const moves = readMoves(useSyncExternalStore(watchCustom, custom));
  const gary = useGary();
  const choices: Entry[] = [
    ...gary.skills.map((s) => ({
      key: "roll:" + s.id,
      name: s.label,
      detail: s.ability.toUpperCase() + " skill check",
      id: s.id,
      page: "roll/skills" as const,
    })),
    ...ABILITIES.flatMap((a) =>
      (["save", "check"] as const).map((kind) => ({
        key: kind + ":" + a.id,
        name: ABILITY_NAME[a.id] + " " + kind,
        detail: kind === "save" ? "Saving throw" : "Ability check",
        id: kind + "-" + a.id,
        page: kind === "save" ? ("roll" as const) : ("roll/checks" as const),
      })),
    ),
    ...[...moves, ...ACTIONS].map((a) => ({
      key: "move:" + a.id,
      name: a.name,
      detail: PART_LABEL[a.part] + (a.moxie ? " · " + a.moxie + " Moxie" : ""),
      id: a.id,
      page: "play" as const,
    })),
    ...inventory.items.map((item) => ({
      key: "item:" + item.id,
      name: item.name,
      detail: (item.aka || "In bag") + " · ×" + item.qty,
      id: item.id,
      page: "gear" as const,
      item,
    })),
  ];
  const indexed = new Map(choices.map((entry) => [entry.key, entry]));
  const pinned = pins.flatMap((key) => {
    const entry = indexed.get(key);
    return entry ? [entry] : [];
  });
  const item = indexed.get(selected)?.item;
  function close() {
    show(false);
    edit(false);
    search("");
    select("");
  }
  function activate(entry: Entry) {
    if (entry.item) {
      select(entry.key);
      show(true);
      return;
    }
    close();
    run(entry.page, entry.id);
  }
  function pin(entry: Entry) {
    const ids = pinned.map((p) => p.key);
    setPins(
      ids.includes(entry.key)
        ? ids.filter((key) => key !== entry.key)
        : [...ids, entry.key],
    );
  }
  const results = manage
    ? choices.filter((entry) =>
        (entry.name + " " + entry.detail)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : pinned;
  return (
    <>
      {pinned.length > 0 && (
        <div
          role="group"
          aria-label="Pinned favorites"
          className="grid min-w-0 grid-cols-2 gap-2"
        >
          {pinned.slice(0, 2).map((entry) => {
            const Icon = iconFor(entry);
            return (
              <button
                type="button"
                key={entry.key}
                title={entry.name}
                aria-label={"Favorite · " + entry.name}
                className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border border-line bg-well px-2 text-sm font-medium hover:border-gold/60 hover:bg-raised only:col-span-2"
                onClick={() => activate(entry)}
              >
                <Icon aria-hidden className="size-4 shrink-0 text-gold-soft" />
                <span className="truncate">{entry.name}</span>
              </button>
            );
          })}
        </div>
      )}
      <Drawer title="Favorites" open={open} icon={Star} onClose={close}>
        {item ? (
          <Stack gap={12}>
            <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">
              {item.name} · ×{item.qty}
            </h3>
            <Text tone="secondary">
              {item.aka} {item.note}
            </Text>
            <Button
              disabled={item.qty === 0}
              variant="primary"
              onClick={() => {
                onUse(item);
                close();
              }}
            >
              Use one
            </Button>
            <Text tone="tertiary">
              Uses one from your bag. Apply healing or other effects separately.
            </Text>
            <Button onClick={() => select("")}>Back to favorites</Button>
          </Stack>
        ) : (
          <Stack gap={12}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted">
                {pinned.length} pinned on this device
              </span>
              <Button
                size="sm"
                onClick={() => {
                  edit(!manage);
                  search("");
                }}
              >
                {manage ? "Done" : "Edit favorites"}
              </Button>
            </div>
            {manage ? (
              <label className="relative">
                <Search
                  className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted"
                  aria-hidden
                />
                <input
                  type="search"
                  className={cx(fieldClass, "pl-9")}
                  value={query}
                  aria-label="Find a favorite"
                  placeholder="Find a move, roll or item"
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            ) : (
              <Text tone="secondary">
                Roll a check, open a move or use gear. On desktop, your first two pins
                appear below initiative.
              </Text>
            )}
            <ul className="m-0 h-[min(55dvh,32rem)] list-none divide-y divide-line overflow-y-auto overscroll-contain p-0">
              {!results.length && (
                <li className="py-4 text-sm text-muted">
                  {manage
                    ? "No matches. Try a shorter name."
                    : "Edit favorites to add a shortcut."}
                </li>
              )}
              {results.map((entry) => {
                const Icon = iconFor(entry);
                const saved = pins.includes(entry.key);
                return (
                  <li key={entry.key} className="flex min-h-14 items-center gap-1">
                    <button
                      type="button"
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-raised"
                      aria-pressed={manage ? saved : undefined}
                      onClick={() => (manage ? pin(entry) : activate(entry))}
                    >
                      <Icon className="size-4 shrink-0 text-gold-soft" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{entry.name}</strong>
                        <span className="block truncate text-xs text-muted">
                          {entry.detail}
                        </span>
                      </span>
                      {manage ? (
                        <Star
                          className={cx(
                            "size-5 shrink-0",
                            saved ? "fill-gold text-gold" : "text-faint",
                          )}
                          aria-hidden
                        />
                      ) : (
                        <ChevronRight className="size-4 text-muted" aria-hidden />
                      )}
                    </button>
                    {!manage && (
                      <button
                        type="button"
                        className="grid size-11 place-items-center rounded-lg hover:bg-raised disabled:opacity-30"
                        disabled={entry === pinned[0]}
                        aria-label={"Move " + entry.name + " to first"}
                        onClick={() =>
                          setPins([entry.key, ...pins.filter((key) => key !== entry.key)])
                        }
                      >
                        <ArrowUp className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Stack>
        )}
      </Drawer>
    </>
  );
}
