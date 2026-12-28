/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { replaceSavedValue } from "../../../lib/kv";
import { useUndoableState } from "../../../lib/useUndoableState";
import { DEFAULT_SHEET as ready, describeSheetChange } from "../rules/sheet";
import GaryCompanion from "./GaryCompanion";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("draws a single brief response to local edits and stays still on undo, redo, reload and sync", () => {
  vi.useFakeTimers();
  const key = "test-reactions";
  const { result } = renderHook(() =>
    useUndoableState(key, ready, { describe: describeSheetChange, coalesceMs: 0 }),
  );
  const actor = () =>
    createElement(GaryCompanion, {
      mode: "portrait",
      history: result.current,
      sheet: result.current.value,
      bloodiedAt: 51,
      fallback: null,
    });
  const { container, rerender, unmount } = render(actor());
  const figure = () => container.querySelector("svg[data-stance]")!;
  const frame = (action: string, ms = 40) => {
    rerender(actor());
    act(() => vi.advanceTimersByTime(ms));
    expect(figure().getAttribute("data-reaction")).toBe(action);
  };
  const original = figure();
  frame("idle");
  act(() => result.current.set({ ...ready, hp: 31 }));
  frame("hurt");
  expect(figure().getAttribute("data-stance")).toBe("bloodied");
  act(() => result.current.set({ ...ready, hp: 27 }));
  frame("hurt");
  frame("idle", 900);
  expect(figure()).toBe(original);
  act(() => result.current.undo());
  frame("idle");
  act(() => result.current.redo());
  frame("idle");
  act(() => result.current.set(ready));
  frame("recover");
  act(() => replaceSavedValue("table-tools:" + key, JSON.stringify({ ...ready, hp: 0 })));
  frame("idle");
  expect(figure().getAttribute("data-stance")).toBe("down");
  act(() => result.current.set(ready));
  frame("recover");
  unmount();
  const remounted = render(actor());
  act(() => vi.advanceTimersByTime(40));
  expect(remounted.container.querySelector("svg[data-reaction=idle]")).toBeTruthy();
});
