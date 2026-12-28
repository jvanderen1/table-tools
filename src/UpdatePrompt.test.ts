/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UpdatePrompt } from "./UpdatePrompt";
import { loadStore, resetStoreForTests, storeSet, whenStored } from "./lib/kv";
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
  vi.restoreAllMocks();
  dismiss.mockClear();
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
