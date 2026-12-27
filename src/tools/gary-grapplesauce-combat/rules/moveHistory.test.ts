/** @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useUndoableState } from "../../../lib/useUndoableState";
import type { PlanChoice } from "./plan";
import { DEFAULT_SHEET, describeSheetChange, normalizeSheet } from "./sheet";
import { recordMove, resolveSwagger } from "./spend";
import { FRESH_TURN, swingSpends } from "./turn";

const haymaker: PlanChoice = {
  id: "haymaker",
  label: "Haymaker",
  detail: "",
  cost: 1,
  part: "No action",
  apply: "moxie",
};

function history(key: string) {
  return renderHook(() =>
    useUndoableState(key, DEFAULT_SHEET, {
      normalize: normalizeSheet,
      describe: describeSheetChange,
      coalesceMs: 0,
    }),
  ).result;
}

describe("combat history", () => {
  it("undoes a pending Haymaker once, even after another edit and repeated Undo", () => {
    const state = history("test-haymaker");
    act(() =>
      state.current.set((sheet) => recordMove(sheet, haymaker, { bloodied: false })),
    );
    expect(state.current.value).toMatchObject({ moxie: 4, turn: { haymaker: true } });
    act(() => state.current.set((sheet) => ({ ...sheet, hp: 72 })));
    act(() => state.current.undo());
    expect(state.current.value.moxie).toBe(4);
    act(() => state.current.undo());
    act(() => state.current.undo());
    expect(state.current.value).toEqual(DEFAULT_SHEET);
    expect(state.current.past).toHaveLength(0);
    act(() => state.current.redo());
    expect(state.current.value).toMatchObject({ moxie: 4, turn: { haymaker: true } });
  });

  it("restores the bonus action, Moxie, and temporary HP together", () => {
    const state = history("test-brace");
    const brace: PlanChoice = {
      ...haymaker,
      id: "brace-up",
      label: "Brace Up",
      part: "Bonus Action",
      auto: "brace",
    };
    act(() =>
      state.current.set((sheet) =>
        recordMove(sheet, brace, { bloodied: false, braceTemp: 12 }),
      ),
    );
    expect(state.current.value).toMatchObject({
      moxie: 4,
      tempHp: 12,
      turn: { bonus: true, moves: { bonus: "brace-up" } },
    });
    act(() => state.current.undo());
    expect(state.current.value).toEqual(DEFAULT_SHEET);
  });

  it("restores a critical swing and its cost across a new turn", () => {
    const state = history("test-attack");
    const combo: PlanChoice = {
      ...haymaker,
      id: "one-two",
      label: "One-Two",
      part: "Bonus Action",
    };
    act(() =>
      state.current.set((sheet) =>
        recordMove(sheet, combo, {
          bloodied: false,
          critical: true,
          swing: {
            id: "first",
            part: "bonus",
            choiceId: "one-two",
            spends: true,
            call: "hit",
          },
        }),
      ),
    );
    act(() =>
      state.current.set((sheet) => ({
        ...sheet,
        turn: FRESH_TURN,
        swings: [],
        crit: false,
      })),
    );
    act(() => state.current.undo());
    expect(state.current.value.crit).toBe(true);
    expect(state.current.value.moxie).toBe(4);
    expect(swingSpends(state.current.value.swings, "bonus")).toBe(true);
    act(() => state.current.undo());
    expect(state.current.value).toEqual(DEFAULT_SHEET);
  });

  it("accepts a Swagger refund only for its pending roll, once", () => {
    const swagger: PlanChoice = {
      ...haymaker,
      id: "swagger",
      label: "Swagger",
      apply: "swagger",
      auto: "swagger",
    };
    const four = { ...DEFAULT_SHEET, moxie: 4 };
    const paid = recordMove(four, swagger, { bloodied: false, swaggerRoll: "current" });
    expect(resolveSwagger(paid, "stale", true)).toBe(paid);
    const refund = resolveSwagger(paid, "current", true);
    expect(refund).toMatchObject({ moxie: 4, swagger: false, turn: { swagger: null } });
    expect(resolveSwagger(refund, "current", true)).toBe(refund);
  });
});
