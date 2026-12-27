import { useRef, useState } from "react";
import { BookOpen, ChevronRight, ExternalLink, Plus, Search } from "lucide-react";
import { Button, Drawer, Segmented, fieldClass } from "../../../ui";
import {
  carriedEntry,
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

export function ItemReference({ entry }: { entry: CatalogEntry }) {
  return (
    <div className="text-sm text-muted">
      {entry.detail && <p>{entry.detail}</p>}
      {entry.attunement && (
        <p>
          {entry.attunement === "Required"
            ? "Requires attunement"
            : `Requires attunement by ${entry.attunement}`}
        </p>
      )}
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

export function ItemCatalog({
  items,
  onAdd,
  onClose,
}: {
  items: InventoryItem[];
  onAdd: (entry: CatalogEntry) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [notice, setNotice] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const results = searchCatalog(query, filter);
  const carried = new Map<string, InventoryItem>();
  for (const item of items) {
    const entry = carriedEntry(item);
    if (entry && !carried.has(entry.name)) carried.set(entry.name, item);
  }

  function resetResults() {
    setLimit(PAGE_SIZE);
    if (list.current) list.current.scrollTop = 0;
  }
  return (
    <Drawer open onClose={onClose} title="Item catalog" icon={BookOpen}>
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
            placeholder="Search by name, type, or bonus"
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
          ref={list}
          aria-label="Catalog results"
          className="m-0 min-h-32 flex-1 list-none divide-y divide-line overflow-y-auto overscroll-contain border-y border-line p-0"
        >
          {results.length === 0 && (
            <li className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
              No matches. You can add custom items in Gear.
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
                          Requires attunement
                        </span>
                      )}
                    </span>
                  </summary>
                  <div className="pl-[1.375rem] text-xs text-muted">
                    {!effects && <p>Track manually. No automatic stat changes.</p>}
                    {owned && owned.name !== entry.name && <p>Carried as {owned.name}</p>}
                    <ItemReference entry={entry} />
                  </div>
                </details>
                <button
                  type="button"
                  aria-label={`Add ${entry.name}`}
                  title={owned ? `${owned.name} · ${qty} carried` : undefined}
                  disabled={qty >= QTY_MAX}
                  className="mt-1 flex min-h-12 w-14 shrink-0 cursor-pointer flex-col items-center justify-center rounded-lg border border-line bg-well text-gold-soft hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => {
                    onAdd(entry);
                    setNotice(`Added ${owned?.name || entry.name} · ×${qty + 1}`);
                  }}
                >
                  <Plus className="size-4" aria-hidden />
                  <span className="text-xs font-medium tabular-nums">
                    {qty ? `×${qty}` : "Add"}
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
          <p className="line-clamp-2 min-w-0 flex-1 text-sm text-muted" role="status">
            {notice || "New items start unequipped. Equip boosts in Gear."}
          </p>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
