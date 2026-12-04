import { describe, expect, it } from "vitest";
import type { Swing } from "./turn";
import {
  DEFAULT_SHEET,
  HIT_DICE_MAX,
  describeSheetChange,
  diedOf,
  effectsFor,
  normalizeSheet,
  revertSnap,
  wake,
  type Sheet,
} from "./sheet";
import { DEFAULT_GARY } from "./stats";

function swing(id: string, spends: boolean): Swing {
  return { id, part: "action", choiceId: "attack", spends };
}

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
    expect(describeSheetChange(extra, { ...extra, swings: [] })?.label).toBe("New turn");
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

  it("puts back only the fields one play tap changed", () => {
    const before = { ...DEFAULT_SHEET, hp: 100, moxie: 5, digDeep: true };
    const after = { ...DEFAULT_SHEET, hp: 90, moxie: 4, digDeep: false };
    const current = { ...after, hp: 80, tempHp: 12 };
    const reverted = revertSnap(current, { id: "play", before, after });
    expect(reverted.hp).toBe(90);
    expect(reverted.moxie).toBe(5);
    expect(reverted.digDeep).toBe(true);
    expect(reverted.tempHp).toBe(12);
  });

  it("leaves a condition alone once a later tap already changed it", () => {
    const after = {
      ...DEFAULT_SHEET,
      conditions: { ...DEFAULT_SHEET.conditions, poisoned: true },
    };
    const reverted = revertSnap(DEFAULT_SHEET, {
      id: "cond",
      before: DEFAULT_SHEET,
      after,
    });
    expect(reverted.conditions.poisoned).toBe(false);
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
