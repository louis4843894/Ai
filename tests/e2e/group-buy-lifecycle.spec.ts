import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Route } from "@playwright/test";
import { toTaiwanDateTimeInput, formatTwd, formatTaiwanDate } from "../../lib/group-buy-domain";
import { registerOrganizer } from "./organizer-fixture";
import { attachExistingPhoto, fixtureImageUrl } from "./product-photo-fixture";

const fixturePng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5FuQAAAABJRU5ErkJggg==", "base64");
const serveFixturePhoto = (route: Route) => route.fulfill({ contentType: "image/png", body: fixturePng });

test("US-02–US-13: draft, CSV, publish, guest order, edit, export and close", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const groupName = `驗收團購-${randomUUID()}`;
  const memberName = "隔離測試團員";
  const memberEmail = "guest@example.test";
  const deadlineMs = Math.floor((Date.now() + 86_400_000) / 60_000) * 60_000;
  const deadlineTime = { toDate: () => new Date(deadlineMs), toMillis: () => deadlineMs };
  const deadline = toTaiwanDateTimeInput(deadlineTime);
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  for (const context of [page.context(), guestContext]) {
    await context.route(fixtureImageUrl, serveFixturePhoto);
  }
  const guest = await guestContext.newPage();
  const pageErrors: string[] = [];
  let ownerEmail = "";
  for (const browserPage of [page, guest]) {
    browserPage.on("pageerror", (error) => pageErrors.push(error.name));
    browserPage.on("console", (message) => {
      if (message.type() === "error" && /hydration/i.test(message.text())) pageErrors.push("hydration");
    });
  }

  try {
    await test.step("US-02: create and persist an isolated draft", async () => {
      ownerEmail = await registerOrganizer(page, "生命週期測試團長");
      await page.getByRole("button", { name: "＋ 建立團購" }).click();
      await expect(page.getByRole("heading", { name: "團購資訊" })).toBeVisible();
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toHaveAttribute("required", "");
      await expect(page.getByLabel("截止時間（台灣時間）*")).toHaveAttribute("required", "");
      await page.getByLabel("團購名稱 *", { exact: true }).fill(groupName);
      await page.getByLabel("團購說明 *", { exact: true }).fill("測試商品說明");
      await page.getByLabel("取貨方式 *", { exact: true }).fill("測試取貨站");
      await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("organizer@example.test");
      const past = toTaiwanDateTimeInput({ toDate: () => new Date(Date.now() - 86_400_000), toMillis: () => Date.now() - 86_400_000 });
      await page.getByLabel("截止時間（台灣時間）*").fill(past);
      await page.getByRole("button", { name: "儲存資料" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("截止時間");
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toHaveValue(groupName);
      await expect(page.getByLabel("團購說明 *", { exact: true })).toHaveValue("測試商品說明");
      await expect(page.getByLabel("取貨方式 *", { exact: true })).toHaveValue("測試取貨站");
      await expect(page.getByLabel("團長聯絡資訊 *", { exact: true })).toHaveValue("organizer@example.test");
      await expect(page.getByLabel("截止時間（台灣時間）*")).toHaveValue(past);
      await page.getByLabel("截止時間（台灣時間）*").fill(deadline);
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
      await page.getByLabel("商品名稱 *").fill(" ");
      await expect(page.getByRole("button", { name: "刪除規格 1" })).toBeDisabled();
      await expect(page.getByLabel("規格名稱")).toHaveValue("單一規格");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("商品名稱");
      await page.getByLabel("商品名稱 *").fill("紅茶");
      await page.getByLabel("商品說明", { exact: true }).fill("隔離圖片測試商品說明");
      await page.getByLabel("規格名稱").fill("大杯");
      await page.getByLabel("售價（元）").fill("80");
      await page.getByRole("button", { name: "＋ 新增規格" }).click();
      await page.locator("#variant-name-0").fill("Large");
      await page.locator("#variant-name-1").fill(" large ");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("重複");
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "刪除規格 2" }).click();
      await page.getByLabel("規格名稱").fill("大杯");
      await page.getByLabel("售價（元）").fill("-1");
      await page.getByRole("button", { name: "儲存商品" }).click();
      expect(await page.getByLabel("售價（元）").evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true);
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      await page.getByLabel("售價（元）").fill("1.5");
      await page.getByRole("button", { name: "儲存商品" }).click();
      expect(await page.getByLabel("售價（元）").evaluate((input: HTMLInputElement) => input.validity.stepMismatch)).toBe(true);
      await page.getByLabel("售價（元）").fill("9007199254740992");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("價格須為大於或等於零的整數");
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      await page.getByLabel("售價（元）").fill("80");
      const image = page.getByLabel("或上傳圖片（JPEG／PNG／WebP，5 MB 以內）");
      await image.setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid image") });
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText(/JPEG|PNG|WebP/);
      await expect(page.getByLabel("商品名稱 *")).toHaveValue("紅茶");
      await expect(page.getByLabel("售價（元）")).toHaveValue("80");
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      await image.setInputFiles({ name: "oversized.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText(/5\s*MB/);
      await expect(page.getByLabel("商品名稱 *")).toHaveValue("紅茶");
      await image.setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("圖片檔案不可為空白");
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      const storageUrl = /^http:\/\/127\.0\.0\.1:9199\/v0\/b\/demo-group-buy\.appspot\.com\/o/;
      // The upload and cleanup use the actual Storage Emulator. Only the metadata read is forced to fail.
      await page.route(storageUrl, (route) => route.request().method() === "GET" ? route.fulfill({
        status: 403,
        headers: { "access-control-allow-origin": "http://127.0.0.1:3100" },
        json: { error: { code: 403, message: "Isolated metadata read failure" } },
      }) : route.continue());
      try {
        await image.setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: fixturePng });
        const cleanup = page.waitForResponse((response) => storageUrl.test(response.url()) && response.request().method() === "DELETE");
        await page.getByRole("button", { name: "儲存商品" }).click();
        expect((await cleanup).ok()).toBe(true);
        await expect(page.locator("p.notice-error[role=alert]")).toContainText("storage/unauthorized");
        await expect(page.getByLabel("商品名稱 *")).toHaveValue("紅茶");
        await expect(page.getByLabel("商品說明", { exact: true })).toHaveValue("隔離圖片測試商品說明");
        await expect(page.getByLabel("規格名稱")).toHaveValue("大杯");
        await expect(page.getByLabel("售價（元）")).toHaveValue("80");
        await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      } finally {
        await page.unroute(storageUrl);
      }
      // A successful emulator upload returns HTTP. Firestore rejects this URL and the temporary file is removed.
      await image.setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: fixturePng });
      const [metadata, removed] = await Promise.all([
        page.waitForResponse((response) => storageUrl.test(response.url()) && response.request().method() === "GET"),
        page.waitForResponse((response) => storageUrl.test(response.url()) && response.request().method() === "DELETE"),
        page.getByRole("button", { name: "儲存商品" }).click(),
      ]);
      expect(metadata.ok()).toBe(true);
      expect(removed.ok()).toBe(true);
      expect(new URL(removed.url()).pathname).toBe(new URL(metadata.url()).pathname);
      await expect(page.locator("p.notice-error[role=alert]")).toBeVisible();
      await expect(page.getByLabel("商品名稱 *")).toHaveValue("紅茶");
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toHaveCount(0);
      await image.setInputFiles([]);
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "編輯", exact: true }).click();
      await image.setInputFiles({ name: "cancelled.png", mimeType: "image/png", buffer: fixturePng });
      await expect(image).toHaveValue(/cancelled\.png$/);
      await page.getByRole("button", { name: "取消編輯" }).click();
      await expect(image).toHaveValue("");
      await page.getByRole("button", { name: "編輯", exact: true }).click();
      await expect(image).toHaveValue("");
      await page.getByLabel("售價（元）").fill("90");
      await page.getByRole("button", { name: "儲存商品" }).click();
      await expect(page.getByText("商品已儲存。", { exact: true })).toBeVisible();
      await page.getByLabel("商品名稱 *").fill("免費試用品");
      await page.getByLabel("售價（元）").fill("0");
      await page.getByRole("button", { name: "儲存商品" }).click();
      const freeProduct = page.getByRole("heading", { name: "免費試用品", exact: true });
      await expect(freeProduct).toBeVisible();
      const freeRow = freeProduct.locator("../..");
      await expect(freeRow.getByText(`單一規格 ${formatTwd(0)}`, { exact: false })).toBeVisible();
      page.once("dialog", (dialog) => dialog.accept());
      await freeRow.getByRole("button", { name: "刪除", exact: true }).click();
      await expect(freeProduct).toHaveCount(0);
      const templatePromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "下載 CSV 範本" }).click();
      const template = await templatePromise;
      const templatePath = await template.path();
      expect(await readFile(templatePath, "utf8")).toBe("\uFEFF商品名稱,規格名稱,價格\r\n紅茶,大杯,80\r\n紅茶,小杯,60");
      const csv = page.getByLabel("上傳商品 CSV");
      await csv.setInputFiles({ name: "empty.csv", mimeType: "text/csv", buffer: Buffer.alloc(0) });
      await expect(page.getByText(/沒有資料列/)).toBeVisible();
      await csv.setInputFiles({ name: "missing-column.csv", mimeType: "text/csv", buffer: Buffer.from("商品名稱,規格名稱\n紅茶,大杯") });
      await expect(page.getByText(/欄位必須依序/)).toBeVisible();
      await csv.setInputFiles({ name: "broken-quote.csv", mimeType: "text/csv", buffer: Buffer.from('商品名稱,規格名稱,價格\n"無效引號') });
      await expect(page.getByText(/引號未正確結束/)).toBeVisible();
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
    let firstOrderNumber = "";
    let firstManagementUrl = "";
    await test.step("US-04–US-07: publish and submit an anonymous order from mobile", async () => {
      await attachExistingPhoto(ownerEmail, publicUrl.split("/").at(-1)!, "紅茶");
      await page.reload();
      await expect(page.getByRole("heading", { name: "紅茶", exact: true })).toBeVisible();
      await page.getByLabel("團購說明 *", { exact: true }).fill("");
      await page.getByRole("button", { name: "發布團購" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("說明");
      await page.getByLabel("團購說明 *", { exact: true }).fill("測試商品說明");
      const pastMs = deadlineMs - 172_800_000;
      await page.getByLabel("截止時間（台灣時間）*").fill(toTaiwanDateTimeInput({ toDate: () => new Date(pastMs), toMillis: () => pastMs }));
      await page.getByRole("button", { name: "發布團購" }).click();
      await expect(page.locator("p.notice-error[role=alert]")).toContainText("截止時間必須晚於現在");
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toBeEditable();
      await page.getByLabel("截止時間（台灣時間）*").fill(deadline);
      await page.getByRole("button", { name: "發布團購" }).click();
      await expect(page.getByText("團購已發布，分享連結可以開始收單。", { exact: true })).toBeVisible();
      await expect(page.getByLabel("團購名稱 *", { exact: true })).toBeDisabled();
      await expect(page.getByText("目前沒有有效訂單。")).toBeVisible();
      const overview = page.getByRole("heading", { name: "訂單概況" }).locator("..");
      await expect(overview.getByText("暫定統計；已取消訂單不計入。")).toBeVisible();
      await expect(overview.getByText(formatTwd(0), { exact: true })).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: { writeText: async () => { throw new DOMException("Clipboard denied", "NotAllowedError"); } },
        });
      });
      await page.getByRole("button", { name: "複製團購連結" }).click();
      await expect(page.getByLabel("團購分享連結")).toHaveValue(publicUrl);
      await expect(page.getByText("無法自動複製，請手動選取下方連結。")).toBeVisible();
      await expect(page.getByText("分享連結已複製。", { exact: true })).toHaveCount(0);
      await guest.goto(new URL(`/g/missing-${randomUUID()}`, publicUrl).href);
      await expect(guest.getByRole("heading", { name: "目前無法查看這個團購" })).toBeVisible();
      await guest.goto(publicUrl);
      await expect(guest.getByRole("heading", { name: groupName })).toBeVisible();
      await expect(guest.getByText("測試取貨站", { exact: true })).toBeVisible();
      await expect(guest.getByText("測試商品說明", { exact: true })).toBeVisible();
      await expect(guest.getByText("organizer@example.test", { exact: true })).toBeVisible();
      await expect(guest.getByText(formatTaiwanDate(deadlineTime), { exact: true })).toBeVisible();
      await expect(guest.getByText("開放登記", { exact: true })).toBeVisible();
      await page.getByLabel("團購說明 *", { exact: true }).fill("發布後更新說明");
      await page.getByLabel("取貨方式 *", { exact: true }).fill("發布後更新取貨站");
      await page.getByLabel("團長聯絡資訊 *", { exact: true }).fill("updated@example.test");
      await page.getByRole("button", { name: "儲存資料" }).click();
      await expect(page.getByText("團購資料已儲存。", { exact: true })).toBeVisible();
      await guest.reload();
      for (const value of ["發布後更新說明", "發布後更新取貨站", "updated@example.test", formatTaiwanDate(deadlineTime)]) {
        await expect(guest.getByText(value, { exact: true })).toBeVisible();
      }
      expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const tea = guest.getByRole("article").filter({ has: guest.getByRole("heading", { name: "紅茶", exact: true }) });
      const teaImage = tea.getByRole("img", { name: "紅茶" });
      await expect(teaImage).toBeVisible();
      await expect.poll(() => teaImage.evaluate((item: HTMLImageElement) => item.complete && item.naturalWidth > 0)).toBe(true);
      await expect(tea.getByText("隔離圖片測試商品說明", { exact: true })).toBeVisible();
      await expect(tea.getByRole("option", { name: `大杯 — ${formatTwd(90)}` })).toBeAttached();
      const greenTea = guest.getByRole("article").filter({ has: guest.getByRole("heading", { name: "綠茶", exact: true }) });
      await expect(greenTea.getByText("🧺", { exact: true })).toBeVisible();
      await expect(greenTea.getByRole("img")).toHaveCount(0);
      await expect(guest.getByRole("button", { name: /^確認並送出/ })).toBeDisabled();
      await guest.getByLabel("姓名 *", { exact: true }).fill(memberName);
      await guest.getByLabel("電子郵件", { exact: true }).fill(memberEmail);
      await guest.locator("form").evaluate((form) => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
      await expect(guest.getByRole("alert").filter({ hasText: "請先選擇至少一項商品" }).first()).toBeVisible();
      await page.reload();
      await expect(page.getByText("目前沒有有效訂單。")).toBeVisible();
      await expect(page.getByRole("button", { name: "匯出訂單明細 CSV" })).toBeDisabled();
      await guest.getByLabel("電子郵件", { exact: true }).fill("");
      await tea.getByRole("button", { name: "加入清單" }).click();
      await tea.getByRole("button", { name: "加入清單" }).click();
      await expect(guest.getByRole("spinbutton", { name: "數量" })).toHaveValue("2");
      const cart = guest.getByRole("heading", { name: "我的選購清單" }).locator("../..").locator("..");
      await expect(cart.getByText("紅茶", { exact: true })).toBeVisible();
      await expect(cart.getByText(`大杯 · ${formatTwd(90)}／份`, { exact: true })).toBeVisible();
      await expect(cart.getByText(formatTwd(180), { exact: true })).toHaveCount(2);
      await guest.getByRole("spinbutton", { name: "數量" }).fill("0");
      await expect(guest.getByRole("spinbutton", { name: "數量" })).toHaveValue("2");
      await guest.getByRole("spinbutton", { name: "數量" }).fill("1.5");
      await expect(guest.getByRole("spinbutton", { name: "數量" })).toHaveValue("2");
      await guest.getByRole("button", { name: "移除 紅茶" }).click();
      await expect(guest.getByRole("button", { name: /^確認並送出/ })).toBeDisabled();
      await tea.getByRole("button", { name: "加入清單" }).click();
      await guest.getByRole("spinbutton", { name: "數量" }).fill("2");
      await guest.getByLabel("姓名 *", { exact: true }).fill(memberName);
      await guest.getByRole("button", { name: `確認並送出 ${formatTwd(180)}` }).click();
      await expect(guest.getByRole("alert").filter({ hasText: "請至少填寫電子郵件或電話" }).first()).toBeVisible();
      await expect(guest.getByLabel("姓名 *", { exact: true })).toHaveValue(memberName);
      await guest.getByLabel("電子郵件", { exact: true }).fill(memberEmail);
      await guest.getByLabel("備註（選填）").fill("請在測試取貨站領取");
      await guest.getByRole("button", { name: `確認並送出 ${formatTwd(180)}` }).click();
      await expect(guest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
      await expect(guest.getByText(/持有連結即可查看、修改或取消/)).toBeVisible();
      const orderNumberLabel = guest.getByText(/訂單編號：/).locator("strong");
      await expect(orderNumberLabel).toHaveText(/^GB-[A-F0-9]{32}$/);
      firstOrderNumber = await orderNumberLabel.innerText();
      const managementUrl = await guest.getByLabel("專屬訂單管理連結").inputValue();
      firstManagementUrl = managementUrl;
      // The generated emulator-only bearer URL stays in memory, not in attachments.
      const groupId = publicUrl.split("/").at(-1)!;
      const token = managementUrl.split("/").at(-1)!;
      await guest.goto(publicUrl);
      await guest.evaluate(({ groupId, token }) => sessionStorage.setItem(`group-buy-order-submission:${groupId}`, token), { groupId, token });
      await tea.getByRole("button", { name: "加入清單" }).click();
      await tea.getByRole("button", { name: "加入清單" }).click();
      await guest.getByLabel("姓名 *", { exact: true }).fill(memberName);
      await guest.getByLabel("電子郵件", { exact: true }).fill(memberEmail);
      await guest.getByRole("button", { name: `確認並送出 ${formatTwd(180)}` }).click();
      await expect(guest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
      expect(await guest.getByLabel("專屬訂單管理連結").inputValue() === managementUrl).toBe(true);
      await guest.goto(managementUrl);
      await expect(guest.getByRole("heading", { name: "訂購明細" })).toBeVisible();
      await expect(guest.getByText(memberName, { exact: true })).toBeVisible();
      await expect(guest.getByText(formatTwd(180), { exact: true }).last()).toBeVisible();
    });

    await test.step("US-05 AC03 / US-06 AC06: a page open before deadline disables ordering after deadline without reload", async () => {
      const expiringContext = await browser.newContext();
      try {
        await expiringContext.route(fixtureImageUrl, serveFixturePhoto);
        const expiring = await expiringContext.newPage();
        await expiring.clock.install({ time: new Date(deadlineMs - 30_000) });
        await expiring.goto(publicUrl);
        const tea = expiring.getByRole("article").filter({ has: expiring.getByRole("heading", { name: "紅茶", exact: true }) });
        await expect(expiring.getByText("開放登記", { exact: true })).toBeVisible();
        await tea.getByRole("button", { name: "加入清單" }).click();
        await expect(expiring.getByRole("button", { name: `確認並送出 ${formatTwd(90)}` })).toBeEnabled();
        await expiring.clock.fastForward(45_000);
        await expect(expiring.getByRole("button", { name: "已截止，停止收單" })).toBeDisabled();
        await expect(expiring.getByText("已截止", { exact: true })).toBeVisible();
        await expiring.locator("form").evaluate((form) => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
        await expect(expiring.getByRole("alert").filter({ hasText: "團購已截止，無法送出訂單" }).first()).toBeVisible();
        await expiring.reload();
        await expect(expiring.getByRole("button", { name: "已截止，停止收單" })).toBeDisabled();
      } finally {
        await expiringContext.close();
      }
    });

    await test.step("US-08/US-09/US-11: edit and reconcile order totals and exported data", async () => {
      const stale = await guestContext.newPage();
      try {
        await stale.goto(firstManagementUrl);
        await stale.getByRole("button", { name: "修改訂單" }).click();
        await stale.getByRole("spinbutton", { name: "數量" }).fill("4");
        await guest.getByRole("button", { name: "修改訂單" }).click();
        await guest.getByRole("spinbutton", { name: "數量" }).fill("3");
        await guest.getByRole("button", { name: "儲存修改" }).click();
        await expect(guest.getByText("訂單已更新，金額依商品資料重新計算。", { exact: true })).toBeVisible();
        await stale.getByRole("button", { name: "儲存修改" }).click();
        await expect(stale.getByRole("alert").filter({ hasText: "請重新載入後再修改" })).toBeVisible();
      } finally {
        await stale.close();
      }
      await expect(guest.getByText(formatTwd(270), { exact: true }).last()).toBeVisible();
      await guest.reload();
      await expect(guest.getByText(formatTwd(270), { exact: true }).last()).toBeVisible();
      await page.reload();
      const order = page.getByRole("article").filter({ hasText: memberName });
      await expect(order).toContainText(formatTwd(270));
      await expect(order).toHaveCount(1);
      await expect(order.getByText(firstOrderNumber, { exact: true })).toBeVisible();
      await expect(order.getByText(/^更新：.+/)).toBeVisible();
      await expect(order.getByText("有效", { exact: true })).toBeVisible();
      const summary = page.getByRole("table").getByRole("row").filter({ hasText: "紅茶" });
      await expect(summary.getByRole("cell")).toHaveText([`紅茶大杯 · ${formatTwd(90)}／份`, "3", formatTwd(270)]);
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
        const cancelledUrl = secondGuest.url();
        await secondGuest.goto(publicUrl);
        await secondGuest.getByRole("article").filter({ has: secondGuest.getByRole("heading", { name: "紅茶", exact: true }) }).getByRole("button", { name: "加入清單" }).click();
        await secondGuest.getByLabel("姓名 *", { exact: true }).fill("取消後重訂測試團員");
        await secondGuest.getByLabel("電子郵件", { exact: true }).fill("cancel@example.test");
        await secondGuest.getByRole("button", { name: `確認並送出 ${formatTwd(90)}` }).click();
        await expect(secondGuest.getByRole("heading", { name: "謝謝你一起團購！" })).toBeVisible();
        const replacementUrl = await secondGuest.getByLabel("專屬訂單管理連結").inputValue();
        expect(replacementUrl === cancelledUrl).toBe(false);
        await secondGuest.goto(replacementUrl);
        await expect(secondGuest.getByText("有效訂單", { exact: true })).toBeVisible();
        secondGuest.once("dialog", (dialog) => dialog.accept());
        await secondGuest.getByRole("button", { name: "取消訂單" }).click();
        await expect(secondGuest.getByText("此訂單已取消，保留作為紀錄，不列入採購統計。")).toBeVisible();
        await page.reload();
        await expect(page.getByRole("article").filter({ hasText: "取消測試團員" })).toContainText("已取消");
        const overview = page.getByRole("heading", { name: "訂單概況" }).locator("..");
        await expect(overview.getByText("有效訂單", { exact: true }).locator("..").getByText("1", { exact: true })).toBeVisible();
        await expect(overview.getByText("有效總額", { exact: true }).locator("..").getByText(formatTwd(270), { exact: true })).toBeVisible();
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
      const stalePublic = await guestContext.newPage();
      await stalePublic.goto(publicUrl);
      const staleTea = stalePublic.getByRole("article").filter({ has: stalePublic.getByRole("heading", { name: "紅茶", exact: true }) });
      await staleTea.getByRole("button", { name: "加入清單" }).click();
      await stalePublic.getByLabel("姓名 *", { exact: true }).fill("跨結單送出測試團員");
      await stalePublic.getByLabel("電子郵件", { exact: true }).fill("stale@example.test");
      await stalePublic.getByLabel("備註（選填）").fill("跨結單保留的備註");
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.getByRole("button", { name: "提前結單" }).click();
      await expect(page.getByRole("button", { name: "提前結單" })).toBeVisible();
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "提前結單" }).click();
      await expect(page.getByText("團購已結單。", { exact: true })).toBeVisible();
      await expect(page.getByText("已截止", { exact: true })).toBeVisible();
      await expect(page.getByText("最終統計；已取消訂單不計入。", { exact: true })).toBeVisible();
      await stalePublic.getByRole("button", { name: `確認並送出 ${formatTwd(90)}` }).click();
      await expect(stalePublic.getByRole("alert").filter({ hasText: "團購已截止，無法送出訂單" }).first()).toBeVisible();
      await expect(stalePublic.getByLabel("姓名 *", { exact: true })).toHaveValue("跨結單送出測試團員");
      await expect(stalePublic.getByLabel("電子郵件", { exact: true })).toHaveValue("stale@example.test");
      await expect(stalePublic.getByLabel("備註（選填）")).toHaveValue("跨結單保留的備註");
      await stalePublic.reload();
      await expect(stalePublic.getByRole("button", { name: "已截止，停止收單" })).toBeDisabled();
      await stalePublic.close();
      await page.reload();
      await expect(page.getByRole("article").filter({ hasText: "跨結單送出測試團員" })).toHaveCount(0);
      await guest.reload();
      await expect(guest.getByRole("button", { name: "修改訂單" })).toHaveCount(0);
      await expect(guest.getByText("已截止，只能查看訂單，無法再修改或取消。")).toBeVisible();
      const beforeProgress = page.waitForEvent("download");
      await page.getByRole("button", { name: "匯出訂單明細 CSV" }).click();
      const originalOrders = await readFile(await (await beforeProgress).path(), "utf8");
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
      const afterProgress = page.waitForEvent("download");
      await page.getByRole("button", { name: "匯出訂單明細 CSV" }).click();
      expect(await readFile(await (await afterProgress).path(), "utf8")).toBe(originalOrders);
    });
    expect(pageErrors).toEqual([]);
  } finally {
    await guestContext.close();
  }
});
