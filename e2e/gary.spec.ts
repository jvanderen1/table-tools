import { expect, test, type Page } from "@playwright/test";
import { toggleFavorites } from "./history";

async function cinematic(page: Page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Settings" });
  await panel.getByRole("tab", { name: "Cinematic" }).click();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("./#/tools/gary-grapplesauce-combat");
  await expect(page.getByRole("heading", { name: "Gary Grapplesauce" })).toBeVisible();
});

test("walks into a turn and back to the start", async ({ page }) => {
  await page.getByRole("button", { name: "Guided plans" }).click();
  await expect(
    page.getByRole("button", { name: "Deal damage", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
});

test("keeps damage and healing apart", async ({ page }) => {
  await page.getByRole("tab", { name: "HP", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Take \d+ damage$/ })).toBeVisible();
  await page.getByRole("tab", { name: "Heal" }).click();
  await expect(page.getByRole("button", { name: "Heal", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Full HP" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Take \d+ damage$/ })).toHaveCount(0);
});

test("offers a hit die and a two-tap sheet reset", async ({ page }) => {
  await page.getByRole("tab", { name: "Rest" }).click();
  await expect(page.getByRole("button", { name: /Spend 1d10/ })).toBeDisabled();
  await page.getByRole("button", { name: "Reset sheet" }).click();
  await expect(page.getByText("Tap Reset sheet again")).toBeVisible();
});

test("tapping Play keeps the plan until Play menu is chosen", async ({ page }) => {
  await page.getByRole("button", { name: "Guided plans" }).click();
  await page.getByRole("button", { name: "Deal damage", exact: true }).click();
  const menu = page.getByRole("button", { name: "Play menu" });
  await expect(menu).toBeVisible();
  await page.getByRole("tab", { name: "Play" }).click();
  await expect(menu).toBeVisible();
  await menu.click();
  await expect(page.getByRole("button", { name: "Guided plans" })).toBeVisible();
});

test("takes damage, drops to 0, and healing clears the death saves", async ({ page }) => {
  const hp = page.getByRole("meter", { name: "Hit points" });
  await expect(hp).toHaveAttribute("aria-valuenow", "103");

  await page.getByRole("tab", { name: "HP", exact: true }).click();
  await page.getByRole("textbox", { name: "Damage amount" }).fill("102");
  await page.getByRole("button", { name: /^Take \d+ damage$/ }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", "1");

  await page.getByRole("textbox", { name: "Damage amount" }).fill("1");
  await page.getByRole("button", { name: /^Take \d+ damage$/ }).click();
  await expect(page.getByRole("button", { name: "Roll death save" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Active effects" }).getByText("Dying"),
  ).toBeVisible();

  await page.getByRole("textbox", { name: "Healing amount" }).fill("10");
  await page.getByRole("button", { name: "Heal", exact: true }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", "10");
  await expect(page.getByRole("button", { name: "Roll death save" })).toHaveCount(0);
});

test("spends a hit die after Gary is hurt", async ({ page }) => {
  await page.getByRole("tab", { name: "HP", exact: true }).click();
  await page.getByRole("textbox", { name: "Damage amount" }).fill("20");
  await page.getByRole("button", { name: /^Take \d+ damage$/ }).click();
  await expect(page.getByRole("meter", { name: "Hit points" })).toHaveAttribute(
    "aria-valuenow",
    "83",
  );

  await page.getByRole("tab", { name: "Rest" }).click();
  await page.getByRole("button", { name: /Spend 1d10/ }).click();
  await expect(page.getByText("8 dice left")).toBeVisible();
  const now = await page
    .getByRole("meter", { name: "Hit points" })
    .getAttribute("aria-valuenow");
  expect(Number(now)).toBeGreaterThan(83);
  expect(Number(now)).toBeLessThanOrEqual(96);
});

test("spends Haymaker and undoes it from the plan", async ({ page }) => {
  await page.getByRole("button", { name: "Guided plans" }).click();
  await page.getByRole("button", { name: "Deal damage", exact: true }).click();
  await page.getByRole("button", { name: /^Use Haymaker/ }).click();
  const moxie = (left: number) =>
    page.getByRole("button", { name: `Set Moxie, ${left} of 5` });
  await expect(moxie(4)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(moxie(5)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Use Haymaker/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: /^Redo/ }).click();
  await expect(moxie(4)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Haymaker ready/ })).toBeDisabled();
  await page.getByRole("button", { name: "Use my dice" }).click();
  await page.getByRole("button", { name: "Hit", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Max damage/ })).toBeVisible();
  await expect(moxie(5)).toBeVisible();
});

test("taking off the lifting belt lowers the punch", async ({ page }) => {
  await page.getByRole("tab", { name: "Gear" }).click();
  const visible = (text: string) =>
    page.getByText(text, { exact: true }).filter({ visible: true });
  await expect(visible("1d10+5").first()).toBeVisible();
  await page.getByRole("switch", { name: "Equip Lifting Belt" }).click();
  await expect(visible("1d10-1").first()).toBeVisible();
});

test("a condition changes what Gary can do", async ({ page }) => {
  await page.getByRole("tab", { name: "Status" }).click();
  await page.getByRole("button", { name: "Blinded", exact: true }).click();
  await expect(page.getByText("Attack +9 Dis").filter({ visible: true })).toBeVisible();
});

test("switching motion preferences clears a preview and keeps keyboard focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByRole("tab", { name: "Portrait" }).click();
  await settings.getByRole("button", { name: "Close" }).click();
  const actor = page.getByRole("button", { name: /^View Gary’s full body/ });
  await actor.press("Enter");
  const studio = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  const punch = studio.getByRole("button", { name: "Punch" });
  await punch.press("Enter");
  await expect(punch).toHaveAttribute("aria-pressed", "true");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(studio.getByText("Preview · Punch")).toHaveCount(0);
  await expect(punch).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(punch).toHaveAttribute("aria-pressed", "false");
  await expect(punch).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actor).toBeFocused();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("the dice tray rolls a die into the log", async ({ page }) => {
  await cinematic(page);
  await page.getByRole("button", { name: "Dice", exact: true }).click();
  const tray = page.getByRole("dialog", { name: "Dice" });
  await expect(page.locator("#dice-box-stage canvas")).toHaveCount(0);
  await tray.getByRole("button", { name: "Roll 1d20" }).click();
  await expect(tray.getByText("1d20").first()).toBeVisible();
  await expect(page.locator("[data-dice-show] canvas")).toBeVisible();
  await expect(tray.getByLabel("Dice still rolling")).toHaveCount(0);
});

test("dice can be turned off from Settings without losing the log", async ({ page }) => {
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "Instant" }).click();
  await settings.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Dice", exact: true }).click();
  const tray = page.getByRole("dialog", { name: "Dice" });
  await tray.getByRole("button", { name: "Roll 1d20" }).click();
  await expect(tray.getByText("1d20").first()).toBeVisible();
  await expect(page.locator("[data-dice-show]")).toHaveCount(0);
});

test("clicks pass through the dice", async ({ page }) => {
  await cinematic(page);
  await page.getByRole("button", { name: "Dice", exact: true }).click();
  const tray = page.getByRole("dialog", { name: "Dice" });
  await tray.getByRole("button", { name: "Roll 1d20" }).click();
  const show = page.locator("[data-dice-show]");
  await expect(show).toBeVisible();
  await page.getByRole("tab", { name: "HP", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Take \d+ damage$/ })).toBeVisible();
  await expect(show).toBeVisible();
  await expect(tray.getByText("1d20").first()).toBeVisible();
});

test("the dashboard initiative tile rolls into the dice tray", async ({ page }) => {
  await cinematic(page);
  await page.getByRole("button", { name: /Roll initiative/ }).click();
  await expect(page.locator("[data-dice-show]")).toBeVisible();
  await page.getByRole("button", { name: /^Dice/ }).click();
  const tray = page.getByRole("dialog", { name: "Dice" });
  await expect(
    tray.getByRole("listitem").filter({ hasText: "Initiative" }),
  ).toBeVisible();
  await page.locator("[data-roll-total]").click();
  await expect(tray).toBeHidden();
  await expect(page.locator("[data-dice-show]")).toBeVisible();
  await page
    .getByRole("button", { name: /^(Show result|Clear dice)$/, exact: true })
    .click();
  await expect(page.locator("[data-dice-show]")).toHaveCount(0);
  await page.locator("[data-roll-total]").click();
  await expect(tray).toBeVisible();
});

test("a narrow phone can start combat and set Moxie to zero without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  for (const name of [
    "Guided plans",
    "Reaction options",
    "Failed check",
    /^Attack \+9/,
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({
      ratio: 1,
    });
  }
  await expect(page.getByRole("tab", { name: "More" })).toBeVisible();
  await page.getByRole("button", { name: "Set Moxie, 5 of 5" }).click();
  await page.getByRole("button", { name: "Set Moxie to 0" }).click();
  await expect(page.getByRole("button", { name: "Set Moxie, 0 of 5" })).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Set Moxie, 5 of 5" })).toBeVisible();
});

test("the attack shortcut spends only on a roll and restores a turn with Undo", async ({
  page,
}) => {
  await cinematic(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const usage = page.getByRole("button", { name: /^Edit turn usage/ });
  await page.getByRole("button", { name: /^Attack \+9/ }).click();
  await expect(usage).toHaveAccessibleName(/Action ready/);
  await page.getByRole("button", { name: "Roll to hit" }).click();
  await expect(usage).toHaveAccessibleName(/Action used/);
  await expect(page.getByRole("button", { name: "Roll to hit" })).toHaveCount(0);
  await page
    .getByRole("button", { name: /^(Show result|Clear dice)$/, exact: true })
    .click();
  await expect(page.locator("[data-dice-show]")).toHaveCount(0);
  const unfinished = await page
    .getByRole("button", { name: /^(Hit$|Roll damage)/ })
    .first()
    .isVisible();
  await page.getByRole("button", { name: "Next turn" }).click();
  if (unfinished)
    await page.getByRole("button", { name: "Skip rolls and start next turn" }).click();
  await expect(usage).toHaveAccessibleName(/Action ready/);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(usage).toHaveAccessibleName(/Action used/);
  await expect(
    page.getByRole("button", {
      name: /^(Call hit or miss|Damage due|Next strike).*Attack/,
    }),
  ).toBeVisible();
});

test("a phone keeps each strike in reach, including table dice and a grapple", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await button("Guided plans").click();
  await button("Deal damage").click();
  const inReach = async (name: string | RegExp) => {
    const control = button(name);
    await expect(control).toBeInViewport({ ratio: 1 });
    const bounds = await control.boundingBox();
    const toolbar = await page.locator("[data-combat-toolbar]").boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(toolbar!.y);
    return bounds!.y;
  };
  const y = await inReach("Roll to hit");
  await inReach("Use my dice");
  await button("Use my dice").click();
  expect(await inReach("Hit")).toBe(y);
  await button("Hit").click();
  expect(await inReach(/^Damage at table/)).toBe(y);
  await inReach(/^On-hit options/);
  await button(/^On-hit options/).click();
  await button("Grapple").click();
  await button("Done").click();
  await expect(
    button(/AC 18 against the grappled target, 20 against others/),
  ).toBeVisible();
  await button(/^Damage at table/).click();
  await button("Next strike").click();
  await expect(page.getByText("Strike 2 of 2")).toBeVisible();
  await button("Use my dice").click();
  await button("Miss").click();
  await expect(button("Roll to hit")).toHaveCount(0);
  await expect(button(/^On-hit options/)).toHaveCount(0);
  await button("Choose follow-up").click();
  await expect(button(/^One-Two Punch Bonus/)).toBeEnabled();
});

test("a phone tracks two holds and releases one at a time without moving the controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await button(/^Attack \+9/).click();
  for (const label of ["Grapple", "Grapple second"]) {
    await button("Use my dice").click();
    await button("Hit").click();
    await button(/^On-hit options/).click();
    // Wait for the drawer's slide before comparing the two button positions.
    await page
      .getByRole("dialog", { name: "On-hit options" })
      .locator(".drawer-sheet")
      .evaluate(async (sheet) => {
        await Promise.all(sheet.getAnimations().map((animation) => animation.finished));
      });
    await button(label).click({ trial: true });
    const before = await button(label).boundingBox();
    await button(label).click();
    const after = button(label === "Grapple" ? "Grappled" : "Hands full");
    await expect(after).toBeDisabled();
    expect(await after.boundingBox()).toEqual(before);
    await button("Done").click();
    if (label === "Grapple") {
      await button(/^Damage at table/).click();
      await button("Next strike").click();
    }
  }
  const playUrl = page.url();
  await button(/AC 18 against both grappled targets, 20 against others/).click();
  const armor = page.getByRole("dialog", { name: "Armor Class" });
  await expect(armor).toContainText("Meat Shield");
  await expect(armor).toContainText("Against everyone else");
  await armor.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(playUrl);
  await page.getByRole("tab", { name: "Status" }).click();
  const count = page.getByRole("status", { name: "Enemies held" });
  const add = button("Add a grapple");
  const release = button("Release one grapple");
  await expect(count).toHaveText("2 / 2");
  await expect(add).toBeDisabled();
  await expect(release).toBeInViewport({ ratio: 1 });
  const position = await release.boundingBox();
  await release.click();
  await expect(count).toHaveText("1 / 2");
  await expect(
    button(/AC 18 against the grappled target, 20 against others/),
  ).toBeVisible();
  expect(await release.boundingBox()).toEqual(position);
  await release.click();
  await expect(count).toHaveText("0 / 2");
  await expect(release).toBeDisabled();
  await expect(button("Armor Class details, AC 18")).toBeVisible();
  expect(await release.boundingBox()).toEqual(position);
  await add.click();
  await expect(count).toHaveText("1 / 2");
  expect(
    await page.locator("#root").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});

test("the desktop recap keeps rolls across turns and counts real damage and Moxie", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const recap = page.getByRole("region", { name: "Combat recap" });
  await expect(recap).toContainText("No rolls yet");
  const before = await button("Reference").boundingBox();
  await button("Set Moxie, 5 of 5").click();
  await button("Set Moxie to 4").click();
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  await button("Hit").click();
  await button(/^Critical hit,/).click();
  await expect(page.locator(".strike-critical")).toHaveCSS("animation-name", "none");
  await button(/^On-hit options/).click();
  await button("Grapple").click();
  await expect(button("Grappled").locator(".grapple-grip")).toHaveCSS(
    "animation-name",
    "none",
  );
  await button("Done").click();
  await button("Roll damage").click();
  await button("Play menu").click();
  await expect(recap).toContainText("Unarmed damage · crit");
  const damage = await recap.getByRole("listitem").locator("span").last().innerText();
  expect(Number(damage)).toBeGreaterThan(0);
  await expect(recap.locator("dd")).toHaveText([damage, "1"]);
  expect(await button("Reference").boundingBox()).toEqual(before);
  await button("Next turn").click();
  await expect(recap.locator("dd")).toHaveText(["0", "0"]);
  await expect(recap).toContainText("Unarmed damage · crit");
  await expect(button("Next turn")).toBeDisabled();
  await button("Undo").click();
  await expect(recap.locator("dd")).toHaveText([damage, "1"]);
});

