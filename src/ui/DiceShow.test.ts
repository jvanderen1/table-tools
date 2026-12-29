/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { animatedDice, prepareDice, useOfflineDice } from "./diceEngine";
import { DiceShow } from "./DiceShow";

const initialize = vi.fn(async () => {});
const roll = vi.fn<(notation: string) => Promise<void>>().mockResolvedValue(undefined);

vi.mock("@3d-dice/dice-box-threejs/src/DiceBox.js", () => ({
  DiceBox: class {
    resizeWorld() {
      window.addEventListener("resize", () => {});
    }
    initialize() {
      this.resizeWorld();
      return initialize();
    }
    roll = roll;
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function show(
  id: string,
  onSettled: (id: string) => void,
  holdMs: number | null = null,
  onDismiss = () => {},
) {
  return createElement(DiceShow, {
    roll: { id, label: "Attack", total: 16, faces: [{ sides: 20, value: 16 }] },
    onSettled,
    onDismiss,
    holdMs,
  });
}

function delaySetup() {
  let ready!: () => void;
  const pending = new Promise<void>((resolve) => {
    ready = resolve;
  });
  initialize.mockReturnValueOnce(pending);
  return ready;
}

it("shares setup across quick throws and only animates the latest roll", async () => {
  const ready = delaySetup();
  const settled = vi.fn();
  const view = render(show("first", settled));
  await waitFor(() => expect(initialize).toHaveBeenCalledOnce());
  view.rerender(show("second", settled));
  await act(async () => ready());
  expect(initialize).toHaveBeenCalledOnce();
  expect(roll).toHaveBeenCalledExactlyOnceWith("1d20@16");
  expect(settled).toHaveBeenCalledExactlyOnceWith("second");
});

it("reveals the logged result when WebGL setup fails", async () => {
  initialize.mockRejectedValueOnce(new Error("WebGL unavailable"));
  const settled = vi.fn();
  render(show("failed", settled));
  await waitFor(() => expect(settled).toHaveBeenCalledExactlyOnceWith("failed"));
  expect(roll).not.toHaveBeenCalled();
});

it("reveals the result after one second of setup and skips a late animation", async () => {
  vi.useFakeTimers();
  const ready = delaySetup();
  const settled = vi.fn();
  render(show("slow", settled));
  await vi.dynamicImportSettled();
  expect(initialize).toHaveBeenCalledOnce();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(settled).toHaveBeenCalledExactlyOnceWith("slow");
  await act(async () => ready());
  expect(roll).not.toHaveBeenCalled();
});

it("starts the timer on landing and cancels it if the player switches to Stay", async () => {
  vi.useFakeTimers();
  const settled = vi.fn();
  const dismiss = vi.fn();
  const view = render(show("first", settled, 1000, dismiss));
  await vi.dynamicImportSettled();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(settled).toHaveBeenCalledOnce();
  await act(() => vi.advanceTimersByTimeAsync(999));
  expect(dismiss).not.toHaveBeenCalled();
  view.rerender(show("first", settled, null, dismiss));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(dismiss).not.toHaveBeenCalled();
  view.rerender(show("first", settled, 1000, dismiss));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(dismiss).toHaveBeenCalledOnce();
});

it("releases the stage observer after each visit without retaining window listeners", async () => {
  const add = vi.spyOn(window, "addEventListener");
  const observe = vi.spyOn(ResizeObserver.prototype, "observe");
  const disconnect = vi.spyOn(ResizeObserver.prototype, "disconnect");
  for (let i = 0; i < 5; i++) {
    const settled = vi.fn();
    const view = render(show(String(i), settled));
    await waitFor(() => expect(settled).toHaveBeenCalledOnce());
    expect(observe).toHaveBeenCalledTimes(i + 1);
    view.unmount();
    expect(disconnect).toHaveBeenCalledTimes(i + 1);
  }
  expect(add.mock.calls.filter(([event]) => event === "resize")).toHaveLength(0);
});

it("prepares the engine without initializing a canvas", async () => {
  prepareDice();
  await vi.dynamicImportSettled();
  expect(initialize).not.toHaveBeenCalled();
});

it("limits retries to the missing file and stops when motion is disabled", async () => {
  vi.useFakeTimers();
  const serviceWorker = Object.assign(new EventTarget(), { controller: {} });
  vi.stubGlobal("navigator", { serviceWorker, onLine: true });
  vi.stubGlobal("caches", {
    match: async (url: string) => (url.includes("/three-") ? new Response() : undefined),
  });
  const request = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", request);
  const map = document.createElement("script");
  map.type = "importmap";
  map.textContent = JSON.stringify({
    imports: { dice: "/assets/DiceBox-v1.js", three: "/assets/three-v1.js" },
  });
  document.head.append(map);
  try {
    const view = renderHook(useOfflineDice, { initialProps: true });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(request.mock.calls.map(([url]) => url)).toEqual(
      Array(3).fill("/assets/DiceBox-v1.js"),
    );
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(4);
    view.rerender(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(request).toHaveBeenCalledTimes(4);
  } finally {
    map.remove();
  }
});

it("never animates a partial pool, including percentile pairs", () => {
  const dice = (count: number, sides: number) =>
    Array.from({ length: count }, () => ({ sides, value: 1 }));
  expect(animatedDice(dice(20, 6))).toBe(20);
  expect(animatedDice([...dice(20, 6), ...dice(20, 4)])).toBe(0);
  expect(animatedDice(dice(10, 100))).toBe(20);
  expect(animatedDice(dice(11, 100))).toBe(0);
  expect(animatedDice([...dice(1, 20), ...dice(1, 3)])).toBe(0);
  expect(animatedDice(dice(2, 20))).toBe(2);
});
