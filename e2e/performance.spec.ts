import { expect, test, type Page, type Locator } from "@playwright/test";

const play = "./#/tools/gary-grapplesauce-combat/play";

// Measure the built UI in isolation from Workbox's first-install downloads.
// These ceilings catch multi-second stalls on shared CI runners. The measured
// values are also archived so a regression can be reproduced locally.
test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires a production build");
test.use({ serviceWorkers: "block" });

async function seedLargeSave(page: Page, cinematic: boolean) {
  await page.addInitScript((cinematic) => {
    const prefix = "table-tools:gary-grapplesauce-combat:";
    const items = Array.from({ length: 180 }, (_, i) => ({
      id: "item-" + i,
      name: "Campaign item " + i,
      qty: 1,
      aka: "",
      note: "Session notes. ".repeat(10),
      effects: [],
      equipped: false,
      attuned: false,
      needsAttunement: false,
    }));
    const state = { items, coins: { pp: 0, gp: 50, ep: 0, sp: 0, cp: 0 } };
    localStorage.setItem(prefix + "inventory", JSON.stringify(state));
    localStorage.setItem(
      prefix + "inventory-history",
      JSON.stringify({
        past: Array.from({ length: 40 }, (_, i) => ({
          id: String(i),
          at: Date.now() - (40 - i) * 1000,
          label: "Gear change " + i,
          key: "gp",
          state: { ...state, coins: { ...state.coins, gp: i } },
        })),
        future: [],
      }),
    );
    localStorage.setItem(
      prefix + "roll-log",
      JSON.stringify(
        Array.from({ length: 50 }, (_, i) => ({
          id: String(i),
          at: Date.now() - i * 1000,
          label: "Dice tray",
          expression: "1d20",
          breakdown: "d20 (14)",
          total: 14,
          faces: [{ sides: 20, value: 14 }],
        })),
      ),
    );
    if (cinematic) localStorage.setItem(prefix + "dice-motion", "true");
    localStorage.setItem(prefix + "dice-sound", "false");
    document.addEventListener("click", () => performance.mark("input"), true);
  }, cinematic);
}

async function elapsed(page: Page, endpoint: Locator, limit: number) {
  await expect(endpoint).toBeVisible({ timeout: limit });
  const duration = await page.evaluate(() =>
    Math.round(
      performance.now() - (performance.getEntriesByName("input").at(-1)?.startTime ?? 0),
    ),
  );
  expect(duration).toBeLessThan(limit);
  return duration;
}

