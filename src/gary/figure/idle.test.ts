/** @vitest-environment happy-dom */
import { afterEach, expect, it, vi } from "vitest";
import { breathe } from "./idle";
import type { Pose } from "../rules/poses";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function observe(draw: (pose: Pose) => void) {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  let visible: (value: boolean) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
        visible = (isIntersecting) => notify([{ isIntersecting }]);
      }
      observe() {
        visible(true);
      }
      disconnect() {}
    },
  );
  const stop = breathe(
    document.createElement("div"),
    { stance: "ready", bloodied: false, exhaustion: 0 },
    false,
    draw,
  );
  return { stop, hidden, visible: visible! };
}

it("samples the whole blink on the sheet without redrawing at display speed", () => {
  const poses: Pose[] = [];
  const { stop } = observe((pose) => poses.push(pose));
  try {
    vi.advanceTimersByTime(3000);
    expect(poses.length).toBeGreaterThanOrEqual(55);
    expect(poses.length).toBeLessThanOrEqual(61);
    const peak = poses.findIndex((p) => p.eyes === 1);
    expect(peak).toBeGreaterThan(0);
    expect(poses.slice(0, peak).some((p) => p.eyes > 0)).toBe(true);
    expect(poses.slice(peak + 1).some((p) => p.eyes > 0 && p.eyes < 1)).toBe(true);
    expect(poses.at(-1)?.eyes).toBe(0);
  } finally {
    stop();
  }
});

it("pauses pending paints when hidden or offscreen and cancels on unmount", () => {
  const draw = vi.fn();
  const { stop, hidden, visible } = observe(draw);
  try {
    vi.advanceTimersByTime(43);
    visible(false);
    vi.advanceTimersByTime(500);
    expect(draw).not.toHaveBeenCalled();
    visible(true);
    vi.advanceTimersByTime(130);
    expect(draw).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(500);
    expect(draw).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(130);
    expect(draw).toHaveBeenCalledTimes(4);
  } finally {
    stop();
  }
  vi.advanceTimersByTime(500);
  expect(draw).toHaveBeenCalledTimes(4);
});

it("backs off on sustained drawing cost without letting one slow frame stall a breath", () => {
  const draws: number[] = [];
  let cost = 25;
  const { stop } = observe(() => {
    draws.push(performance.now());
    vi.advanceTimersByTime(cost);
  });
  try {
    vi.advanceTimersByTime(300);
    expect(draws[1]! - draws[0]!).toBeLessThan(90);
    vi.advanceTimersByTime(800);
    expect(draws.at(-1)! - draws.at(-2)!).toBeGreaterThan(120);
    cost = 0;
    vi.advanceTimersByTime(2000);
    expect(draws.at(-1)! - draws.at(-2)!).toBeLessThan(70);
  } finally {
    stop();
  }
});
