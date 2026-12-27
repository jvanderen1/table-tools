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
  fireEvent.click(screen.getByRole("button", { name: "Browse official items" }));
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
