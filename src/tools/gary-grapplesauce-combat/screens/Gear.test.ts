/** @vitest-environment happy-dom */
import { createElement, useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { DEFAULT_INVENTORY } from "../rules/inventoryData";
import { InventoryPanel } from "./Gear";

function Gear() {
  const [inventory, setInventory] = useState(DEFAULT_INVENTORY);
  return createElement(InventoryPanel, { inventory, setInventory });
}

afterEach(cleanup);

it("adds several items without closing the catalog or taking an attunement slot", () => {
  render(createElement(Gear));
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  const catalog = within(screen.getByRole("dialog", { name: "Item catalog" }));
  const search = catalog.getByLabelText("Search items");
  fireEvent.change(search, { target: { value: "healing potion" } });
  const add = catalog.getByRole("button", { name: "Add Potion of Healing" });
  fireEvent.click(add);
  fireEvent.click(add);
  expect(add.textContent).toBe("×2");
  fireEvent.change(search, { target: { value: "robe of stars" } });
  fireEvent.click(catalog.getByRole("button", { name: "Add Robe of Stars" }));
  fireEvent.click(catalog.getByRole("button", { name: "Done" }));
  const equip = screen.getByRole("switch", { name: "Equip Robe of Stars" });
  expect(equip.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(equip);
  expect(screen.getByText(/Not attuned \(3\/3 used\)/)).toBeTruthy();
  expect(
    screen.getAllByRole("button", { name: "One more Potion of Healing" }),
  ).toHaveLength(1);
});

it("never guesses between multiple matches or creates an official item hidden by a filter", () => {
  render(createElement(Gear));
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  const catalog = within(screen.getByRole("dialog", { name: "Item catalog" }));
  const search = catalog.getByLabelText("Search items");
  fireEvent.change(search, { target: { value: "potion" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(
    catalog
      .getByRole("list", { name: "Catalog results" })
      .contains(document.activeElement),
  ).toBe(true);
  fireEvent.click(catalog.getByRole("tab", { name: "Boosts" }));
  fireEvent.change(search, { target: { value: "Bag of Holding" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(catalog.queryByRole("button", { name: /Create/ })).toBeNull();
  fireEvent.click(catalog.getByRole("button", { name: "Done" }));
  expect(screen.getByRole("list", { name: "6 items" })).toBeTruthy();
});

it("keeps nicknames, custom effects and notes when linking an existing item", () => {
  render(createElement(Gear));
  fireEvent.click(screen.getByRole("button", { name: /^Brass Knuckles/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add effect" }));
  fireEvent.change(screen.getByLabelText("Notes"), {
    target: { value: "Found at the docks" },
  });
  fireEvent.change(screen.getByLabelText("Real item (optional)"), {
    target: { value: "Immovable Rod" },
  });
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
    "Brass Knuckles",
  );
  expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe(
    "Found at the docks",
  );
  expect(screen.getByText("AC +1")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Rules/ }).getAttribute("href")).toMatch(
    /#page=227$/,
  );
});

it("previews an atomic attunement swap before changing Gary’s stats", () => {
  render(createElement(Gear));
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  fireEvent.change(screen.getByLabelText("Search items"), {
    target: { value: "Ring of Protection" },
  });
  fireEvent.click(screen.getByText("Ring of Protection"));
  fireEvent.click(screen.getByRole("button", { name: "Preview equip" }));
  const preview = within(screen.getByRole("dialog", { name: "Equipment preview" }));
  expect(
    preview.getByRole("button", { name: "Swap & equip" }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(preview.getByRole("button", { name: /Replace attuned item/ }));
  fireEvent.click(screen.getByRole("option", { name: /Wrist Wraps/ }));
  expect(preview.getByText("17")).toBeTruthy();
  expect(preview.getByText("+11")).toBeTruthy();
  expect(preview.getByText("Wisdom save")).toBeTruthy();
  fireEvent.click(preview.getByRole("button", { name: "Swap & equip" }));
  expect(
    screen
      .getByRole("switch", { name: "Equip Wrist Wraps" })
      .getAttribute("aria-checked"),
  ).toBe("false");
  expect(
    screen
      .getByRole("switch", { name: "Equip Ring of Protection" })
      .getAttribute("aria-checked"),
  ).toBe("true");
  expect(screen.getByText("Attuned 3/3")).toBeTruthy();
});

it("filters the bag by nickname, original name and notes without changing items", () => {
  render(createElement(Gear));
  const find = (value: string) =>
    fireEvent.change(screen.getByRole("searchbox", { name: "Search inventory" }), {
      target: { value },
    });
  const select = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
  const count = () => screen.getByRole("status", { name: "Inventory count" }).textContent;
  find("GIANT belt");
  expect(count()).toBe("1 of 6 items");
  expect(screen.getByRole("switch", { name: "Equip Lifting Belt" })).toBeTruthy();
  find("pull-up");
  select("Equipped");
  expect(count()).toBe("1 of 6 items");
  select("Attuned");
  expect(count()).toBe("0 of 6 items");
  fireEvent.click(screen.getByRole("button", { name: "Show all gear" }));
  expect(count()).toBe("6 items");
  select("Attuned");
  expect(count()).toBe("3 of 6 items");
  find("no armor");
  expect(screen.getByRole("switch", { name: "Equip Wrist Wraps" })).toBeTruthy();
});
it("keeps singles quiet and leaves both controls in place while adjusting quantity", () => {
  render(createElement(Gear));
  const more = () => screen.queryByRole("button", { name: "One more The Towel" });
  const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  expect(more()).toBeNull();
  tap("Quantity of The Towel, 1");
  tap("One fewer The Towel");
  expect(
    screen.getByRole("button", { name: "One fewer The Towel" }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(more()!);
  fireEvent.click(more()!);
  expect(screen.getByText("2")).toBeTruthy();
});
