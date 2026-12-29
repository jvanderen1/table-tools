/** @vitest-environment happy-dom */
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { loadStore, resetStoreForTests, storeGet, storeSet, whenStored } from "../kv";
import { defaults, prefix, type Revision, type Save } from "./data";

const login = vi.fn();
const logout = vi.fn();
const unwatch = vi.fn();
const commit = vi.fn(async (revision: number, data: Save) => ({
  saved: true,
  latest: { revision: revision + 1, data },
}));
let account = "first";
const watch = vi.fn((receive: (snapshot: Revision) => void) => {
  receive({
    revision: 1,
    data: {
      ...defaults,
      sheet: JSON.stringify({ ...JSON.parse(defaults.sheet), hp: 21 }),
    },
  });
  return unwatch;
});
vi.mock("./firebase", () => ({
  firebaseClient: () => ({
    login,
    logout,
    observe(notify: (user: { uid: string }) => void) {
      const uid = account;
      queueMicrotask(() => notify({ uid }));
      return () => {};
    },
    cloud: () => ({ watch, commit }),
    journal(_user: unknown, notify: (state: string) => void) {
      notify("error");
      return () => {};
    },
  }),
}));

afterEach(async () => {
  cleanup();
  vi.unstubAllEnvs();
  await whenStored();
  resetStoreForTests();
});

it("waits for opt-in, lets the player resolve conflicts, and protects the local save across account changes", async () => {
  vi.stubEnv("VITE_FIREBASE_CONFIG", "{}");
  const disk = new Map<string, string>();
  resetStoreForTests({
    readAll: async () => [...disk],
    put: async (key, value) => {
      disk.set(key, value);
    },
    remove: async (key) => {
      disk.delete(key);
    },
  });
  await loadStore();
  const sheet = JSON.stringify({ ...JSON.parse(defaults.sheet), hp: 62 });
  storeSet(prefix + "sheet", sheet);
  const { SyncButton } = await import("../../SyncButton");
  const { SyncSettings } = await import("../../SyncSettings");
  render(createElement(SyncSettings));
  const google = await screen.findByRole("button", { name: "Sign in with Google" });
  expect(watch).not.toHaveBeenCalled();
  login.mockRejectedValueOnce({ code: "auth/unauthorized-domain" });
  fireEvent.click(google);
  await screen.findByText(/sign-in isn’t enabled for this address/);
  expect(storeGet(prefix + "sheet")).toBe(sheet);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  login.mockRejectedValueOnce({ code: "auth/popup-closed-by-user" });
  fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
  fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
  await screen.findByText("Conflict");
  const compact = render(createElement(SyncButton, { compact: true, onOpen: vi.fn() }));
  expect(compact.container.textContent).toBe("Review");
  expect(screen.getByText("62")).toBeTruthy();
  expect(screen.getByText("21")).toBeTruthy();
  expect(commit).not.toHaveBeenCalled();
  const confirm = screen.getByRole("button", { name: "Sync selected versions" });
  expect(confirm.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Keep device" }));
  fireEvent.click(confirm);
  await waitFor(() => expect(compact.container.textContent).toBe("Synced"));
  compact.unmount();
  expect(screen.getByText(/^Confirmed /).tagName).toBe("TIME");
  expect(screen.getByRole("button", { name: "Retry sync" })).toBeTruthy();
  expect(commit).toHaveBeenCalledWith(1, { ...defaults, sheet });
  const copies: { data: Save }[] = JSON.parse(disk.get(prefix + "journal")!);
  expect(copies.map((row) => JSON.parse(row.data.sheet).hp).sort()).toEqual([21, 62]);
  expect(storeGet("table-tools-sync:enabled")).toBe("1");
  fireEvent.click(screen.getByRole("button", { name: /Sign out/ }));
  await waitFor(() => expect(logout).toHaveBeenCalledOnce());
  expect(screen.queryByText(/^Confirmed /)).toBeNull();
  expect(unwatch).toHaveBeenCalledOnce();
  expect(storeGet(prefix + "sheet")).toBe(sheet);
  expect(storeGet("table-tools-sync:enabled")).toBeNull();
  account = "second";
  fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
  await screen.findByText(/belongs to another Google account/);
  expect(watch).toHaveBeenCalledOnce();
  expect(commit).toHaveBeenCalledOnce();
  const { disconnect } = await import("./index");
  await act(async () => disconnect());
});

it("explains device-only builds without offering a sign-in that cannot work", async () => {
  vi.resetModules();
  vi.stubEnv("VITE_FIREBASE_CONFIG", "");
  const { SyncButton } = await import("../../SyncButton");
  const { SyncSettings } = await import("../../SyncSettings");
  render(createElement(SyncButton, { onOpen: vi.fn() }));
  render(createElement(SyncSettings));
  expect(screen.getByText("Device only")).toBeTruthy();
  expect(screen.getByText(/Google sign-in isn't configured/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
});
