import { expect, test, type Locator, type Page } from "@playwright/test";
import { redoNext, toggleFavorites } from "./history";

const gary = "./#/tools/gary-grapplesauce-combat/";
const dice = (page: Page) => page.getByRole("button", { name: /^Dice\b/ });
const tray = (page: Page) => page.getByRole("dialog", { name: "Dice", exact: true });

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

async function openSheet(page: Page) {
  await page.goto(gary + "play");
  await expect(
    page.getByRole("button", { name: "Guided plans", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test("the latest total and Dice are one stable toggle", async ({ page, browserName }) => {
  await openSheet(page);
  const button = dice(page);
  const initial = await button.boundingBox();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await button.focus();
  // macOS WebKit uses Option-Tab to include buttons in keyboard traversal.
  const macWebKit = browserName === "webkit" && process.platform === "darwin";
  await page.keyboard.press(macWebKit ? "Alt+Tab" : "Tab");
  await expect(tray(page).getByRole("button", { name: "Reset pool" })).toBeFocused();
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
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "History", exact: true })).toBeVisible();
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

function modes(page: Page) {
  return [
    ["hp", page.getByRole("textbox", { name: "Damage amount" })],
    ["roll/skills", page.getByRole("region", { name: "Skill checks" })],
    ["status", page.getByRole("button", { name: "Clear all conditions" })],
    ["rest", page.getByRole("button", { name: "Short rest", exact: true })],
    ["gear", page.getByRole("button", { name: "Add item" })],
    ["bio", page.getByText("Personality & biography")],
  ] as const;
}

for (const [desktop, phone] of [
  [320, 320],
  [768, 375],
  [1024, 390],
  [1280, 430],
] as const) {
  test(`toolbar and sheet fit ${desktop}px in Chromium and ${phone}px in mobile WebKit`, async ({
    page,
    isMobile,
  }) => {
    const width = isMobile ? phone : desktop;
    await page.setViewportSize({ width, height: width === 320 ? 667 : 900 });
    await openSheet(page);
    const toolbar = page.getByRole("group", { name: "History and dice" });
    const actions = toolbar.getByRole("button");
    await expect(actions).toHaveCount(4);
    await expect(actions.nth(1)).toHaveAccessibleName("Redo");
    await expect(dice(page)).toHaveText("Dice tray");
    for (const control of await actions.all()) {
      const rect = await control.boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
    }
    await toggleFavorites(page);
    const slots = toolbar
      .getByRole("group", { name: "Pinned favorites" })
      .getByRole("button");
    const visible = width >= 720 ? 3 : width >= 352 ? 2 : 1;
    await expect(slots).toHaveCount(visible);
    await expect(actions).toHaveCount(visible + (width < 480 ? 4 : 5));
    await expect(slots.first()).toHaveAccessibleName("Favorite · Athletics");
    await expect(slots.first()).toContainText("+13");
    if (visible > 1) await expect(slots.nth(1)).toContainText("1 Moxie");
    if (visible > 2) await expect(slots.nth(2)).toContainText("Needs a grapple");
    const clipped = await slots.evaluateAll((buttons) =>
      buttons.flatMap((button) =>
        [...button.querySelectorAll("span.truncate")]
          .filter((span) => span.scrollWidth > span.clientWidth + 1)
          .map((span) => span.textContent),
      ),
    );
    expect(clipped).toEqual([]);
    const stats = page.getByRole("region", { name: "Gary’s stats" });
    const values = await stats
      .locator(":scope > div:first-child > button")
      .evaluateAll((buttons) =>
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
          const box = button.getBoundingClientRect();
          const icon = button.querySelector("svg")!.getBoundingClientRect();
          const label = button.querySelector("span")?.getBoundingClientRect();
          const center = (rect: DOMRect) => rect.y + rect.height / 2;
          const inBar = button.closest("[data-combat-toolbar]");
          const history = button.closest(".history-controls");
          const gap =
            history && getComputedStyle(button).flexDirection === "column"
              ? icon.x + icon.width / 2 - label!.x - label!.width / 2
              : inBar
                ? Math.max(
                    ...[icon, label].map((rect) =>
                      rect && rect.width > 1 ? Math.abs(center(rect) - center(box)) : 0,
                    ),
                  )
                : innerWidth < 640
                  ? icon.x + icon.width / 2 - label!.x - label!.width / 2
                  : center(icon) - center(label!);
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
    await dice(page).click();
    const steppers = tray(page).getByRole("button", {
      name: /^(Remove a d|Add a d|Lower modifier|Raise modifier)/,
    });
    await expect(steppers).toHaveCount(16);
    const small = await steppers.evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const box = node.getBoundingClientRect();
          return box.width < 44 || box.height < 44;
        })
        .map((node) => node.getAttribute("aria-label")),
    );
    expect(small).toEqual([]);
    await tray(page).getByRole("button", { name: "Raise modifier" }).click();
    await expect(
      tray(page).getByRole("button", { name: "Roll 1d20 + 1", exact: true }),
    ).toBeVisible();
    await dice(page).click();
    await expect(tray(page)).toBeHidden();
    for (const [path, ready] of modes(page)) {
      await page.goto(gary + path);
      await expect(ready).toBeVisible();
      await expect(page.getByRole("tab", { selected: true }).first()).toHaveText(
        width < 1024 && ["gear", "rest", "bio"].includes(path)
          ? "More"
          : new RegExp("^" + path.split("/")[0] + "$", "i"),
      );
      const overflow = await page
        .locator("#root")
        .evaluate((root) => root.scrollWidth - root.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
}

test("a short phone keeps the main HP, Status and Rest controls above the toolbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto(gary + "hp");
  const toolbar = page.getByRole("group", { name: "History and dice" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const fits = async (control: ReturnType<typeof button>) => {
    await expect(control).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual((await toolbar.boundingBox())!.y);
  };
  const preview = page.getByRole("status", { name: "Resulting hit points" });
  const input = page.getByLabel("Damage amount");
  await input.fill("12");
  await expect(preview).toBeInViewport({ ratio: 1 });
  expect((await preview.boundingBox())!.y).toBeLessThan((await input.boundingBox())!.y);
  const steps = page.getByRole("group", { name: "Adjust amount" }).getByRole("button");
  await expect(steps).toHaveCount(5);
  for (const step of await steps.all()) await fits(step);
  await fits(button("Take 12 damage"));
  await page.goto(gary + "status");
  await expect(page.getByRole("region", { name: "Limited uses" })).toBeHidden();
  await fits(button("Add a grapple"));
  await fits(button("Blinded"));
  await page.getByRole("button", { name: /^Limited uses on Rest/ }).click();
  await expect(page).toHaveURL(/\/rest$/);
  await fits(button("Short rest"));
  await fits(button("Long rest"));
});

test("all six saves and checks and the result stay in reach on a short phone", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(
    isMobile ? { width: 320, height: 568 } : { width: 390, height: 664 },
  );
  await openSheet(page);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("Roll").click();
  const toolbar = page.locator("[data-combat-toolbar]");
  for (const group of ["save", "check"]) {
    if (group === "check") await tab("Checks").click();
    const rolls = page.getByRole("button", {
      name: new RegExp("^Roll \\w+ " + group + " "),
    });
    await expect(rolls).toHaveCount(6);
    const modes = page.getByRole("combobox", { name: new RegExp(group + " mode") });
    await expect(modes).toHaveCount(6);
    for (const control of [...(await rolls.all()), ...(await modes.all())]) {
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual((await toolbar.boundingBox())!.y);
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    const last = rolls.last();
    const position = await last.boundingBox();
    await last.click();
    const result = page.getByRole("button", {
      name: new RegExp("Charisma " + group + ".*details", "i"),
    });
    await expect(result).toBeInViewport({ ratio: 1 });
    expect(await last.boundingBox()).toEqual(position);
    await result.click();
    await expect(page.getByRole("dialog", { name: "Roll details" })).toContainText(
      "Charisma " + group,
    );
    await page.keyboard.press("Escape");
  }
});

test("a short landscape Roll keeps the tabs, result and six saves clear of both bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openSheet(page);
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  const modes = page.getByRole("tablist", { name: "Main mode" });
  const rolls = page.getByRole("button", { name: /^Roll \w+ save/ });
  await expect(rolls).toHaveCount(6);
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(rolls.last()).toBeInViewport({ ratio: 1 });
  const header = (await modes.boundingBox())!;
  const footer = (await page.locator("[data-combat-toolbar]").boundingBox())!;
  for (const control of [
    page.getByRole("tablist", { name: "Roll type" }),
    ...(await rolls.all()),
  ]) {
    const box = (await control.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(box.y + box.height).toBeLessThanOrEqual(footer.y);
  }
  await rolls.last().click();
  await expect(
    page.getByRole("button", { name: /Charisma save.*Roll details/ }),
  ).toBeInViewport({ ratio: 1 });
});

test("bonus previews spend the right die once and leave roll buttons in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "table-tools:gary-grapplesauce-combat:sheet",
      JSON.stringify({
        buffs: [
          { id: "b", kind: "bless", die: 4, duration: "stay", armed: true },
          { id: "i", kind: "bardic", die: 8, duration: "once", armed: true },
          { id: "g", kind: "guidance", die: 4, duration: "once", armed: true },
          { id: "r", kind: "resistance", die: 4, duration: "once", armed: false },
        ],
      }),
    );
  });
  await openSheet(page);
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  const dex = page.getByRole("button", { name: /^Roll Dexterity save/ });
  await expect(dex).toContainText("+d4 +d8");
  await expect(dex).toHaveAccessibleName(/Bless.*Bardic d8/);
  const before = await dex.boundingBox();
  await dex.click();
  await expect(dex).toContainText("+d4");
  await expect(dex).not.toContainText("+d8");
  expect(await dex.boundingBox()).toEqual(before);
  await page.getByRole("button", { name: /Dexterity save.*Roll details/ }).click();
  const details = page.getByRole("dialog", { name: "Roll details" });
  await expect(details).toContainText(/Bless \d, Bardic d8 \d/);
  await expect(details).not.toContainText(/Guidance|Resistance/);
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Skills" }).click();
  const skill = page.getByRole("button", { name: /^Roll Animal Handling/ });
  await expect(skill).toHaveAccessibleName(/Guidance/);
  const position = await skill.boundingBox();
  await skill.click();
  await expect(skill).not.toContainText("+d4");
  expect(await skill.boundingBox()).toEqual(position);
});

async function openWithSkillBonuses(page: Page) {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "table-tools:gary-grapplesauce-combat:sheet",
      JSON.stringify({
        buffs: [
          { id: "g", kind: "guidance", die: 4, duration: "once", armed: true },
          { id: "i", kind: "bardic", die: 12, duration: "once", armed: true },
        ],
      }),
    );
  });
  await openSheet(page);
}

