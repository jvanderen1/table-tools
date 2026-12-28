import { expect, test, type Page } from "@playwright/test";

const gary = "./#/tools/gary-grapplesauce-combat/";
const dice = (page: Page) => page.getByRole("button", { name: /^Dice\b/ });
const tray = (page: Page) => page.getByRole("dialog", { name: "Dice", exact: true });

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

async function openSheet(page: Page) {
  await page.goto(gary + "play");
  await expect(
    page.getByRole("button", { name: "Choose a move", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test("the latest total and Dice are one stable toggle", async ({ page }) => {
  await openSheet(page);
  const button = dice(page);
  const initial = await button.boundingBox();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await tray(page).getByRole("button", { name: "Roll 1d20" }).click();
  const total = button.locator("[data-roll-total]");
  await expect(total).toHaveText(/^\d+$/);
  const roll = await total.innerText();
  await total.click();
  await expect(tray(page)).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await total.click();
  await expect(tray(page)).toBeVisible();
  await expect(total).toHaveText(roll);
  await page.keyboard.press("Escape");
  await expect(tray(page)).toBeHidden();
  await expect(button).toBeFocused();
  expect(await button.boundingBox()).toEqual(initial);
  await button.click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Favorites" })).toBeVisible();
  await expect(tray(page)).toBeHidden();
});

test("Armor Class explains defenses without leaving the active page", async ({
  page,
}) => {
  await openSheet(page);
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Skills", exact: true }).click();
  await expect(page.getByRole("region", { name: "Skill checks" })).toBeVisible();
  const url = page.url();
  await page.getByRole("button", { name: "Armor Class details, AC 18" }).click();
  const armor = page.getByRole("dialog", { name: "Armor Class" });
  for (const item of ["Iron Chin", "Constitution", "Wrist Wraps", "The Towel"])
    await expect(armor).toContainText(item);
  await armor.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole("tab", { name: "Skills", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

for (const width of [320, 390, 768, 1280]) {
  test(`controls align and stay in reach at ${width}px`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width === 390), "One representative browser per width");
    await page.setViewportSize({ width, height: width === 320 ? 667 : 900 });
    await openSheet(page);
    const toolbar = page.getByRole("group", { name: "History and dice" });
    const actions = toolbar.getByRole("button");
    await expect(actions).toHaveCount(5);
    const stats = page.getByRole("region", { name: "Gary’s stats" });
    const values = await stats.locator(":scope > div > button").evaluateAll((buttons) =>
      buttons.map((button) =>
        Array.from(button.children)
          .slice(0, 2)
          .map((child) => {
            const rect = child.getBoundingClientRect();
            return rect.y + rect.height / 2;
          }),
      ),
    );
    expect(values).toHaveLength(3);
    for (const [label, value] of values) {
      expect(label).toBeCloseTo(values[0][0], 0);
      expect(value).toBeCloseTo(values[0][1], 0);
    }
    const tabs = page.getByRole("tablist", { name: "Main mode" }).getByRole("tab");
    for (const controls of [actions, tabs]) {
      const issues = await controls.evaluateAll((buttons) =>
        buttons.flatMap((button) => {
          const icon = button.querySelector("svg")!.getBoundingClientRect();
          const label = button.querySelector("span:last-child")!.getBoundingClientRect();
          const box = button.getBoundingClientRect();
          const gap =
            innerWidth < 640
              ? icon.x + icon.width / 2 - label.x - label.width / 2
              : icon.y + icon.height / 2 - label.y - label.height / 2;
          return Math.abs(gap) > 1 ||
            box.width < 44 ||
            box.height < 44 ||
            box.x < 0 ||
            box.right > innerWidth ||
            box.bottom > innerHeight ||
            button.scrollWidth > button.clientWidth + 1
            ? [{ control: button.textContent, gap, width: box.width, height: box.height }]
            : [];
        }),
      );
      expect(issues).toEqual([]);
    }
    for (const path of ["play", "hp", "roll/skills", "status", "rest", "gear", "bio"]) {
      if (path !== "play") await page.goto(gary + path);
      await expect(page.getByRole("tab", { selected: true }).first()).toHaveText(
        new RegExp("^" + path.split("/")[0] + "$", "i"),
      );
      const overflow = await page
        .locator("#root")
        .evaluate((root) => root.scrollWidth - root.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
}

test("review the production layouts", async ({ page, isMobile }, info) => {
  test.skip(
    !process.env.CI || !process.env.VITE_FIREBASE_CONFIG,
    "Use the deployed header and CI fonts",
  );
  const device = isMobile ? "phone" : "desktop";
  const capture = async (name: string) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.screenshot({
      path: info.outputPath(`${device}-${name}.png`),
      scale: "css",
      animations: "disabled",
    });
  };
  await openSheet(page);
  await capture("play");
  await dice(page).click();
  await expect(tray(page)).toBeVisible();
  await capture("dice");
  await page.keyboard.press("Escape");
  await page.goto(gary + "gear");
  await expect(page.getByRole("button", { name: "Browse official items" })).toBeVisible();
  await capture("gear");
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 667 });
    await openSheet(page);
    await capture("narrow");
  }
});
