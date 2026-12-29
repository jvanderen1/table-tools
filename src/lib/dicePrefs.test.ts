import { describe, expect, it, vi } from "vitest";
import { storeGet } from "./kv";
import { clampHoldSeconds, parseDiceHold, readDicePrefs } from "./dicePrefs";

vi.mock("./kv", () => ({ storeGet: vi.fn() }));

it("defaults to Quick or reduced motion and honors every saved dice mode", () => {
  try {
    let reduced = false;
    vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
    expect(readDicePrefs().mode).toBe("quick");
    reduced = true;
    expect(readDicePrefs().mode).toBe("instant");
    for (const [stored, mode] of [
      [true, "cinematic"],
      ["quick", "quick"],
      [false, "instant"],
    ] as const) {
      vi.mocked(storeGet).mockReturnValueOnce(JSON.stringify(stored));
      expect(readDicePrefs().mode).toBe(mode);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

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
