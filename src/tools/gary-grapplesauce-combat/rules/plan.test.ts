import { describe, expect, it } from "vitest";
import { headerChips, planFor, reactionPlan } from "./plan";
import { DEFAULT_SHEET } from "./sheet";
import { DEFAULT_GARY } from "./stats";

const broke = { ...DEFAULT_SHEET, moxie: 0 };

describe("plans", () => {
  it("offers One-Two only while Moxie remains", () => {
    expect(planFor("damage", DEFAULT_SHEET, DEFAULT_GARY).choices?.[0]?.id).toBe(
      "one-two",
    );
    const dry = planFor("damage", broke, DEFAULT_GARY);
    expect(dry.choices).toBeUndefined();
    expect(dry.bonus).toMatch(/Fisticuffs/);
  });

  it("spends Brace Up before Dig Deep, then Dig Deep again", () => {
    expect(planFor("survive", DEFAULT_SHEET, DEFAULT_GARY).choices?.[0]?.id).toBe(
      "brace",
    );
    expect(planFor("survive", broke, DEFAULT_GARY).choices?.[0]?.id).toBe("dig-deep");
    const spent = { ...broke, digDeep: false };
    expect(planFor("survive", spent, DEFAULT_GARY).choices?.[0]?.id).toBe(
      "dig-deep-again",
    );
    const doomed = planFor("survive", { ...spent, exhaustion: 5 }, DEFAULT_GARY);
    expect(doomed.choices).toBeUndefined();
    expect(doomed.bonus).toMatch(/Exhaustion 6/);
  });

  it("keeps the Mage Slayer reaction with no Moxie", () => {
    const plan = planFor("mage", broke, DEFAULT_GARY);
    expect(plan.choices).toBeUndefined();
    expect(plan.reaction).toMatch(/Mage Slayer/);
  });

  it("labels the signature reactions and Dig Deep", () => {
    const unbowed = reactionPlan("bloodied", DEFAULT_GARY);
    expect(unbowed.choices?.[0]?.apply).toBe("bloodied-unbowed");
    expect(headerChips(unbowed)).toEqual(["1 Reaction"]);
    expect(headerChips(planFor("survive", broke, DEFAULT_GARY))).toEqual(["1 Bonus"]);
    expect(
      headerChips(planFor("survive", { ...broke, digDeep: false }, DEFAULT_GARY)),
    ).toContain("1 Exhaustion");
  });
});
