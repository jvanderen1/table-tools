import { describe, expect, it } from "vitest";
import { type RollEffect } from "./conditions";
import {
  acBonus,
  describeBuffs,
  grantsAdvantage,
  makeBuff,
  normalizeBuffs,
  rollMode,
  takeBuffs,
  upsertBuff,
} from "./buffs";

const plain: RollEffect = { roll: "normal", advantage: [], disadvantage: [] };
const disadvantaged: RollEffect = {
  roll: "disadvantage",
  advantage: [],
  disadvantage: [{ label: "Poisoned" }],
};

function scripted(faces: number[]) {
  let index = 0;
  return () => {
    const face = faces[index] ?? 1;
    index += 1;
    return face;
  };
}

describe("takeBuffs", () => {
  it("adds Guidance to a check and then drops it", () => {
    const guidance = makeBuff("guidance");
    const taken = takeBuffs([guidance], "check", "wis", scripted([3]));
    expect(taken.dice).toEqual([
      { buffId: guidance.id, label: "Guidance", sides: 4, face: 3 },
    ]);
    expect(taken.next).toEqual([]);
  });

  it("leaves Guidance alone on a save, and uses it on initiative", () => {
    const guidance = makeBuff("guidance");
    expect(takeBuffs([guidance], "save", "dex", scripted([1])).next).toEqual([guidance]);
    expect(takeBuffs([guidance], "initiative", "dex", scripted([2])).dice[0]?.face).toBe(
      2,
    );
  });

  it("does not spend a paused buff", () => {
    const guidance = { ...makeBuff("guidance"), armed: false };
    const taken = takeBuffs([guidance], "check", "str", scripted([4]));
    expect(taken.dice).toEqual([]);
    expect(taken.next).toEqual([guidance]);
  });

  it("keeps Bless and adds it to attacks and saves only", () => {
    const bless = makeBuff("bless");
    const attack = takeBuffs([bless], "attack", undefined, scripted([4]));
    expect(attack.dice[0]?.face).toBe(4);
    expect(attack.next).toEqual([bless]);
    expect(takeBuffs([bless], "check", "str", scripted([1])).dice).toEqual([]);
  });

  it("does not spend a one-shot die on a natural attack hit or miss", () => {
    const bardic = makeBuff("bardic", { die: 8 });
    const taken = takeBuffs([bardic], "attack", undefined, scripted([8]), true);
    expect(taken.dice).toEqual([]);
    expect(taken.next).toEqual([bardic]);
  });
});

describe("buff bookkeeping", () => {
  it("replaces the same kind and sums Shield of Faith", () => {
    const first = makeBuff("guidance");
    const second = makeBuff("guidance");
    expect(upsertBuff([first], second)).toEqual([second]);
    expect(acBonus([makeBuff("shield"), { ...makeBuff("shield"), armed: false }])).toBe(
      2,
    );
  });

  it("cancels advantage from a buff against disadvantage", () => {
    const buffs = [makeBuff("advantage", { ability: "dex" })];
    expect(grantsAdvantage(buffs, "initiative", "dex")).toBe(true);
    expect(grantsAdvantage(buffs, "check", "str")).toBe(false);
    expect(rollMode(disadvantaged, true)).toBe("normal");
    expect(rollMode(plain, true)).toBe("advantage");
  });

  it("describes what changed and drops junk from storage", () => {
    const guidance = makeBuff("guidance");
    expect(describeBuffs([], [guidance])).toBe("Guidance on");
    expect(normalizeBuffs([{ id: "x", kind: "nope" }, guidance, null])).toEqual([
      guidance,
    ]);
  });
});
