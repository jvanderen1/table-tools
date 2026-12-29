import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires the built service worker");

test("a first visit to Home caches unopened pages for offline play", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await expect(page.getByRole("link", { name: /Gary Grapplesauce/ })).toBeVisible();
  const offline = page.getByRole("status", { name: "Offline play" });
  await expect(offline).toHaveText("Ready offline");
  await context.setOffline(true);
  await page.goto("./#/tools/gary-grapplesauce-combat/bio");
  await page.reload();
  await expect(page.getByText("Personality & biography")).toBeVisible();
  await expect(offline).toHaveText("Ready offline");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByRole("button", { name: "Show Favorites" })).toBeVisible();
  await settings.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Backup", exact: true }).click();
  const backup = page.getByRole("dialog", { name: "Backup & restore" });
  await expect(backup.getByRole("button", { name: "Save backup file" })).toBeVisible();
  await backup.getByRole("button", { name: "Close" }).click();
  await page
    .locator('img[src$="/gary-headshot.jpg"]:visible')
    .evaluate((image: HTMLImageElement) => image.decode());
  await page.getByRole("tab", { name: "Rest", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Short rest", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
  await page.getByRole("button", { name: "Reference", exact: true }).click();
  await page.getByRole("tab", { name: "Glossary" }).click();
  await page.getByRole("searchbox", { name: "Search rules" }).fill("poisoned");
  const reference = page.getByRole("dialog", { name: "Reference" });
  await expect(
    reference.locator("summary").filter({ hasText: "Poisoned" }),
  ).toBeVisible();
  await reference.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Find a move" }).click();
  await page.getByRole("button", { name: "Manage moves and playbooks" }).click();
  const editor = page.getByRole("dialog", { name: "Actions" });
  await expect(editor.getByText("Add an action")).toBeVisible();
  await editor.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("tab", { name: "Gear", exact: true }).click();
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByRole("searchbox", { name: "Search items" }).fill("rope");
  await page.getByRole("button", { name: "Add Rope", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Added Rope");
});

test("offline play keeps the base fonts and caches additional characters on demand", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await expect(page.getByRole("status", { name: "Offline play" })).toHaveText(
    "Ready offline",
  );
  const precached = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("workbox-precache-"))!;
    return (await (await caches.open(name)).keys())
      .map((req) => req.url)
      .filter((url) => url.includes(".woff2"));
  });
  expect(precached).toHaveLength(2);
  for (const font of ["inter", "cinzel"]) {
    expect(precached.some((url) => url.includes(font + "-latin-wght-normal-"))).toBe(
      true,
    );
  }
  const loadExtended = () =>
    page.evaluate(async () =>
      (await document.fonts.load('16px "Inter Variable"', "Ł")).map(
        (font) => font.status,
      ),
    );
  expect(await loadExtended()).toContain("loaded");
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await (await caches.open("fonts")).keys()).some((req) =>
          req.url.includes("inter-latin-ext-"),
        ),
      ),
    )
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("link", { name: /Gary Grapplesauce/ })).toBeVisible();
  expect(await loadExtended()).toContain("loaded");
});

test("losing the main stylesheet invalidates offline readiness", async ({ page }) => {
  await page.goto("./");
  const status = page.getByRole("status", { name: "Offline play" });
  await expect(status).toHaveText("Ready offline");
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("workbox-precache-"))!;
    const cache = await caches.open(name);
    const style = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]')!;
    if (!(await cache.delete(style.href, { ignoreSearch: true })))
      throw Error("Missing stylesheet");
    window.dispatchEvent(new Event("offline"));
  });
  await expect(status).toHaveText("Offline play unavailable");
});

test("losing an unopened module invalidates offline readiness even with a controlling worker", async ({
  page,
}) => {
  await page.goto("./");
  const status = page.getByRole("status", { name: "Offline play" });
  await expect(status).toHaveText("Ready offline");
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("workbox-precache-"))!;
    const cache = await caches.open(name);
    const backup = (await cache.keys()).find((req) => req.url.includes("BackupDrawer-"))!;
    await cache.delete(backup);
    window.dispatchEvent(new Event("offline"));
  });
  await expect(status).toHaveText("Offline play unavailable");
});

const sheet = "./#/tools/gary-grapplesauce-combat/play";

test("returning after repeated visits checks the worker and saved sheet once", async ({
  page,
}) => {
  await page.goto(sheet);
  await expect(page.getByRole("status", { name: "Offline play" })).toHaveText(
    "Ready offline",
  );
  for (let i = 0; i < 3; i++) {
    await page.getByRole("link", { name: "All tools" }).click();
    await page.getByRole("link", { name: /Gary Grapplesauce/ }).click();
    await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
  }
  const calls = await page.evaluate(async () => {
    const counts = { updates: 0, reads: 0 };
    const get = IDBObjectStore.prototype.get;
    const update = ServiceWorkerRegistration.prototype.update;
    try {
      IDBObjectStore.prototype.get = function (key) {
        if (key === "table-tools:gary-grapplesauce-combat:sheet") counts.reads++;
        return get.call(this, key);
      };
      ServiceWorkerRegistration.prototype.update = function () {
        counts.updates++;
        return update.call(this);
      };
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("pageshow"));
      // Let duplicate queued reads drain, even if the first one was in flight.
      await new Promise((resolve) => setTimeout(resolve, 400));
      return counts;
    } finally {
      IDBObjectStore.prototype.get = get;
      ServiceWorkerRegistration.prototype.update = update;
    }
  });
  expect(calls).toEqual({ updates: 1, reads: 1 });
});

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
      .filter((entry) => /\/assets\/Gary(?:Companion-|(?:%20|_|-)Front-)/.test(entry.url))
      .map((entry) => entry.url.split(".").at(-1));
  });
}

