/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { animatedDice, prepareDice } from "./diceEngine";
import { DiceShow } from "./DiceShow";

const initialize = vi.fn(async () => {});
const roll = vi.fn<(notation: string) => Promise<void>>().mockResolvedValue(undefined);

vi.mock("@3d-dice/dice-box-threejs/src/DiceBox.js", () => ({
  DiceBox: class {
    initialize = initialize;
    roll = roll;
  },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

function show(id: string, onSettled: (id: string) => void) {
  return createElement(DiceShow, {
    roll: { id, label: "Attack", total: 16, faces: [{ sides: 20, value: 16 }] },
    onSettled,
    onDismiss: () => {},
    holdMs: null,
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

it("prepares the engine without initializing a canvas", async () => {
  prepareDice();
  await vi.dynamicImportSettled();
  expect(initialize).not.toHaveBeenCalled();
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