test("trained skills fit beside two classic scrollbars without overlapping roll modes", async ({
  page,
}) => {
  await openWithSkillBonuses(page);
  // Reproduce both 15px gutters even on systems with overlay scrollbars.
  await page.addStyleTag({
    content: `#root, [aria-label="Skill checks"] {
      scrollbar-width: none;
      border-inline-end: 15px solid transparent;
    }`,
  });
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Skills", exact: true }).click();
  const skills = page.getByRole("region", { name: "Skill checks" });
  const rolls = skills.getByRole("button");
  await expect(rolls).toHaveCount(5);
  await expect(rolls.first()).toContainText("+d4 +d12");
  await page.evaluate(() => document.fonts.ready);
  expect(await skills.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  await expect(rolls.last()).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "20px";
  });
  expect(
    await rolls.evaluateAll((buttons) =>
      buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
    ),
  ).toEqual([]);
  const next = await rolls.nth(1).boundingBox();
  await rolls.first().click();
  await expect(rolls.first()).not.toContainText("+d12");
  expect(await rolls.nth(1).boundingBox()).toEqual(next);
});

test("at large text size a one-use bonus leaves the next skill still and the full result accessible", async ({
  page,
}) => {
  await openWithSkillBonuses(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "20px";
  });
  await page.getByRole("tab", { name: "Roll", exact: true }).click();
  await page.getByRole("tab", { name: "Skills", exact: true }).click();
  const animal = page.getByRole("button", { name: /^Roll Animal Handling/ });
  const next = page.getByRole("button", { name: /^Roll Athletics/ });
  await expect(animal).toContainText("+d4 +d12");
  const y = (await next.boundingBox())!.y;
  await animal.click();
  await expect(animal).not.toContainText("+d12");
  expect((await next.boundingBox())!.y).toBe(y);
  await page.getByRole("tab", { name: "Checks", exact: true }).click();
  const summary = page.getByRole("button", { name: /Animal Handling.*Roll details/ });
  await expect(summary).toBeInViewport({ ratio: 1 });
  expect(
    await summary.evaluate(
      (b) => b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1,
    ),
  ).toBe(true);
  await summary.click();
  await expect(page.getByRole("dialog", { name: "Roll details" })).toContainText(
    "Animal Handling",
  );
});

