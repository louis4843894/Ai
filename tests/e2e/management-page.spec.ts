import { expect, test, type Page } from "@playwright/test";
import { formatTwd, toTaiwanDateTimeInput } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

const deadlineMs = Math.floor((Date.now() + 86_400_000) / 60_000) * 60_000;
const information = {
  "團購名稱 *": "管理頁測試團購",
  "團購說明 *": "還沒儲存的說明",
  "截止時間（台灣時間）*": toTaiwanDateTimeInput({ toDate: () => new Date(deadlineMs), toMillis: () => deadlineMs }),
  "取貨方式 *": "還沒儲存的取貨方式",
  "團長聯絡資訊 *": "unsaved@example.test",
};

async function startDraft(page: Page, organizer: string) {
  await registerOrganizer(page, organizer);
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  for (const [label, value] of Object.entries(information)) await page.getByLabel(label, { exact: true }).fill(value);
}

async function addProduct(page: Page) {
  await page.getByLabel("商品名稱 *").fill("飯糰");
  await page.getByLabel("售價（元）").fill("50");
  await page.getByRole("button", { name: "儲存商品" }).click();
  await expect(page.getByText("商品已儲存。", { exact: true })).toBeVisible();
}

async function publish(page: Page) {
  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
}

/** Stores a quantity the rules now refuse, like an order saved before the limit. The emulator's owner token skips the rules. */
async function storeQuantity(managementUrl: string, quantity: number) {
  const [groupId, token] = managementUrl.split("/").slice(-2);
  const root = "http://127.0.0.1:8080/v1/";
  const headers = { Authorization: "Bearer owner" };
  const items = await fetch(`${root}projects/demo-group-buy/databases/group-buy/documents/groups/${groupId}/orders/${token}/items`, { headers });
  const { documents: [item] } = await items.json() as { documents: Array<{ name: string }> };
  const saved = await fetch(`${root}${item.name}?updateMask.fieldPaths=quantity&updateMask.fieldPaths=subtotal`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ fields: { quantity: { integerValue: String(quantity) }, subtotal: { integerValue: String(quantity * 50) } } }),
  });
  expect(saved.ok).toBe(true);
}

test("US-02 AC06: text that is not saved yet survives every other action on the management page", async ({ page }) => {
  await startDraft(page, "表單保留測試團長");
  page.on("dialog", (dialog) => dialog.accept());
  const expectInformation = async () => {
    for (const [label, value] of Object.entries(information)) await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
  };

  await addProduct(page);
  await expectInformation();
  await page.getByLabel("上傳商品 CSV").setInputFiles({ name: "tea.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱,價格\n綠茶,大杯,50") });
  await page.getByRole("button", { name: "確認匯入" }).click();
  await expect(page.getByText("已匯入 1 項商品及 1 個規格。", { exact: true })).toBeVisible();
  await expectInformation();
  await page.getByRole("heading", { name: "綠茶", exact: true }).locator("../..").getByRole("button", { name: "刪除", exact: true }).click();
  await expect(page.getByText("商品已刪除。", { exact: true })).toBeVisible();
  await expectInformation();

  await publish(page);
  const description = page.getByLabel("團購說明 *", { exact: true });
  const eta = page.getByLabel("預計到貨時間");
  await description.fill("結單前修改的說明");
  await page.getByRole("button", { name: "提前結單" }).click();
  await expect(page.getByText("團購已結單。", { exact: true })).toBeVisible();
  await expect(description).toHaveValue("結單前修改的說明");
  await eta.fill("下週三");
  await page.getByRole("button", { name: "儲存資料" }).click();
  await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
  await expect(eta).toHaveValue("下週三");
  await page.reload();
  await expect(description).toHaveValue("結單前修改的說明");
  await expect(eta).toHaveValue("");
});

test("US-06 AC02 / US-09 AC02: quantities stop at 9,999 and oversized stored orders cannot take the management page down", async ({ page, browser }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await startDraft(page, "數量上限測試團長");
  await addProduct(page);
  await publish(page);
  const publicUrl = page.url().replace("/groups/", "/g/");
  const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
  try {
    const guest = await context.newPage();
    guest.on("pageerror", (error) => pageErrors.push(error.message));
    const quantity = guest.getByRole("spinbutton", { name: "數量" });
    const increase = guest.getByRole("button", { name: "增加 飯糰 單一規格" });
    const limit = guest.getByText("每項最多 9,999 份", { exact: true });
    const orders: string[] = [];
    for (const member of ["大量團員甲", "大量團員乙"]) {
      await guest.goto(publicUrl);
      await guest.getByRole("button", { name: "加入清單" }).click();
      await quantity.fill("99999999999999");
      await expect(quantity).toHaveValue("9999");
      await expect(limit).toBeVisible();
      await expect(increase).toBeDisabled();
      await guest.getByRole("button", { name: "加入清單" }).click();
      await expect(guest.getByRole("alert").filter({ hasText: "每項商品的數量必須是 1 到 9,999 的整數。" }).first()).toBeVisible();
      await guest.getByRole("button", { name: "減少 飯糰 單一規格" }).click();
      await expect(limit).toHaveCount(0);
      await increase.click();
      expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await guest.getByLabel("姓名 *", { exact: true }).fill(member);
      await guest.getByLabel("電子郵件", { exact: true }).fill("guest@example.test");
      await guest.getByRole("button", { name: `確認並送出 ${formatTwd(499_950)}` }).click();
      await expect(guest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
      orders.push(await guest.getByLabel("專屬訂單管理連結").inputValue());
    }
    const total = page.getByRole("row", { name: /^合計/ });
    await page.reload();
    await expect(total).toContainText(formatTwd(999_900));

    for (const order of orders) await storeQuantity(order, 99_999_999_999_999);
    await page.reload();
    await expect(page.getByRole("heading", { name: information["團購名稱 *"] })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "訂單的數量或金額過大，無法加總。" })).toBeVisible();
    await expect(page.getByText("無法計算", { exact: true })).toBeVisible();
    await expect(page.getByRole("article").filter({ hasText: formatTwd(4_999_999_999_999_950) })).toHaveCount(2);
    await expect(page.getByRole("button", { name: "匯出採購彙整 CSV" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "匯出訂單明細 CSV" })).toBeEnabled();

    await guest.goto(orders[0]);
    await guest.getByRole("button", { name: "修改訂單" }).click();
    await expect(quantity).toHaveValue("99999999999999");
    await expect(increase).toBeDisabled();
    await quantity.fill("3");
    await guest.getByRole("button", { name: "儲存修改" }).click();
    await expect(guest.getByText("訂單已更新，金額依商品資料重新計算。", { exact: true })).toBeVisible();
    await page.reload();
    await expect(total).toContainText(formatTwd(5_000_000_000_000_100));
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