test("manual turn edits require a deliberate tap and leave the guide available", async ({
  page,
}) => {
  const usage = page.getByRole("button", { name: /^Edit turn usage/ });
  const reset = page.getByRole("button", { name: "Next turn" });
  await expect(reset).toBeDisabled();
  await usage.click();
  const dialog = page.getByRole("dialog", { name: "Edit turn usage" });
  await expect(
    dialog.getByRole("button", { name: /Reaction Mark used/ }),
  ).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: /Reaction Mark used/ }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(usage).toHaveAccessibleName(/Reaction used/);
  await expect(reset).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(usage).toHaveAccessibleName(/Reaction ready/);
  await expect(reset).toBeDisabled();
});

test("reduced motion skips the 3D throw and preserves the result", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: /^Attack \+9/ }).click();
  await page.getByRole("button", { name: "Roll to hit" }).click();
  await expect(
    page.getByRole("region", { name: "Attack" }).getByText(/^d20/),
  ).toBeVisible();
  await expect(page.locator("[data-dice-show]")).toHaveCount(0);
});

test("a zero or immune hit cannot add a death save failure by button or Enter", async ({
  page,
}) => {
  await page.getByRole("tab", { name: "HP", exact: true }).click();
  const amount = page.getByRole("textbox", { name: "Damage amount" });
  for (const n of [102, 1]) {
    await amount.fill(String(n));
    await amount.press("Enter");
  }
  await page.getByRole("tab", { name: "Damage", exact: true }).click();
  await expect(page.getByRole("button", { name: "Take 0 damage" })).toBeDisabled();
  await amount.press("Enter");
  await expect(page.getByText("Failures 0/3")).toBeVisible();
  await amount.fill("12");
  await page.locator("summary").filter({ hasText: "Auto" }).click();
  await page.getByRole("button", { name: "None", exact: true }).click();
  await expect(page.getByRole("button", { name: "Take 0 damage" })).toBeDisabled();
  await amount.press("Enter");
  await expect(page.getByText("Failures 0/3")).toBeVisible();
});

