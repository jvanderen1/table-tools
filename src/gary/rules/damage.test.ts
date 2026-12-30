import { describe, expect, it } from "vitest";
import {
  applyDeathSave,
  autoResistReason,
  commitHit,
  deathSaveTally,
  modifyDamage,
  previewHit,
  resolveEffectiveness,
} from "./damage";
import { DEFAULT_SHEET, type Sheet } from "./sheet";

const sheet = DEFAULT_SHEET;

describe("damage", () => {
  it.each([0, modifyDamage(1, "resistant"), modifyDamage(12, "immune")])(
    "ignores %i damage at zero HP, even for a critical hit",
    (damage) => {
      for (const stable of [false, true]) {
        const down = { ...sheet, hp: 0, stable, deathFailures: stable ? 0 : 2 };
        const landing = previewHit(down, damage, 103, true);
        expect(landing.failuresAdded).toBe(0);
        expect(commitHit(down, landing)).toBe(down);
      }
    },
  );

  it("halves, doubles, or drops a hit", () => {
    expect(modifyDamage(5, "resistant")).toBe(2);
    expect(modifyDamage(5, "vulnerable")).toBe(10);
    expect(modifyDamage(5, "immune")).toBe(0);
    expect(modifyDamage(5, "normal")).toBe(5);
  });

  it("resists weapon damage while Dig Deep is on, and everything while petrified", () => {
    const deep = { ...sheet, digDeepActive: true };
    expect(autoResistReason(deep, "slashing", true)).toBe("Dig Deep");
    expect(autoResistReason(deep, "fire", false)).toBeNull();
    expect(resolveEffectiveness("slashing", deep, "normal", true)).toBe("normal");
    const stone: Sheet = {
      ...sheet,
      conditions: { ...sheet.conditions, petrified: true },
    };
    expect(autoResistReason(stone, "fire", false)).toBe("Petrified");
  });

  it("spends temporary hit points before real ones", () => {
    expect(
      previewHit({ hp: 103, tempHp: 10, deathFailures: 0 }, 15, 103, false),
    ).toMatchObject({
      hp: 98,
      tempHp: 0,
      absorbedByTemp: 10,
      toHp: 5,
      massive: false,
      failuresAdded: 0,
    });
  });

  it("adds a death save failure only for a hit that lands at 0", () => {
    expect(
      previewHit({ hp: 4, tempHp: 0, deathFailures: 0 }, 4, 103, false),
    ).toMatchObject({
      hp: 0,
      failuresAdded: 0,
    });
    expect(
      previewHit({ hp: 0, tempHp: 0, deathFailures: 0 }, 5, 103, false).failuresAdded,
    ).toBe(1);
    expect(
      previewHit({ hp: 0, tempHp: 0, deathFailures: 1 }, 5, 103, true).failuresAdded,
    ).toBe(2);
    expect(
      previewHit({ hp: 0, tempHp: 0, deathFailures: 3 }, 5, 103, true).failuresAdded,
    ).toBe(0);
  });

  it("kills him outright when one hit deals his maximum", () => {
    const landing = previewHit({ hp: 10, tempHp: 0, deathFailures: 0 }, 103, 103, false);
    expect(landing.massive).toBe(true);
    expect(landing.failuresAdded).toBe(0);
    const next = commitHit({ ...sheet, hp: 10 }, landing);
    expect(next.hp).toBe(0);
    expect(next.deathFailures).toBe(3);
    expect(next.stable).toBe(false);
    expect(next.conditions.unconscious).toBe(true);
  });

  it("restarts the death saves when a stable creature is hit", () => {
    const stable: Sheet = {
      ...sheet,
      hp: 0,
      stable: true,
      deathSuccesses: 3,
      conditions: { ...sheet.conditions, unconscious: true },
    };
    const landing = previewHit(stable, 8, 103, false);
    const next = commitHit(stable, landing);
    expect(next.stable).toBe(false);
    expect(next.deathSuccesses).toBe(0);
    expect(next.deathFailures).toBe(1);
  });

  it("counts a death save, and a natural 20 wakes him", () => {
    expect(deathSaveTally(0, 0, 1, 1)).toEqual({
      successes: 0,
      failures: 2,
      stable: false,
    });
    expect(deathSaveTally(0, 0, 9, 14)).toEqual({
      successes: 1,
      failures: 0,
      stable: false,
    });
    expect(deathSaveTally(2, 0, 12, 12).stable).toBe(true);
    expect(deathSaveTally(2, 2, 1, 1)).toEqual({
      successes: 2,
      failures: 3,
      stable: false,
    });

    const down = { ...sheet, hp: 0 };
    const woke = applyDeathSave(down, 20, 20);
    expect(woke.hp).toBe(1);
    expect(woke.deathFailures).toBe(0);
    expect(woke.conditions.unconscious).toBe(false);
    expect(applyDeathSave(down, 9, 9).deathFailures).toBe(1);
    expect(applyDeathSave(down, 9, 9).conditions.unconscious).toBe(true);
  });
});
