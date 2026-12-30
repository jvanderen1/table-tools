import { describe, expect, it } from "vitest";
import { makeBuff } from "./buffs";
import { type Swing } from "./turn";
import {
  armorClass,
  DEFAULT_SHEET,
  HIT_DICE_MAX,
  describeSheetChange,
  diedOf,
  effectsFor,
  grappleOnHit,
  meatShieldCover,
  normalizeSheet,
  wake,
  type Sheet,
} from "./sheet";
import { DEFAULT_GARY, computeGary } from "./stats";

describe("Armor Class", () => {
  it("reports the actual equipment contribution", () => {
    expect(armorClass(DEFAULT_SHEET, DEFAULT_GARY)).toEqual({
      ironChin: 12,
      constitution: 3,
      gear: 3,
      shield: 0,
      base: 18,
      covered: null,
    });
    expect(armorClass(DEFAULT_SHEET, computeGary([]))).toMatchObject({
      base: 15,
      gear: 0,
    });
  });
  it("applies Shield of Faith to everyone and half cover only against other attackers", () => {
    const shield = makeBuff("shield");
    const sheet = { ...DEFAULT_SHEET, grappleCount: 2, buffs: [shield] };
    expect(armorClass(sheet, DEFAULT_GARY)).toMatchObject({
      base: 20,
      covered: 22,
      shield: 2,
    });
    expect(
      armorClass({ ...sheet, buffs: [{ ...shield, armed: false }] }, DEFAULT_GARY),
    ).toMatchObject({ base: 18, covered: 20, shield: 0 });
  });
});

function swing(id: string, spends: boolean): Swing {
  return { id, part: "action", choiceId: "attack", spends };
}

describe("Gary's free hands", () => {
  it("migrates the old switch and keeps the count between zero and two", () => {
    const old = normalizeSheet({ holdingGrapple: true });
    expect(old.grappleCount).toBe(1);
    expect(old).not.toHaveProperty("holdingGrapple");
    expect(normalizeSheet({ holdingGrapple: false }).grappleCount).toBe(0);
    expect(normalizeSheet({ grappleCount: 0, holdingGrapple: true }).grappleCount).toBe(
      0,
    );
    expect(normalizeSheet({ grappleCount: 3 }).grappleCount).toBe(2);
    expect(normalizeSheet({ grappleCount: 1.7 }).grappleCount).toBe(1);
    expect(normalizeSheet({ grappleCount: -1 }).grappleCount).toBe(0);
    expect(normalizeSheet({ grappleCount: NaN }).grappleCount).toBe(0);
  });

  it("allows one grapple per hit and one per hand, even after releasing and reloading", () => {
    const ready = normalizeSheet({
      swings: [
        { ...swing("a", true), call: "hit" },
        { ...swing("b", false), call: "hit" },
        { ...swing("c", false), call: "miss" },
        { ...swing("d", false), call: "hit" },
      ],
    });
    expect(grappleOnHit(ready, "c")).toBe(ready);
    expect(grappleOnHit(ready, "missing")).toBe(ready);
    const one = grappleOnHit(ready, "a");
    expect(grappleOnHit(one, "a")).toBe(one);
    const both = grappleOnHit(one, "b");
    expect(both.grappleCount).toBe(2);
    expect(describeSheetChange(one, both)?.label).toBe("Grapples 1 → 2");
    expect([ready, one, both].map(meatShieldCover)).toEqual([0, 2, 2]);
    expect(grappleOnHit(both, "d")).toBe(both);
    const released = normalizeSheet({ ...both, grappleCount: 1 });
    expect(grappleOnHit(released, "b")).toBe(released);
    expect(grappleOnHit(released, "d").grappleCount).toBe(2);
  });

  it("ends both holds on incapacitation, but being grappled doesn't free Gary’s targets", () => {
    const both = normalizeSheet({
      grappleCount: 2,
      conditions: { ...DEFAULT_SHEET.conditions, grappled: true },
    });
    expect(both.grappleCount).toBe(2);
    for (const condition of [
      "incapacitated",
      "paralyzed",
      "petrified",
      "stunned",
      "unconscious",
    ]) {
      const conditions = { ...both.conditions, [condition]: true };
      expect(normalizeSheet({ ...both, conditions }).grappleCount).toBe(0);
    }
    expect(normalizeSheet({ ...both, hp: 0 }).grappleCount).toBe(0);
    expect(normalizeSheet({ ...both, exhaustion: 6 }).grappleCount).toBe(0);
    expect(normalizeSheet({ ...both, deathFailures: 3 }).grappleCount).toBe(0);
  });
});

