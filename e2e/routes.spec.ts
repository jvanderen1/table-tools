import { expect, test, type Page } from "@playwright/test";
import { redoNext, toggleFavorites } from "./history";

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const avatar = (page: Page) =>
  page.getByRole("button", { name: /^View Gary’s full body/ });
const animate = (page: Page) => page.getByRole("button", { name: "Animate Gary" });

test("tab lists have one stop and arrows explore without changing the page", async ({
  page,
  isMobile,
}) => {
  await page.goto("./#/play");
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
  await page.goto("./#/hp");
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
  await expect(page.getByRole("status", { name: "Recent action" })).toContainText(
    "Long rest complete",
  );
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
  await page.goto("./#/play");
  const initiative = page.getByRole("button", { name: /^Roll initiative/ });
  await expect(initiative).toHaveCSS("cursor", "pointer");
  await expect(initiative.locator("svg").first()).toHaveCSS("cursor", "pointer");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCSS(
    "cursor",
    "not-allowed",
  );
  await toggleFavorites(page);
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
  await page.goto("./#/rest");
  await expect(page.getByRole("checkbox", { name: /Bloodied But Unbowed/i })).toHaveCSS(
    "cursor",
    "pointer",
  );
});

test("the old link opens Play and browser history keeps a strike in progress", async ({
  page,
}) => {
  await page.goto("./#/tools/gary-grapplesauce-combat");
  await expect(page).toHaveURL("./#/play");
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
  await page.goto("./#/roll/skills");
  const skills = page.getByRole("region", { name: "Skill checks" });
  await expect(skills).toBeVisible();
  await page.reload();
  await expect(skills).toBeVisible();
  await tab(page, "Checks").click();
  await expect(page).toHaveURL(/\/roll\/checks$/);
  await page.goto("./#/hp/heal");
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
  await page.goto("./#/gear");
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
  await redoNext(page);
  await expect(wraps).toHaveAttribute("aria-checked", "false");
  await page.reload();
  // The belt already had one copy under its nickname. Adding the rules
  // item should increase that stack without creating an extra row.
  const inventory = page.getByRole("list", { name: "8 items" });
  for (const name of ["Bag of Holding", "Lifting Belt"]) {
    const row = inventory.getByRole("listitem").filter({
      has: page.getByRole("button", { name: `One more ${name}`, exact: true }),
    });
    await expect(row.getByText("2", { exact: true })).toBeVisible();
  }
  await expect(
    inventory.getByRole("button", { name: /^Belt of Hill Giant Strength/ }),
  ).toHaveCount(0);
});

