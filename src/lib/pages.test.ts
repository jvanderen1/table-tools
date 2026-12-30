/** @vitest-environment happy-dom */
import { createElement, Suspense } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { lazyPage, onIntent, warmWhenIdle } from "./pages";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("shares a single import across intent, idle time and navigation", async () => {
  const load = vi.fn(async () => () => "Ready");
  const Page = lazyPage(load);
  Page.preload();
  Page.preload();
  render(createElement(Suspense, { fallback: null }, createElement(Page)));
  await screen.findByText("Ready");
  expect(load).toHaveBeenCalledOnce();
});

it("retries a failed prefetch when the page is opened", async () => {
  const load = vi
    .fn(async () => () => "Reconnected")
    .mockRejectedValueOnce(new Error("offline"));
  const Page = lazyPage(load);
  Page.preload();
  await Promise.resolve();
  render(createElement(Suspense, { fallback: null }, createElement(Page)));
  await screen.findByText("Reconnected");
  expect(load).toHaveBeenCalledTimes(2);
});

it("schedules one screen at a time and cancels pending work when leaving the sheet", () => {
  vi.useFakeTimers();
  vi.stubGlobal("requestIdleCallback", undefined);
  const first = { preload: vi.fn() };
  const second = { preload: vi.fn() };
  const stop = warmWhenIdle([first, second]);
  expect(first.preload).not.toHaveBeenCalled();
  vi.advanceTimersToNextTimer();
  expect(first.preload).toHaveBeenCalledOnce();
  expect(second.preload).not.toHaveBeenCalled();
  stop();
  vi.runAllTimers();
  expect(second.preload).not.toHaveBeenCalled();
});

it.each([
  { onLine: false },
  { onLine: true, connection: { saveData: true } },
  { onLine: true, connection: { effectiveType: "slow-2g" } },
])("skips speculative imports on a constrained connection %j", (network) => {
  vi.useFakeTimers();
  vi.stubGlobal("requestIdleCallback", undefined);
  vi.stubGlobal("navigator", network);
  const preload = vi.fn();
  warmWhenIdle([{ preload }]);
  vi.runAllTimers();
  expect(preload).not.toHaveBeenCalled();
});

it("ignores synthetic hover on a phone and still prepares on a press, focus or real hover", () => {
  let hover = false;
  vi.stubGlobal("matchMedia", () => ({ matches: hover }));
  const preload = vi.fn();
  const events = onIntent(preload);
  events.onPointerEnter?.({ pointerType: "mouse" });
  hover = true;
  events.onPointerEnter?.({ pointerType: "touch" });
  expect(preload).not.toHaveBeenCalled();
  events.onPointerEnter?.({ pointerType: "mouse" });
  events.onPointerDown?.();
  events.onFocus?.();
  expect(preload).toHaveBeenCalledTimes(3);
});