describe("sheet", () => {
  it("fills an older save and clamps the tracks", () => {
    const raw = {
      ...DEFAULT_SHEET,
      hitDice: 40,
      exhaustion: 9,
      deathFailures: 8,
      guardedMind: undefined,
      swings: "nope",
    } as unknown as Sheet;
    const next = normalizeSheet(raw);
    expect(next.hitDice).toBe(HIT_DICE_MAX);
    expect(next.exhaustion).toBe(6);
    expect(next.deathFailures).toBe(3);
    expect(next.guardedMind).toBe(true);
    expect(next.swings).toEqual([]);
  });

  it("names a swing by whether it spent the action", () => {
    const first = {
      ...DEFAULT_SHEET,
      swings: [swing("a", true)],
    };
    expect(describeSheetChange(DEFAULT_SHEET, first)?.label).toBe("First attack");
    const extra = {
      ...first,
      swings: [swing("a", true), swing("b", false)],
    };
    expect(describeSheetChange(first, extra)?.label).toBe("Extra attack");
    expect(describeSheetChange(extra, { ...extra, swings: [] })?.label).toBe(
      "Reset turn",
    );
    expect(describeSheetChange(DEFAULT_SHEET, DEFAULT_SHEET)).toBeNull();
  });

  it("shortens a change that touches more than three fields", () => {
    const next = {
      ...DEFAULT_SHEET,
      hp: 90,
      tempHp: 5,
      moxie: 4,
      exhaustion: 1,
    };
    expect(describeSheetChange(DEFAULT_SHEET, next)?.label).toBe(
      `HP ${DEFAULT_SHEET.hp} → 90, Temp HP 0 → 5, Moxie 5 → 4 +1 more`,
    );
  });

  it("bounds invalid saved resources and tracks manual turn changes", () => {
    expect(normalizeSheet({ ...DEFAULT_SHEET, moxie: 6, tempHp: -1 })).toMatchObject({
      moxie: 5,
      tempHp: 0,
    });
    const after = { ...DEFAULT_SHEET, turn: { ...DEFAULT_SHEET.turn, action: true } };
    expect(describeSheetChange(DEFAULT_SHEET, after)?.label).toBe("Action used");
  });

  it("clears death saves only when healing raises him off 0", () => {
    const down: Sheet = {
      ...DEFAULT_SHEET,
      hp: 0,
      deathSuccesses: 2,
      deathFailures: 1,
      conditions: { ...DEFAULT_SHEET.conditions, unconscious: true },
    };
    const woke = wake(down, 4);
    expect(woke.hp).toBe(4);
    expect(woke.deathSuccesses).toBe(0);
    expect(woke.deathFailures).toBe(0);
    expect(woke.conditions.unconscious).toBe(false);

    const standing = wake({ ...DEFAULT_SHEET, hp: 10, deathFailures: 1 }, 12);
    expect(standing.hp).toBe(12);
    expect(standing.deathFailures).toBe(1);
  });

  it("treats 0 HP as unconscious, and three failed saves as dead", () => {
    const down = effectsFor({ ...DEFAULT_SHEET, hp: 0 }, DEFAULT_GARY);
    expect(down.speed.value).toBe(0);
    expect(down.cantAct.length).toBeGreaterThan(0);
    expect(down.dead).toBe(false);

    expect(diedOf({ ...DEFAULT_SHEET, deathFailures: 3 })).toBe("saves");
    expect(effectsFor({ ...DEFAULT_SHEET, deathFailures: 3 }, DEFAULT_GARY).dead).toBe(
      true,
    );
    expect(diedOf({ ...DEFAULT_SHEET, exhaustion: 6 })).toBe("exhaustion");
  });

  it("ignores Exhaustion below 6 while Dig Deep is on", () => {
    const tired = { ...DEFAULT_SHEET, exhaustion: 3 };
    expect(effectsFor(tired, DEFAULT_GARY).d20Penalty).toBe(6);
    expect(effectsFor({ ...tired, digDeepActive: true }, DEFAULT_GARY).d20Penalty).toBe(
      0,
    );
  });
});
