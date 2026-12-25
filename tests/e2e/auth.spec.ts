import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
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

test("US-01 AC01/AC04: Google emulator popup cancellation and retry", async ({ page }) => {
  await page.goto("/");
  const google = page.getByRole("button", { name: "使用 Google 登入" });
  await expect(google).toBeVisible();
  const [cancelled] = await Promise.all([page.waitForEvent("popup"), google.click()]);
  await cancelled.waitForURL(/127\.0\.0\.1:9099/);
  await cancelled.close();
  await expect(page.getByRole("alert").filter({ hasText: "auth/popup-closed-by-user" })).toBeVisible();
  await expect(google).toBeEnabled();

  const [popup] = await Promise.all([page.waitForEvent("popup"), google.click()]);
  await popup.waitForURL(/127\.0\.0\.1:9099/);
  await popup.getByRole("button", { name: "Add new account" }).click();
  await popup.locator("#email-input").fill(`google-${randomUUID()}@example.test`);
  await popup.locator("#display-name-input").fill("Google 隔離測試團長");
  await popup.locator("#sign-in").click();
  await expect(page.getByRole("heading", { name: "我的團購" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "早安，Google 隔離測試團長" })).toBeVisible();
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page.getByRole("heading", { name: "登入團購好朋友" })).toBeVisible();
});
