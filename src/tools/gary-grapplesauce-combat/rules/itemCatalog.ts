import {
  ATTUNE_MAX,
  effectLabel,
  magicItem,
  QTY_MAX,
  type Inventory,
  type InventoryItem,
} from "./inventoryData";
import items from "./srdItems.json";

// Curated SRD 5.2.1 equipment and Magic Items A–Z. See the tool README for the
// source and license. Only Gear imports this module. Combat reads saved effects.
export type CatalogEntry = {
  name: string;
  kind: string;
  page: number;
  detail?: string;
  weight?: string;
  cost?: string;
  rarity?: string;
  attunement?: string;
};

export type CatalogFilter = "all" | "gear" | "magic" | "boosts";

export function itemSummary(entry: CatalogEntry) {
  return [entry.kind, entry.rarity, entry.cost, entry.weight].filter(Boolean).join(" · ");
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();
}

const byName = new Map<string, CatalogEntry>();
const index = items.map((entry: CatalogEntry) => {
  const name = normalize(entry.name);
  byName.set(name, entry);
  if (entry.name === "Stone of Good Luck") {
    byName.set("luckstone", entry);
    byName.set("stone of good luck luckstone", entry);
  }
  if (/ \+\d$/.test(name)) byName.set(name.slice(-2) + " " + name.slice(0, -3), entry);
  const effects = magicItem(entry.name)?.effects.map(effectLabel).join(" ");
  const text = normalize(
    [entry.name, entry.kind, entry.detail, entry.rarity, effects].join(" "),
  );
  return { entry, text, boost: !!effects };
});

export function catalogItem(name: string) {
  return byName.get(normalize(name));
}

export function searchCatalog(query: string, filter: CatalogFilter) {
  const terms = normalize(query).split(" ").filter(Boolean);
  const matches = index.filter(({ entry, text, boost }) => {
    if (filter === "gear" && entry.rarity) return false;
    if (filter === "magic" && !entry.rarity) return false;
    if (filter === "boosts" && !boost) return false;
    return terms.every((term) => text.includes(term));
  });
  // Put exact matches (e.g. Shield) ahead of items that merely mention one.
  const exact = catalogItem(query);
  const result = matches.map(({ entry }) => entry);
  if (exact && result.includes(exact))
    return [exact, ...result.filter((item) => item !== exact)];
  return result;
}

export function carriedEntry(item: InventoryItem) {
  return catalogItem(item.aka || item.name);
}

export function addFromCatalog(
  inventory: Inventory,
  entry: CatalogEntry,
  id: string,
  equipBoost = false,
): Inventory {
  const existing = inventory.items.find(
    (item) => carriedEntry(item)?.name === entry.name,
  );
  if (existing) {
    if (existing.qty >= QTY_MAX) return inventory;
    return {
      ...inventory,
      items: inventory.items.map((item) =>
        item === existing ? { ...item, qty: item.qty + 1 } : item,
      ),
    };
  }

  // Keep the original quick-add behavior for a typed boost. Browsing adds to the bag.
  const effects = magicItem(entry.name)?.effects ?? [];
  const equipped = equipBoost && effects.length > 0;
  const item: InventoryItem = {
    id,
    name: entry.name,
    aka: entry.name,
    qty: 1,
    note: "",
    attuned:
      equipped &&
      !!entry.attunement &&
      inventory.items.filter((item) => item.attuned).length < ATTUNE_MAX,
    equipped,
    needsAttunement: !!entry.attunement,
    effects,
  };
  return { ...inventory, items: [item, ...inventory.items] };
}
