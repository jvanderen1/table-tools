import { expect, test, type Page } from "@playwright/test";

const gary = "./#/tools/gary-grapplesauce-combat";
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

test("tab lists have one stop and arrows explore without changing the page", async ({
  page,
  isMobile,
}) => {
  await page.goto(gary + "/play");
  const main = page.getByRole("tablist", { name: "Main mode" });
  const play = tab(page, "Play");
  const last = tab(page, isMobile ? "More" : "Bio");
  await play.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(last).toBeFocused();
  await expect(main.locator('[tabindex="0"]')).toHaveCount(1);
  await expect(play).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(play).toBeFocused();
  await page.keyboard.press("End");
  await expect(last).toBeFocused();
  if (isMobile) {
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(last).toBeFocused();
  }
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "HP")).toBeFocused();
  await expect(page).toHaveURL(/\/play$/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/hp$/);
  await expect(tab(page, "HP")).toBeFocused();
  await tab(page, "Damage").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Heal")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/\/hp\/heal$/);
  await expect(tab(page, "Heal")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "HP")).toHaveAttribute("tabindex", "0");
});

test("damage and healing steps preview the result before a rest", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto(gary + "/hp");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const result = page.getByRole("status", { name: "Resulting hit points" });
  const hp = page.getByRole("meter", { name: "Hit points" });
  await expect(button("Decrease amount by 1")).toBeDisabled();
  await button("Increase amount by 10").click();
  await button("Increase amount by 5").click();
  await button("Decrease amount by 1").click();
  const amount = page.getByLabel("Damage amount");
  await expect(amount).toHaveValue("14");
  await amount.press("ArrowUp");
  await expect(result).toContainText("HP 103 → 88");
  await expect(hp).toHaveAttribute("aria-valuenow", "103");
  await amount.press("Enter");
  await expect(hp).toHaveAttribute("aria-valuenow", "88");
  await tab(page, "Heal").click();
  await button("Increase amount by 5").click();
  await expect(result).toContainText("HP 88 → 93");
  await button("Heal").click();
  await expect(hp).toHaveAttribute("aria-valuenow", "93");

  await tab(page, "Status").click();
  await button("Blinded").click();
  await button("Exhaustion 2").click();
  await tab(page, "More").click();
  await button("Rest").click();
  const preview = page.getByRole("table", { name: "Rest preview" });
  const values = (label: string) =>
    preview
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: label, exact: true }) })
      .getByRole("cell");
  await expect(values("HP")).toHaveText(["93", "93 → 103"]);
  await expect(values("Conditions")).toHaveText(["1", "1 → 0"]);
  await expect(values("Exhaustion")).toHaveText(["2", "2 → 1"]);
  await page.getByRole("checkbox", { name: /Swagger Streak/ }).uncheck();
  await expect(values("Uses ready")).toHaveText(["4 → 5", "4 → 5"]);
  await button("Short rest").click();
  await expect(values("Uses ready")).toHaveText(["5", "5"]);
  await expect(values("HP")).toHaveText(["93", "93 → 103"]);
  await button("Long rest").click();
  await expect(hp).toHaveAttribute("aria-valuenow", "103");
  await expect(values("Conditions")).toHaveText(["0", "0"]);
  await expect(values("Exhaustion")).toHaveText(["1", "1 → 0"]);
  await button("Undo").click();
  await expect(hp).toHaveAttribute("aria-valuenow", "93");
  await expect(values("Conditions")).toHaveText(["1", "1 → 0"]);
});

