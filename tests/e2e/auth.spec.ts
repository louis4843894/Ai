import { expect, test } from "@playwright/test";
import { registerOrganizer, testPassword } from "./organizer-fixture";

test("US-01 AC02/AC03: email registration, profile persistence, sign-out and login retry", async ({ page }) => {
  const email = await registerOrganizer(page, "測試團長");
  await page.getByLabel("顯示名稱", { exact: true }).fill("更新的測試團長");
  await page.getByRole("button", { name: "儲存顯示名稱" }).click();
  await expect(page.getByRole("status")).toHaveText("個人資料已儲存。");
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page.getByRole("heading", { name: "登入團購好朋友" })).toBeVisible();
  await page.goto("/groups/unowned-test-group");
  await expect(page.getByRole("button", { name: "前往登入" })).toBeVisible();
  await page.getByRole("button", { name: "前往登入" }).click();
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼", { exact: true }).fill("wrong-emulator-password");
  await page.getByRole("button", { name: "Email／密碼登入" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "auth/wrong-password" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "登入團購好朋友" })).toBeVisible();
  await page.getByLabel("密碼", { exact: true }).fill(testPassword);
  await page.getByRole("button", { name: "Email／密碼登入" }).click();
  await expect(page.getByRole("heading", { name: "早安，更新的測試團長" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "早安，更新的測試團長" })).toBeVisible();
  await page.getByRole("button", { name: "登出" }).click();
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼", { exact: true }).fill(testPassword);
  await page.getByRole("button", { name: "註冊新帳號" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "email-already-in-use" })).toBeVisible();
});
