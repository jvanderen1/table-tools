import { expect, type Page } from "@playwright/test";

export async function redoNext(page: Page) {
  if (await page.getByRole("button", { name: /^Redo/ }).isVisible()) {
    await page.getByRole("button", { name: /^Redo/ }).click();
    return;
  }
  await page.getByRole("button", { name: "History", exact: true }).click();
  const history = page.getByRole("dialog", { name: "History", exact: true });
  // The next step is the one closest to "Now", below any later undone steps.
  await history.getByRole("button", { name: "Redo", exact: true }).last().click();
  await history.getByRole("button", { name: "Close", exact: true }).click();
  await expect(history).toBeHidden();
}

export async function toggleFavorites(page: Page) {
  if ((page.viewportSize()?.width ?? 1024) < 1024)
    await page.getByRole("button", { name: "Settings and backup" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByRole("button", { name: "Show Favorites" }).click();
  await settings.getByRole("button", { name: "Close" }).click();
  await expect(settings).toBeHidden();
}
