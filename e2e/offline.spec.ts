import { expect, test } from "@playwright/test";

test("a first visit to Home caches unopened pages for offline play", async ({
  page,
  context,
}) => {
  test.skip(
    process.env.PLAYWRIGHT_PRODUCTION !== "1",
    "Requires the built service worker",
  );
  await page.goto("./");
  await expect(page.getByRole("link", { name: /Gary Grapplesauce/ })).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto("./#/tools/gary-grapplesauce-combat/bio");
  await page.reload();
  await expect(page.getByText("Personality & biography")).toBeVisible();
  await page.getByRole("tab", { name: "Rest", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Short rest", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose a move" })).toBeVisible();
  await page.getByRole("tab", { name: "Gear", exact: true }).click();
  await page.getByRole("button", { name: "Browse official items" }).click();
  await page.getByRole("searchbox", { name: "Search items" }).fill("rope");
  await page.getByRole("button", { name: "Add Rope", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Added Rope");
});