test("a check can be inspected after leaving Roll without spending Swagger again", async ({
  page,
}) => {
  await openSheet(page);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("Roll").click();
  await tab("Skills").click();
  await page.getByRole("button", { name: /^Roll Athletics/ }).click();
  const last = page.getByRole("button", { name: /Athletics.*Details & Swagger/ });
  await last.click();
  const details = page.getByRole("dialog", { name: "Roll details" });
  await details.getByRole("button", { name: /Add Swagger/ }).click();
  await page.keyboard.press("Escape");
  const total = await dice(page).locator("[data-roll-total]").innerText();
  await expect(page.getByRole("button", { name: "Set Moxie, 4 of 5" })).toBeVisible();
  await tab("Play").click();
  await tab("Roll").click();
  await expect(last).toContainText(total);
  await last.click();
  await expect(details.getByRole("button", { name: /Swagger/ })).toBeDisabled();
  await expect(details.getByRole("button", { name: "Still failed" })).toBeEnabled();
  await details.getByRole("button", { name: "Still failed" }).click();
  await expect(details.getByRole("status")).toContainText("1 Moxie refunded");
  await expect(details.getByRole("button", { name: "Still failed" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Set Moxie, 5 of 5" })).toBeVisible();
  await dice(page).click();
  await tray(page).getByRole("button", { name: "Clear log" }).click();
  await page.keyboard.press("Escape");
  await expect(last).toHaveCount(0);
});

test("all trained checks fit above the toolbar on a short phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto(gary + "roll/skills");
  const skills = page.getByRole("region", { name: "Skill checks" });
  await expect(skills.getByRole("button")).toHaveCount(5);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const toolbar = page.getByRole("group", { name: "History and dice" });
  const top = (await toolbar.boundingBox())!.y;
  const controls = skills.locator("button,select");
  await expect(controls).toHaveCount(10);
  for (const element of await controls.all()) {
    const rect = (await element.boundingBox())!;
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.y + rect.height).toBeLessThanOrEqual(top);
    await expect(element).toBeInViewport({ ratio: 1 });
  }
  const last = skills.getByRole("button").last();
  const start = await last.boundingBox();
  await last.click();
  await expect(
    page.getByRole("button", { name: /Perception.*Roll details/ }),
  ).toBeInViewport({ ratio: 1 });
  expect(await last.boundingBox()).toEqual(start);
});

const garyAvatar = (page: Page) =>
  page.getByRole("button", { name: /^View Gary’s full body/ });

// Read a strip through the face and torso. Sparks, labels and drawer motion
// can't change these pixels. Allow slow devices to paint at their own cadence.
async function expectFigureMotion(
  host: Locator,
  motion: "moving" | "still",
  reaction = "idle",
) {
  const canvas = 'canvas[data-renderer="cpu"]';
  await expect(host.locator(canvas)).toBeVisible();
  await expect(host.locator("svg[data-stance]")).toHaveAttribute(
    "data-reaction",
    reaction,
  );
  const changes = await host.evaluate(
    async (root, { canvas, motion, reaction }) => {
      const pose = root.querySelector("svg[data-stance]")!;
      const ctx = root.querySelector<HTMLCanvasElement>(canvas)!.getContext("2d")!;
      const { width, height } = ctx.canvas;
      const sample = () => ctx.getImageData(width / 2 - 8, 0, 16, height).data;
      let previous = sample();
      if (!previous.some(Boolean)) throw new Error("Gary's canvas is blank");
      // Observe still poses across several idle updates. A single final
      // redraw after an action doesn't establish that breathing resumed.
      const until = performance.now() + (motion === "still" ? 500 : 4000);
      let count = 0;
      do {
        await new Promise(requestAnimationFrame);
        if (pose.getAttribute("data-reaction") !== reaction)
          throw new Error(`Gary left ${reaction} before the motion check finished`);
        const pixels = sample();
        if (pixels.some((value, i) => value !== previous[i])) {
          previous = pixels;
          count++;
          if (motion === "still" || count === 2) break;
        }
      } while (performance.now() < until);
      return count;
    },
    { canvas, motion, reaction },
  );
  expect(changes).toBe(motion === "moving" ? 2 : 0);
}

async function reactions(page: Page, mode: "Off" | "Portrait" | "Full body") {
  if ((page.viewportSize()?.width ?? 1024) < 1024)
    await page.getByRole("button", { name: "Settings and backup" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  const choice = settings
    .getByRole("tablist", { name: "Gary’s reactions" })
    .getByRole("tab", { name: mode });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-selected", "true");
  await settings.getByRole("button", { name: "Close" }).click();
  await expect(settings).toBeHidden();
}

test("Gary is opt-in, stays still with reduced motion and previews never edit the sheet", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/GaryCompanion|Gary(%20|_|-)Front/.test(request.url()))
      requests.push(request.url());
  });
  await openSheet(page);
  const actor = garyAvatar(page);
  await expect(actor.locator("img")).toBeVisible();
  await expect(actor.locator("canvas")).toHaveCount(0);
  expect(requests).toEqual([]);
  await reactions(page, "Portrait");
  await expect(actor).toBeVisible();
  const pose = actor.locator("svg[data-stance]");
  await expect(pose).toHaveAttribute("data-reaction", "idle");
  const box = await actor.boundingBox();
  expect(box!.height).toEqual(box!.width);
  await page.getByRole("tab", { name: "Status", exact: true }).click();
  await page.getByRole("button", { name: "Stunned", exact: true }).click();
  await expect(pose).toHaveAttribute("data-stance", "dazed");
  await expect(pose).toHaveAttribute("data-reaction", "idle");
  await expect(actor).toHaveAccessibleName(/Stunned/);
  await expectFigureMotion(actor, "still");
  const hp = page.getByRole("meter", { name: "Hit points" });
  const before = await hp.getAttribute("aria-valuenow");
  await actor.click();
  const studio = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  const punch = studio.getByRole("button", { name: "Punch" });
  await punch.click();
  await expect(punch).toHaveAttribute("aria-pressed", "true");
  await expect(studio.getByText("Preview · Punch")).toBeVisible();
  await expectFigureMotion(studio, "still", "punch");
  await expect(studio.locator("p").filter({ hasText: /^Stunned$/ })).toBeVisible();
  await punch.click();
  await expect(punch).toHaveAttribute("aria-pressed", "false");
  await expect(studio.getByText("Preview · Punch")).toHaveCount(0);
  await expect(studio.locator("svg[data-stance]")).toHaveAttribute(
    "data-stance",
    "dazed",
  );
  await studio.getByRole("button", { name: "Close" }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", before!);
  await page.reload();
  await expect(pose).toHaveAttribute("data-stance", "dazed");
  await expect(pose).toHaveAttribute("data-reaction", "idle");
  await page.setViewportSize({ width: 320, height: 667 });
  const name = page.getByRole("heading", { name: "Gary Grapplesauce", exact: true });
  for (const mode of ["Portrait", "Full body", "Off"] as const) {
    await reactions(page, mode);
    await expect(actor).toBeInViewport();
    const heading = await name.evaluate((el) => ({
      needed: el.scrollWidth,
      available: el.clientWidth,
    }));
    expect(heading.needed, mode).toBeLessThanOrEqual(heading.available);
    const size = await actor.boundingBox();
    expect(size!.width).toBeGreaterThanOrEqual(44);
    expect(size!.height > size!.width).toBe(mode === "Full body");
  }
  await expect(actor.locator("img")).toBeVisible();
  await expect(actor.locator("canvas")).toHaveCount(0);
  await actor.click();
  await expect(studio.locator("svg[data-stance]")).toHaveAttribute(
    "data-stance",
    "dazed",
  );
  await expectFigureMotion(studio, "still");
});