test("shows full roll names and resets an added disadvantage", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Checks" }).click();
  const mode = page.getByRole("combobox", { name: /Constitution check mode/ });
  await mode.selectOption("disadvantage");
  await expect(mode).toHaveValue("disadvantage");
  await page.getByRole("button", { name: /Roll Constitution check/ }).click();
  await expect(mode).toHaveValue("normal");
  await page.getByRole("tab", { name: "Skills" }).click();
  await expect(page.getByRole("button", { name: /Roll Athletics/ })).toBeVisible();
});

test("a phone can roll the last skill and read the result without scrolling back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Skills" }).click();
  const skills = page.getByRole("region", { name: "Skill checks" });
  const filters = page.getByRole("group", { name: "Filter skills" });
  await expect(filters.getByRole("button", { name: "Trained 5" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(skills.getByRole("button")).toHaveCount(5);
  await expect(filters.getByRole("button", { name: /Pinned/ })).toHaveCount(0);
  await toggleFavorites(page);
  await filters.getByRole("button", { name: "Pinned 1" }).click();
  await expect(skills.getByRole("button")).toHaveCount(1);
  await expect(skills.getByRole("button")).toContainText("Athletics");
  await filters.getByRole("button", { name: "All 18" }).click();
  await expect(skills.getByRole("button")).toHaveCount(18);
  await expect(
    skills.getByRole("button", { name: /Animal Handling \+6.*WIS.*Proficient/ }),
  ).toBeVisible();
  await expect(
    skills.getByRole("button", { name: /Athletics \+13.*STR.*Expertise/ }),
  ).toBeVisible();
  expect(await skills.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const mode = skills.getByRole("combobox", { name: /Survival mode/ });
  await mode.selectOption("advantage");
  const survival = skills.getByRole("button", { name: /Roll Survival \+2/ });
  await survival.click();
  await expect(mode).toHaveValue("normal");
  await expect(survival).toBeInViewport({ ratio: 1 });
  const result = page.getByRole("button", { name: /Survival.*Roll details/ });
  await expect(result).toBeInViewport({ ratio: 1 });
  await result.click();
  const details = page.getByRole("dialog", { name: "Roll details" });
  await expect(details.getByText(/keep \d+ \+2 =/)).toBeVisible();
});