async function reloadWithCachedViewer(page: Page) {
  await expect
    .poll(() => cachedViewerFiles(page))
    .toEqual(expect.arrayContaining(["js", "css", "jpg"]));
  await page.context().setOffline(true);
  await page.reload();
}

async function verifyOfflineViewer(page: Page) {
  await reloadWithCachedViewer(page);
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
  await actor(page).click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
}

test("the offline avatar opens on reconnect and stays available with reactions off", async ({
  page,
  context,
}) => {
  await page.goto(sheet);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await actor(page).click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await expect(viewer.getByRole("status")).toContainText("Connect to the internet");
  await context.setOffline(false);
  await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
  await reloadWithCachedViewer(page);
  await expect(actor(page).locator("img")).toBeVisible();
  await actor(page).click();
  await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
  await page.goto(sheet.replace("/play", "/display"));
  await actor(page)
    .locator("img")
    .evaluate((img: HTMLImageElement) => img.decode());
  await page.getByRole("button", { name: "Animate Gary" }).click();
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
});

test("Table display waits offline when only an older viewer is cached", async ({
  page,
  context,
}) => {
  await page.goto(sheet.replace("/play", "/display"));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(async () => {
    const cache = await caches.open("gary-reactions");
    await cache.put("./assets/GaryCompanion-old.js", new Response(""));
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Animate Gary" }).click();
  await expect(actor(page).getByText("Waiting for connection")).toBeVisible();
  await expect(actor(page).locator("img")).toBeVisible();
  await context.setOffline(false);
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
});

test("Table display recovers from an interrupted stylesheet download on reconnect", async ({
  page,
  context,
}) => {
  await page.goto(sheet.replace("/play", "/display"));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Animate Gary" }).click();
  await expect(actor(page).getByText("Waiting for connection")).toBeVisible();
  // The page can receive 'online' while the worker still has no network.
  let interrupted = false;
  await context.route(
    /\/assets\/GaryCompanion-[^/]+\.css$/,
    async (route) => {
      interrupted = true;
      await route.abort("internetdisconnected");
    },
    { times: 1 },
  );
  await context.setOffline(false);
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
  expect(interrupted).toBe(true);
  await reloadWithCachedViewer(page);
  await page.getByRole("button", { name: "Animate Gary" }).click();
  await expect(actor(page).locator("canvas[data-renderer]")).toBeVisible();
});

test("Gary waits for connectivity on first use and stays available offline", async ({
  page,
  context,
}) => {
  await page.goto(sheet);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  expect(await cachedViewerFiles(page)).toEqual([]);
  await context.setOffline(true);
  await enablePortrait(page);
  await expect(actor(page).locator("img")).toBeVisible();
  await expect(actor(page).locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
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

function diceFiles(page: Page) {
  return page.evaluate(async () => {
    const entries = await Promise.all(
      (await caches.keys()).map(async (name) => {
        const keys = await (await caches.open(name)).keys();
        return keys
          .filter(({ url }) => /\/(?:DiceBox|three)-[^/]+\.js$/.test(url))
          .map(() => name);
      }),
    );
    return entries.flat().sort();
  });
}
test("motion off keeps the dice modules out of the install, enabling it prepares both for offline play", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(sheet);
  const offline = page.getByRole("status", { name: "Offline play" });
  await expect(offline).toHaveText("Ready offline");
  expect(await diceFiles(page)).toEqual([]);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "Cinematic" }).click();
  await settings.getByRole("button", { name: "Close" }).click();
  await expect.poll(() => diceFiles(page)).toEqual(["animated-dice", "animated-dice"]);
  await context.setOffline(true);
  await page.reload();
  await expect(offline).toHaveText("Ready offline");
  await page.getByRole("button", { name: /^Roll initiative/ }).click();
  await expect(page.locator("[data-dice-show] canvas")).toBeVisible();
  await expect(page.getByRole("status", { name: "Current initiative" })).toHaveText(
    /^\d+$/,
  );
});

test("missing optional dice settle offline on both displays and animate again after reconnect", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() =>
    localStorage.setItem("table-tools:gary-grapplesauce-combat:dice-motion", "true"),
  );
  await page.goto(sheet);
  await expect.poll(() => diceFiles(page)).toEqual(["animated-dice", "animated-dice"]);
  await context.setOffline(true);
  await page.evaluate(async () => {
    await caches.delete("animated-dice");
  });
  await page.reload();
  await expect(page.getByRole("status", { name: "Offline play" })).toHaveText(
    "Ready offline",
  );
  const display = await context.newPage();
  await display.goto(sheet.replace("/play", "/display"));
  const latest = display.getByRole("region", { name: "Latest roll" });
  await expect(latest).toContainText("Waiting for a roll");
  await page.bringToFront();
  const initiative = page.getByRole("button", { name: /^Roll initiative/ });
  await initiative.click();
  const total = page.getByRole("status", { name: "Current initiative" });
  await expect(total).toHaveText(/^\d+$/, { timeout: 1000 });
  await expect(latest.getByText(await total.innerText(), { exact: true })).toBeVisible();
  await expect(page.locator("[data-dice-show]")).toHaveCount(0);
  // The page can receive 'online' before its worker can reach the network.
  let interrupted = false;
  await context.route(
    /\/assets\/DiceBox-[^/]+\.js$/,
    async (route) => {
      interrupted = true;
      await route.abort("internetdisconnected");
    },
    { times: 1 },
  );
  await context.setOffline(false);
  await expect.poll(() => diceFiles(page)).toEqual(["animated-dice", "animated-dice"]);
  expect(interrupted).toBe(true);
  await page.getByRole("button", { name: "Clear initiative" }).click();
  await initiative.click();
  await expect(page.locator("[data-dice-show] canvas")).toBeVisible();
});