test("Gary opens an animated viewer from the static avatar with reactions off", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", { value: undefined });
  });
  await openSheet(page);
  const actor = garyAvatar(page);
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await expect(actor.locator("img")).toBeVisible();
  await actor.focus();
  await page.keyboard.press("Enter");
  await expectFigureMotion(viewer, "moving");
  await viewer.getByRole("button", { name: "Punch" }).click();
  await expectFigureMotion(viewer, "moving", "punch");
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(actor).toBeFocused();
  await expect(actor.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await page.reload();
  await expect(actor.locator("img")).toBeVisible();
  await expect(actor.locator("canvas")).toHaveCount(0);
});

test("the Table display follows motion preferences and pauses behind the viewer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto(gary + "display");
  const actor = garyAvatar(page);
  await page.getByRole("button", { name: "Live pose" }).click();
  await expectFigureMotion(actor, "still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // The media change replaces the still canvas. Wait for the new view
  // before sampling pixels so we don't keep reading the detached canvas.
  await expect(page.getByRole("button", { name: "Animate Gary" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expectFigureMotion(actor, "moving");
  const width = await actor.locator("canvas").evaluate((c: HTMLCanvasElement) => c.width);
  expect(width).toBeLessThanOrEqual(240);
  await actor.click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await expect(viewer.locator("canvas[data-renderer]")).toBeVisible();
  await expectFigureMotion(
    page.getByRole("button", {
      name: /^View Gary’s full body/,
      includeHidden: true,
    }),
    "still",
  );
  await viewer.getByRole("button", { name: "Close" }).click();
  await expectFigureMotion(actor, "moving");
});

test("Gary waits for each strike call and stays quiet on damage and history", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openSheet(page);
  await reactions(page, "Full body");
  const figure = garyAvatar(page).locator("svg[data-stance]");
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const reaction = () => figure.getAttribute("data-reaction");
  await expect(figure).toHaveAttribute("data-reaction", "idle");
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  expect(await reaction()).toBe("idle");
  await button("Miss").click();
  await expect(figure).toHaveAttribute("data-reaction", "miss");
  await expect(figure).toHaveAttribute("data-reaction", "idle");
  await button("Next strike").click();
  await button("Use my dice").click();
  expect(await reaction()).toBe("idle");
  await button("Hit").click();
  await expect(figure).toHaveAttribute("data-reaction", "punch");
  await expect(figure).toHaveAttribute("data-reaction", "idle");
  await button(/^Damage at table/).click();
  expect(await reaction()).toBe("idle");
  await button("Undo").click();
  await button("Undo").click();
  await expect(button("Miss")).toBeVisible();
  await redoNext(page);
  await expect(button(/^Damage at table/)).toBeVisible();
  expect(await reaction()).toBe("idle");
});

test("a hit plays once and leaves Gary in the right stance", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(gary + "hp");
  await reactions(page, "Full body");
  const figure = garyAvatar(page).locator("svg[data-stance]");
  await expect(figure).toHaveAttribute("data-stance", "ready");
  await expect(garyAvatar(page).locator('canvas[data-renderer="cpu"]')).toBeVisible();
  const hit = figure.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        const watch = new MutationObserver(() => {
          if (el.getAttribute("data-reaction") === "hurt") {
            watch.disconnect();
            resolve();
          }
        });
        watch.observe(el, { attributes: true, attributeFilter: ["data-reaction"] });
      }),
    undefined,
    { timeout: 8000 },
  );
  const amount = page.getByLabel("Damage amount");
  await amount.fill("60");
  await amount.press("Enter");
  await hit;
  const hp = page.getByRole("meter", { name: "Hit points" });
  await expect(hp).toHaveAttribute("aria-valuenow", "43");
  await expect(figure).toHaveAttribute("data-stance", "bloodied");
  await expectFigureMotion(garyAvatar(page), "moving");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(hp).toHaveAttribute("aria-valuenow", "103");
  await expect(figure).toHaveAttribute("data-stance", "ready");
  expect(await figure.getAttribute("data-reaction")).toEqual("idle");
  await redoNext(page);
  await expect(hp).toHaveAttribute("aria-valuenow", "43");
  await expect(figure).toHaveAttribute("data-stance", "bloodied");
  expect(await figure.getAttribute("data-reaction")).toEqual("idle");
});

