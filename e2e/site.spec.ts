import { expect, test } from "@playwright/test";

test("shows today's work and filters the collection", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".when")).toContainText("今日の作品");
  const link = page.getByRole("link", { name: "作品を開く →" });
  await expect(link).toHaveAttribute("href", /^https?:\/\//);
  const items = page.locator(".list li");
  const total = await items.count();
  await page.getByRole("button", { name: "みんなで" }).click();
  expect(await items.count()).toBeLessThan(total);
  await items.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/w\/\d+$/);
  await expect(page.locator(".when")).toHaveText("コレクションから");
});

test("random moves to another work", async ({ page }) => {
  await page.goto("/random");
  const first = page.url();
  await page.getByRole("link", { name: "ランダム" }).click();
  await expect(page).not.toHaveURL(first);
  await expect(page).toHaveURL(/\/w\/\d+$/);
});

test("future, invalid and too early days do not exist", async ({ page }) => {
  for (const path of ["/d/2999-01-01", "/d/2026-02-30", "/d/2020-01-01", "/w/abc", "/w/999999", "/thumb/abc", "/thumb/999999"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});
