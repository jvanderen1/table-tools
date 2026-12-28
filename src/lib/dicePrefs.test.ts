import { describe, expect, it } from "vitest";
import { clampHoldSeconds, parseDiceHold } from "./dicePrefs";

describe("dice hold", () => {
  it("keeps a typed duration and defaults to a one-second minimum", () => {
    expect(clampHoldSeconds(4)).toBe(4);
    expect(clampHoldSeconds(12.2)).toBe(12);
    expect(clampHoldSeconds(0)).toBe(1);
    expect(clampHoldSeconds(Number.NaN)).toBe(1);
  });

  it("reads the current value and the older saved forms", () => {
    expect(parseDiceHold({ seconds: 9, stay: false })).toEqual({
      seconds: 9,
      stay: false,
    });
    expect(parseDiceHold({ seconds: 1, stay: true })).toEqual({ seconds: 1, stay: true });
    expect(parseDiceHold(8)).toEqual({ seconds: 8, stay: false });
    expect(parseDiceHold("stay")).toEqual({ seconds: 1, stay: true });
    expect(parseDiceHold("5")).toBeNull();
  });
});