test.describe("production routes", () => {
  test.skip(process.env.PLAYWRIGHT_PRODUCTION !== "1", "Requires the built app");
  test.describe("page loading", () => {
    // Observe module requests separately from the worker's full offline download.
    test.use({ serviceWorkers: "block" });
    test("a cold Table Display loads its own view without the editor", async ({
      page,
    }) => {
      const names = new Set<string>();
      page.on("request", (request) => {
        const name = new URL(request.url()).pathname.match(
          /\/assets\/(\w+)-[^/]+\.js$/,
        )?.[1];
        if (name) names.add(name);
      });
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/assets\/TableDisplay-[^/]+\.js$/, async (route) => {
        await gate;
        await route.continue();
      });
      await page.goto("./#/display", { waitUntil: "domcontentloaded" });
      try {
        await expect(
          page.getByRole("status", { name: "Loading Gary Grapplesauce" }),
        ).toBeVisible();
      } finally {
        release();
      }
      await expect(page.getByRole("main", { name: "Table display" })).toBeVisible();
      expect(names.has("TableDisplay")).toBe(true);
      for (const name of [
        "Tool",
        "Play",
        "Dice",
        "DiceBox",
        "Gear",
        "Tip",
        "GaryCompanion",
      ])
        expect(names.has(name)).toBe(false);
      await expect(page.locator("[data-combat-toolbar]")).toHaveCount(0);
      const portrait = avatar(page);
      const image = portrait.locator("img");
      await expect(image).toBeVisible();
      expect(
        await image.evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          return img.naturalHeight > img.naturalWidth;
        }),
      ).toBe(true);
      await portrait.click();
      const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
      await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
      expect(names.has("GaryCompanion")).toBe(true);
      expect(names.has("Tool")).toBe(false);
      await viewer.getByRole("button", { name: "Punch" }).click();
      await viewer.getByRole("button", { name: "Close" }).click();
      await expect(image).toBeVisible();
      await expect(portrait.locator("canvas")).toHaveCount(0);
      await page.getByRole("link", { name: "Exit display" }).click();
      await expect(
        page.getByRole("button", { name: "Undo", exact: true }),
      ).toBeDisabled();
      await expect(portrait.locator("img")).toBeVisible();
    });
    test("Play works before optional drawers load and prefetches each on intent", async ({
      page,
    }) => {
      const requested = new Set<string>();
      page.on("request", (request) => {
        const name = new URL(request.url()).pathname.match(
          /\/assets\/(\w+)-[^/]+\.js$/,
        )?.[1];
        if (name) requested.add(name);
      });
      await page.goto("./#/play");
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await expect(button("Guided plans")).toBeEnabled();
      const prepare = async (name: string, chunk: string) => {
        expect(requested.has(chunk), chunk + " loaded before focus").toBe(false);
        await button(name).focus();
        await expect.poll(() => requested.has(chunk)).toBe(true);
        // A stationary mouse can hover the next plan as it replaces this button.
        // Keep the keyboard test independent of the pointer's position.
        await button(name).press("Enter");
      };
      await prepare("Guided plans", "GuidedPlans");
      await expect(button("Deal damage")).toBeVisible();
      await button("Back").press("Enter");
      await prepare("Failed check", "PlanDetails");
      await button("Play menu").click();
      await prepare("Reference", "Reference");
      await expect(tab(page, "Cheat sheet")).toBeVisible();
      await tab(page, "Glossary").click();
      const reference = page.getByRole("dialog", { name: "Reference" });
      const search = reference.getByRole("searchbox");
      await search.fill("unbowed");
      await expect(
        reference.locator("summary").filter({ hasText: "Bloodied But Unbowed" }),
      ).toBeVisible();
      await expect(
        reference.getByRole("link", { name: "Pugilist class on D&D Beyond" }),
      ).toHaveAttribute("href", /dndbeyond/);
      await search.fill("xyzzy");
      await expect(reference.getByRole("status")).toHaveText(/No matching/);
      await reference.getByRole("button", { name: "Close" }).click();
      await expect(reference).toBeHidden();
      await prepare("Find a move", "MoveBrowser");
      await prepare("Manage moves and playbooks", "Catalog");
      await expect(
        page
          .getByRole("dialog", { name: "Actions" })
          .getByPlaceholder("Name", { exact: true }),
      ).toBeVisible();
    });

    test("a stalled 3D download cannot block the first initiative roll or expose it early on Table display", async ({
      page,
      context,
    }) => {
      const display = await context.newPage();
      await display.goto("./#/display");
      const latest = display.getByRole("region", { name: "Latest roll" });
      await expect(latest).toContainText("Waiting for a roll");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.addInitScript(() =>
        localStorage.setItem("table-tools:gary-grapplesauce-combat:dice-motion", "true"),
      );
      await page.bringToFront();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/assets\/DiceBox-[^/]+\.js$/, async (route) => {
        await gate;
        await route.continue();
      });
      try {
        await page.goto("./#/play");
        const initiative = page.getByRole("button", { name: /^Roll initiative/ });
        await expect(initiative).toBeEnabled();
        await initiative.click();
        await expect(
          page.getByRole("button", { name: /^Dice, latest rolling/ }),
        ).toBeVisible();
        await expect(latest).toContainText("Rolling…");
        const result = page.getByRole("status", { name: "Current initiative" });
        await expect(result).toHaveText(/^\d+$/, { timeout: 2500 });
        const number = await result.innerText();
        await expect(latest.getByText(number, { exact: true })).toBeVisible();
        await expect(latest).toContainText("Initiative");
        expect(await page.locator("#dice-box-stage canvas").count()).toBe(0);
      } finally {
        release();
      }
    });

    test("prepares dice on intent without creating a renderer for an instant pool", async ({
      page,
    }) => {
      await page.addInitScript(() =>
        localStorage.setItem("table-tools:gary-grapplesauce-combat:dice-motion", "true"),
      );
      const requests: string[] = [];
      page.on("request", (request) => {
        if (/\/assets\/DiceBox-[^/]+\.js$/.test(request.url()))
          requests.push(request.url());
      });
      await page.goto("./#/hp");
      const trigger = page.getByRole("button", { name: "Dice", exact: true });
      await expect(trigger).toBeVisible();
      expect(requests).toHaveLength(0);
      await trigger.focus();
      await expect.poll(() => requests.length).toBe(1);
      await trigger.click();
      const tray = page.getByRole("dialog", { name: "Dice", exact: true });
      await tray
        .getByRole("button", { name: "Add a d6", exact: true })
        .evaluate((node) => {
          for (let n = 0; n < 20; n++) (node as HTMLButtonElement).click();
        });
      await tray.getByRole("button", { name: /Roll 1d20 \+ 20d6.*Instant/ }).click();
      await expect(page.locator("[data-roll-total]")).toHaveText(/^\d+$/);
      await expect(tray.getByRole("listitem").first()).toContainText("20d6");
      await expect(page.locator("#dice-box-stage canvas")).toHaveCount(0);
    });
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
      await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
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
      const signIn = page.getByRole("button", { name: "Sign in", exact: true });
      const settings = page.getByRole("button", { name: "Settings and backup" });
      const name = page.getByRole("heading", { name: "Gary Grapplesauce", exact: true });
      async function checkHeader() {
        await expect(signIn).toBeInViewport({ ratio: 1 });
        await expect(settings).toBeInViewport({ ratio: 1 });
        await expect(name).toBeVisible();
        expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        const lines = await name.evaluate((el) =>
          Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
        );
        expect(lines).toBeLessThanOrEqual(2);
      }
      // The header must fit even while the sheet and its portrait are loading.
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(/\/assets\/Tool-[^/]+\.js$/, async (route) => {
        await gate;
        await route.continue();
      });
      try {
        await page.goto("./#/play", { waitUntil: "domcontentloaded" });
        await checkHeader();
        // Model 125% text and a classic scrollbar even on overlay-scrollbar devices.
        await page.addStyleTag({
          content: `:root { font-size: 20px; scrollbar-width: none; }
            #root { scrollbar-width: none; border-inline-end: 15px solid transparent; }`,
        });
        await checkHeader();
      } finally {
        release();
      }
      await expect(avatar(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await checkHeader();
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
      await page.goto("./#/play");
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
      await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
      await expect
        .poll(() => [...requested], { timeout: 12000 })
        .toEqual(expect.arrayContaining(["Tool", "Play", "Hit", "Roll", "Conds"]));
      for (const name of [
        "Rest",
        "Gear",
        "srdItems",
        "Bio",
        "DiceBox",
        "three",
        "Favorites",
        "SettingsDrawer",
        "BackupDrawer",
        "DiceTray",
        "ConditionEffects",
        "BuffEditor",
        "UndoSteps",
        "SyncSettings",
        "MoveBrowser",
        "GuidedPlans",
        "PlanDetails",
        "AttackBreakdown",
        "Outcome",
        "Catalog",
        "Reference",
      ]) {
        expect([...requested]).not.toContain(name);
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
      for (const name of ["Settings", "Backup"]) {
        if (isMobile)
          await page.getByRole("button", { name: "Settings and backup" }).click();
        const open = page.getByRole("button", { name, exact: true });
        await open.focus();
        await expect.poll(() => requested.has(name + "Drawer")).toBe(true);
        await open.click();
        const dialog = page.getByRole("dialog", {
          name: name === "Backup" ? "Backup & restore" : "Settings",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Close" }).click();
        await expect(dialog).toBeHidden();
      }
    });
  });
});

