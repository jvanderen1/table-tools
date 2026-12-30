/** @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { encodeHistory, useUndoableState } from "./useUndoableState";

describe("useUndoableState", () => {
  it("only encodes new snapshots and preserves the exact backup format", () => {
    let encodes = 0;
    const step = (n: number) => ({
      id: String(n),
      at: n,
      label: 'Gear "notes"\n⚔',
      key: "item",
      state: {
        toJSON() {
          encodes++;
          return { qty: n };
        },
      },
    });
    const past = Array.from({ length: 40 }, (_, i) => step(i));
    const first = encodeHistory(past, []);
    expect(encodes).toBe(40);
    expect(encodeHistory(past, [])).toBe(first);
    const future = [step(41)];
    past.pop();
    const after = encodeHistory(past, future);
    expect(encodes).toBe(41);
    expect(after).toBe(JSON.stringify({ past, future }));
  });

  it("preserves usable Undo steps if another saved step is damaged", () => {
    const step = { id: "1", label: "Roll", at: 23, key: "turn", state: 0 };
    localStorage.setItem(
      "table-tools:gary-grapplesauce-combat:damaged-history",
      JSON.stringify({ past: [step, null, 5, {}], future: false }),
    );
    const { result } = renderHook(() =>
      useUndoableState("damaged", 1, { describe: () => null }),
    );
    expect(result.current.past).toEqual([step]);
    expect(result.current.future).toEqual([]);
    act(() => result.current.undo());
    expect(result.current.value).toBe(0);
  });

  it("does not re-encode unchanged history on mount and keeps immediate Undo", () => {
    const key = "table-tools:gary-grapplesauce-combat:restored-history";
    const step = { id: "a", label: "Previous", at: 1, key: "qty", state: 3 };
    const raw = JSON.stringify({ past: [step], future: [] }, null, 2);
    localStorage.setItem(key, raw);
    const { result, unmount } = renderHook(() =>
      useUndoableState("restored", 4, { describe: () => ({ label: "Qty" }) }),
    );
    expect(localStorage.getItem(key)).toBe(raw);
    act(() => result.current.undo());
    expect(result.current.value).toBe(3);
    expect(JSON.parse(localStorage.getItem(key)!).future[0].state).toBe(4);
    act(() => result.current.redo());
    expect(result.current.value).toBe(4);
    unmount();
  });

  it("reopens a bounded history after a multi-step undo and a new edit", () => {
    const open = () =>
      renderHook(() =>
        useUndoableState("bounded", 0, {
          describe: (_, next) => ({ label: String(next) }),
          coalesceMs: 0,
        }),
      );
    const first = open();
    act(() => {
      for (let i = 1; i <= 90; i++) first.result.current.set(i);
    });
    act(() => first.result.current.undo(3));
    first.unmount();
    const second = open();
    expect(second.result.current.value).toBe(87);
    expect(second.result.current.past).toHaveLength(37);
    act(() => second.result.current.redo(2));
    expect(second.result.current.value).toBe(89);
    act(() => second.result.current.set(101));
    second.unmount();
    const third = open();
    expect(third.result.current.future).toEqual([]);
    act(() => third.result.current.undo(40));
    expect(third.result.current.value).toBe(50);
    third.unmount();
  });
  it("undoes, redoes, and drops the stack without changing the value", () => {
    const { result } = renderHook(() =>
      useUndoableState("unit-undo", 0, {
        describe: (prev, next) => ({ label: `${prev} → ${next}`, key: String(next) }),
        coalesceMs: 0,
      }),
    );
    act(() => result.current.set(1));
    act(() => result.current.set(2));
    expect(result.current.value).toBe(2);
    expect(result.current.past).toHaveLength(2);

    act(() => result.current.undo());
    expect(result.current.value).toBe(1);
    act(() => result.current.redo());
    expect(result.current.value).toBe(2);

    act(() => result.current.clear());
    expect(result.current.value).toBe(2);
    expect(result.current.past).toHaveLength(0);
  });

  it("merges quick repeats of the same change into one step", () => {
    const { result } = renderHook(() =>
      useUndoableState("unit-coalesce", 0, {
        describe: (prev, next) => ({ label: `${prev} → ${next}`, key: "n" }),
        coalesceMs: 10_000,
      }),
    );
    act(() => result.current.set(1));
    act(() => result.current.set(2));
    expect(result.current.past).toHaveLength(1);
    expect(result.current.past[0]?.label).toBe("0 → 2");
    act(() => result.current.undo());
    expect(result.current.value).toBe(0);
  });
});
