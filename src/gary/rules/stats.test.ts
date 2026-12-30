import { describe, expect, it } from "vitest";
import { DEFAULT_INVENTORY } from "./inventoryData";
import { computeGary } from "./stats";

describe("computeGary", () => {
  it("matches the equipped sheet: belt, wraps, and towel", () => {
    const gary = computeGary(DEFAULT_INVENTORY.items);
    expect(gary.scores.str).toBe(21);
    expect(gary.conMod).toBe(3);
    expect(gary.hpMax).toBe(103);
    expect(gary.ac).toBe(18);
    expect(gary.attack).toBe(9);
    expect(gary.grappleDC).toBe(17);
    expect(gary.athletics).toBe(13);
    expect(gary.fisticuffsDie).toBe(10);
    expect(gary.fisticuffsBonus).toBe(5);
    expect(gary.bloodiedAt).toBe(51);
  });

  it("matches all 18 skills on Gary’s D&D Beyond sheet in order", () => {
    const { skills } = computeGary(DEFAULT_INVENTORY.items);
    expect(new Set(skills.map((skill) => skill.id)).size).toBe(18);
    expect(skills.map(({ label, ability, bonus }) => [label, ability, bonus])).toEqual([
      ["Acrobatics", "dex", 3],
      ["Animal Handling", "wis", 6],
      ["Arcana", "int", 0],
      ["Athletics", "str", 13],
      ["Deception", "cha", 1],
      ["History", "int", 0],
      ["Insight", "wis", 6],
      ["Intimidation", "cha", 1],
      ["Investigation", "int", 0],
      ["Medicine", "wis", 2],
      ["Nature", "int", 4],
      ["Perception", "wis", 6],
      ["Performance", "cha", 1],
      ["Persuasion", "cha", 1],
      ["Religion", "int", 0],
      ["Sleight of Hand", "dex", 3],
      ["Stealth", "dex", 3],
      ["Survival", "wis", 2],
    ]);
  });

  it("applies gear to each skill once, including proficiency and expertise", () => {
    const { skills } = computeGary([
      {
        id: "charm",
        name: "Charm",
        aka: "",
        note: "",
        qty: 1,
        equipped: true,
        attuned: false,
        needsAttunement: false,
        effects: [
          { target: "set:int", value: 19 },
          { target: "checks", value: 1 },
        ],
      },
    ]);
    const bonus = (id: string) => skills.find((skill) => skill.id === id)?.bonus;
    expect(bonus("arcana")).toBe(5);
    expect(bonus("nature")).toBe(9);
    expect(bonus("athletics")).toBe(8);
    expect(bonus("animal-handling")).toBe(7);
  });

  it("drops back to Strength 8 and a lower AC with nothing equipped", () => {
    const bare = computeGary(
      DEFAULT_INVENTORY.items.map((item) => ({
        ...item,
        equipped: false,
        attuned: false,
      })),
    );
    expect(bare.scores.str).toBe(8);
    expect(bare.ac).toBe(15);
    expect(bare.attack).toBe(3);
    expect(bare.grappleDC).toBe(11);
    expect(bare.athletics).toBe(7);
  });
});
