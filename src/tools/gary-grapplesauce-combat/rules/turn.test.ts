import { describe, expect, it } from "vitest";
import { economyKey, normalizeTurn, swingMax, swingSpends } from "./turn";

describe("turn track", () => {
  it("maps move parts onto action, bonus, and reaction", () => {
    expect(economyKey("Bonus Action")).toBe("bonus");
    expect(economyKey("free")).toBeNull();
    expect(economyKey("reaction")).toBe("reaction");
  });

  it("drops a half-saved turn back to a blank one", () => {
    expect(normalizeTurn({ action: true, hardKnocks: "endanger" })).toMatchObject({
      action: true,
      bonus: false,
      hardKnocks: "endanger",
      push: false,
    });
    expect(normalizeTurn({ hardKnocks: "nope" }).hardKnocks).toBeNull();
  });

  it("counts two swings for Attack and spends the action on the first only", () => {
    expect(swingMax("attack")).toBe(2);
    expect(swingMax("fisticuffs")).toBe(1);
    const first = { id: "a", part: "action" as const, choiceId: "attack", spends: true };
    const second = {
      id: "b",
      part: "action" as const,
      choiceId: "attack",
      spends: false,
    };
    expect(swingSpends([first, second], "action")).toBe(true);
    expect(swingSpends([second], "action")).toBe(false);
  });
});
