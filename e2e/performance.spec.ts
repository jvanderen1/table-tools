import { expect, test, type Page, type Locator } from "@playwright/test";

const play = "./#/tools/gary-grapplesauce-combat/play";

// Measure the built UI in isolation from Workbox's first-install downloads.
// These ceilings catch multi-second stalls on shared CI runners. The measured
// values are also archived so a regression can be reproduced locally.
test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires a production build");
test.use({ serviceWorkers: "block" });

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
  await page.addInitScript(() => {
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
    localStorage.setItem(prefix + "dice-motion", "true");
    localStorage.setItem(prefix + "dice-sound", "false");
    document.addEventListener("click", () => performance.mark("input"), true);
  });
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
  const times = { cold, firstCanvas, firstResult, switches, history };
  console.log("Interaction times in ms", JSON.stringify(times));
  await info.attach("Interaction times in ms", {
    body: JSON.stringify(times),
    contentType: "application/json",
  });
});
