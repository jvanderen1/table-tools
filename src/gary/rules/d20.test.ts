import { describe, expect, it } from "vitest";
import { makeBuff } from "./buffs";
import { type RollEffect } from "./conditions";
import { resolveD20 } from "./d20";

const plain: RollEffect = { roll: "normal", advantage: [], disadvantage: [] };

function scripted(faces: number[]) {
  let index = 0;
  return () => {
    const face = faces[index] ?? 1;
    index += 1;
    return face;
  };
}

describe("resolveD20", () => {
  it("adds Guidance to the check and clears it", () => {
    const guidance = makeBuff("guidance");
    const resolved = resolveD20({
      label: "Perception",
      bonus: 6,
      effect: plain,
      kind: "check",
      ability: "wis",
      buffs: [guidance],
      roll: scripted([14, 3]),
    });
    expect(resolved.kept).toBe(14);
    expect(resolved.total).toBe(23);
    expect(resolved.bonusNote).toBe("Guidance 3");
    expect(resolved.nextBuffs).toEqual([]);
    expect(resolved.entry.faces?.map((face) => face.value)).toEqual([14, 3]);
    expect(resolved.entry.expression).toBe("1d20 + 6 + 1d4");
  });

  it("keeps Bardic Inspiration when the attack is a natural 20", () => {
    const bardic = makeBuff("bardic", { die: 8 });
    const resolved = resolveD20({
      label: "Unarmed to hit",
      bonus: 9,
      effect: plain,
      attack: true,
      kind: "attack",
      buffs: [bardic],
      roll: scripted([20, 8]),
    });
    expect(resolved.kept).toBe(20);
    expect(resolved.entry.flag).toBe("crit");
    expect(resolved.total).toBe(29);
    expect(resolved.nextBuffs).toEqual([bardic]);
  });

  it("does not spend Resistance on an automatic failure", () => {
    const resistance = makeBuff("resistance");
    const resolved = resolveD20({
      label: "Dex save",
      bonus: 4,
      effect: plain,
      autoFail: [{ label: "Paralyzed" }],
      kind: "save",
      ability: "dex",
      buffs: [resistance],
      roll: scripted([12, 4]),
    });
    expect(resolved.entry.result).toBe("Fail");
    expect(resolved.nextBuffs).toEqual([resistance]);
    expect(resolved.bonusDice).toEqual([]);
  });
});
