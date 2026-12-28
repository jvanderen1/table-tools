/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UpdatePrompt } from "./UpdatePrompt";
import {
  loadStore,
  resetStoreForTests,
  storeSet,
  whenStored,
  watchWindows,
} from "./lib/kv";
import type { RegisterSWOptions } from "virtual:pwa-register/react";

const dismiss = vi.fn();
let registration: RegisterSWOptions;
vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW(options: RegisterSWOptions) {
    registration = options;
    return { needRefresh: [true, dismiss] };
  },
}));

afterEach(async () => {
  cleanup();
  await whenStored();
  resetStoreForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
  dismiss.mockClear();
});

it("shares one foreground cycle and releases listeners and timers on teardown", async () => {
  vi.useFakeTimers();
  const readAll = vi.fn(async (): Promise<[string, string][]> => [
    ["meta:copied-from-local-storage", "1"],
  ]);
  resetStoreForTests({ readAll, put: async () => {}, remove: async () => {} });
  await loadStore();
  const update = vi.fn(async () => {});
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  function mount() {
    const stop = watchWindows(vi.fn());
    const view = render(createElement(UpdatePrompt));
    act(() =>
      registration.onRegisteredSW?.("/sw.js", {
        update,
      } as unknown as ServiceWorkerRegistration),
    );
    return () => {
      stop();
      view.unmount();
    };
  }
  const close = mount();
  close();
  const stop = mount();
  await act(async () => {});
  update.mockClear();
  readAll.mockClear();
  async function burst() {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
    await whenStored();
  }
  for (let i = 1; i <= 3; i++) {
    hidden.mockReturnValue(true);
    await burst();
    await vi.advanceTimersByTimeAsync(310000);
    expect(update).toHaveBeenCalledTimes(i - 1);
    hidden.mockReturnValue(false);
    await burst();
    expect(update).toHaveBeenCalledTimes(i);
    expect(readAll).toHaveBeenCalledTimes(i);
  }
  await vi.advanceTimersByTimeAsync(300000);
  expect(update).toHaveBeenCalledTimes(4);
  stop();
  await burst();
  await vi.advanceTimersByTimeAsync(300000);
  expect(update).toHaveBeenCalledTimes(4);
  expect(readAll).toHaveBeenCalledTimes(3);
});

it.each([false, true])(
  "holds an installed update while the last save is pending (failed=%s)",
  async (failed) => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    resetStoreForTests({
      readAll: async () => [["meta:copied-from-local-storage", "1"]],
      put: async () => {
        await pending;
        if (failed) throw new Error("Storage full");
      },
      remove: async () => {},
    });
    await loadStore();
    const reload = vi.spyOn(window.location, "reload").mockImplementation(() => {});
    render(createElement(UpdatePrompt));
    storeSet("table-tools:sheet", "updated");
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    // The PWA library would reload unconditionally if this handler were missing.
    expect(registration.onNeedReload).toBeTypeOf("function");
    await act(async () => {
      registration.onNeedReload?.();
    });
    expect(reload).not.toHaveBeenCalled();
    finish();
    if (failed) {
      await waitFor(() => expect(dismiss).toHaveBeenCalledWith(false));
      expect(reload).not.toHaveBeenCalled();
    } else await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  },
);
