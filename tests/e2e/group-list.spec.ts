import { expect, test, type Page } from "@playwright/test";
import { registerOrganizer, rejectWrites } from "./organizer-fixture";

async function addProduct(page: Page, name: string) {
  await page.getByLabel("商品名稱 *").fill(name);
  await page.getByLabel("售價（元）").fill("80");
  await page.getByRole("button", { name: "儲存商品" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

test("Group list: repeated clicks create one draft, which can be deleted after confirmation", async ({ page }) => {
  await registerOrganizer(page, "刪除測試團長");
  await expect(page.getByRole("heading", { name: "還沒有團購" })).toBeVisible();
  // Keep clicking in the page while a person could still see the button.
  await page.getByRole("button", { name: "＋ 建立團購" }).evaluate((button: HTMLButtonElement) => {
    const timer = setInterval(() => button.checkVisibility() ? button.click() : clearInterval(timer), 5);
  });
  await expect(page.getByRole("heading", { name: "團購資訊" })).toBeVisible();
  await addProduct(page, "待刪除商品");
  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(1);

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "刪除草稿" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  const allowWrites = await rejectWrites(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "刪除草稿" }).click();
  await expect(page.locator("p.notice-error[role=alert]")).toContainText("無法存取或儲存資料");
  await expect(page.getByRole("article")).toHaveCount(1);
  await allowWrites();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "刪除草稿" }).click();
  await expect(page.getByRole("status")).toHaveText("草稿已刪除。");
  await page.reload();
  await expect(page.getByRole("heading", { name: "還沒有團購" })).toBeVisible();
});

test("Group list: a published group can be hidden and restored while its public link keeps working", async ({ page, browser }) => {
  const name = "隱藏測試團購";
  await registerOrganizer(page, "隱藏測試團長");
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  await page.getByLabel("團購名稱 *", { exact: true }).fill(name);
  await page.getByLabel("團購說明 *", { exact: true }).fill("測試說明");
  await page.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
  await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("owner@example.test");
  await page.getByRole("button", { name: "儲存資料" }).click();
  await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
  await addProduct(page, "紅茶");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
  const publicUrl = page.url().replace("/groups/", "/g/");

  await page.goto("/");
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("button", { name: "刪除草稿" })).toHaveCount(0);
  await page.getByRole("button", { name: "隱藏", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("團購已隱藏。");
  await page.reload();
  await expect(page.getByRole("heading", { name: "目前沒有顯示中的團購" })).toBeVisible();
  await expect(page.getByRole("heading", { name })).toHaveCount(0);

  const guest = await browser.newContext();
  try {
    const guestPage = await guest.newPage();
    await guestPage.goto(publicUrl);
    await expect(guestPage.getByRole("heading", { name })).toBeVisible();
    await expect(guestPage.getByText("開放登記", { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }

  await page.getByRole("button", { name: "查看已隱藏（1）" }).click();
  await page.getByRole("button", { name: "恢復顯示" }).click();
  await expect(page.getByRole("heading", { name: "我的團購" })).toBeVisible();
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

test("US-10 / US-12: a group past its deadline can be marked ordered without closing it first", async ({ page }) => {
  await registerOrganizer(page, "自然截止測試團長");
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  await page.getByLabel("團購名稱 *", { exact: true }).fill("自然截止測試團購");
  await page.getByLabel("團購說明 *", { exact: true }).fill("測試說明");
  await page.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
  await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("owner@example.test");
  await page.getByRole("button", { name: "儲存資料" }).click();
  await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
  await addProduct(page, "紅茶");
  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "提前結單" })).toBeVisible();
  await expect(page.getByRole("button", { name: "確認已向店家下單" })).toHaveCount(0);

  await page.clock.setFixedTime(Date.now() + 8 * 86_400_000);
  await page.reload();
  await expect(page.getByText("已截止", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "提前結單" })).toHaveCount(0);
  await page.getByLabel("預計到貨時間").fill("下週三");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "確認已向店家下單" }).click();
  await expect(page.getByText("團購進度已更新。", { exact: true })).toBeVisible();
  await page.goto(page.url().replace("/groups/", "/g/"));
  await expect(page.getByText("已向店家下單", { exact: true })).toBeVisible();
  await expect(page.getByText("預計到貨：下週三", { exact: true })).toBeVisible();
});
