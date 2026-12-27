import { expect, test } from "@playwright/test";

const gary = "./#/tools/gary-grapplesauce-combat";

for (const preference of ["no-preference", "reduce"] as const) {
  test(`drawer keeps the page still through open and close (${preference})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: preference });
    await page.goto(gary + "/gear");
    const browse = page.getByRole("button", { name: "Browse official items" });
    await browse.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready.then(() => true));

    // Watch the moving frames too. The dialog's default overflow:auto can show a
    // scrollbar for a fraction of a second even when the settled layout fits.
    const frames = await browse.evaluate(async (trigger) => {
      const root = document.getElementById("root")!;
      const frame = () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const sizes = new Set<string>();
      const overflow = new Set<string>();
      const transitions = new Set<string>();
      function sample() {
        const box = trigger.getBoundingClientRect();
        sizes.add([root.clientWidth, root.scrollTop, box.x, box.y, box.width].join(","));
        const dialog = document.querySelector("dialog[open]");
        if (dialog) {
          const style = getComputedStyle(dialog);
          overflow.add(
            [style.overflowX, style.overflowY, dialog.scrollLeft, dialog.scrollTop].join(
              ",",
            ),
          );
        }
      }
      function record(event: TransitionEvent) {
        if (
          event.propertyName === "transform" &&
          (event.target as Element).matches(".drawer-sheet")
        ) {
          transitions.add(
            (event.target as Element).closest("[data-closing]") ? "exit" : "enter",
          );
        }
      }
      document.addEventListener("transitionrun", record);
      trigger.focus({ preventScroll: true });
      sample();
      trigger.click();
      await frame();
      const dialog = document.querySelector<HTMLDialogElement>("dialog[open]")!;
      const sheet = dialog.querySelector<HTMLElement>(".drawer-sheet")!;
      sample();
      while (sheet.getAnimations().length) {
        await frame();
        sample();
      }
      const results = dialog.querySelector("ul")!;
      const scrollable = results.scrollHeight > results.clientHeight;
      dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
      while (dialog.isConnected) {
        await frame();
        sample();
      }
      await frame();
      sample();
      document.removeEventListener("transitionrun", record);
      return {
        sizes: [...sizes],
        overflow: [...overflow],
        transitions: [...transitions],
        scrollable,
        focus: trigger === document.activeElement,
      };
    });
    expect(frames.sizes).toHaveLength(1);
    expect(frames.overflow).toEqual(["clip,clip,0,0"]);
    expect(frames.transitions).toEqual(preference === "reduce" ? [] : ["enter", "exit"]);
    expect(frames.scrollable).toBe(true);
    expect(frames.focus).toBe(true);
  });
}

test("the phone menu hands off a single backdrop and restores keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  const opener = page.getByRole("button", { name: "Settings and backup" });
  await opener.press("Enter");
  const settings = page
    .getByRole("dialog", { name: "Table Tools" })
    .getByRole("button", { name: "Settings" });
  await settings.press("Enter");
  const panel = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-replacing", "");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("mode and subpage indicators settle over their selected tabs", async ({ page }) => {
  await page.goto(gary + "/play");
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Skills", exact: true }).click();
  for (const name of ["Main mode", "Roll type"]) {
    const tabs = page.getByRole("tablist", { name });
    await expect
      .poll(() =>
        tabs.evaluate((bar) => {
          const selected = bar
            .querySelector('[aria-selected="true"]')!
            .getBoundingClientRect();
          const marker = bar
            .querySelector(":scope > [aria-hidden]")!
            .getBoundingClientRect();
          return (
            Math.abs(selected.left - marker.left) +
            Math.abs(selected.right - marker.right)
          );
        }),
      )
      .toBeLessThan(1);
  }
  await expect(page.getByRole("region", { name: "Skill checks" })).toBeVisible();
  await page.getByRole("button", { name: "Dice", exact: true }).click();
  const tray = page.getByRole("dialog", { name: "Dice" });
  await expect(tray).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tray).toHaveCount(0);
});
