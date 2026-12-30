/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { replaceSavedValue } from "../../lib/kv";
import { prefix } from "../../lib/sync/sections";
import { useUndoableState } from "../../lib/useUndoableState";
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
  act(() => replaceSavedValue(prefix + key, JSON.stringify({ ...ready, hp: 0 })));
  frame("idle");
  expect(figure().getAttribute("data-stance")).toBe("down");
  act(() => result.current.set(ready));
  frame("recover");
  unmount();
  const remounted = render(actor());
  act(() => vi.advanceTimersByTime(40));
  expect(remounted.container.querySelector("svg[data-reaction=idle]")).toBeTruthy();
});

function useActor(still: boolean, pendingId: string | null = null) {
  const history = useUndoableState("live-actor", ready, {
    describe: describeSheetChange,
    coalesceMs: 0,
  });
  return { ...history, cue: useReaction(history, still, 51, pendingId) };
}

const lead: Swing = { id: "lead", part: "action", choiceId: "attack", spends: true };

it("waits for the call, stays quiet on damage and lets the player correct a hit", () => {
  vi.useFakeTimers();
  const { result } = renderHook(useActor, { initialProps: false });
  act(() => result.current.set({ ...ready, swings: [lead] }));
  expect(result.current.cue).toBeNull();
  vi.advanceTimersByTime(timing.punch.ms + 100);
  const hit: Swing = { ...lead, call: "hit" };
  act(() => result.current.set({ ...ready, swings: [hit] }));
  expect(result.current.cue).toMatchObject({ action: "punch", at: Date.now() });
  vi.advanceTimersByTime(timing.punch.ms + 100);
  act(() => result.current.set({ ...ready, swings: [{ ...hit, damage: "table" }] }));
  expect(result.current.cue).toBeNull();
  act(() => result.current.undo(2));
  expect(result.current.cue).toBeNull();
  act(() => result.current.set({ ...ready, swings: [{ ...lead, call: "miss" }] }));
  expect(result.current.cue?.action).toBe("miss");
});

it.each([
  ["hit", "punch"],
  ["miss", "miss"],
] as const)("holds an automatic %s until the roll is revealed", (call, action) => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook((id: string | null) => useActor(false, id), {
    initialProps: lead.id as string | null,
  });
  act(() => result.current.set({ ...ready, swings: [{ ...lead, call }] }));
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current.cue).toBeNull();
  rerender(null);
  act(() => vi.advanceTimersToNextFrame());
  const first = result.current.cue;
  expect(first).toMatchObject({ action, at: Date.now() });
  rerender("another");
  rerender(null);
  act(() => vi.advanceTimersToNextFrame());
  expect(result.current.cue).toBe(first);
});

it("does not release an interrupted punch during the next roll", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook((id: string | null) => useActor(false, id), {
    initialProps: lead.id as string | null,
  });
  const hit: Swing = { ...lead, call: "hit" };
  const next: Swing = { ...lead, id: "bonus", part: "bonus", choiceId: "one-two" };
  act(() => result.current.set({ ...ready, swings: [hit] }));
  act(() => result.current.set({ ...ready, swings: [hit, next] }));
  rerender(next.id);
  act(() => vi.advanceTimersToNextFrame());
  expect(result.current.cue).toBeNull();
  rerender(null);
  act(() => vi.advanceTimersToNextFrame());
  expect(result.current.cue).toBeNull();
  act(() => result.current.set({ ...ready, swings: [hit, { ...next, call: "miss" }] }));
  expect(result.current.cue).toMatchObject({ action: "miss", otherHand: true });
});

it.each(["undo", "still", "fall", "reset"] as const)(
  "discards a hidden result on %s",
  (reason) => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ still, id }: { still: boolean; id: string | null }) => useActor(still, id),
      { initialProps: { still: false, id: lead.id as string | null } },
    );
    const hit: Swing = { ...lead, call: "hit" };
    act(() => result.current.set({ ...ready, swings: [hit] }));
    if (reason === "undo") {
      act(() => result.current.undo());
      act(() => result.current.redo());
    }
    if (reason === "still") rerender({ still: true, id: lead.id });
    if (reason === "fall")
      act(() => result.current.set({ ...ready, swings: [hit], hp: 0 }));
    if (reason === "reset") act(() => result.current.set(ready));
    rerender({ still: false, id: null });
    act(() => vi.advanceTimersToNextFrame());
    expect(result.current.cue?.action).toBe(reason === "fall" ? "fall" : undefined);
  },
);

it.each([
  ["hit", "punch"],
  ["miss", "miss"],
] as const)(
  "follows a quick second %s and a knockdown from the moving pose",
  (call, action) => {
    vi.useFakeTimers();
    const { result } = renderHook(useActor, { initialProps: false });
    const swing: Swing = { ...lead, call };
    act(() => result.current.set({ ...ready, swings: [swing] }));
    const first = result.current.cue;
    expect(first).toMatchObject({ action, otherHand: false });
    const scored: Swing = call === "hit" ? { ...swing, damage: "table" } : swing;
    act(() => result.current.set({ ...ready, swings: [scored] }));
    expect(result.current.cue).toBe(first);

    const halfway = Math.floor(timing[action].ms / 2);
    const progress = halfway / timing[action].ms;
    vi.advanceTimersByTime(halfway);
    const swings = [scored, { ...swing, id: "cross", spends: false }];
    act(() => result.current.set({ ...ready, swings }));
    const second = result.current.cue;
    expect(second).toMatchObject({ action, otherHand: true });
    expect(second?.from).toEqual(poseAt("ready", action, progress));

    vi.advanceTimersByTime(halfway);
    act(() => result.current.set({ ...ready, swings, hp: 0 }));
    expect(result.current.cue?.action).toBe("fall");
    expect(result.current.cue?.from).toEqual(
      poseAt("ready", action, progress, second?.from, true),
    );
    act(() => result.current.undo(2));
    expect(result.current.cue).toBeNull();
    act(() => result.current.redo(2));
    expect(result.current.cue).toBeNull();
  },
);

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