test("cold Play, first animated roll and tab switches stay responsive with a large save", async ({
  page,
}, info) => {
  await seedLargeSave(page, true);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await page.goto(play, { waitUntil: "domcontentloaded" });
  const attack = button(/^Attack \+/);
  const cold = await elapsed(page, attack, 6000);
  await expect(attack).toBeEnabled();
  await button(/^Roll initiative/).click();
  const firstCanvas = await elapsed(page, page.locator("[data-dice-show] canvas"), 3500);
  const result = page.getByRole("status", { name: "Current initiative" });
  await expect(result).toHaveText(/^\d+$/, { timeout: 5000 });
  const firstResult = await elapsed(page, result, 6000);
  const switches: number[] = [];
  await tab("Gear").click();
  switches.push(await elapsed(page, page.getByRole("list", { name: "180 items" }), 3500));
  for (let i = 0; i < 3; i++) {
    await tab("HP").click();
    switches.push(await elapsed(page, page.getByLabel("Damage amount"), 2500));
    // Hidden idle Play should not update a second recap or roll log on every edit.
    await expect(
      page.getByRole("region", { name: "Combat recap", includeHidden: true }),
    ).toHaveCount(0);
    await tab("Play").click();
    switches.push(await elapsed(page, attack, 2500));
  }
  const history: number[] = [];
  for (let i = 0; i < 4; i++) {
    await button("History").click();
    const dialog = page.getByRole("dialog", { name: "History", exact: true });
    history.push(
      await elapsed(page, dialog.getByText("Gear change 39", { exact: true }), 2500),
    );
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(button("History")).toBeFocused();
  }
  await button(/^Dice, latest/).click();
  await expect(
    page.getByRole("dialog", { name: "Dice", exact: true }).getByRole("listitem"),
  ).toHaveCount(50);
  await button(/^Dice, latest/).click();
  await tab("Gear").click();
  const search = page.getByRole("searchbox", { name: "Search inventory" });
  const gold = page.getByLabel("gp coins", { exact: true });
  await search.fill("179");
  await expect(page.getByRole("list", { name: "1 item", exact: true })).toContainText(
    "Campaign item 179",
  );
  await search.clear();
  const inventory = page.getByRole("list", { name: "180 items" });
  await expect(inventory).toBeVisible();
  // Rendering previously skipped rows must not move the scrollbar thumb.
  const height = await inventory.evaluate((list) => list.scrollHeight);
  const rows = inventory.getByRole("listitem");
  for (const row of [rows.last(), rows.first()]) {
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeInViewport();
    expect(await inventory.evaluate((list) => list.scrollHeight)).toBe(height);
  }
  for (const value of ["123", "45", "65", "87"]) await gold.fill(value);
  const timeline = () =>
    page.evaluate(
      () =>
        new Promise<{ bytes: number; redo: number }>((resolve, reject) => {
          const db = indexedDB.open("table-tools");
          db.onerror = () => reject(db.error);
          db.onsuccess = () => {
            const req = db.result
              .transaction("kv")
              .objectStore("kv")
              .get("table-tools:gary-grapplesauce-combat:inventory-history");
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              db.result.close();
              resolve({
                bytes: new Blob([req.result]).size,
                redo: JSON.parse(req.result).redo?.length,
              });
            };
          };
        }),
    );
  await expect.poll(async () => (await timeline()).bytes).toBeLessThan(120 * 1024);
  const historyBytes = (await timeline()).bytes;
  await button("Undo").click();
  await expect(gold).toHaveValue("50");
  await expect.poll(async () => (await timeline()).redo).toBe(1);
  await page.reload();
  await expect(gold).toHaveValue("50");
  await button(/^Redo:/).click();
  await expect(gold).toHaveValue("87");
  console.log("Gear history bytes", historyBytes);
  const times = { cold, firstCanvas, firstResult, switches, history };
  console.log("Interaction times in ms", JSON.stringify(times));
  await info.attach("Interaction times in ms", {
    body: JSON.stringify(times),
    contentType: "application/json",
  });
});

