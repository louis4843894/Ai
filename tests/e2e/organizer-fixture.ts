import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export const testPassword = "emulator-test-password";

export async function registerOrganizer(page: Page, name: string) {
  const email = `organizer-${randomUUID()}@example.test`;
  await page.goto("/");
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼", { exact: true }).fill(testPassword);
  await page.getByLabel("顯示名稱（註冊時使用）").fill(name);
  await page.getByRole("button", { name: "註冊新帳號" }).click();
  await expect(page.getByRole("heading", { name: "我的團購" })).toBeVisible();
  return email;
}
