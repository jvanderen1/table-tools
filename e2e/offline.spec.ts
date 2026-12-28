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
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByRole("searchbox", { name: "Search items" }).fill("rope");
  await page.getByRole("button", { name: "Add Rope", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Added Rope");
});

test("Gary's optional artwork is cached after it is enabled", async ({
  page,
  context,
}) => {
  test.skip(
    process.env.PLAYWRIGHT_PRODUCTION !== "1",
    "Requires the built service worker",
  );
  const url = "./#/tools/gary-grapplesauce-combat/play";
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const cached = () =>
    page.evaluate(
      async () =>
        (await caches.keys()).includes("gary-reactions") &&
        (await (await caches.open("gary-reactions")).keys()).some((entry) =>
          entry.url.includes("Front-"),
        ),
    );
  expect(await cached()).toBe(false);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Portrait", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Close" })
    .click();
  await expect.poll(cached).toBe(true);
  await context.setOffline(true);
  await page.reload();
  const actor = page.getByRole("button", { name: /^View Gary’s full body/ });
  await actor.click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await viewer.locator("svg image").evaluate(async (node) => {
    const image = new Image();
    image.src = node.getAttribute("href")!;
    await image.decode();
  });
});
