import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { toTaiwanDateTimeInput, formatTwd } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";

test("US-02–US-13: draft, CSV, publish, guest order, edit, export and close", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const groupName = `驗收團購-${randomUUID()}`;
  const memberName = "隔離測試團員";
  const memberEmail = "guest@example.test";
  const deadline = toTaiwanDateTimeInput({
    toDate: () => new Date(Date.now() + 86_400_000),
    toMillis: () => Date.now() + 86_400_000,
  });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guest = await guestContext.newPage();
  const pageErrors: string[] = [];
  for (const browserPage of [page, guest]) {
    browserPage.on("pageerror", (error) => pageErrors.push(error.name));
    browserPage.on("console", (message) => {
      if (message.type() === "error" && /hydration/i.test(message.text())) pageErrors.push("hydration");
    });
  }

  try {
    await test.step("US-02: create and persist an isolated draft", async () => {
      await registerOrganizer(page, "生命週期測試團長");
      await page.getByRole("button", { name: "＋ 建立團購" }).click();
      await expect(page.getByRole("heading", { name: "團購資訊" })).toBeVisible();
      await page.getByLabel("團購名稱 *", { exact: true }).fill(groupName);
      await page.getByLabel("團購說明 *", { exact: true }).fill("測試商品說明");
      await page.getByLabel("截止時間（台灣時間）*").fill(deadline);
      await page.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
      await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("organizer@example.test");
      await page.getByRole("button", { name: "儲存資料" }).click();
      await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toHaveValue(groupName);
      await expect(page.getByLabel("截止時間（台灣時間）*")).toHaveValue(deadline);
      await expect(page.getByLabel("團購說明 *", { exact: true })).toHaveValue("測試商品說明");
      await expect(page.getByLabel("取貨方式 *", { exact: true })).toHaveValue("測試取貨站");
      await expect(page.getByLabel("團長聯絡資訊 *", { exact: true })).toHaveValue("organizer@example.test");
      const publicUrl = page.url().replace("/groups/", "/g/");
      await guest.goto(publicUrl);
      await expect(guest.getByRole("heading", { name: "目前無法查看這個團購" })).toBeVisible();
      await page.getByRole("button", { name: "發布團購" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toBeVisible();
      await expect(page.getByRole("button", { name: "發布團購" })).toBeVisible();
      await guest.reload();
      await expect(guest.getByRole("heading", { name: "目前無法查看這個團購" })).toBeVisible();
    });

    await test.step("US-03/US-13: product validation, CSV preview and persistent import", async () => {
      await page.getByLabel("商品名稱 *").fill("紅茶");
      await page.getByLabel("規格名稱").fill("大杯");
      await page.getByLabel("售價（元）").fill("80");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "編輯", exact: true }).click();
      await page.getByLabel("售價（元）").fill("90");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.getByText("商品已儲存。", { exact: true })).toBeVisible();
      const templatePromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "下載 CSV 範本" }).click();
      const template = await templatePromise;
      const templatePath = await template.path();
      expect(await readFile(templatePath, "utf8")).toBe("\uFEFF商品名稱,規格名稱,價格\r\n紅茶,大杯,80\r\n紅茶,小杯,60");
      const csv = page.getByLabel("上傳商品 CSV");
      await csv.setInputFiles({ name: "invalid.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱,價格\n綠茶,大杯,\n") });
      await expect(page.getByText("第 2 列／價格：價格必須是大於或等於零的整數。")).toBeVisible();
      await expect(page.getByRole("button", { name: "確認匯入" })).toHaveCount(0);
      await csv.setInputFiles({ name: "valid.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱,價格\n綠茶,大杯,50\n綠茶,小杯,30") });
      await expect(page.getByText("預覽：1 項商品、2 個規格")).toBeVisible();
      await expect(page.getByRole("heading", { name: "綠茶", exact: true })).toHaveCount(0);
      // A reload drops only the unconfirmed preview; the database has no new product.
      await page.reload();
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "綠茶", exact: true })).toHaveCount(0);
      await csv.setInputFiles({ name: "valid.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱,價格\n綠茶,大杯,50\n綠茶,小杯,30") });
      await page.getByRole("button", { name: "確認匯入" }).click();
      await expect(page.getByRole("heading", { name: "綠茶", exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "綠茶", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toBeVisible();
      await csv.setInputFiles({ name: "duplicate.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱,價格\n綠茶,新規格,100") });
      await page.getByRole("button", { name: "確認匯入" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("商品名稱已存在");
      await page.reload();
      await expect(page.getByRole("heading", { name: "綠茶", exact: true })).toBeVisible();
      await expect(page.getByText("新規格", { exact: true })).toHaveCount(0);
    });

    const publicUrl = page.url().replace("/groups/", "/g/");
    await test.step("US-04–US-07: publish and submit an anonymous order from mobile", async () => {
      await page.getByRole("button", { name: "發布團購" }).click();
      await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toBeDisabled();
      await expect(page.getByText("目前沒有有效訂單。")).toBeVisible();
      await page.getByRole("button", { name: "複製團購連結" }).click();
      await expect(page.getByLabel("團購分享連結")).toHaveValue(publicUrl);
      await guest.goto(publicUrl);
      await expect(guest.getByRole("heading", { name: groupName })).toBeVisible();
      await expect(guest.getByText("測試取貨站", { exact: true })).toBeVisible();
      await expect(guest.getByText("測試商品說明", { exact: true })).toBeVisible();
      await expect(guest.getByText("organizer@example.test", { exact: true })).toBeVisible();
      expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const tea = guest.getByRole("article").filter({ has: guest.getByRole("heading", { name: "紅茶", exact: true }) });
      await expect(guest.getByRole("button", { name: /^確認並送出/ })).toBeDisabled();
      await tea.getByRole("button", { name: "加入清單" }).click();
      await tea.getByRole("button", { name: "加入清單" }).click();
      await expect(guest.getByRole("spinbutton", { name: "數量" })).toHaveValue("2");
      await guest.getByLabel("姓名 *", { exact: true }).fill(memberName);
      await guest.getByLabel("電子郵件", { exact: true }).fill(memberEmail);
      await guest.getByLabel("備註（選填）").fill("請在測試取貨站領取");
      await guest.getByRole("button", { name: `確認並送出 ${formatTwd(180)}` }).click();
      await expect(guest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
      await expect(guest.getByText(/持有連結即可查看、修改或取消/)).toBeVisible();
      const managementUrl = await guest.getByLabel("專屬訂單管理連結").inputValue();
      // The generated emulator-only bearer URL stays in memory, not in attachments.
      await guest.goto(managementUrl);
      await expect(guest.getByRole("heading", { name: "訂購明細" })).toBeVisible();
      await expect(guest.getByText(memberName, { exact: true })).toBeVisible();
      await expect(guest.getByText(formatTwd(180), { exact: true }).last()).toBeVisible();
    });

    await test.step("US-08/US-09/US-11: edit and reconcile order totals and exported data", async () => {
      await guest.getByRole("button", { name: "修改訂單" }).click();
      await guest.getByRole("spinbutton", { name: "數量" }).fill("3");
      await guest.getByRole("button", { name: "儲存修改" }).click();
      await expect(guest.getByText(formatTwd(270), { exact: true }).last()).toBeVisible();
      await guest.reload();
      await expect(guest.getByText(formatTwd(270), { exact: true }).last()).toBeVisible();
      await page.reload();
      const order = page.getByRole("article").filter({ hasText: memberName });
      await expect(order).toContainText(formatTwd(270));
      await order.getByText("查看聯絡資料與明細").click();
      await expect(order).toContainText("紅茶／大杯 × 3");
      await expect(order).toContainText(memberEmail);
      await expect(order).toContainText("請在測試取貨站領取");
      await page.getByLabel("搜尋姓名或訂單編號").fill("不存在的團員");
      await expect(page.getByText("目前沒有符合條件的訂單。")).toBeVisible();
      await page.getByLabel("搜尋姓名或訂單編號").fill(memberName);
      await expect(order).toBeVisible();
      await page.getByLabel("搜尋姓名或訂單編號").fill("");
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "匯出採購彙整 CSV" }).click();
      const download = await downloadPromise;
      const csvText = await readFile(await download.path(), "utf8");
      expect(csvText).toBe('\uFEFF"商品","規格","數量","單價（元）","小計（元）"\r\n"紅茶","大杯","3","90","270"\r\n"合計","","3","","270"');
      const orderDownloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "匯出訂單明細 CSV" }).click();
      const detail = await readFile(await (await orderDownloadPromise).path(), "utf8");
      expect(detail).toContain('\uFEFF"訂單編號","姓名","電子郵件","電話","商品","規格","數量","單價（元）","小計（元）","訂單狀態","備註"');
      expect(detail).toContain(`"${memberName}","${memberEmail}","","紅茶","大杯","3","90","270","有效","請在測試取貨站領取"`);
      expect(detail).not.toContain("/orders/");
    });

    await test.step("US-07 AC07/US-08 AC04–AC05: reject an invalid link and cancel a separate order", async () => {
      const secondGuest = await guestContext.newPage();
      try {
        await secondGuest.goto(publicUrl.replace("/g/", "/orders/") + "/invalid-token");
        await expect(secondGuest.getByRole("heading", { name: "無法開啟訂單" })).toBeVisible();
        await secondGuest.goto(publicUrl);
        await secondGuest.getByRole("article").filter({ has: secondGuest.getByRole("heading", { name: "紅茶", exact: true }) }).getByRole("button", { name: "加入清單" }).click();
        await secondGuest.getByLabel("姓名 *", { exact: true }).fill("取消測試團員");
        await secondGuest.getByLabel("電子郵件", { exact: true }).fill("cancel@example.test");
        await secondGuest.getByRole("button", { name: `確認並送出 ${formatTwd(90)}` }).click();
        await expect(secondGuest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
        await secondGuest.goto(await secondGuest.getByLabel("專屬訂單管理連結").inputValue());
        await expect(secondGuest.getByRole("heading", { name: "訂購明細" })).toBeVisible();
        secondGuest.once("dialog", (dialog) => dialog.accept());
        await secondGuest.getByRole("button", { name: "取消訂單" }).click();
        await expect(secondGuest.getByText("此訂單已取消，保留作為紀錄，不列入採購統計。")).toBeVisible();
        await secondGuest.reload();
        await expect(secondGuest.getByRole("button", { name: "修改訂單" })).toHaveCount(0);
        await expect(secondGuest.getByText("此訂單已取消，保留作為紀錄，不列入採購統計。")).toBeVisible();
        await page.reload();
        await expect(page.getByRole("article").filter({ hasText: "取消測試團員" })).toContainText("已取消");
        await page.getByLabel("訂單狀態").selectOption("cancelled");
        await expect(page.getByRole("article").filter({ hasText: memberName })).toHaveCount(0);
        await expect(page.getByRole("article").filter({ hasText: "取消測試團員" })).toBeVisible();
        await page.getByLabel("訂單狀態").selectOption("all");
        const downloadPromise = page.waitForEvent("download");
        await page.getByRole("button", { name: "匯出採購彙整 CSV" }).click();
        expect(await readFile(await (await downloadPromise).path(), "utf8")).toContain('"合計","","3","","270"');
      } finally {
        await secondGuest.close();
      }
    });

    await test.step("US-10/US-12: close and update public vendor status", async () => {
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.getByRole("button", { name: "提前結單" }).click();
      await expect(page.getByRole("button", { name: "提前結單" })).toBeVisible();
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "提前結單" }).click();
      await expect(page.getByText("團購已結單。", { exact: true })).toBeVisible();
      await guest.reload();
      await expect(guest.getByRole("button", { name: "修改訂單" })).toHaveCount(0);
      await expect(guest.getByText("已截止，只能查看訂單，無法再修改或取消。")).toBeVisible();
      await page.getByLabel("預計到貨時間").fill("下週三");
      await page.getByLabel("到貨及取貨說明").fill("測試進度：店家已確認");
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "確認已向店家下單" }).click();
      await expect(page.getByText("團購進度已更新。", { exact: true })).toBeVisible();
      await guest.reload();
      await expect(guest.getByText("測試進度：店家已確認", { exact: true })).toBeVisible();
      await expect(guest.getByText(formatTwd(270), { exact: true }).last()).toBeVisible();
      await guest.goto(publicUrl);
      await expect(guest.getByText("測試進度：店家已確認", { exact: true })).toBeVisible();
      await expect(guest.getByText(memberName, { exact: true })).toHaveCount(0);
      await expect(guest.getByText(memberEmail, { exact: true })).toHaveCount(0);
      await expect(guest.getByRole("button", { name: "已截止，停止收單" })).toBeDisabled();
      await page.getByLabel("到貨及取貨說明").fill("測試進度：可以取貨");
      await page.getByRole("button", { name: "儲存進度" }).click();
      await expect(page.getByText("團購進度已更新。", { exact: true })).toBeVisible();
      await guest.reload();
      await expect(guest.getByText("測試進度：可以取貨", { exact: true })).toBeVisible();
    });
    expect(pageErrors).toEqual([]);
  } finally {
    await guestContext.close();
  }
});
