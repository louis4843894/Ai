import { expect, test, type Page } from "@playwright/test";
import { formatTaiwanDate, formatTwd, toTaiwanDateTimeInput } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

test("US-01 AC06 / US-09 AC01, AC07: two organizers see only their own draft and cannot read each other's management route", async ({ page, browser }) => {
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const deadlineMs = Math.floor((Date.now() + 86_400_000) / 60_000) * 60_000;
  const timestamp = { toDate: () => new Date(deadlineMs), toMillis: () => deadlineMs };

  async function createDraft(organizer: Page, name: string) {
    await registerOrganizer(organizer, name);
    await organizer.getByRole("button", { name: "＋ 建立團購" }).click();
    await organizer.getByLabel("團購名稱 *", { exact: true }).fill(name);
    await organizer.getByLabel("團購說明 *", { exact: true }).fill("隔離草稿說明");
    await organizer.getByLabel("截止時間（台灣時間）*").fill(toTaiwanDateTimeInput(timestamp));
    await organizer.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
    await organizer.getByLabel("團長聯絡資訊 *", { exact: true }).fill("owner@example.test");
    await organizer.getByRole("button", { name: "儲存資料" }).click();
    await expect(organizer.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
    return organizer.url();
  }

  try {
    const first = "甲團長專用草稿";
    const second = "乙團長專用草稿";
    const firstUrl = await createDraft(page, first);
    const secondUrl = await createDraft(other, second);
    const productName = "隔離測試商品";
    for (const [organizer, price] of [[page, 80], [other, 123]] as const) {
      await organizer.getByLabel("商品名稱 *", { exact: true }).fill(productName);
      await organizer.getByLabel("售價（元）", { exact: true }).fill(String(price));
      await organizer.getByRole("button", { name: "儲存商品" }).click();
      const product = organizer.getByRole("article").filter({ has: organizer.getByRole("heading", { name: productName, exact: true }) });
      await expect(product.getByText(`單一規格 ${formatTwd(price)}`, { exact: true })).toBeVisible();
    }
    const firstProduct = page.getByRole("article").filter({ has: page.getByRole("heading", { name: productName, exact: true }) });
    await firstProduct.getByRole("button", { name: "編輯", exact: true }).click();
    await page.getByLabel("售價（元）", { exact: true }).fill("90");
    await page.getByRole("button", { name: "儲存商品" }).click();
    await expect(firstProduct.getByText(`單一規格 ${formatTwd(90)}`, { exact: true })).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await firstProduct.getByRole("button", { name: "刪除", exact: true }).click();
    await expect(firstProduct).toHaveCount(0);
    await other.reload();
    const secondProduct = other.getByRole("article").filter({ has: other.getByRole("heading", { name: productName, exact: true }) });
    await expect(secondProduct).toHaveCount(1);
    await expect(secondProduct.getByText(`單一規格 ${formatTwd(123)}`, { exact: true })).toBeVisible();
    for (const [organizer, own, foreign] of [[page, first, second], [other, second, first]] as const) {
      await organizer.goto("/");
      const card = organizer.getByRole("article").filter({ has: organizer.getByRole("heading", { name: own, exact: true }) });
      await expect(card.getByText("草稿", { exact: true })).toBeVisible();
      await expect(card.getByText(`截止：${formatTaiwanDate(timestamp)}`, { exact: true })).toBeVisible();
      await expect(organizer.getByRole("heading", { name: foreign, exact: true })).toHaveCount(0);
      await expect(organizer.getByRole("article")).toHaveCount(1);
    }
    await page.goto(secondUrl);
    await other.goto(firstUrl);
    for (const organizer of [page, other]) {
      await expect(organizer.locator("p.notice-error[role=alert]")).toBeVisible();
      await expect(organizer.getByRole("heading", { name: "團購資訊" })).toHaveCount(0);
      await expect(organizer.getByRole("heading", { name: "團員訂單" })).toHaveCount(0);
    }
  } finally {
    await otherContext.close();
  }
});
