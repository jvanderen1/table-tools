import { useDeferredValue, useRef, useState } from "react";
import { ChevronRight, ExternalLink, Link2, Plus, Search } from "lucide-react";
import { Button, Segmented, fieldClass } from "../../../ui";
import {
  carriedEntry,
  catalogItem,
  itemSummary,
  searchCatalog,
  type CatalogEntry,
  type CatalogFilter,
} from "../rules/itemCatalog";
import {
  effectLabel,
  magicItem,
  QTY_MAX,
  type InventoryItem,
} from "../rules/inventoryData";

const PDF = "https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf";
const FILTERS = [
  { id: "all", label: "All" },
  { id: "gear", label: "Gear" },
  { id: "magic", label: "Magic" },
  { id: "boosts", label: "Boosts" },
] as const;
const PAGE_SIZE = 30;

export function attunementLabel(entry: CatalogEntry) {
  if (!entry.attunement) return null;
  return entry.attunement === "Required"
    ? "Requires attunement"
    : `Requires attunement by ${entry.attunement}`;
}

export function ItemReference({ entry }: { entry: CatalogEntry }) {
  return (
    <div className="text-sm text-muted">
      {entry.detail && <p>{entry.detail}</p>}
      <a
        href={`${PDF}#page=${entry.page}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center gap-1 font-medium text-gold-soft underline underline-offset-4"
      >
        Rules · SRD p. {entry.page} (PDF){" "}
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  );
}

function Attribution() {
  return (
    <details className="text-xs leading-relaxed text-muted">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-gold-soft underline underline-offset-4">
        SRD 5.2.1 · Source & license
      </summary>
      <div className="max-h-36 overflow-y-auto pb-2 break-words">
        This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”)
        by Wizards of the Coast LLC, available at{" "}
        <a
          className="underline"
          href="https://www.dndbeyond.com/srd"
          target="_blank"
          rel="noreferrer"
        >
          https://www.dndbeyond.com/srd
        </a>
        . The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
        International License, available at{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/4.0/legalcode"
          target="_blank"
          rel="noreferrer"
        >
          https://creativecommons.org/licenses/by/4.0/legalcode
        </a>
        . This catalog shortens descriptions and lists variants separately.
      </div>
    </details>
  );
}

type CatalogProps = { onClose: () => void } & (
  | { onLink: (entry: CatalogEntry) => void }
  | {
      items: InventoryItem[];
      onPreview: (entry: CatalogEntry) => void;
      onAdd: (entry: CatalogEntry) => void;
      onCustom: (name: string) => void;
    }
);

export function ItemCatalog(props: CatalogProps) {
  const linking = "onLink" in props;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [notice, setNotice] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const name = query.trim();
  const deferredName = useDeferredValue(name);
  const stale = deferredName !== name;
  const results = searchCatalog(deferredName, filter);
  const exact = catalogItem(name);
  const canCreate = !linking && !!name && !exact;
  const ActionIcon = linking ? Link2 : Plus;
  const carried = new Map<string, InventoryItem>();
  for (const item of linking ? [] : props.items) {
    const entry = carriedEntry(item);
    if (entry && !carried.has(entry.name)) carried.set(entry.name, item);
  }

  function choose(entry: CatalogEntry) {
    if (linking) {
      props.onLink(entry);
      return;
    }
    const owned = carried.get(entry.name);
    const qty = owned?.qty ?? 0;
    if (qty >= QTY_MAX) return;
    props.onAdd(entry);
    setNotice(`Added ${owned?.name || entry.name} · ×${qty + 1}`);
  }

  function create() {
    if (linking || !canCreate) return;
    props.onCustom(name);
    props.onClose();
  }

  function resetResults() {
    setNotice("");
    setLimit(PAGE_SIZE);
    if (list.current) list.current.scrollTop = 0;
  }
  return (
    <div className="flex h-full min-h-96 flex-col">
      <label className="relative mb-2 block">
        <Search
          className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted"
          aria-hidden
        />
        <input
          className={fieldClass + " pl-9"}
          type="search"
          aria-label="Search items"
          placeholder={
            linking ? "Search by name, type, or bonus" : "Search or type a custom name"
          }
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.repeat || !name) return;
            if (event.key === "ArrowDown" && !stale) {
              event.preventDefault();
              list.current?.querySelector("summary")?.focus();
            }
            if (event.key !== "Enter") return;
            event.preventDefault();
            // Enter can arrive before React finishes rendering the filtered list.
            const matches = stale ? searchCatalog(name, filter) : results;
            const first = matches[0];
            if (first && (matches.length === 1 || first === exact)) {
              choose(first);
            } else if (!matches.length && !exact) {
              create();
            } else if (!stale) {
              list.current?.querySelector("summary")?.focus();
            }
          }}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetResults();
          }}
        />
      </label>
      <Segmented
        label="Item type"
        columns={4}
        options={FILTERS}
        value={filter}
        onChange={(id) => {
          setFilter(id);
          resetResults();
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <span
          className="shrink-0 text-xs font-semibold tabular-nums text-muted"
          aria-live="polite"
        >
          {results.length} {results.length === 1 ? "item" : "items"}
        </span>
        <Attribution />
      </div>
      <ul
        key={filter}
        ref={list}
        aria-label="Catalog results"
        aria-busy={stale}
        inert={stale}
        className="m-0 min-h-32 flex-1 animate-fade-in list-none divide-y divide-line overflow-y-auto overscroll-contain border-y border-line p-0"
      >
        {results.length === 0 && (
          <li className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
            {exact ? "Clear the filter to see this item." : "No catalog matches."}
            <Button
              size="sm"
              onClick={() => {
                setQuery("");
                setFilter("all");
                resetResults();
              }}
            >
              Clear filters
            </Button>
          </li>
        )}
        {results.slice(0, limit).map((entry) => {
          const owned = carried.get(entry.name);
          const qty = owned?.qty ?? 0;
          const effects = magicItem(entry.name)?.effects.map(effectLabel).join(" · ");
          return (
            <li key={entry.name} className="flex items-start gap-2 py-2">
              <details className="group min-w-0 flex-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-1.5 rounded-lg hover:bg-raised/60 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="size-4 shrink-0 text-muted group-open:rotate-90"
                    aria-hidden
                  />
                  <span className="flex flex-col text-sm">
                    <span className="font-semibold text-ink">{entry.name}</span>
                    <span className="text-xs text-muted">{itemSummary(entry)}</span>
                    {effects && (
                      <span className="text-xs font-medium text-verdant">
                        Auto · {effects}
                      </span>
                    )}
                    {entry.attunement && (
                      <span className="text-xs text-gold-soft">
                        {attunementLabel(entry)}
                      </span>
                    )}
                  </span>
                </summary>
                <div className="pl-[1.375rem] text-xs text-muted">
                  {!effects && <p>Track manually. No automatic stat changes.</p>}
                  {owned && owned.name !== entry.name && <p>Carried as {owned.name}</p>}
                  <ItemReference entry={entry} />
                  {!linking && (effects || entry.attunement) && !owned?.equipped && (
                    <Button size="sm" onClick={() => props.onPreview(entry)}>
                      Preview equip
                    </Button>
                  )}
                </div>
              </details>
              <button
                type="button"
                aria-label={`${linking ? "Link" : "Add"} ${entry.name}`}
                title={owned ? `${owned.name} · ${qty} carried` : undefined}
                disabled={qty >= QTY_MAX}
                className="mt-1 flex min-h-12 w-14 shrink-0 cursor-pointer flex-col items-center justify-center rounded-lg border border-line bg-well text-gold-soft hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => choose(entry)}
              >
                <ActionIcon className="size-4" aria-hidden />
                <span className="text-xs font-medium tabular-nums">
                  {linking ? "Link" : qty ? `×${qty}` : "Add"}
                </span>
              </button>
            </li>
          );
        })}
        {results.length > limit && (
          <li className="py-3">
            <Button className="w-full" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more items
            </Button>
          </li>
        )}
      </ul>
      <div className="flex shrink-0 items-center gap-3 pt-3">
        {canCreate && !notice ? (
          <button
            type="button"
            className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-1 text-sm text-gold-soft hover:bg-raised"
            onClick={create}
          >
            <Plus className="size-4 shrink-0" aria-hidden />
            <span className="truncate">Create “{name}”</span>
          </button>
        ) : (
          <p className="line-clamp-2 min-w-0 flex-1 text-sm text-muted" role="status">
            {notice ||
              (linking
                ? "Link an item to keep your nickname."
                : "New items start unequipped.")}
          </p>
        )}
        <Button variant="primary" onClick={props.onClose}>
          {linking ? "Cancel" : "Done"}
        </Button>
      </div>
    </div>
  );
}