test("Gary stops breathing at death and resumes when undo restores exhaustion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(gary + "status");
  await reactions(page, "Portrait");
  const actor = garyAvatar(page);
  const pose = actor.locator("svg[data-stance]");
  await page.getByRole("button", { name: "Exhaustion 2", exact: true }).click();
  await expect(pose).toHaveAttribute("data-stance", "exhausted");
  await page.getByRole("button", { name: "Exhaustion 6, death" }).click();
  await expect(pose).toHaveAttribute("data-stance", "dead");
  await expect(actor).toHaveAccessibleName(/Dead/);
  await expectFigureMotion(actor, "still");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(pose).toHaveAttribute("data-stance", "exhausted");
  await expectFigureMotion(actor, "moving");
});

test("the full-body viewer renders changing frames even when the GPU declines", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "gpu", {
      value: { requestAdapter: async () => null },
    });
  });
  await openSheet(page);
  await reactions(page, "Portrait");
  const actor = garyAvatar(page);
  await expectFigureMotion(actor, "moving");
  await actor.click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  const behind = page.getByRole("button", {
    name: /^View Gary’s full body/,
    includeHidden: true,
  });
  await Promise.all([
    expectFigureMotion(viewer, "moving"),
    expectFigureMotion(behind, "still"),
  ]);
  await viewer.getByRole("button", { name: "Punch" }).click();
  await expectFigureMotion(viewer, "moving", "punch");
  await expectFigureMotion(viewer, "moving");
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();
  await expectFigureMotion(actor, "moving");
});

test("Gary can stay still between reactions on this device", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openSheet(page);
  await reactions(page, "Portrait");
  if ((page.viewportSize()?.width ?? 1024) < 1024)
    await page.getByRole("button", { name: "Settings and backup" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  const toggle = settings.getByRole("button", { name: "Breathing between moves" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await settings.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expectFigureMotion(garyAvatar(page), "still");
  await page.getByRole("tab", { name: "Status", exact: true }).click();
  await page.getByRole("button", { name: "Poisoned", exact: true }).click();
  await expect(garyAvatar(page).locator("svg[data-stance]")).toHaveAttribute(
    "data-reaction",
    "stagger",
  );
  await expectFigureMotion(garyAvatar(page), "still");
});

test("the production sheet matches the reviewed layouts", async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  // System fonts and the sign-in control must match the Linux production run.
  test.skip(
    process.platform !== "linux" ||
      process.env.PLAYWRIGHT_PRODUCTION !== "1" ||
      !process.env.VITE_FIREBASE_CONFIG,
    "Screenshots use Linux and the sync-enabled production build",
  );
  const compare = async (name: string) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    // Collect mismatches across the sheet in one run.
    await expect.soft(page).toHaveScreenshot(name + ".png", { timeout: 2500 });
  };
  await openSheet(page);
  await compare("play");
  await dice(page).click();
  await expect(tray(page).getByRole("button", { name: "Roll 1d20" })).toBeVisible();
  await compare("dice");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Armor Class details, AC 18" }).click();
  const armor = page.getByRole("dialog", { name: "Armor Class" });
  await expect(armor).toBeVisible();
  await compare("armor");
  await armor.getByRole("button", { name: "Close" }).click();
  for (const [path, ready] of modes(page)) {
    await page.goto(gary + path);
    await expect(ready).toBeVisible();
    await compare(path.replace("/", "-"));
    if (path === "gear") {
      await ready.click();
      const catalog = page.getByRole("dialog", { name: "Item catalog" });
      await catalog.getByRole("searchbox").fill("ring of protection");
      await catalog.getByText("Ring of Protection", { exact: true }).click();
      await expect(catalog.getByRole("button", { name: "Preview equip" })).toBeVisible();
      await expect(catalog.getByText("Requires attunement", { exact: true })).toHaveCount(
        1,
      );
      await compare("catalog");
      await catalog.getByRole("button", { name: "Done" }).click();
      await expect(catalog).toBeHidden();
    }
  }
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 667 });
    await openSheet(page);
    await compare("narrow");
  }

  await openSheet(page);
  await reactions(page, "Full body");
  const actor = garyAvatar(page);
  await expect(actor).toBeVisible();
  await expect(actor.locator('canvas[data-renderer="cpu"]')).toBeVisible();
  await compare("gary");
  await actor.click();
  const viewer = page.getByRole("dialog", { name: "Gary Grapplesauce" });
  await viewer.getByRole("button", { name: "Stunned" }).click();
  await expect(viewer.locator("svg[data-stance]")).toHaveAttribute(
    "data-reaction",
    "stagger",
  );
  await expect(viewer.locator('canvas[data-renderer="cpu"]')).toBeVisible();
  await compare("gary-viewer");
  await viewer.getByRole("button", { name: "Punch" }).click();
  await expect(viewer.getByText("Preview · Punch")).toBeVisible();
  await compare("gary-punch");
});

