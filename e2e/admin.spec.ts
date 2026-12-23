import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "../playwright.config";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function login(page: Page, password = E2E_PASSWORD) {
  await page.goto("/admin/login");
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();
}

test("admin pages need a login", async ({ page }) => {
  for (const path of ["/admin", "/admin/works/new", "/admin/works/1", "/admin/sources", "/admin/schedule"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  await login(page, "wrong-password");
  await expect(page.getByText("パスワードが違います。")).toBeVisible();
});

test("a work can be added, edited, given an image, scheduled for today, hidden and deleted", async ({ page, playwright, baseURL }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await login(page);
  await page.getByRole("link", { name: "作品を追加" }).click();

  // A duplicate URL is refused and the typed values stay.
  await page.getByLabel("URL").fill("https://weavesilk.com");
  await page.getByLabel("作品名").fill("E2E work");
  await page.getByLabel("種類").selectOption("many");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("このURLの作品は登録済みです")).toBeVisible();
  await expect(page.getByLabel("作品名")).toHaveValue("E2E work");
  await expect(page.getByLabel("種類")).toHaveValue("many");
  await expect(page.getByLabel("公開する")).toBeChecked();

  await page.getByLabel("URL").fill("https://example.com/e2e");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("link", { name: "E2E workを編集" }).click();
  await page.getByLabel("作品名").fill("E2E edited");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // The thumbnail can be replaced by an uploaded image; a file that only claims to be one is refused.
  await page.getByRole("link", { name: "E2E editedを編集" }).click();
  const fileInput = page.getByLabel(/任意の画像に変更/);
  await fileInput.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg></svg>") });
  await page.getByRole("button", { name: "この画像にする" }).click();
  await expect(page.getByText("PNG・JPEG・WebP・GIF の画像を選んでください。")).toBeVisible();
  await fileInput.setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "この画像にする" }).click();
  await expect(page.getByText("画像を変更しました。")).toBeVisible();
  await expect(page.getByText("アップロードした画像を表示しています。")).toBeVisible();

  await page.getByRole("link", { name: "表示予定" }).click();
  await page.getByRole("combobox", { name: "作品" }).selectOption({ label: "E2E edited" });
  await page.getByRole("button", { name: "指定する" }).click();
  await expect(page.getByText("保存しました。")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E edited");
  const thumbnail = await page.getByRole("img", { name: "E2E editedの画面" }).getAttribute("src");
  expect(thumbnail).toMatch(/^\/thumb\/\d+\?v=\d+$/);
  const image = await page.request.get(thumbnail ?? "");
  expect(image.headers()["content-type"]).toBe("image/png");
  expect(image.headers()["cache-control"]).toContain("immutable");
  expect((await image.body()).equals(PNG)).toBe(true);
  // Any other version of the address leads to the current one.
  const outdated = await page.request.get((thumbnail ?? "").replace(/v=\d+/, "v=1"), { maxRedirects: 0 });
  expect(outdated.status()).toBe(307);
  expect(outdated.headers()["location"]).toBe(thumbnail);
  await expect(page.locator(".tag.new")).toBeVisible();

  await page.goto("/admin");
  await page.getByRole("link", { name: "E2E editedを編集" }).click();
  await page.getByLabel("公開する").uncheck();
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("E2E edited");
  // The image of a hidden work is for the admin only.
  const visitor = await playwright.request.newContext({ baseURL });
  expect((await visitor.get(thumbnail ?? "")).status()).toBe(404);
  const forAdmin = await page.request.get(thumbnail ?? "");
  expect(forAdmin.status()).toBe(200);
  expect(forAdmin.headers()["cache-control"]).toContain("no-store");
  await visitor.dispose();

  await page.goto("/admin");
  await page.getByRole("link", { name: "E2E editedを編集" }).click();
  await page.getByRole("button", { name: "作品を削除" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("E2E edited")).toHaveCount(0);
});

test("a source can be added, edited and deleted", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await login(page);
  await page.getByRole("link", { name: "出典" }).click();
  await page.getByLabel("名前").first().fill("E2E source");
  await page.getByRole("button", { name: "追加" }).click();
  await expect(page.getByLabel("名前").last()).toHaveValue("E2E source");
  await expect(page.getByLabel("名前").first()).toHaveValue("");

  const row = page.locator(".rows > li").last();
  await row.getByLabel("名前").fill("E2E renamed");
  await row.getByRole("button", { name: "保存" }).click();
  await expect(row.getByText("保存しました。")).toBeVisible();
  await page.reload();
  await expect(row.getByLabel("名前")).toHaveValue("E2E renamed");
  const count = await page.locator(".rows > li").count();
  await row.getByRole("button", { name: "削除" }).click();
  await expect(page.locator(".rows > li")).toHaveCount(count - 1);
});

test("logging out ends the session", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
