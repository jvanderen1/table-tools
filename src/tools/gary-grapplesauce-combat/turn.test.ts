import { describe, expect, it } from "vitest";
import { economyKey, normalizeTurn } from "./turn";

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
});
