import { expect, test, type Page } from "@playwright/test";
import { formatTwd } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

const phone = { width: 360, height: 780 };
const mapLink = `https://maps.example.test/${"place".repeat(40)}`;
const products = Array.from({ length: 10 }, (_, index) => `${index}${"ProductName".repeat(9)}`);

async function expectNoSidewaysScroll(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test("US-05 AC05 / US-07 AC03: a phone orders ten long-named products and no page scrolls sideways", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(phone);
  page.on("dialog", (dialog) => dialog.accept());
  await registerOrganizer(page, "W".repeat(50));
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  await page.getByLabel("團購名稱 *", { exact: true }).fill("W".repeat(100));
  for (const label of ["團購說明 *", "取貨方式 *", "團長聯絡資訊 *"]) await page.getByLabel(label, { exact: true }).fill(mapLink);
  const rows = products.map((name) => `${name},${"V".repeat(50)},100`);
  await page.getByLabel("上傳商品 CSV").setInputFiles({ name: "ten.csv", mimeType: "text/csv", buffer: Buffer.from(["商品名稱,規格名稱,價格", ...rows].join("\n")) });
  await expect(page.getByText("預覽：10 項商品、10 個規格")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "確認匯入" }).click();
  await expect(page.getByText("已匯入 10 項商品及 10 個規格。", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "預覽團購頁" }).click();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "發布團購" }).click();
  await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();

  const context = await browser.newContext({ viewport: phone });
  try {
    const guest = await context.newPage();
    await guest.goto(page.url().replace("/groups/", "/g/"));
    const add = guest.getByRole("button", { name: "加入清單" });
    await expect(add).toHaveCount(10);
    for (let index = 0; index < 10; index += 1) {
      await add.nth(index).click();
      // The cart is far below, so the card that was tapped has to show the result.
      await expect(guest.getByText("已選 1 份", { exact: true }).nth(index)).toBeInViewport();
    }
    await guest.getByLabel("姓名 *", { exact: true }).fill("N".repeat(80));
    await guest.getByLabel("電子郵件", { exact: true }).fill("guest@example");
    await guest.getByLabel("備註（選填）").fill(mapLink);
    const submit = guest.getByRole("button", { name: `確認並送出 ${formatTwd(1_000)}` });
    await submit.click();
    await expect(guest.getByRole("alert").filter({ hasText: "電子郵件格式不正確" }).first()).toBeVisible();
    await expectNoSidewaysScroll(guest);
    await guest.getByLabel("電子郵件", { exact: true }).fill(`${"e".repeat(60)}@${"d".repeat(60)}.example.test`);
    await submit.click();
    await expect(guest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
    for (const name of products) await expect(guest.getByText(name, { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(guest);

    await guest.goto(await guest.getByLabel("專屬訂單管理連結").inputValue());
    await expect(guest.getByText(formatTwd(1_000), { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(guest);
    await guest.getByRole("button", { name: "修改訂單" }).click();
    await guest.getByRole("button", { name: "移除", exact: true }).first().click();
    const quantity = guest.getByRole("spinbutton", { name: "數量" });
    await expect(quantity).toHaveCount(9);
    await quantity.first().fill("3");
    await expectNoSidewaysScroll(guest);
    await guest.getByRole("button", { name: "儲存修改" }).click();
    await expect(guest.getByText("訂單已更新，金額依商品資料重新計算。", { exact: true })).toBeVisible();
    await expect(guest.getByText(formatTwd(1_100), { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }

  await page.reload();
  await expect(page.getByRole("row")).toHaveCount(11);
  await expect(page.getByRole("row", { name: `合計 11 ${formatTwd(1_100)}` })).toBeVisible();
  await page.getByText("查看聯絡資料與明細").click();
  await expectNoSidewaysScroll(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "隱藏", exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