test("initiative, toolbar and form controls show the appropriate cursor", async ({
  page,
}) => {
  await page.goto(gary + "/play");
  const initiative = page.getByRole("button", { name: /^Roll initiative/ });
  await expect(initiative).toHaveCSS("cursor", "pointer");
  await expect(initiative.locator("svg").first()).toHaveCSS("cursor", "pointer");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCSS(
    "cursor",
    "not-allowed",
  );
  await expect(page.getByRole("button", { name: "Favorites", exact: true })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(tab(page, "HP")).toHaveCSS("cursor", "pointer");
  await tab(page, "HP").click();
  await expect(page.getByRole("textbox", { name: "Damage amount" })).not.toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(page.getByRole("button", { name: /^Damage type,/ })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(page.locator("summary").filter({ hasText: "Auto" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await page.goto(gary + "/rest");
  await expect(page.getByRole("checkbox", { name: /Bloodied But Unbowed/i })).toHaveCSS(
    "cursor",
    "pointer",
  );
});

test("the old link opens Play and browser history keeps a strike in progress", async ({
  page,
}) => {
  await page.goto(gary);
  await expect(page).toHaveURL(/\/play$/);
  await page.getByRole("button", { name: /^Attack \+9/ }).click();
  await page.getByRole("button", { name: "Use my dice" }).click();
  await page.getByRole("button", { name: "Hit", exact: true }).click();
  const damage = page.getByRole("button", { name: /^Damage at table/ });
  await expect(damage).toBeVisible();
  await tab(page, "Roll").click();
  await tab(page, "Skills").click();
  await expect(page).toHaveURL(/\/roll\/skills$/);
  await page.goBack();
  await expect(tab(page, "Saves")).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(damage).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/roll$/);
  await tab(page, "Play").click();
  await expect(damage).toBeVisible();
});

test("bookmarks and refresh restore the requested subpage", async ({ page }) => {
  await page.goto(gary + "/roll/skills");
  const skills = page.getByRole("region", { name: "Skill checks" });
  await expect(skills).toBeVisible();
  await page.reload();
  await expect(skills).toBeVisible();
  await tab(page, "Checks").click();
  await expect(page).toHaveURL(/\/roll\/checks$/);
  await page.goto(gary + "/hp/heal");
  await expect(page.getByLabel("Healing amount")).toBeVisible();
  await tab(page, "Damage").click();
  await expect(page).toHaveURL(/\/hp$/);
  await page.getByLabel("Damage amount").fill("9");
  await page.goBack();
  await expect(page.getByLabel("Healing amount")).toHaveValue("0");
  await tab(page, "Status").click();
  await expect(page).toHaveURL(/\/status$/);
  await expect(page.getByRole("button", { name: "Blinded", exact: true })).toBeVisible();
});

test("Gear browses official items, preserves nicknames and saves quantities", async ({
  page,
}) => {
  await page.goto(gary + "/gear");
  await page.getByRole("button", { name: "Add item" }).click();
  const catalog = page.getByRole("dialog", { name: "Item catalog" });
  const search = catalog.getByRole("searchbox", { name: "Search items" });
  await expect(catalog.getByText("533 items")).toBeVisible();
  await search.fill("bag of holding");
  await catalog.getByText("Bag of Holding", { exact: true }).click();
  await expect(catalog.getByRole("link", { name: /Rules/ })).toHaveAttribute(
    "href",
    /\.pdf#page=212$/,
  );
  const addBag = catalog.getByRole("button", { name: "Add Bag of Holding" });
  await addBag.click();
  await addBag.click();
  await expect(addBag).toHaveText("×2");
  await catalog.getByRole("tab", { name: "Boosts" }).click();
  await expect(catalog.getByRole("button", { name: "Clear filters" })).toBeVisible();
  await search.fill("hill giant");
  await catalog.getByRole("button", { name: "Add Belt of Hill Giant Strength" }).click();
  await expect(catalog.getByRole("status")).toContainText("Lifting Belt");
  await search.fill("ring of protection");
  await catalog.getByRole("button", { name: "Add Ring of Protection" }).click();
  await catalog.getByRole("button", { name: "Done" }).click();
  const equip = page.getByRole("switch", { name: "Equip Ring of Protection" });
  await expect(equip).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("button", { name: /^Ring of Protection/ })).toContainText(
    "Not attuned (3/3 used)",
  );
  await equip.click();
  const preview = page.getByRole("dialog", { name: "Equipment preview" });
  await expect(preview.getByRole("button", { name: "Swap & equip" })).toBeDisabled();
  await preview.getByRole("button", { name: /Replace attuned item/ }).click();
  await page.getByRole("option", { name: /Wrist Wraps/ }).click();
  await expect(preview.getByText("17", { exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Swap & equip" }).click();
  await expect(equip).toHaveAttribute("aria-checked", "true");
  const wraps = page.getByRole("switch", { name: "Equip Wrist Wraps" });
  await expect(wraps).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(wraps).toHaveAttribute("aria-checked", "true");
  await expect(equip).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: /^Redo/ }).click();
  await expect(wraps).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("button", { name: "One more Bag of Holding" }) }),
  ).toContainText("2");
  await expect(page.getByRole("button", { name: "One more Lifting Belt" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "One more Belt of Hill Giant Strength" }),
  ).toHaveCount(0);
});

test.describe("production routes", () => {
  test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires the built app");
  test.describe("page loading", () => {
    // Observe module requests separately from the worker's full offline download.
    test.use({ serviceWorkers: "block" });
    test("loads Google sync on demand and keeps local play signed out", async ({
      page,
    }) => {
      test.skip(!process.env.VITE_FIREBASE_CONFIG, "Requires a Firebase-enabled build");
      const requested = new Set<string>();
      page.on("request", (request) => {
        const match = new URL(request.url()).pathname.match(
          /\/assets\/firebase-(auth|firestore)-[^/]+\.js$/,
        );
        if (match) requested.add(match[1]!);
      });
      const signIn = page.getByRole("button", { name: "Sign in", exact: true });
      await page.goto("./");
      await expect(signIn).toBeVisible();
      await page.goto(gary + "/play");
      await expect(page.getByRole("button", { name: "Choose a move" })).toBeVisible();
      expect([...requested]).toEqual([]);
      await expect(signIn).toBeVisible();
      await signIn.click();
      await expect(page.getByRole("dialog", { name: "Device sync" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign in with Google" }),
      ).toBeEnabled();
      expect([...requested].sort()).toEqual(["auth", "firestore"]);
      await expect(page.getByRole("button", { name: /Sign out/ })).toHaveCount(0);
    });

    test("a narrow installed layout keeps Gary's name and sign-in accessible", async ({
      page,
    }) => {
      test.skip(!process.env.VITE_FIREBASE_CONFIG, "Requires a Firebase-enabled build");
      await page.setViewportSize({ width: 320, height: 667 });
      await page.goto(gary + "/play");
      const signIn = page.getByRole("button", { name: "Sign in", exact: true });
      await expect(signIn).toBeInViewport();
      await expect(
        page.getByRole("button", { name: "Settings and backup" }),
      ).toBeInViewport();
      const name = page.getByRole("heading", { name: "Gary Grapplesauce", exact: true });
      await expect(name).toBeVisible();
      expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await signIn.click();
      await expect(page.getByRole("dialog", { name: "Device sync" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign in with Google" }),
      ).toBeEnabled();
    });

    test("keeps the current strike visible until a cold page is ready", async ({
      page,
      isMobile,
    }) => {
      let release!: () => void;
      const blocked = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/assets\/Rest-[^/]+\.js$/, async (route) => {
        await blocked;
        await route.continue();
      });
      await page.goto(gary + "/play");
      await page.getByRole("button", { name: /^Attack \+9/ }).click();
      await page.getByRole("button", { name: "Use my dice" }).click();
      if (isMobile) await tab(page, "More").click();
      const hit = page.getByRole("button", { name: "Hit", exact: true });
      try {
        await page
          .getByRole(isMobile ? "button" : "tab", { name: "Rest", exact: true })
          .click();
        await expect(page).toHaveURL(/\/rest$/);
        await expect(hit).toBeVisible();
      } finally {
        release();
      }
      await expect(
        page.getByRole("button", { name: "Short rest", exact: true }),
      ).toBeVisible();
      await page.goBack();
      await expect(hit).toBeVisible();
    });

    test("imports likely pages when idle and secondary pages on intent", async ({
      page,
      isMobile,
    }) => {
      const requested = new Set<string>();
      page.on("request", (request) => {
        const match = new URL(request.url()).pathname.match(/\/assets\/(\w+)-[^/]+\.js$/);
        if (match) requested.add(match[1]!);
      });
      await page.goto("./");
      const card = page.getByRole("link", { name: /Gary Grapplesauce/ });
      await expect(card).toBeVisible();
      expect(requested.has("Tool")).toBe(false);
      expect(requested.has("Play")).toBe(false);
      await card.click();
      await expect(page.getByRole("button", { name: "Choose a move" })).toBeVisible();
      await expect
        .poll(() => [...requested], { timeout: 12000 })
        .toEqual(expect.arrayContaining(["Tool", "Play", "Hit", "Roll", "Conds"]));
      for (const name of ["Rest", "Gear", "srdItems", "Bio", "DiceBox", "three"]) {
        expect(requested.has(name)).toBe(false);
      }
      if (isMobile) await tab(page, "More").click();
      const gear = page.getByRole(isMobile ? "button" : "tab", {
        name: "Gear",
        exact: true,
      });
      if (isMobile) await gear.dispatchEvent("pointerdown", { pointerType: "touch" });
      else await gear.hover();
      await expect.poll(() => requested.has("Gear")).toBe(true);
      await expect.poll(() => requested.has("srdItems")).toBe(true);
      await expect(page).toHaveURL(/\/play$/);
      await gear.click();
      await expect(
        page.getByRole("switch", { name: "Equip Lifting Belt" }),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/gear$/);
      if (isMobile) await tab(page, "More").click();
      const bio = page.getByRole(isMobile ? "button" : "tab", {
        name: "Bio",
        exact: true,
      });
      await bio.focus();
      await expect.poll(() => requested.has("Bio")).toBe(true);
      expect(requested.has("Rest")).toBe(false);
      await bio.click();
      await expect(page.getByText("Personality & biography")).toBeVisible();
    });
  });
});

test("the catalog supports keyboard entry, custom items and linking a nickname", async ({
  page,
}) => {
  await page.goto(gary + "/gear");
  const trigger = page.getByRole("button", { name: "Add item" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Item catalog" });
  const search = dialog.getByRole("searchbox");
  await search.fill("amulet of health");
  await expect(dialog.getByRole("button", { name: "Add Amulet of Health" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await search.press("Enter");
  await expect(dialog.getByRole("status")).toContainText("Added Amulet of Health");
  await search.fill("Championship gloves");
  await dialog.getByRole("button", { name: /Create .Championship gloves/ }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("switch", { name: "Equip Amulet of Health" }),
  ).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Attuned 3/3")).toBeVisible();
  await page.getByRole("button", { name: /^Championship gloves/ }).click();
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const link = page.getByRole("dialog", { name: "Link a real item" });
  await link.getByRole("searchbox").fill("luckstone");
  await link.getByRole("button", { name: "Link Stone of Good Luck" }).click();
  await expect(page.getByRole("textbox", { name: "Real item (optional)" })).toHaveValue(
    "Stone of Good Luck",
  );
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "Championship gloves",
  );
});

test("previewing an official item doesn’t add it until confirmed", async ({ page }) => {
  await page.goto(gary + "/gear");
  await page.getByRole("button", { name: "Add item" }).click();
  const dialog = page.getByRole("dialog", { name: "Item catalog" });
  await dialog.getByRole("searchbox").fill("amulet of health");
  await dialog.getByText("Amulet of Health", { exact: true }).click();
  await dialog.getByRole("button", { name: "Preview equip" }).click();
  const preview = page.getByRole("dialog", { name: "Equipment preview" });
  await expect(preview.getByRole("button", { name: "Swap & equip" })).toBeDisabled();
  await preview.getByRole("button", { name: "Add to bag" }).click();
  await expect(
    page.getByRole("switch", { name: "Equip Amulet of Health" }),
  ).toHaveAttribute("aria-checked", "false");
});

test("favorites persist, a pinned skill uses the live roll, and the table has no editing controls", async ({
  page,
  isMobile,
}) => {
  await page.goto(gary + "/play");
  const favorites = page.getByRole("button", { name: "Favorites", exact: true });
  await favorites.click();
  const menu = page.getByRole("dialog", { name: "Favorites" });
  await menu.getByRole("button", { name: "Edit favorites" }).click();
  await menu.getByRole("searchbox").fill("survival");
  await menu.getByRole("button", { name: /^Survival/ }).click();
  await menu.getByRole("button", { name: "Done" }).click();
  await menu.getByRole("button", { name: "Move Survival to first" }).click();
  await menu.getByRole("button", { name: "Close", exact: true }).click();
  await page.reload();
  if (isMobile) {
    await favorites.click();
    await menu.getByRole("button", { name: /^Survival/ }).click();
  } else await page.getByRole("button", { name: "Favorite · Survival" }).click();
  await expect(page).toHaveURL(/roll\/skills$/);
  await page.getByRole("button", { name: "Pinned 2" }).click();
  await expect(
    page.getByRole("region", { name: "Skill checks" }).getByRole("button").first(),
  ).toContainText("Survival");
  await expect(page.getByRole("button", { name: /^Dice, latest/ })).toBeVisible();
  if (isMobile) await tab(page, "More").click();
  await page.getByRole("link", { name: "Table display", exact: true }).click();
  await expect(page.getByRole("main", { name: "Table display" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest roll" })).toContainText(
    "Survival",
  );
  await expect(page.locator("[data-combat-toolbar]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings" })).toHaveCount(0);
  await page.getByRole("link", { name: "Exit display" }).click();
  await expect(page).toHaveURL(/roll\/skills$/);
});

test("a session survives reload and a long rest can be reversed by section", async ({
  page,
}) => {
  await page.goto(gary + "/hp");
  const open = page.getByRole("button", { name: "History", exact: true });
  const panel = page.getByRole("dialog", { name: "History", exact: true });
  const close = panel.getByRole("button", { name: "Close", exact: true });
  await open.click();
  await tab(page, "Sessions").click();
  await panel.getByLabel("Session name").fill("Into the tomb");
  await panel.getByRole("button", { name: "Start session" }).click();
  await expect(panel.getByText("Into the tomb · Live")).toBeVisible();
  await close.click();
  // The native modal keeps the form inert until its exit transition finishes.
  await expect(panel).toHaveCount(0);
  const amount = page.getByRole("textbox", { name: "Damage amount" });
  const hp = page.getByRole("meter", { name: "Hit points" });
  await amount.fill("12");
  await expect(amount).toHaveValue("12");
  await page.getByRole("button", { name: "Take 12 damage" }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", "91");
  await page.goto(gary + "/rest");
  await page.getByRole("button", { name: "Long rest" }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", "103");
  // A force reload bypasses the installed app's save-before-reload behavior.
  // Wait for the checkpoint and the rested sheet to be on disk, not just painted.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve, reject) => {
        const open = indexedDB.open("table-tools");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("kv");
          const store = tx.objectStore("kv");
          const key = "table-tools:gary-grapplesauce-combat:";
          const journal = store.get(key + "journal");
          const sheet = store.get(key + "sheet");
          tx.oncomplete = () =>
            resolve(
              Boolean(
                journal.result?.includes("Before long rest") &&
                JSON.parse(sheet.result ?? "{}").hp === 103,
              ),
            );
          tx.onabort = () => reject(tx.error);
          db.close();
        };
      }),
  );
  await page.reload();
  await open.click();
  await tab(page, "Sessions").click();
  await expect(panel.getByText("Into the tomb · Live")).toBeVisible();
  await expect(panel.getByText("12", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "End session & save" }).click();
  await expect(
    panel.locator("summary").filter({ hasText: "Into the tomb" }),
  ).toBeVisible();
  await tab(page, "Saves").click();
  await panel.getByRole("button", { name: /Before long rest/ }).click();
  await panel.getByRole("checkbox", { name: "Combat sheet" }).check();
  await panel.getByRole("button", { name: "Restore selected" }).click();
  await expect(panel.getByRole("status")).toHaveText("Selected sections restored.");
  await expect(panel.getByRole("button", { name: /Before restoring/ })).toBeVisible();
  await close.click();
  await expect(hp).toHaveAttribute("aria-valuenow", "91");
  await page.goto(gary + "/display");
  await expect(
    page.getByRole("region", { name: "Vitals" }).getByText("91", { exact: true }),
  ).toBeVisible();
});