test("the combat bar explains blocked moves and keeps them in place across a grapple and undo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 820 });
  await openSheet(page);
  await toggleFavorites(page);
  const pin = (name: string) =>
    page.getByRole("button", { name: "Favorite · " + name, exact: true });
  const lock = pin("Compression Lock");
  await expect(lock).toBeDisabled();
  await expect(lock).toHaveAccessibleDescription("Needs a grapple");
  const spot = await lock.boundingBox();
  await page.getByRole("button", { name: "Add a grapple", exact: true }).click();
  await expect(lock).toBeEnabled();
  await expect(lock).toContainText("1d10+5");
  expect(await lock.boundingBox()).toEqual(spot);
  await lock.click();
  await expect(page.getByRole("button", { name: /^Roll 1d10\+5/ })).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(lock).toBeDisabled();
  expect(await lock.boundingBox()).toEqual(spot);
  await dice(page).click();
  await pin("Haymaker").click();
  await expect(tray(page)).toBeHidden();
  await expect(page.getByRole("button", { name: /^Use Haymaker/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Set Moxie, 5 of 5" })).toBeVisible();
  await pin("Athletics").click();
  await expect(page).toHaveURL(/roll\/skills$/);
  await expect(dice(page).locator("[data-roll-total]")).toHaveText(/^\d+$/);
  expect(await lock.boundingBox()).toEqual(spot);
});

test("a device can keep a different first pin, then return to the shared order", async ({
  page,
}) => {
  await openSheet(page);
  await toggleFavorites(page);
  const favorites = page.getByRole("button", { name: "Favorites", exact: true });
  const first = page
    .getByRole("group", { name: "Pinned favorites" })
    .getByRole("button")
    .first();
  const panel = page.getByRole("dialog", { name: "Favorites" });
  const toggle = panel.getByRole("switch", { name: "Customize on this device" });
  const open = async () => {
    await favorites.click();
    await panel.getByRole("button", { name: "Edit favorites" }).click();
  };
  const close = () => panel.getByRole("button", { name: "Close", exact: true }).click();
  await open();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await panel.getByRole("button", { name: "Done" }).click();
  await panel.getByRole("button", { name: "Move Haymaker to first" }).click();
  await close();
  await page.reload();
  await expect(first).toHaveAccessibleName("Favorite · Haymaker");
  await open();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await close();
  await expect(first).toHaveAccessibleName("Favorite · Athletics");
  await open();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await close();
  await expect(first).toHaveAccessibleName("Favorite · Haymaker");
  await toggleFavorites(page);
  await expect(favorites).toHaveCount(0);
  await page.reload();
  await expect(dice(page)).toBeVisible();
  await expect(favorites).toHaveCount(0);
  await toggleFavorites(page);
  await expect(first).toHaveAccessibleName("Favorite · Haymaker");
});

test("a phone shows a move’s live damage in Favorites and makes room for a long pin", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSheet(page);
  await toggleFavorites(page);
  const pins = page.getByRole("group", { name: "Pinned favorites" }).getByRole("button");
  await expect(pins).toHaveCount(2);
  await page.getByRole("tab", { name: "Status", exact: true }).click();
  await page.getByRole("button", { name: "Add a grapple", exact: true }).click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Favorites" });
  const lock = panel.getByRole("button", { name: /^Compression Lock/ });
  await expect(lock).toContainText("1d10+5");
  await panel.getByRole("button", { name: "Move Compression Lock to first" }).click();
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(pins).toHaveCount(1);
  await expect(pins).toHaveAccessibleName("Favorite · Compression Lock");
  await expect(pins).toContainText("1d10+5");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(pins).toBeDisabled();
  await expect(pins).toContainText("Needs a grapple");
  const fits = await pins
    .locator(".truncate")
    .evaluateAll((labels) =>
      labels.every((label) => label.scrollWidth <= label.clientWidth + 1),
    );
  expect(fits).toBe(true);
});

test("Play remembers initiative and continues the pending strike after reload", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 667 });
  await openSheet(page);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const order = page.getByRole("status", { name: "Current initiative" });
  const traySpot = await dice(page).boundingBox();
  await button(/^Roll initiative/).click();
  await expect(order).toHaveText(/^\d+$/);
  const value = await order.innerText();
  await expect(
    page.getByText("Init " + value, { exact: true }).filter({ visible: true }),
  ).toHaveCount(0);
  await expect(dice(page)).toContainText("Initiative");
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  await button("Hit").click();
  await button("Play menu").click();
  await expect(button(/^Damage due.*Attack/)).toBeVisible();
  await page.reload();
  await button(/^Damage due.*Attack/).click();
  await button("Roll damage").click();
  await expect(dice(page)).toContainText("Unarmed damage");
  expect(await dice(page).boundingBox()).toEqual(traySpot);
  if (isMobile)
    await expect(
      page
        .getByRole("region", { name: "Gary’s stats" })
        .getByText("Init " + value, { exact: true }),
    ).toBeVisible();
  await button("Play menu").click();
  await expect(order).toHaveText(value);
  await button(/^Next strike.*Attack/).click();
  await expect(page.getByText("Strike 2 of 2")).toBeVisible();
  await button("Next turn").click();
  await expect(order).toHaveText(value);
  await button("Clear initiative").click();
  await expect(button(/^Roll initiative/)).toBeVisible();
});

