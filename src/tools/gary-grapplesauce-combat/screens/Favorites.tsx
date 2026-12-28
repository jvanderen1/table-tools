import { useState, useSyncExternalStore } from "react";
import {
  Dices,
  Backpack,
  Star,
  Swords,
  ArrowUpToLine,
  ChevronUp,
  Plus,
  LockKeyhole,
  Search,
  ChevronRight,
} from "lucide-react";
import { Drawer, Button, Stack, Text, fieldClass } from "../../../ui";
import { storeGet, subscribeWrites } from "../../../lib/kv";
import { prefix } from "../../../lib/sync/data";
import type { CustomAction } from "../rules/actions";
import { favoriteChoices, type Favorite } from "../rules/favorites";
import type { Sheet } from "../rules/sheet";
import type { useFavoritePins } from "../rules/useFavoritePins";
import { useGary } from "../rules/stats";
import type { Inventory, InventoryItem } from "../rules/inventoryData";
import { cx } from "../../../lib/cx";
import type { Page } from "../pages";

function iconFor(entry: Favorite) {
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
export function Favorites({
  pins,
  setPins,
  inventory,
  onUse,
  run,
  personal,
  setPersonal,
  sheet,
  ignoreCover,
}: ReturnType<typeof useFavoritePins> & {
  sheet: Sheet;
  ignoreCover: boolean;
  inventory: Inventory;
  onUse: (item: InventoryItem) => void;
  run: (page: Page, id: string) => void;
}) {
  const [open, show] = useState(false);
  const [manage, edit] = useState(false);
  const [query, search] = useState("");
  const [selected, select] = useState("");
  const moves = readMoves(useSyncExternalStore(watchCustom, custom));
  const gary = useGary();
  const choices = favoriteChoices(sheet, gary, inventory, moves, ignoreCover);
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
  function activate(entry: Favorite) {
    if (entry.blocked) return;
    if (entry.item) {
      select(entry.key);
      show(true);
      return;
    }
    close();
    run(entry.page, entry.id);
  }
  function pin(entry: Favorite) {
    setPins(
      pins.includes(entry.key)
        ? pins.filter((key) => key !== entry.key)
        : [...pins, entry.key],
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
      <div
        role="group"
        aria-label="Pinned favorites"
        className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2"
      >
        {pinned.length ? (
          pinned.slice(0, 3).map((entry) => {
            const Icon = entry.blocked ? LockKeyhole : iconFor(entry);
            const hint = entry.blocked ?? entry.hint;
            return (
              <button
                type="button"
                key={entry.key}
                data-favorite
                data-long={entry.name.length > 12 || undefined}
                title={entry.name + " · " + hint}
                aria-label={"Favorite · " + entry.name}
                aria-description={hint}
                disabled={!!entry.blocked}
                className="favorite-slot group @container h-12 min-w-0 flex-1 rounded-lg bg-surface hover:enabled:bg-raised disabled:bg-surface/45 disabled:text-muted"
                onClick={() => activate(entry)}
              >
                <span className="flex items-center justify-center gap-1.5 px-0.5 @[9rem]:gap-2 @[9rem]:px-2">
                  <Icon
                    className="hidden size-4 shrink-0 text-gold-soft group-disabled:text-faint @[10rem]:block"
                    aria-hidden
                  />
                  <span className="min-w-0 text-center @[10rem]:text-left">
                    <span className="block truncate text-xs font-semibold @[8rem]:text-[0.8125rem] @[11rem]:text-sm">
                      {entry.name}
                    </span>
                    <span className="block truncate text-[0.6875rem] text-muted tabular-nums @[7rem]:text-xs">
                      {hint}
                    </span>
                  </span>
                </span>
              </button>
            );
          })
        ) : (
          <button
            type="button"
            className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-surface text-xs font-semibold text-gold-soft hover:bg-raised sm:text-sm"
            onClick={() => {
              edit(true);
              show(true);
            }}
          >
            <Plus aria-hidden className="size-4" />
            Pin an action
          </button>
        )}
      </div>
      <button
        type="button"
        className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg text-xs font-semibold text-gold-soft tabular-nums hover:bg-raised sm:gap-1.5 sm:px-1.5 sm:text-sm lg:px-3"
        aria-label="Favorites"
        aria-description={pinned.length + " pinned. View and edit favorites."}
        title="View and edit favorites"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => show(true)}
      >
        <Star aria-hidden className="size-4 fill-current" />
        <span>{pinned.length}</span>
        <ChevronUp aria-hidden className="hidden size-3.5 sm:block" />
      </button>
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
                {pinned.length} pinned · {personal ? "This device" : "Shared"}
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
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={personal}
                  aria-label="Customize on this device"
                  onClick={() => setPersonal(!personal)}
                  className="flex min-h-16 items-center justify-between gap-3 rounded-lg bg-well px-3 py-2 text-left hover:bg-raised"
                >
                  <span className="text-sm font-semibold">
                    Customize on this device
                    <span className="block text-xs font-normal text-muted">
                      {personal
                        ? "Edits stay here. Turn off to use your shared list."
                        : "Shared favorites sync when you sign in."}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={cx(
                      "relative h-6 w-10 shrink-0 rounded-full border transition-colors",
                      personal ? "border-verdant bg-verdant" : "border-line bg-void",
                    )}
                  >
                    <span
                      className={cx(
                        "absolute top-0.5 left-0.5 size-[1.125rem] rounded-full transition-transform",
                        personal ? "translate-x-4 bg-void" : "bg-faint",
                      )}
                    />
                  </span>
                </button>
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
              </>
            ) : (
              <Text tone="secondary">
                Tap an arrow to put that favorite first on the bar.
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
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left enabled:hover:bg-raised disabled:text-muted"
                      disabled={!manage && !!entry.blocked}
                      aria-pressed={manage ? saved : undefined}
                      onClick={() => (manage ? pin(entry) : activate(entry))}
                    >
                      <Icon className="size-4 shrink-0 text-gold-soft" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{entry.name}</strong>
                        <span className="block truncate text-xs text-muted">
                          {(!manage && entry.blocked) ||
                            (entry.page.startsWith("roll")
                              ? entry.detail + " · " + entry.hint
                              : entry.detail)}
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
                      ) : entry.blocked ? (
                        <LockKeyhole className="size-4 text-muted" aria-hidden />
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
                        title={"Move " + entry.name + " to first"}
                      >
                        <ArrowUpToLine className="size-4" aria-hidden />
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
