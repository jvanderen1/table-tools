/** @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { usePresence } from "./usePresence";

function transition() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((finish, cancel) => {
    resolve = finish;
    reject = cancel;
  });
  return { promise, resolve, reject };
}

function surface(...transitions: Promise<void>[]) {
  const current = document.createElement("div");
  current.getAnimations = () =>
    transitions.map((finished) => ({ finished }) as unknown as Animation);
  return { current };
}

it("keeps the last notice until both movement and opacity settle", async () => {
  const slide = transition();
  const fade = transition();
  const ref = surface(slide.promise, fade.promise);
  const message = { text: "Undone" };
  const { result, rerender, unmount } = renderHook(
    (value: typeof message | null) => usePresence(value, ref),
    { initialProps: message as typeof message | null },
  );
  rerender(null);
  await act(async () => fade.resolve());
  expect(result.current).toBe(message);
  await act(async () => slide.resolve());
  expect(result.current).toBeNull();
  unmount();
});

it("ignores a canceled exit when the tray has already reopened", async () => {
  const slide = transition();
  const ref = surface(slide.promise);
  const { result, rerender, unmount } = renderHook(
    (open: boolean) => usePresence(open, ref),
    { initialProps: false },
  );
  rerender(true);
  rerender(false);
  rerender(true);
  await act(async () => slide.reject(new Error("Transition reversed")));
  expect(result.current).toBe(true);
  ref.current.getAnimations = () => [];
  rerender(false);
  expect(result.current).toBe(false);
  unmount();
});