for (const width of [320, 390, 1024, 1280]) {
  test(`a hit leaves every damage option clear of feedback at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 664 : 568 });
    await openSheet(page);
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: true });
    const feedback = page.getByRole("status", { name: "Recent action" });
    const toolbar = page.locator("[data-combat-toolbar]");
    const undo = button("Undo");
    const original = await undo.boundingBox();
    await button(/^Attack \+9/).click();
    const y = (await button("Use my dice").boundingBox())!.y;
    await button("Use my dice").click();
    await button("Hit").click();
    const primary = button(/^Damage at table/);
    const crit = button(/^Critical hit,/);
    const options = button(/^On-hit options/);
    const alternate = button("Roll damage");
    const assertClear = async () => {
      const bar = (await toolbar.boundingBox())!;
      const status = (await feedback.boundingBox())!;
      expect(status.y).toBeGreaterThanOrEqual(bar.y);
      expect(status.y + status.height).toBeLessThanOrEqual(bar.y + bar.height);
      expect(await undo.boundingBox()).toEqual(original);
      expect((await primary.boundingBox())!.y).toBeCloseTo(y, 0);
      for (const control of [primary, crit, options, alternate]) {
        const box = (await control.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(
          await control.evaluate((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return (
              el.scrollWidth <= el.clientWidth + 1 &&
              [0.1, 0.5, 0.9].every((t) =>
                el.contains(document.elementFromPoint(x + width * t, y + height / 2)),
              )
            );
          }),
        ).toBe(true);
      }
    };
    await expect(feedback).toContainText("Attack hit");
    await expect(button(/^Undo/)).toHaveCount(1);
    await assertClear();
    await crit.click();
    await expect(feedback).toContainText("Critical hit");
    await assertClear();
    await options.click();
    await button("Grapple").click();
    await button("Done").click();
    await expect(feedback).toContainText("Grapple secured");
    await assertClear();
    await button("Next turn").click();
    const confirm = page.getByRole("dialog", { name: "Unfinished strikes" });
    await expect(confirm).toContainText("Damage due");
    await button("Keep playing").click();
    await expect(crit).toHaveAttribute("aria-pressed", "true");
    await primary.click();
    await button("Next turn").click();
    await expect(button(/^Compression Lock/)).toBeVisible();
    await undo.click();
    await expect(button(/^Next strike.*Strike 2 of 2/)).toBeVisible();
  });
}

test("turn guidance and toolbar stay put when a hold carries into a fresh turn", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 667 });
  await openSheet(page);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const start = await button(/^Attack \+9/).boundingBox();
  if (isMobile) await page.getByRole("tab", { name: "Status" }).click();
  await button("Add a grapple").click();
  if (isMobile) await page.getByRole("tab", { name: "Play", exact: true }).click();
  await expect(button(/^While grappling/)).toBeVisible();
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  await button("Miss").click();
  await button("Play menu").click();
  await button("Next turn").click();
  await expect(button(/^Compression Lock/)).toBeVisible();
  expect(await button(/^Attack \+9/).boundingBox()).toEqual(start);
  await button(/^Compression Lock/).click();
  await button("Roll 1d10+5").click();
  await expect(button("Rolled this turn")).toBeDisabled();
  await button("Play menu").click();
  await expect(button(/^While grappling/)).toBeVisible();
  await expect(button(/^Edit turn usage. Action ready/)).toBeVisible();
});

test("the condition summary gives the consequence in place", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 667 });
  await openSheet(page);
  const tab = page.getByRole("tab", { name: "Status", exact: true });
  await tab.click();
  const poison = page.getByRole("button", { name: "Poisoned", exact: true });
  await poison.evaluate((control) =>
    control.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const position = await tab.boundingBox();
  const target = await poison.boundingBox();
  await poison.click();
  expect(await poison.boundingBox()).toEqual(target);
  if (isMobile) {
    const info = page.getByRole("button", { name: /^Status, Poisoned/ });
    await expect(info).toContainText("Attacks & checks");
    expect(await tab.boundingBox()).toEqual(position);
  } else {
    const effects = page.getByRole("region", { name: "Active effects" });
    await expect(effects).toContainText("Poisoned");
    await expect(effects).toContainText("Disadvantage on attacks and checks");
  }
});

test("a reaction during a strike keeps the hit and its physical total on phone and tablet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await openSheet(page);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await button(/^Attack \+9/).click();
  await button("Use my dice").click();
  await button("Hit").click();
  await tab("HP").click();
  await expect(tab("Play")).toHaveAttribute("aria-description", "Damage due");
  await page.getByLabel("Damage amount").fill("63");
  const take = button("Take 63 damage");
  const top = (await take.boundingBox())!.y;
  await take.click();
  const use = button(/^Use Unbowed/);
  await expect(use).toContainText("Temp HP 0 → 36");
  const toolbar = page.getByRole("group", { name: "History and dice" });
  const offer = (await use.boundingBox())!;
  expect(offer.height).toBeGreaterThanOrEqual(44);
  expect(offer.y + offer.height).toBeLessThanOrEqual((await toolbar.boundingBox())!.y);
  expect((await button("Take 0 damage").boundingBox())!.y).toBeCloseTo(top, 0);
  await use.click();
  await expect(button(/^Use Unbowed/)).toHaveCount(0);
  await button("Undo").click();
  await expect(page.getByRole("meter", { name: "Hit points" })).toHaveAttribute(
    "aria-valuenow",
    "40",
  );
  await tab("Play").click();
  await button(/^Damage at table/).click();
  await button("Enter total").click();
  await page.getByLabel("Total damage including modifiers").fill("17");
  await button("Save total").click();
  await button("Play menu").click();
  const recap = page.getByRole("region", { name: "Combat recap" });
  await expect(recap).toBeHidden();
  await button(/^Edit turn usage/).click();
  await expect(page.getByRole("dialog").locator("dd")).toHaveText(["17", "0"]);
  await button("Done").click();
  await page.setViewportSize({ width: 768, height: 900 });
  await page.reload();
  await expect(recap.locator("dd")).toHaveText(["17", "0"]);
  await expect(recap).toBeInViewport();
  await expect(button(/^Next strike.*Attack/)).toBeVisible();
});

test("desktop dice dock keeps the pending strike, health and navigation usable", async ({
  page,
}) => {
  for (const width of [1024, 1280, 1840]) {
    await page.setViewportSize({ width, height: 720 });
    await openSheet(page);
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: true });
    await button(/^Attack \+/).click();
    const actions = page.locator("[data-strike]");
    const start = (await actions.boundingBox())!;
    await dice(page).click();
    await expect(tray(page).getByRole("button", { name: "Roll 1d20" })).toBeInViewport({
      ratio: 1,
    });
    const dock = (await tray(page).boundingBox())!;
    expect(dock.x + dock.width <= start.x || start.x + start.width <= dock.x).toBe(true);
    expect(await actions.boundingBox()).toEqual(start);
    await expect(button(/^Open hit points/)).toBeInViewport({ ratio: 1 });
    await button("Use my dice").click();
    await button("Hit").click();
    await expect(button(/^Damage at table/)).toBeInViewport({ ratio: 1 });
    await page.getByRole("tab", { name: "Status", exact: true }).click();
    await expect(tray(page)).toBeVisible();
    await dice(page).click();
    await page.getByRole("tab", { name: "Play", exact: true }).click();
    await button(/^Damage at table/).click();
    await button("Next turn").click();
  }
});

async function openMutualGrapple(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "table-tools:gary-grapplesauce-combat:sheet",
      JSON.stringify({
        hp: 12,
        moxie: 4,
        grappleCount: 2,
        conditions: { grappled: true, poisoned: true },
        exhaustion: 1,
      }),
    );
  });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await openSheet(page);
  await button(/^Attack \+/).click();
  await button("Mutual grapple").click();
  await expect(button("Mutual grapple")).toHaveAttribute("aria-pressed", "true");
  return button;
}

test("switching strikes keeps a damage draft and offers just one follow-up chooser", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await openSheet(page);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  await button(/^Attack \+/).click();
  await button("Use my dice").click();
  await button("Hit").click();
  const draft = page.getByLabel("Total damage including modifiers");
  await draft.fill("12");
  await button("Other strikes").click();
  const attack = button(/^Attack Damage due · 1 of 2/);
  await expect(attack).toHaveAttribute("aria-current", "true");
  await button(/^Fisticuffs Bonus/).click();
  await button("Other strikes").click();
  await expect(attack).not.toHaveAttribute("aria-current", "true");
  await attack.click();
  await expect(draft).toHaveValue("12");
  await button("Save 12 damage").click();
  await button("Other strikes").click();
  await button(/^Fisticuffs Bonus/).click();
  await button("Other strikes").click();
  await button(/^Attack Next strike · 2 of 2/).click();
  await expect(page.getByText("Strike 2 of 2", { exact: true })).toBeVisible();
  await button("Use my dice").click();
  await button("Miss").click();
  await expect(button("Choose follow-up")).toBeVisible();
  await expect(button("Other strikes")).toHaveCount(0);
  await expect(page.getByText(/12 damage this turn/i)).toBeVisible();
  await button("Choose follow-up").click();
  await expect(button(/^One-Two Punch Bonus/)).toBeEnabled();
});

test("Other strikes clears the phone toolbar and stays put after a hit", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(
    isMobile ? { width: 320, height: 667 } : { width: 390, height: 664 },
  );
  const button = await openMutualGrapple(page);
  const other = button("Other strikes");
  const toolbar = page.locator("[data-combat-toolbar]");
  const before = (await other.boundingBox())!;
  expect(before.height).toBeGreaterThanOrEqual(44);
  expect(before.y + before.height).toBeLessThanOrEqual((await toolbar.boundingBox())!.y);
  await button("Use my dice").click();
  await button("Hit").click();
  await expect(page.getByLabel("Total damage including modifiers")).toBeVisible();
  expect(await other.boundingBox()).toEqual(before);
  await other.click();
  await expect(page.getByRole("dialog", { name: "Choose a strike" })).toBeVisible();
});

test("check a mutual grapple, undo table damage and wake on a physical twenty", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 667 });
  const button = await openMutualGrapple(page);
  await button(/To hit \+7 .*normal.*Show calculation/).click();
  const details = page.getByRole("dialog", { name: "Attack roll" });
  await expect(details).toContainText("Advantage and disadvantage cancel");
  await expect(details).toContainText("Poisoned");
  await details.getByRole("button", { name: "Close" }).click();
  await button("Use my dice").click();
  await button("Hit").click();
  const total = page.getByLabel("Total damage including modifiers");
  await total.fill("12");
  await button("Save 12 damage").click();
  await expect(button("Next strike")).toBeVisible();
  await button("Undo").click();
  await expect(total).toHaveValue("");
  await button(/^Open hit points/).click();
  const health = page.getByRole("dialog", { name: "Hit points" });
  await health.getByLabel("Damage amount").fill("12");
  await button("Take 12 damage").click();
  await health.getByRole("button", { name: "Use my dice" }).click();
  const save = page.getByRole("dialog", { name: "Death save at table" });
  await save.getByLabel("Kept d20").fill("20");
  await expect(save).toContainText("Wake at 1 HP");
  await save.getByRole("button", { name: "Record death save" }).click();
  await expect(save).toBeHidden();
  await expect(health).toContainText("1 / 103");
  await expect(health).toContainText("Death saves cleared");
});

test("large text, landscape and tablet layouts keep target choices and death saves reachable", async ({
  page,
}) => {
  const button = await openMutualGrapple(page);
  for (const [width, height, font] of [
    [320, 667, 18],
    [320, 667, 20],
    [844, 390, 16],
    [768, 1024, 20],
    [1180, 820, 18],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(
      (size) => (document.documentElement.style.fontSize = size + "px"),
      font,
    );
    const overflow = await page.locator("[data-strike]").evaluate((panel) => ({
      page: document.getElementById("root")!.scrollWidth > innerWidth + 1,
      controls: Array.from(panel.querySelectorAll("button"))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width &&
            (el.scrollWidth > el.clientWidth + 1 ||
              el.scrollHeight > el.clientHeight + 1 ||
              r.right > innerWidth + 1 ||
              r.left < 0)
          );
        })
        .map((el) => el.textContent),
    }));
    const targets = page.getByRole("group", { name: "Attack target" });
    const fits = await targets.evaluate((row) => {
      const bounds = row.getBoundingClientRect();
      return Array.from(row.querySelectorAll("button")).every((button) => {
        const rect = button.getBoundingClientRect();
        return rect.width >= 44 && rect.left >= bounds.left && rect.right <= bounds.right;
      });
    });
    const size = `${width}×${height}, ${font}px text`;
    expect(overflow, size).toEqual({ page: false, controls: [] });
    expect(fits, size).toBe(true);
    await button("Roll to hit").click({ trial: true });
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await button(/^Open hit points/).click();
  const health = page.getByRole("dialog", { name: "Hit points" });
  await health.getByLabel("Damage amount").fill("12");
  await button("Take 12 damage").click();
  await expect(health).toContainText("Successes 0/3");
  await expect(health).toContainText("Failures 0/3");
  await button("Roll death save").click({ trial: true });
  await expect(health).toContainText("0 / 103");
});

test("combat snapshots cover mutual grapples, pending damage and death saves", async ({
  page,
  isMobile,
}) => {
  // The interactions also run locally. Only CI has the reference fonts and header.
  const snapshots =
    process.platform === "linux" &&
    process.env.PLAYWRIGHT_PRODUCTION === "1" &&
    !!process.env.VITE_FIREBASE_CONFIG;
  if (isMobile) await page.setViewportSize({ width: 320, height: 667 });
  const button = await openMutualGrapple(page);
  if (snapshots) await expect.soft(page).toHaveScreenshot("mutual-grapple.png");
  await button("Use my dice").click();
  await button("Hit").click();
  if (!isMobile) {
    await dice(page).click();
    await expect(tray(page).getByRole("button", { name: "Roll 1d20" })).toBeVisible();
  }
  await expect(page.locator("[data-strike]")).toContainText("Mutual grapple");
  await expect(button(/^Damage at table/)).toBeInViewport({ ratio: 0.99 });
  if (snapshots) {
    await expect(page.getByRole("status", { name: "Recent action" })).toBeEmpty();
    await expect.soft(page).toHaveScreenshot("pending-damage.png");
  }
  await button(/^Open hit points/).click();
  const health = page.getByRole("dialog", { name: "Hit points" });
  await health.getByLabel("Damage amount").fill("12");
  await button("Take 12 damage").click();
  await expect(button("Roll death save")).toBeVisible();
  await expect(health).toContainText("Failures 0/3");
  if (snapshots)
    await expect
      .soft(health.locator(".drawer-sheet"))
      .toHaveScreenshot("death-saves.png");
});
