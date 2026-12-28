import { describe, expect, it } from "vitest";
import {
  DEFAULT_INVENTORY,
  describeInventory,
  equipItem,
  MAGIC_ITEMS,
  normalizeInventory,
  QTY_MAX,
  type Inventory,
  type InventoryItem,
} from "./inventoryData";
import { addFromCatalog, catalogItem, searchCatalog } from "./itemCatalog";
import { computeGary } from "./stats";

function add(name: string, inventory: Inventory = DEFAULT_INVENTORY) {
  const entry = catalogItem(name);
  if (!entry) throw new Error("Missing entry " + name);
  return addFromCatalog(inventory, entry, "new-" + name);
}

describe("SRD item catalog", () => {
  it("has unique entries with rules pages and covers every automatic effect", () => {
    const all = searchCatalog("", "all");
    expect(all).toHaveLength(533);
    expect(searchCatalog("", "magic")).toHaveLength(319);
    expect(searchCatalog("", "gear")).toHaveLength(214);
    for (const entry of all) {
      expect(catalogItem(entry.name)).toBe(entry);
      expect(entry.page).toBeGreaterThanOrEqual(entry.rarity ? 209 : 91);
      expect(entry.page).toBeLessThanOrEqual(entry.rarity ? 253 : 102);
    }
    const boosts = searchCatalog("", "boosts");
    expect(boosts).toHaveLength(MAGIC_ITEMS.length);
    for (const preset of MAGIC_ITEMS) {
      const entry = catalogItem(preset.name);
      expect(boosts).toContain(entry);
      expect(!!entry?.attunement).toBe(preset.attune);
    }
  });

  it("finds aliases, apostrophes, bonuses and variants without depending on word order", () => {
    expect(catalogItem(" +1 SHIELD ")).toBe(catalogItem("Shield, +1"));
    expect(searchCatalog("luckstone", "boosts")[0]?.name).toBe("Stone of Good Luck");
    expect(searchCatalog("thieves' tools", "gear")[0]?.name).toBe("Thieves’ Tools");
    expect(searchCatalog("shield", "all")[0]?.name).toBe("Shield");
    expect(searchCatalog("giant storm belt", "boosts")[0]?.name).toBe(
      "Belt of Storm Giant Strength",
    );
    expect(searchCatalog("saves +1", "boosts").map((entry) => entry.name)).toContain(
      "Ring of Protection",
    );
    expect(searchCatalog("healing", "gear")).toEqual([]);
    expect(catalogItem("Potion of Greater Healing")).toMatchObject({
      detail: "4d4 + 4 HP",
      rarity: "Uncommon",
    });
    expect(catalogItem("Longsword")).toMatchObject({
      kind: "Martial Melee Weapon",
      cost: "15 GP",
      weight: "3 lb.",
    });
    expect(catalogItem("Wand of the War Mage, +2")).toMatchObject({
      attunement: "a Spellcaster",
      rarity: "Rare",
    });
  });

  it("adds a stowed item without spending coins, using a slot or changing combat stats", () => {
    const after = add("Robe of Stars");
    expect(after.coins).toEqual(DEFAULT_INVENTORY.coins);
    expect(after.items[0]).toMatchObject({
      name: "Robe of Stars",
      qty: 1,
      attuned: false,
      equipped: false,
      needsAttunement: true,
      effects: [{ target: "saves", value: 1 }],
    });
    expect(computeGary(after.items)).toEqual(computeGary(DEFAULT_INVENTORY.items));
    expect(normalizeInventory(JSON.parse(JSON.stringify(after)))).toEqual(after);
    expect(describeInventory(DEFAULT_INVENTORY, after)?.label).toBe(
      "Added Robe of Stars",
    );
    expect(add("Wand of the War Mage, +1").items[0]).toMatchObject({
      needsAttunement: true,
      effects: [],
    });
    expect(add("Weapon, +2").items[0]).toMatchObject({
      needsAttunement: false,
      effects: [],
    });
  });

  it("adds boosts unequipped and exchanges one attunement only after a choice", () => {
    const full = add("Robe of Stars");
    const id = full.items[0]!.id;
    expect(full.items[0]).toMatchObject({ equipped: false, attuned: false });
    expect(equipItem(full, id)).toBe(full);
    expect(equipItem(full, id, "missing")).toBe(full);
    const swapped = equipItem(full, id, "wrist-wraps");
    expect(swapped.items.filter((i) => i.attuned)).toHaveLength(3);
    expect(swapped.items[0]).toMatchObject({ equipped: true, attuned: true });
    expect(swapped.items.find((i) => i.id === "wrist-wraps")).toMatchObject({
      attuned: false,
      equipped: false,
    });
    const free = add("Robe of Stars", { ...DEFAULT_INVENTORY, items: [] });
    expect(equipItem(free, id).items[0]).toMatchObject({ equipped: true, attuned: true });
  });

  it("stacks by real item without replacing nicknames, effects, notes or attunement", () => {
    const stacked = add("Belt of Hill Giant Strength");
    expect(stacked.items).toHaveLength(DEFAULT_INVENTORY.items.length);
    expect(stacked.items[0]).toEqual({ ...DEFAULT_INVENTORY.items[0], qty: 2 });
    expect(describeInventory(DEFAULT_INVENTORY, stacked)?.label).toBe(
      "Lifting Belt 1 → 2",
    );
    const max = { ...stacked, items: stacked.items.map((i) => ({ ...i, qty: QTY_MAX })) };
    expect(add("Belt of Hill Giant Strength", max)).toBe(max);
  });

  it("caps Ioun bonuses in either order and never reduces a higher score", () => {
    const stone: InventoryItem = {
      ...add("Ioun Stone of Fortitude").items[0]!,
      attuned: true,
      equipped: true,
    };
    const belt: InventoryItem = {
      ...add("Belt of Dwarvenkind").items[0]!,
      attuned: true,
      equipped: true,
    };
    const bonus: InventoryItem = {
      ...stone,
      name: "Custom",
      effects: [{ target: "add:con", value: 4 }],
    };
    expect(computeGary([stone, belt]).scores.con).toBe(20);
    expect(computeGary([stone, bonus]).scores.con).toBe(21);
    expect(computeGary([bonus, stone]).scores.con).toBe(21);
    const strength = {
      ...add("Ioun Stone of Strength").items[0]!,
      attuned: true,
      equipped: true,
    };
    expect(computeGary([DEFAULT_INVENTORY.items[0]!, strength]).scores.str).toBe(21);
  });
});