test("the catalog supports keyboard entry, custom items and linking a nickname", async ({
  page,
}) => {
  await page.goto("./#/gear");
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
  await page.goto("./#/gear");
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
  await page.goto("./#/play");
  await toggleFavorites(page);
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
  await page.getByRole("button", { name: "Favorite · Survival" }).click();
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
  await page.goto("./#/hp");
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
  await page.goto("./#/rest");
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
  await page.goto("./#/display");
  await expect(
    page.getByRole("region", { name: "Vitals" }).getByText("91", { exact: true }),
  ).toBeVisible();
});

test("Table display shows the full figure in Portrait mode and switches locally at 320px", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto("./#/play");
  await page.getByRole("button", { name: "Settings and backup" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await tab(page, "Portrait").click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Close" })
    .click();
  const portrait = avatar(page);
  await expect(portrait.locator("canvas[data-renderer]")).toBeVisible();
  await tab(page, "More").click();
  await page.getByRole("link", { name: "Table display" }).click();
  await expect(animate(page)).toHaveAttribute("aria-pressed", "true");
  const figure = portrait.locator("svg[data-stance]");
  await expect(figure).toHaveAttribute("viewBox", "0 0 896 1200");
  await page.evaluate(() => document.fonts.ready);
  const box = await portrait.boundingBox();
  expect(box!.height).toBeGreaterThan(box!.width);
  await animate(page).click();
  await expect(animate(page)).toHaveAttribute("aria-pressed", "false");
  await expect(portrait.locator("img")).toBeVisible();
  await expect(portrait.locator("canvas")).toHaveCount(0);
  expect(await portrait.boundingBox()).toEqual(box);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.reload();
  await expect(animate(page)).toHaveAttribute("aria-pressed", "true");
  await expect(figure).toHaveAttribute("viewBox", "0 0 896 1200");
  await page.getByRole("link", { name: "Exit display" }).click();
  await expect(figure).toHaveAttribute("viewBox", "288 -7 328 328");
});

test("two open sheets and a read-only display share saved changes without a reload", async ({
  page,
  context,
}) => {
  const hp = (tab: Page) => tab.getByRole("meter", { name: "Hit points" });
  const other = await context.newPage();
  const display = await context.newPage();
  await display.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#/hp");
  await expect(hp(page)).toHaveAttribute("aria-valuenow", "103");
  await other.goto("./#/hp");
  await expect(hp(other)).toHaveAttribute("aria-valuenow", "103");
  await display.goto("./#/display");
  const vitals = display.getByRole("region", { name: "Vitals" });
  await expect(vitals.getByText("103", { exact: true })).toBeVisible();
  await animate(display).click();
  const pose = avatar(display).locator("svg[data-stance]");
  await expect(pose).toHaveAttribute("data-stance", "ready");
  await page.getByLabel("Damage amount").fill("53");
  await page.getByRole("button", { name: "Take 53 damage" }).click();
  await expect(hp(other)).toHaveAttribute("aria-valuenow", "50");
  await expect(vitals.getByText("50", { exact: true })).toBeVisible();
  await expect(pose).toHaveAttribute("data-stance", "bloodied");
  expect(await pose.getAttribute("data-reaction")).toBe("idle");
  await expect(other.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await other.getByRole("button", { name: "Set Moxie, 5 of 5" }).click();
  await other.getByRole("button", { name: "Set Moxie to 4", exact: true }).click();
  await expect(page.getByRole("button", { name: "Set Moxie, 4 of 5" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Repeat 53 damage" })).toHaveCount(0);
  await expect(vitals.getByText("4", { exact: true })).toBeVisible();
  await page.reload();
  await expect(hp(page)).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("button", { name: "Set Moxie, 4 of 5" })).toBeVisible();
});

test("the install manifest and browser identify Gary at the same start URL", async ({
  page,
}) => {
  await page.goto("./");
  const manifest = await page.evaluate(async () => {
    const url = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    const response = await fetch(url);
    const data = await response.json();
    return { ...data, start: new URL(data.start_url, url).href };
  });
  expect(manifest.name).toBe("Gary Grapplesauce");
  expect(manifest.short_name).toBe("Gary");
  expect(manifest.start).toBe(new URL("./", page.url()).href);
  await expect(page).toHaveTitle(manifest.name);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    manifest.description,
  );
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
    "content",
    manifest.short_name,
  );
});

test("the site root opens Gary directly and installed launches resume the saved tab", async ({
  page,
  context,
  isMobile,
}) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Gary Grapplesauce" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Attack \+9/ })).toBeEnabled();
  await expect(page).toHaveURL("./#/play");
  await expect(page.getByRole("link", { name: "All tools" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Gary Grapplesauce/ })).toHaveCount(0);
  if (isMobile) await page.getByRole("button", { name: "Settings and backup" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(settings.getByRole("button", { name: "Show Favorites" })).toBeVisible();
  await expect(settings.getByText("Resume last tool on launch")).toHaveCount(0);
  await settings.getByRole("button", { name: "Close" }).click();
  await tab(page, "Roll").click();
  await tab(page, "Skills").click();
  await expect(page.getByRole("region", { name: "Skill checks" })).toBeVisible();

  for (const installed of [false, true]) {
    const launch = await context.newPage();
    if (installed)
      await launch.addInitScript(() => {
        Object.defineProperty(navigator, "standalone", {
          value: true,
          configurable: true,
        });
      });
    await launch.goto("./");
    await expect(launch.getByRole("region", { name: "Skill checks" })).toBeVisible();
    await expect(launch).toHaveURL("./#/roll/skills");
    if (installed) {
      await launch.goto("./#/hp");
      await expect(launch.getByLabel("Damage amount")).toBeVisible();
    }
    await launch.close();
  }
});

test("legacy links open the requested page and display exits to the saved sheet", async ({
  page,
}) => {
  const old = "./#/tools/gary-grapplesauce-combat";
  await page.goto("./#/roll/skills");
  await expect(page.getByRole("region", { name: "Skill checks" })).toBeVisible();
  await page.goto(old);
  await expect(page).toHaveURL("./#/roll/skills");
  await page.goto(old + "/hp/heal");
  await expect(page.getByLabel("Healing amount")).toBeVisible();
  await expect(page).toHaveURL("./#/hp/heal");
  await page.goto(old + "/display");
  await expect(page.getByRole("main", { name: "Table display" })).toBeVisible();
  await expect(page).toHaveURL("./#/display");
  await expect(page.locator("[data-combat-toolbar]")).toHaveCount(0);
  await page.getByRole("link", { name: "Exit display" }).click();
  await expect(page.getByLabel("Healing amount")).toBeVisible();
  await expect(page).toHaveURL("./#/hp/heal");
});

test("inventory search, filters and quantity controls fit a short phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto("./#/gear");
  const search = page.getByRole("searchbox", { name: "Search inventory" });
  const quantity = page.getByRole("button", { name: "Quantity of Lifting Belt, 1" });
  await search.fill("hill giant");
  await tab(page, "Attuned").click();
  await expect(
    page.getByRole("list", { name: "1 item" }).getByRole("listitem"),
  ).toHaveCount(1);
  await expect(quantity).toBeInViewport({ ratio: 1 });
  await quantity.click();
  await page.getByRole("button", { name: "One more Lifting Belt" }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("switch", { name: "Equip Lifting Belt" }) }),
  ).toContainText("2");
  await search.fill("brass");
  await page.getByRole("button", { name: "Show all gear" }).click();
  await expect(search).toHaveValue("");
  await expect(tab(page, "All")).toHaveAttribute("aria-selected", "true");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});

