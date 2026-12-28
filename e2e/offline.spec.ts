import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires the built service worker");

test("a first visit to Home caches unopened pages for offline play", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await expect(page.getByRole("link", { name: /Gary Grapplesauce/ })).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto("./#/tools/gary-grapplesauce-combat/bio");
  await page.reload();
  await expect(page.getByText("Personality & biography")).toBeVisible();
  await page
    .locator('img[src$="/gary-headshot.jpg"]:visible')
    .evaluate((image: HTMLImageElement) => image.decode());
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

const sheet = "./#/tools/gary-grapplesauce-combat/play";
const actor = (page: Page) =>
  page.getByRole("button", { name: /^View Gary’s full body/ });

async function enablePortrait(page: Page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Portrait", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Close" })
    .click();
}

function cachedViewerFiles(page: Page) {
  return page.evaluate(async () => {
    const keys = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    );
    return keys
      .flat()
      .filter((entry) => entry.url.includes("/assets/Gary"))
      .map((entry) => entry.url.split(".").at(-1));
  });
}

async function verifyOfflineViewer(page: Page) {
  await expect
    .poll(() => cachedViewerFiles(page))
    .toEqual(expect.arrayContaining(["js", "css", "jpg"]));
  await page.context().setOffline(true);
  await page.reload();
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
  await actor(page).click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
}

test("Gary waits for connectivity on first use and stays available offline", async ({
  page,
  context,
}) => {
  await page.goto(sheet);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  expect(await cachedViewerFiles(page)).toEqual([]);
  await context.setOffline(true);
  await enablePortrait(page);
  await expect(actor(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose a move" })).toBeVisible();
  await context.setOffline(false);
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
  await verifyOfflineViewer(page);
});

test("enabling Gary before the service worker installs also works offline", async ({
  page,
}) => {
  // Keep the first visit uncontrolled until all optional requests finish.
  await page.addInitScript(() => {
    const worker = navigator.serviceWorker;
    if (worker.controller) return;
    const register = worker.register.bind(worker);
    const gate = new Promise<void>((resolve) => {
      window.addEventListener("install-worker", () => resolve(), { once: true });
    });
    worker.register = async (...args) => {
      await gate;
      return register(...args);
    };
  });
  await page.goto(sheet);
  await enablePortrait(page);
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("install-worker")));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await verifyOfflineViewer(page);
});
