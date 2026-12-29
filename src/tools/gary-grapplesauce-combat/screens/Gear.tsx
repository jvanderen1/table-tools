import { useDeferredValue, useRef, useState } from "react";
import {
  Backpack,
  ArrowRight,
  Gem,
  Search,
  BookOpen,
  ChevronDown,
  Check,
  Coins,
  Dumbbell,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { cx } from "../../../lib/cx";
import {
  ATTUNE_MAX,
  COINS,
  EFFECT_TARGETS,
  equipItem,
  QTY_MAX,
  effectLabel,
  itemActive,
  magicItem,
  type EffectTarget,
  type Inventory,
  type InventoryItem,
  type ItemEffect,
} from "../rules/inventoryData";
import { ABILITIES, ABILITY_NAME } from "../rules/conditions";
import {
  addFromCatalog,
  attunementLabel,
  carriedEntry,
  catalogItem,
  itemSummary,
  type CatalogEntry,
} from "../rules/itemCatalog";
import { ItemCatalog, ItemReference } from "./ItemCatalog";
import {
  BARE_GARY,
  computeGary,
  diceText,
  useGary,
  type GaryStats,
  type StatKey,
} from "../rules/stats";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Drawer,
  Segmented,
  Pill,
  Stack,
  Text,
  fieldClass,
} from "../../../ui";
import { Picker } from "../../../ui/Picker";

const FIELD = fieldClass;
const STEP =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg bg-well/70 text-ink hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40";
const LABEL = "text-xs font-semibold uppercase tracking-[0.06em] text-muted";
const CHECK_ROW = "flex min-h-11 items-center gap-2 border-b border-line text-sm";

function itemId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampInt(value: string, max: number) {
  const n = Number.parseInt(value.replace(/\D/g, "") || "0", 10);
  return Math.min(max, Math.max(0, n));
}

