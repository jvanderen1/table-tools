/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { replaceSavedValue } from "../../../lib/kv";
import { useUndoableState } from "../../../lib/useUndoableState";
import { poseAt, timing } from "../rules/poses";
import { DEFAULT_SHEET as ready, describeSheetChange } from "../rules/sheet";
import type { Swing } from "../rules/turn";
import { useReaction } from "../useReaction";
import GaryCompanion from "./GaryCompanion";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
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
  frame("idle", timing.hurt.ms);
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

function useActor(still: boolean) {
  const history = useUndoableState("live-actor", ready, {
    describe: describeSheetChange,
    coalesceMs: 0,
  });
  return { ...history, cue: useReaction(history, still, 51) };
}

it("does not punch twice when the hit and damage are confirmed later", () => {
  vi.useFakeTimers();
  const { result } = renderHook(useActor, { initialProps: false });
  const swing: Swing = { id: "lead", part: "action", choiceId: "attack", spends: true };
  act(() => result.current.set({ ...ready, swings: [swing] }));
  expect(result.current.cue?.action).toBe("punch");
  vi.advanceTimersByTime(timing.punch.ms + 100);
  const hit: Swing = { ...swing, call: "hit" };
  act(() => result.current.set({ ...ready, swings: [hit] }));
  expect(result.current.cue).toBeNull();
  act(() => result.current.set({ ...ready, swings: [{ ...hit, damage: "table" }] }));
  expect(result.current.cue).toBeNull();
});

it("follows a quick second strike and a knockdown from the moving pose", () => {
  vi.useFakeTimers();
  const { result } = renderHook(useActor, { initialProps: false });
  const swing: Swing = { id: "lead", part: "action", choiceId: "attack", spends: true };
  act(() => result.current.set({ ...ready, swings: [swing] }));
  const first = result.current.cue;
  expect(first).toMatchObject({ action: "punch", otherHand: false });
  const hit: Swing = { ...swing, call: "hit" };
  act(() => result.current.set({ ...ready, swings: [hit] }));
  expect(result.current.cue).toBe(first);
  const scored: Swing = { ...hit, damage: "table" };
  act(() => result.current.set({ ...ready, swings: [scored] }));
  expect(result.current.cue).toBe(first);

  const halfway = Math.floor(timing.punch.ms / 2);
  const progress = halfway / timing.punch.ms;
  vi.advanceTimersByTime(halfway);
  const swings = [scored, { ...swing, id: "cross", spends: false }];
  act(() => result.current.set({ ...ready, swings }));
  const second = result.current.cue;
  expect(second).toMatchObject({ action: "punch", otherHand: true });
  expect(second?.from).toEqual(poseAt("ready", "punch", progress));

  vi.advanceTimersByTime(halfway);
  act(() => result.current.set({ ...ready, swings, hp: 0 }));
  expect(result.current.cue?.action).toBe("fall");
  expect(result.current.cue?.from).toEqual(
    poseAt("ready", "punch", progress, second?.from, true),
  );
  act(() => result.current.undo(2));
  expect(result.current.cue).toBeNull();
  act(() => result.current.redo(2));
  expect(result.current.cue).toBeNull();
});

it("discards pending reactions when motion is reduced or the page is hidden", () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const { result, rerender } = renderHook(useActor, { initialProps: false });
  act(() => result.current.set({ ...ready, hp: 50 }));
  expect(result.current.cue?.action).toBe("hurt");
  rerender(true);
  expect(result.current.cue).toBeNull();
  rerender(false);
  expect(result.current.cue).toBeNull();
  act(() => result.current.set(ready));
  expect(result.current.cue?.action).toBe("recover");
  hidden.mockReturnValue(true);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current.cue).toBeNull();
  act(() => result.current.set({ ...ready, hp: 0 }));
  hidden.mockReturnValue(false);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current.cue).toBeNull();
});
