/** @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { it, expect } from "vitest";
import { useUndoableState } from "../../../lib/useUndoableState";
import {
  DEFAULT_INVENTORY,
  describeInventory,
  normalizeInventory,
} from "./inventoryData";
import { inventoryHistory } from "./inventoryHistory";

const original = DEFAULT_INVENTORY;
const gear = () =>
  renderHook(() =>
    useUndoableState("gear-test", original, {
      describe: describeInventory,
      normalize: normalizeInventory,
      history: inventoryHistory,
      coalesceMs: 0,
    }),
  );

it("keeps 40 legacy Gear steps, reopens compact Undo and Redo and handles item edits", () => {
  const items = Array.from({ length: 180 }, (_, i) => ({
    ...original.items[0]!,
    id: String(i),
    name: "Campaign item " + i,
    note: "Session notes. ".repeat(10),
  }));
  const at = (gp: number) => ({ items, coins: { ...original.coins, gp } });
  const past = Array.from({ length: 40 }, (_, i) => ({
    id: String(i),
    label: "Gold",
    key: "gp",
    at: i,
    state: at(i),
  }));
  const legacy = JSON.stringify({ past, future: [] });
  const key = "table-tools:gear-test";
  localStorage.setItem(key, JSON.stringify(at(40)));
  localStorage.setItem(key + "-history", legacy);
  const first = gear();
  act(() => first.result.current.undo(3));
  expect(first.result.current.value).toEqual(at(37));
  first.unmount();
  const compact = localStorage.getItem(key + "-history")!;
  expect(compact.length).toBeLessThan(legacy.length / 15);
  expect(inventoryHistory.decode(compact).future).toHaveLength(3);
  const second = gear();
  act(() => second.result.current.redo(3));
  expect(second.result.current.value).toEqual(at(40));
  act(() => second.result.current.undo(40));
  expect(second.result.current.value).toEqual(at(0));
  const edited = { ...at(0), items: [{ ...items[8]!, note: "New", qty: 2 }, items[0]!] };
  act(() => second.result.current.set(edited));
  act(() => second.result.current.undo());
  second.unmount();
  const third = gear();
  expect(third.result.current.value).toEqual(at(0));
  act(() => third.result.current.redo());
  expect(third.result.current.value).toEqual(edited);
  third.unmount();
});

it("rejects out-of-range item references instead of loading a partial step", () => {
  expect(() =>
    inventoryHistory.decode(
      JSON.stringify({ version: 2, items: [], undo: [{ refs: [3] }], redo: [] }),
    ),
  ).toThrow();
});