test.describe("offline restart", () => {
  test.use({ serviceWorkers: "allow" });
  test("standalone launch resumes a large save and Quick rolls without the renderer", async ({
    page,
    context,
  }, info) => {
    const engine: string[] = [];
    context.on("request", (req) => {
      if (/\/(?:DiceBox|three)-[^/]+\.js$/.test(req.url())) engine.push(req.url());
    });
    await seedLargeSave(page, false);
    await page.goto(play);
    await expect(page.getByRole("status", { name: "Offline play" })).toHaveText(
      "Ready offline",
    );
    await expect(page.getByRole("button", { name: /^Attack \+/ })).toBeEnabled();
    // Supply the archive only after migration. The measured launch reads IndexedDB,
    // not the bootstrap page's localStorage seed.
    await page.evaluate(async () => {
      const prefix = "table-tools:gary-grapplesauce-combat:";
      const inventory = localStorage.getItem(prefix + "inventory")!;
      const data = {
        sheet: JSON.stringify({
          hp: 71,
          moxie: 4,
          buffs: [],
          swings: [],
          conditions: {},
          turn: { action: false, bonus: false, reaction: false },
        }),
        inventory,
        bio: JSON.stringify({ concept: "Pugilist" }),
        "custom-actions": "[]",
        "custom-playbooks": "[]",
        "roll-log": localStorage.getItem(prefix + "roll-log")!,
        pins: "[]",
      };
      const journal = JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({
          id: "example-" + i,
          at: Date.now() - 1000 * i,
          title: "Encounter " + i,
          kind: "save",
          data,
        })),
      );
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("table-tools");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("kv", "readwrite");
          const store = tx.objectStore("kv");
          store.put("true", "table-tools:resume-last-tool");
          store.put(data.sheet, prefix + "sheet");
          store.put(journal, prefix + "journal");
          store.put(
            JSON.stringify({
              exportedAt: new Date().toISOString(),
              data: { [prefix + "journal"]: journal, [prefix + "inventory"]: inventory },
            }),
            "meta:before-restore",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      });
    });
    const launch = await context.newPage();
    await page.close();
    await launch.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: true });
      // Keep Playwright's polling delay out of the startup measurement.
      const ready = () => {
        if (document.querySelector<HTMLElement>("[data-play-initiative]")?.offsetHeight)
          performance.mark("offline-play");
        else requestAnimationFrame(ready);
      };
      requestAnimationFrame(ready);
    });
    await context.setOffline(true);
    await launch.goto("./", { waitUntil: "domcontentloaded" });
    await expect(launch.getByRole("button", { name: /^Attack \+/ })).toBeEnabled();
    await launch.waitForFunction(
      () => performance.getEntriesByName("offline-play").length > 0,
    );
    const restart = await launch.evaluate(() =>
      Math.round(performance.getEntriesByName("offline-play")[0]!.startTime),
    );
    expect(restart).toBeLessThan(5000);
    await expect(launch.getByRole("meter", { name: "Hit points" })).toHaveAttribute(
      "aria-valuenow",
      "71",
    );
    await expect(launch.getByRole("status", { name: "Offline play" })).toHaveText(
      "Ready offline",
    );
    // Mark the first frame with a number so the timer excludes Playwright's polling.
    await launch.evaluate(() => {
      document.addEventListener(
        "click",
        () => {
          performance.mark("start-roll");
          const frame = () => {
            const number = document.querySelector(
              'output[aria-label="Current initiative"]',
            )?.textContent;
            if (number === "…" && !performance.getEntriesByName("pending").length)
              performance.mark("pending");
            if (number && /^\d+$/.test(number)) performance.mark("settled");
            else requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        },
        { capture: true, once: true },
      );
    });
    await launch.getByRole("button", { name: /^Roll initiative/ }).click();
    await launch.waitForFunction(
      () => performance.getEntriesByName("settled").length > 0,
      null,
      { timeout: 3000 },
    );
    const quick = await launch.evaluate(() => {
      if (!performance.getEntriesByName("pending").length)
        throw new Error("Quick animation skipped");
      return Math.round(performance.measure("quick", "start-roll", "settled").duration);
    });
    expect(quick).toBeLessThan(1800);
    await launch.getByRole("button", { name: "Guided plans" }).click();
    await launch.getByRole("button", { name: "Deal damage", exact: true }).click();
    await expect(launch.getByRole("button", { name: "Roll to hit" })).toBeVisible();
    await launch.getByRole("button", { name: "History", exact: true }).click();
    await launch.getByRole("tab", { name: "Saves" }).click();
    await expect(launch.getByText("Encounter 9", { exact: true })).toBeVisible();
    await launch.getByRole("button", { name: "Close", exact: true }).click();
    await launch.getByRole("button", { name: "Backup", exact: true }).click();
    await launch.getByRole("button", { name: "Review recovery copy" }).click();
    await expect(
      launch.getByText("Before the last restore", { exact: true }),
    ).toBeVisible();
    expect(engine).toEqual([]);
    const times = { restart, quick };
    console.log("Offline interaction times in ms", JSON.stringify(times));
    await info.attach("Offline interaction times in ms", {
      body: JSON.stringify(times),
      contentType: "application/json",
    });
  });
});