test("a short phone can review a target and remove an effect from the status summary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("./#/status");
  await button("Add a grapple").click();
  await button("Grappled").click();
  await tab(page, "Play").click();
  await button(/^Attack \+9 Disadvantage/).click();
  const target = page.getByRole("group", { name: "Attack target" });
  await expect(target).toBeInViewport({ ratio: 1 });
  const position = await button("Roll to hit").boundingBox();
  await expect(button("Roll to hit")).toBeInViewport({ ratio: 1 });
  expect((await target.boundingBox())!.y).toBeLessThan(position!.y);
  await button("Held target").click();
  await expect(page.getByText("Advantage and disadvantage cancel")).toBeVisible();
  await button("My grappler").click();
  await expect(button("Held target")).toHaveAttribute("aria-pressed", "false");
  await button("Mutual grapple").click();
  await expect(page.getByText(/Advantage: Grappler/)).toBeVisible();
  await button("Use my dice").click();
  const hit = await button("Hit").boundingBox();
  expect(hit).toMatchObject({ x: position!.x, y: position!.y, height: position!.height });
  // Use the visible point. Locator.click scrolls a sticky control below the
  // page's scroll-padding before pointerdown, unlike a tap on the phone.
  const summary = button(/^Status, .*Grappled/);
  await expect(summary).toBeInViewport({ ratio: 1 });
  const box = (await summary.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const active = page.getByRole("dialog", { name: "Active effects" });
  await expect(active).toContainText("Speed 0");
  await button("Remove Grappled").click();
  await expect(active).toContainText("Half cover");
  await active.getByRole("button", { name: "Close" }).click();
  await expect(active).toBeHidden();
  await expect(tab(page, "Play")).toHaveAttribute("aria-selected", "true");
  await expect(button("Hit")).toBeInViewport({ ratio: 1 });
  expect(await button("Hit").boundingBox()).toEqual(hit);
  await button("Hit").click();
  await expect(button(/^Damage at table/)).toBeVisible();
});