function signed(n: number) {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n)}`;
}

type Tile = {
  /** Stats whose gear sources explain this tile */
  from: StatKey[];
  label: string;
  value: (g: GaryStats) => string;
  delta: (g: GaryStats) => number;
};

const SCORE_TILES: Tile[] = ABILITIES.map(({ id, label }) => ({
  from: [id],
  label,
  value: (g: GaryStats) => `${g.scores[id]} (${signed(g.mods[id])})`,
  delta: (g: GaryStats) => g.scores[id],
}));

const COMBAT_TILES: Tile[] = [
  { from: ["ac", "con"], label: "Base AC", value: (g) => `${g.ac}`, delta: (g) => g.ac },
  {
    from: ["attack", "str"],
    label: "To hit",
    value: (g) => signed(g.attack),
    delta: (g) => g.attack,
  },
  {
    from: ["damage", "str"],
    label: "Damage",
    value: (g) => diceText(g.fisticuffsDie, g.fisticuffsBonus),
    delta: (g) => g.fisticuffsBonus,
  },
  {
    from: ["saves", "str"],
    label: "Str save",
    value: (g) => signed(g.saves.str),
    delta: (g) => g.saves.str,
  },
  {
    from: ["checks", "str"],
    label: "Athletics",
    value: (g) => signed(g.athletics),
    delta: (g) => g.athletics,
  },
  {
    from: ["initiative", "checks"],
    label: "Init",
    value: (g) => signed(g.initiative),
    delta: (g) => g.initiative,
  },
  {
    from: ["speed"],
    label: "Speed",
    value: (g) => `${g.speed} ft`,
    delta: (g) => g.speed,
  },
  {
    from: ["hpMax", "con"],
    label: "Max HP",
    value: (g) => `${g.hpMax}`,
    delta: (g) => g.hpMax,
  },
];

function StatTile({ tile, gary }: { tile: Tile; gary: GaryStats }) {
  const delta = tile.delta(gary) - tile.delta(BARE_GARY);
  const from = tile.from.flatMap((k) => gary.sources[k] ?? []);
  const shown = tile.value(gary);
  return (
    <div
      title={from.length > 0 ? from.join("\n") : "No gear bonus"}
      className="flex h-[4.75rem] flex-col items-center justify-center px-1 text-center"
    >
      <span className="text-[0.75rem] font-semibold uppercase tracking-wide text-faint">
        {tile.label}
      </span>
      <span key={shown} className="text-base font-semibold tabular-nums text-ink">
        {shown}
      </span>
      <span
        className={cx(
          "text-[0.8125rem] tabular-nums",
          delta > 0 ? "text-verdant" : delta < 0 ? "text-crimson-soft" : "text-faint",
        )}
      >
        {delta === 0 ? "base" : `${signed(delta)} gear`}
      </span>
    </div>
  );
}

/** What Gary's numbers are with the current gear, and how much the gear adds. */
function GearStats() {
  const gary = useGary();
  return (
    <details className="group rounded-xl bg-surface px-3">
      <summary className="flex min-h-14 cursor-pointer items-center gap-2 py-2 text-sm font-semibold">
        <Dumbbell className="hidden size-4 text-gold min-[380px]:block" aria-hidden />
        Gary’s numbers
        <span className="ml-auto text-xs text-muted">
          AC {gary.ac} · {signed(gary.attack)} to hit
        </span>
        <span className="text-gold-soft">
          {diceText(gary.fisticuffsDie, gary.fisticuffsBonus)}
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="grid grid-cols-3 gap-1.5">
        {SCORE_TILES.map((tile) => (
          <StatTile key={tile.label} tile={tile} gary={gary} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5 border-t border-line py-2 min-[440px]:grid-cols-4">
        {COMBAT_TILES.map((tile) => (
          <StatTile key={tile.label} tile={tile} gary={gary} />
        ))}
      </div>
    </details>
  );
}

type Preview = { id: string; entry?: CatalogEntry };
function EquipmentPreview({
  inventory,
  preview,
  apply,
  cancel,
}: {
  inventory: Inventory;
  preview: Preview;
  apply: (next: Inventory) => void;
  cancel: () => void;
}) {
  const [swap, setSwap] = useState("");
  const { entry, id } = preview;
  const carried = inventory.items.find((item) =>
    entry ? carriedEntry(item)?.name === entry.name : item.id === id,
  );
  const adding = !!entry && !carried;
  const bag = adding ? addFromCatalog(inventory, entry, id) : inventory;
  const item = carried ?? bag.items.find((i) => i.id === id);
  if (!item) return <Text>That item is no longer in the bag.</Text>;
  const slots = bag.items.filter((i) => i.attuned);
  const full = item.needsAttunement && !item.attuned && slots.length >= ATTUNE_MAX;
  const outgoing = full ? slots.find((i) => i.id === swap) : undefined;
  const next = equipItem(bag, item.id, outgoing?.id);
  const before = computeGary(inventory.items),
    after = computeGary(next.items);
  const otherSaves: Tile[] = ABILITIES.filter(({ id }) => id !== "str").map(({ id }) => ({
    from: ["saves", id],
    label: ABILITY_NAME[id] + " save",
    value: (g) => signed(g.saves[id]),
    delta: (g) => g.saves[id],
  }));
  const changed = [...SCORE_TILES, ...COMBAT_TILES, ...otherSaves].filter(
    (t) => t.value(before) !== t.value(after),
  );
  const valid = !full || !!outgoing;
  return (
    <Stack gap={12}>
      <div className="flex items-center gap-3">
        <Gem aria-hidden className="size-6 shrink-0 text-gold-soft" />
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold [overflow-wrap:anywhere]">
            {item.name}
          </h3>
          <p className="text-sm text-muted">
            {item.effects.map(effectLabel).join(" · ") || "Manual effects"}
          </p>
        </div>
      </div>
      {full && (
        <>
          <Text>All {ATTUNE_MAX} attunement slots are full. Which item comes off?</Text>
          <Picker
            label="Replace attuned item"
            value={outgoing?.id ?? ""}
            onChange={setSwap}
            options={[
              { id: "", label: "Choose an item" },
              ...slots.map((i) => ({
                id: i.id,
                label: i.name,
                icon: Sparkles,
                detail: [i.aka, i.effects.map(effectLabel).join(" · ")]
                  .filter(Boolean)
                  .join(" · "),
              })),
            ]}
          />
        </>
      )}
      <div
        aria-live="polite"
        className="h-44 overflow-y-auto rounded-lg bg-well px-3 py-2 text-sm"
      >
        {!valid ? (
          <p className="text-muted">
            Choose a slot to preview the change to Gary’s stats.
          </p>
        ) : changed.length ? (
          changed.map((t) => (
            <div
              className="grid min-h-9 grid-cols-[1fr_auto_2rem_auto] items-center border-b border-line last:border-0"
              key={t.label}
            >
              <span>{t.label}</span>
              <span className="tabular-nums text-muted">{t.value(before)}</span>
              <ArrowRight className="mx-auto size-4 text-faint" aria-hidden />
              <strong
                className={
                  t.delta(after) > t.delta(before) ? "text-verdant" : "text-crimson-soft"
                }
              >
                {t.value(after)}
              </strong>
            </div>
          ))
        ) : (
          <p>No change to Gary’s tracked stats.</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => (adding ? apply(bag) : cancel())}>
          {adding ? "Add to bag" : "Cancel"}
        </Button>
        <Button
          variant="primary"
          disabled={!valid || !item.qty}
          onClick={() => apply(next)}
        >
          {full
            ? "Swap & equip"
            : item.needsAttunement && !item.attuned
              ? "Attune & equip"
              : "Equip"}
        </Button>
      </div>
    </Stack>
  );
}

function itemStatus(item: InventoryItem, canAttune: boolean) {
  if (item.effects.length === 0 && !item.needsAttunement) return null;
  const effects = item.effects.map(effectLabel).join(" · ") || "Manual effects";
  if (!item.effects.length && item.attuned)
    return { active: false, text: "Attuned · Manual effects" };
  if (itemActive(item)) return { active: true, text: effects };
  if (item.qty === 0) return { active: false, text: `None left · ${effects}` };
  if (!item.equipped && (canAttune || !item.needsAttunement))
    return { active: false, text: `Off · ${effects}` };
  return {
    active: false,
    text: canAttune
      ? `Not attuned · ${effects}`
      : `Not attuned (${ATTUNE_MAX}/${ATTUNE_MAX} used) · ${effects}`,
  };
}

type InventoryFilter = "all" | "equipped" | "attuned";

function Quantity({
  item,
  bump,
}: {
  item: InventoryItem;
  bump: (id: string, delta: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const compact = item.qty === 1 && !expanded;
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="flex shrink-0 items-center"
      onKeyDown={(event) => {
        if (event.key === "Escape" && item.qty === 1) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
    >
      {item.qty === 1 ? (
        <button
          type="button"
          ref={toggle}
          className="grid size-11 place-items-center rounded-lg bg-well/50 text-sm font-medium tabular-nums text-muted hover:bg-raised hover:text-ink"
          aria-label={`Quantity of ${item.name}, 1`}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          ×1
        </button>
      ) : (
        <span className="w-11 text-center text-sm font-semibold tabular-nums">
          {item.qty}
        </span>
      )}
      {!compact && (
        <button
          type="button"
          className={STEP}
          aria-label={`One fewer ${item.name}`}
          disabled={item.qty <= 0}
          onClick={() => {
            setExpanded(true);
            bump(item.id, -1);
          }}
        >
          <Minus className="size-3.5" aria-hidden />
        </button>
      )}
      {!compact && (
        <button
          type="button"
          className={STEP}
          aria-label={`One more ${item.name}`}
          disabled={item.qty >= QTY_MAX}
          onClick={() => {
            setExpanded(true);
            bump(item.id, 1);
          }}
        >
          <Plus className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

const searchIndex = new WeakMap<InventoryItem, string>();
function searchable(item: InventoryItem) {
  let text = searchIndex.get(item);
  if (text === undefined) {
    text = [item.name, item.aka, item.note, ...item.effects.map(effectLabel)]
      .join(" ")
      .toLowerCase();
    searchIndex.set(item, text);
  }
  return text;
}

export function InventoryPanel({
  inventory,
  setInventory,
}: {
  inventory: Inventory;
  setInventory: (next: Inventory | ((prev: Inventory) => Inventory)) => void;
}) {
  const [preview, setPreview] = useState<Preview>();
  const [browsing, setBrowsing] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InventoryFilter>("all");
  function filterItems(search: string, mode: InventoryFilter) {
    setQuery(search);
    setFilter(mode);
    setEditing(null);
    if (listRef.current) listRef.current.scrollTop = 0;
  }
  const { items, coins } = inventory;
  const attunedCount = items.filter((i) => i.attuned).length;
  const deferred = useDeferredValue(query);
  const words = deferred.trim().toLowerCase().split(/\s+/);
  const visible = items.filter((item) => {
    if (editing === item.id) return true;
    if (filter !== "all" && !item[filter]) return false;
    return !words[0] || words.every((word) => searchable(item).includes(word));
  });

  function patchItem(id: string, patch: Partial<InventoryItem>) {
    setInventory((inv) => ({
      ...inv,
      items: inv.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  }

  function bumpQty(id: string, delta: number) {
    setInventory((inv) => ({
      ...inv,
      items: inv.items.map((i) =>
        i.id === id ? { ...i, qty: Math.min(QTY_MAX, Math.max(0, i.qty + delta)) } : i,
      ),
    }));
  }

  function toggleEquip(item: InventoryItem) {
    if (item.equipped && (!item.needsAttunement || item.attuned))
      patchItem(item.id, { equipped: false });
    else setPreview({ id: item.id });
  }

  function addOfficial(entry: CatalogEntry) {
    const id = itemId();
    setInventory((inv) => addFromCatalog(inv, entry, id));
    filterItems("", "all");
  }

  function addCustom(name: string) {
    const id = itemId();
    setInventory((inv) => {
      return {
        ...inv,
        items: [
          {
            id,
            name,
            aka: "",
            qty: 1,
            note: "",
            attuned: false,
            equipped: false,
            needsAttunement: false,
            effects: [],
          },
          ...inv.items,
        ],
      };
    });
    filterItems("", "all");
  }

  function removeItem(item: InventoryItem) {
    setEditing(null);
    setInventory((inv) => ({
      ...inv,
      items: inv.items.filter((i) => i.id !== item.id),
    }));
  }

  return (
    <Stack gap={14} className="animate-fade-in">
      <Drawer
        open={!!preview}
        title="Equipment preview"
        icon={Sparkles}
        onClose={() => setPreview(undefined)}
      >
        {preview && (
          <EquipmentPreview
            inventory={inventory}
            preview={preview}
            apply={(next) => {
              setInventory(next);
              setPreview(undefined);
              setBrowsing(false);
              if (preview.entry) filterItems("", "all");
              else setEditing(null);
            }}
            cancel={() => setPreview(undefined)}
          />
        )}
      </Drawer>
      <Card>
        <CardHeader
          icon={Backpack}
          trailing={
            <Pill active={attunedCount > 0}>
              <Sparkles className="size-3" aria-hidden />
              Attuned {attunedCount}/{ATTUNE_MAX}
            </Pill>
          }
        >
          Inventory
        </CardHeader>
        <CardBody>
          <Stack gap={10}>
            <div className="flex items-center gap-2">
              <label className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <input
                  className={cx(FIELD, "h-11 w-full pl-9! text-base!")}
                  type="search"
                  aria-label="Search inventory"
                  placeholder="Find gear"
                  value={query}
                  onChange={(event) => filterItems(event.target.value, filter)}
                />
              </label>
              <Button
                variant="primary"
                className="shrink-0"
                size="sm"
                icon={Plus}
                aria-haspopup="dialog"
                onClick={() => setBrowsing(true)}
              >
                Add item
              </Button>
            </div>
            <Segmented
              label="Inventory filter"
              value={filter}
              columns={3}
              onChange={(mode) => filterItems(query, mode)}
              options={[
                { id: "all", label: "All" },
                { id: "equipped", label: "Equipped" },
                { id: "attuned", label: "Attuned" },
              ]}
            />
            <Drawer
              open={browsing}
              title="Item catalog"
              icon={BookOpen}
              onClose={() => setBrowsing(false)}
            >
              <ItemCatalog
                items={items}
                onAdd={addOfficial}
                onCustom={addCustom}
                onPreview={(entry) => setPreview({ entry, id: itemId() })}
                onClose={() => setBrowsing(false)}
              />
            </Drawer>
            <div className="flex justify-between gap-2 text-xs text-muted">
              <span role="status" aria-label="Inventory count">
                {visible.length === items.length
                  ? items.length
                  : `${visible.length} of ${items.length}`}{" "}
                {items.length === 1 ? "item" : "items"}
              </span>
              <span>Tap a count or name to edit</span>
            </div>
            <ul
              ref={listRef}
              className="m-0 flex h-[26rem] list-none flex-col divide-y divide-line overflow-y-auto overscroll-contain p-0"
              aria-label={`${visible.length} ${visible.length === 1 ? "item" : "items"}`}
            >
              {items.length === 0 ? (
                <li className="grid h-full place-items-center text-sm text-faint">
                  Nothing carried. Add an item above.
                </li>
              ) : null}
              {items.length > 0 && !visible.length && (
                <li className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted">
                  No gear matches these filters.
                  <Button size="sm" onClick={() => filterItems("", "all")}>
                    Show all gear
                  </Button>
                </li>
              )}
              {visible.map((item) => {
                const canAttune = item.attuned || attunedCount < ATTUNE_MAX;
                if (editing === item.id) {
                  return (
                    <ItemEditor
                      key={item.id}
                      item={item}
                      canAttune={canAttune}
                      onChange={(patch) => patchItem(item.id, patch)}
                      onRemove={() => removeItem(item)}
                      onDone={() => setEditing(null)}
                    />
                  );
                }
                const status = itemStatus(item, canAttune);
                const entry = carriedEntry(item);
                const active = status?.active ?? false;
                return (
                  <li
                    key={item.id}
                    className={cx(
                      "flex min-h-14 shrink-0 items-center gap-1 py-1.5",
                      // Eight rows fill the list. Estimate only the control height
                      // for skipped rows. The browser adds the padding and divider.
                      visible.length > 8 &&
                        "[contain-intrinsic-block-size:auto_2.75rem] [content-visibility:auto]",
                    )}
                  >
                    <Quantity item={item} bump={bumpQty} />
                    <button
                      type="button"
                      className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-raised/50"
                      onClick={() => setEditing(item.id)}
                    >
                      <span className="flex min-w-0 flex-1 flex-col items-start">
                        <span className="flex w-full min-w-0 items-center gap-1.5">
                          <span className="truncate text-[0.92rem] font-medium text-ink">
                            {item.name}
                          </span>
                          {item.attuned ? (
                            <Sparkles
                              className="size-3.5 shrink-0 text-gold"
                              aria-label="Attuned"
                            />
                          ) : null}
                        </span>
                        <span
                          className={cx(
                            "w-full truncate text-xs",
                            active ? "text-verdant" : "text-faint",
                          )}
                        >
                          {status
                            ? status.text
                            : [
                                item.aka !== item.name && item.aka,
                                item.note,
                                entry && itemSummary(entry),
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Tap to add details"}
                        </span>
                      </span>
                      <Pencil
                        className="hidden size-3.5 shrink-0 text-faint min-[400px]:block"
                        aria-hidden
                      />
                    </button>
                    {item.effects.length > 0 || item.needsAttunement ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.equipped}
                        aria-label={`Equip ${item.name}`}
                        title={item.equipped ? "Equipped" : "Not equipped"}
                        className="flex size-11 shrink-0 cursor-pointer items-center justify-center"
                        disabled={item.qty === 0 && !item.equipped}
                        onClick={() => toggleEquip(item)}
                      >
                        <span
                          className={cx(
                            "relative h-6 w-10 rounded-full border transition-colors",
                            item.equipped
                              ? "border-verdant bg-verdant"
                              : "border-line bg-well",
                          )}
                        >
                          <span
                            className={cx(
                              "absolute top-0.5 left-0.5 size-[1.125rem] rounded-full shadow transition-transform",
                              item.equipped
                                ? "translate-x-4 bg-void"
                                : "translate-x-0 bg-faint",
                            )}
                          />
                        </span>
                      </button>
                    ) : (
                      <span className="w-11 shrink-0" aria-hidden />
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-col gap-1.5">
              <span className={cx(LABEL, "inline-flex items-center gap-1")}>
                <Coins className="size-3 text-gold/70" aria-hidden />
                Coins
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {COINS.map((coin) => (
                  <label
                    key={coin}
                    className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-well px-1 pt-1 pb-1.5 focus-within:border-gold"
                  >
                    <span className="text-[0.68rem] font-semibold uppercase text-faint">
                      {coin}
                    </span>
                    <input
                      className="w-full bg-transparent text-center text-base font-semibold tabular-nums text-ink outline-none"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label={`${coin} coins`}
                      value={coins[coin]}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        setInventory((inv) => ({
                          ...inv,
                          coins: {
                            ...inv.coins,
                            [coin]: clampInt(e.target.value, 999_999),
                          },
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <Text tone="tertiary">
              Use the switch to preview equipment or take it off. Undo reverses a swap in
              one step.
            </Text>
          </Stack>
        </CardBody>
      </Card>
      <GearStats />
    </Stack>
  );
}

function ItemEditor({
  item,
  canAttune,
  onChange,
  onRemove,
  onDone,
}: {
  item: InventoryItem;
  canAttune: boolean;
  onChange: (patch: Partial<InventoryItem>) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const entry = carriedEntry(item);
  const [linking, setLinking] = useState(false);
  const previousPreset = useRef(magicItem(entry?.name ?? ""));

  function setAka(aka: string) {
    const selected = catalogItem(aka);
    if (!selected) {
      onChange({ aka });
      return;
    }
    // Keep hand-edited effects. An intermediate keystroke may not match any item.
    const automatic =
      !item.effects.length ||
      JSON.stringify(item.effects) === JSON.stringify(previousPreset.current?.effects);
    const preset = magicItem(selected.name);
    previousPreset.current = preset;
    onChange({
      aka,
      effects: automatic ? (preset?.effects ?? []) : item.effects,
      needsAttunement: !!selected.attunement,
      attuned: !!selected.attunement && item.attuned,
    });
  }

  function setEffect(index: number, patch: Partial<ItemEffect>) {
    onChange({
      effects: item.effects.map((e, i) => (i === index ? { ...e, ...patch } : e)),
    });
  }

  function changeTarget(index: number, target: EffectTarget) {
    const spec = EFFECT_TARGETS.find((t) => t.id === target);
    setEffect(index, { target, value: spec?.fallback ?? 1, maxScore: undefined });
  }

  return (
    <li className="flex shrink-0 animate-fade-in flex-col gap-2 rounded-lg border border-gold/50 bg-surface p-2.5">
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Name</span>
        <input
          className={FIELD}
          value={item.name}
          autoFocus
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className={LABEL}>Real item (optional)</span>
        <div className="flex gap-1">
          <input
            className={FIELD + " min-w-0 flex-1"}
            aria-label="Real item (optional)"
            placeholder="e.g. Ring of Protection"
            value={item.aka}
            onChange={(event) => setAka(event.target.value)}
          />
          <Button icon={Search} aria-haspopup="dialog" onClick={() => setLinking(true)}>
            Find
          </Button>
        </div>
        <Drawer
          open={linking}
          title="Link a real item"
          icon={BookOpen}
          onClose={() => setLinking(false)}
        >
          <ItemCatalog
            onLink={(entry) => {
              setAka(entry.name);
              setLinking(false);
            }}
            onClose={() => setLinking(false)}
          />
        </Drawer>
      </div>
      {entry && (
        <div className="rounded-lg bg-well px-2.5 pt-2 text-sm text-muted">
          <p>{itemSummary(entry)}</p>
          {entry.attunement && <p>{attunementLabel(entry)}</p>}
          <ItemReference entry={entry} />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className={LABEL}>Effects while equipped</span>
        {item.effects.length === 0 ? (
          <span className="text-xs text-faint">
            No automatic stat changes. Add an effect if needed.
          </span>
        ) : null}
        {item.effects.map((effect, index) => {
          const spec = EFFECT_TARGETS.find((t) => t.id === effect.target);
          return (
            <div
              key={index}
              className="flex flex-col gap-1.5 rounded-lg border border-line bg-well/50 p-2"
            >
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 text-sm leading-snug text-gold-soft">
                  {effectLabel(effect)}
                </span>
                <button
                  type="button"
                  className={STEP}
                  aria-label={`Remove ${effectLabel(effect)}`}
                  onClick={() =>
                    onChange({ effects: item.effects.filter((_, i) => i !== index) })
                  }
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <Picker
                label="Effect"
                options={EFFECT_TARGETS.map((t) => ({
                  id: t.id,
                  label: t.label,
                  detail: t.id.startsWith("set:")
                    ? "Set a minimum score"
                    : t.id.startsWith("add:")
                      ? "Modify the existing score"
                      : undefined,
                }))}
                value={effect.target}
                onChange={(id) => changeTarget(index, id as EffectTarget)}
              />
              <label className="flex items-center gap-2">
                <span className={cx(LABEL, "w-14 shrink-0")}>Amount</span>
                <input
                  className={cx(FIELD, "w-24 py-1.5 text-center tabular-nums")}
                  aria-label="Amount"
                  inputMode="numeric"
                  value={effect.value}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value.replace(/[^\d-]/g, ""), 10);
                    if (Number.isNaN(n)) return;
                    setEffect(index, {
                      value: Math.min(spec?.max ?? 30, Math.max(spec?.min ?? -30, n)),
                      maxScore: undefined,
                    });
                  }}
                />
              </label>
            </div>
          );
        })}
        <Button
          size="sm"
          variant="secondary"
          icon={Plus}
          onClick={() =>
            onChange({ effects: [...item.effects, { target: "ac", value: 1 }] })
          }
        >
          Add effect
        </Button>
      </div>

      <label className="flex flex-col gap-1">
        <span className={LABEL}>Notes</span>
        <textarea
          className={cx(FIELD, "min-h-16 resize-none")}
          placeholder="What it does, charges, where it is…"
          value={item.note}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </label>
      <label className={cx(CHECK_ROW, "cursor-pointer")}>
        <input
          type="checkbox"
          className="size-4 accent-verdant"
          checked={item.needsAttunement}
          onChange={(e) => onChange({ needsAttunement: e.target.checked })}
        />
        <span className="flex-1">Requires attunement</span>
      </label>
      <label
        className={cx(
          CHECK_ROW,
          canAttune ? "cursor-pointer" : "cursor-not-allowed opacity-50",
        )}
      >
        <input
          type="checkbox"
          className="size-4 accent-verdant"
          checked={item.attuned}
          disabled={!canAttune}
          onChange={(e) => onChange({ attuned: e.target.checked })}
        />
        <Sparkles className="size-4 text-gold/80" aria-hidden />
        <span className="flex-1">Attuned</span>
        <span className="text-xs text-faint">
          {canAttune ? `max ${ATTUNE_MAX}` : `${ATTUNE_MAX}/${ATTUNE_MAX} used`}
        </span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="danger" size="sm" icon={Trash2} onClick={onRemove}>
          Remove
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon={Check}
          disabled={item.name.trim() === ""}
          onClick={onDone}
        >
          Done
        </Button>
      </div>
    </li>
  );
}
