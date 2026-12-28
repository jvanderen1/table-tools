import { expect, type Page } from "@playwright/test";

export async function redoNext(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 480) {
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