test("Roll resumes the last group locally and an explicit saves link wins", async ({
  page,
}) => {
  await page.goto("./#/roll/skills");
  await expect(tab(page, "Skills")).toHaveAttribute("aria-selected", "true");
  await tab(page, "Status").click();
  await page.reload();
  await tab(page, "Roll").click();
  await expect(page).toHaveURL(/\/roll\/skills$/);
  await tab(page, "Checks").click();
  await tab(page, "Play").click();
  await tab(page, "Roll").click();
  await expect(page).toHaveURL(/\/roll\/checks$/);
  await page.goto("./#/roll");
  await expect(tab(page, "Saves")).toHaveAttribute("aria-selected", "true");
});

test("the roll log shows each die and reloads a pool without rolling it", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto("./#/play");
  const trigger = page.getByRole("button", { name: /^Dice(, latest|$)/ });
  await trigger.click();
  const tray = page.getByRole("dialog", { name: "Dice", exact: true });
  const button = (name: string | RegExp) =>
    tray.getByRole("button", { name, exact: true });
  await button("Add a d6").click();
  await button("Lower modifier").click();
  const roll = button("Roll 1d20 + 1d6 − 1");
  await roll.click();
  await button("Add a d12").click();
  const row = tray.getByRole("listitem").getByRole("button");
  const initial = await row.textContent();
  await row.click();
  await expect(
    tray.getByRole("list", { name: "Individual dice" }).getByRole("listitem"),
  ).toHaveCount(2);
  await button("Back to tray").click();
  await expect(row).toBeFocused();
  await row.click();
  await button("Load dice into tray").click();
  await expect(roll).toBeFocused();
  expect(await row.textContent()).toBe(initial);
  await trigger.click();
  await expect(tray).toBeHidden();
  await trigger.click();
  await expect(roll).toBeEnabled();
});

