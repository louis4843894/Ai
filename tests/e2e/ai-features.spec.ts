import { expect, test } from "@playwright/test";
import { registerOrganizer } from "./organizer-fixture";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const photo = { name: "tea.png", mimeType: "image/png", buffer: png };

test("AI photo: verified login, missing-key message, reviewed suggestion and saved product", async ({ page, request, baseURL }) => {
  const anonymous = await request.post("/api/product-photo", { data: png, headers: { origin: baseURL!, "content-type": "image/png" } });
  expect(anonymous.status()).toBe(401);

  await registerOrganizer(page, "辨識團長");
  await page.getByRole("button", { name: "＋ 建立團購" }).click();
  const picker = page.getByLabel("用照片帶入商品資料（AI 辨識）");
  await picker.setInputFiles(photo);
  // Reaching the configuration error proves that the emulator token was accepted.
  await expect(page.getByText("網站尚未設定 AI 辨識，請自行填寫商品資料。")).toBeVisible();

  await page.route("**/api/product-photo", async (route) => {
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    expect(route.request().headers()["content-type"]).toBe("image/jpeg");
    await route.fulfill({ json: { name: "高山烏龍茶", description: "綠色茶葉罐", price: 350 } });
  });
  await picker.setInputFiles(photo);
  await expect(page.getByText("照片標價")).toBeVisible();
  await expect(page.getByLabel("商品名稱 *")).toHaveValue("");
  await page.getByRole("button", { name: "套用到表單" }).click();
  await expect(page.getByRole("img", { name: "商品圖片預覽" })).toBeVisible();
  await expect(page.getByLabel("商品名稱 *")).toHaveValue("高山烏龍茶");
  await expect(page.getByLabel("售價（元）")).toHaveValue("350");
  await page.getByRole("button", { name: "儲存商品" }).click();
  await expect(page.getByRole("heading", { name: "高山烏龍茶" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "高山烏龍茶" })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: "高山烏龍茶" }).locator("img")).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
});

test("AI support: missing-key message keeps the question, then answers on a phone without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "AI 客服" }).click();
  const question = page.getByLabel("輸入客服問題");
  await question.fill("怎麼取消訂單？");
  await page.getByRole("button", { name: "送出", exact: true }).click();
  await expect(page.getByText("網站尚未設定 AI 客服，請直接聯絡團長。")).toBeVisible();
  await expect(question).toHaveValue("怎麼取消訂單？");

  await page.route("**/api/support", (route) => route.fulfill({ json: { reply: "請在截止前用管理連結取消。" } }));
  await page.getByRole("button", { name: "送出", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("請在截止前用管理連結取消。");
  await expect(question).toHaveValue("");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press("Escape");
  const robot = page.getByRole("button", { name: "AI 客服" });
  await expect(robot).toBeVisible();
  await robot.click();
  await expect(page.getByRole("log")).toContainText("請在截止前用管理連結取消。");
  await page.getByRole("button", { name: "關閉客服" }).click();
  await expect(page.getByRole("log")).toHaveCount(0);
  await expect(robot).toBeVisible();
});