test("quick HP keeps the pending hit, route, and damage draft separate", async ({
  page,
}) => {
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("./#/hp");
  await page.getByLabel("Damage amount").fill("33");
  await tab(page, "Play").click();
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  await button(/^Open hit points/).click();
  const drawer = page.getByRole("dialog", { name: "Hit points" });
  await expect(drawer.getByLabel("Damage amount")).toHaveValue("0");
  await drawer.getByLabel("Damage amount").fill("12");
  await button("Take 12 damage").click();
  await expect(drawer).toContainText("HP 91 / 103");
  await drawer.getByRole("tab", { name: "Heal" }).click();
  await button("Increase amount by 5").click();
  await button("Heal").click();
  await expect(drawer).toContainText("HP 96 / 103");
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/play$/);
  await expect(button("Hit")).toBeVisible();
  await tab(page, "HP").click();
  await expect(page.getByLabel("Damage amount")).toHaveValue("33");
});

test("Quick dice reveal one result without downloading the 3D engine", async ({
  page,
  isMobile,
}) => {
  const renderer: string[] = [];
  page.on("request", (req) => {
    if (/DiceBox|\/three[-.]/i.test(req.url())) renderer.push(req.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#/play");
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  if (isMobile) await button("Settings and backup").click();
  await button("Settings").click();
  const drawer = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(drawer.getByRole("tab", { name: "Instant" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await drawer.getByRole("tab", { name: "Quick" }).click();
  await drawer.getByRole("button", { name: "Dice sound" }).click();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toBeHidden();
  await page.reload();
  await button(/^Roll initiative/).click();
  const total = page.locator("[data-roll-total]");
  await expect(total.locator(".quick-dice")).toBeAttached();
  await expect(total).toHaveText(/^\d+$/, { timeout: 1800 });
  await expect(page.getByRole("status", { name: "Current initiative" })).toHaveText(
    await total.innerText(),
  );
  await total.click();
  const tray = page.getByRole("dialog", { name: "Dice", exact: true });
  await expect(tray.getByRole("listitem")).toHaveCount(1);
  await expect(tray.getByRole("listitem")).toContainText(await total.innerText());
  expect(renderer).toEqual([]);
});

test("a file restore is atomic, selective and recoverable after reload", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#/gear");
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const drawer = page.getByRole("dialog", { name: "Backup & restore" });
  const coins = page.getByLabel("gp coins", { exact: true });
  await coins.fill("41");
  await tab(page, "HP").click();
  await page.getByLabel("Damage amount").fill("10");
  await button("Take 10 damage").click();
  const hp = page.getByRole("meter", { name: "Hit points" });
  await expect(hp).toHaveAttribute("aria-valuenow", "93");
  async function backup() {
    if (isMobile) await button("Settings and backup").click();
    await button("Backup").click();
    await expect(drawer.getByText("Restore from file")).toBeVisible();
  }
  await backup();
  const prefix = "table-tools:gary-grapplesauce-combat:";
  // Read exactly what this fresh browser has persisted, including its real Gear history.
  const exported = await page.evaluate(
    async () =>
      new Promise<Record<string, string>>((resolve, reject) => {
        const db = indexedDB.open("table-tools");
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const store = db.result.transaction("kv").objectStore("kv");
          const data: Record<string, string> = {};
          const next = store.openCursor();
          next.onsuccess = () => {
            const cursor = next.result;
            if (!cursor) {
              db.result.close();
              resolve(data);
              return;
            }
            if (String(cursor.key).startsWith("table-tools:"))
              data[String(cursor.key)] = cursor.value;
            cursor.continue();
          };
        };
      }),
  );
  const file = (data: Record<string, string>) =>
    JSON.stringify({
      app: "table-tools",
      version: 1,
      exportedAt: "2026-11-09T00:00:00Z",
      data,
    });
  await drawer.getByRole("textbox").fill(file({}));
  await button("Restore pasted text").click();
  await expect(drawer).toContainText("contains no saved data");
  const item = JSON.parse(exported[prefix + "inventory"]!);
  item.coins.gp = 3;
  const incoming = file({
    ...exported,
    [prefix + "sheet"]: JSON.stringify({
      ...JSON.parse(exported[prefix + "sheet"]!),
      hp: 72,
    }),
    [prefix + "inventory"]: JSON.stringify(item),
  });
  async function review() {
    await drawer.locator("input[type=file]").setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(incoming),
    });
    await expect(drawer.getByText("93", { exact: true })).toBeVisible();
    await expect(drawer.getByText("72", { exact: true })).toBeVisible();
    await expect(button("Restore selected")).toBeDisabled();
    await drawer.getByRole("checkbox", { name: "Combat sheet" }).check();
  }
  await review();
  await drawer.getByRole("checkbox", { name: "Gear and coins" }).check();
  // Abort the actual transaction *after* both section writes have been requested.
  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const put = proto.put;
    proto.put = function (value, key) {
      const result = put.call(this, value, key!);
      if (key === "meta:before-restore") {
        proto.put = put;
        this.transaction.abort();
      }
      return result;
    };
  });
  await button("Restore selected").click();
  await expect(drawer.getByRole("alert")).toBeVisible();
  await page.reload();
  await expect(hp).toHaveAttribute("aria-valuenow", "93");
  await backup();
  await expect(button("Review recovery copy")).toHaveCount(0);
  await review();
  await button("Restore selected").click();
  await expect(hp).toHaveAttribute("aria-valuenow", "72");
  await page.goto("./#/gear");
  await expect(coins).toHaveValue("41");
  await backup();
  await button("Review recovery copy").click();
  await drawer.getByRole("checkbox", { name: "Combat sheet" }).check();
  await button("Restore selected").click();
  await expect(hp).toHaveAttribute("aria-valuenow", "93");
  await expect(coins).toHaveValue("41");
});
