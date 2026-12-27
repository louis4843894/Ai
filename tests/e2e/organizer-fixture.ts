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

/** Makes the browser see a denied write. Returns a function that restores real writes. */
export async function rejectWrites(page: Page) {
  const commit = (url: URL) => url.origin === "http://127.0.0.1:8080" && url.pathname.endsWith("/documents:commit");
  await page.route(commit, (route) => route.request().method() === "POST" ? route.fulfill({
    status: 403,
    headers: { "access-control-allow-origin": "http://127.0.0.1:3100", "access-control-allow-credentials": "true" },
    json: { error: { code: 403, status: "PERMISSION_DENIED", message: "Isolated write failure" } },
  }) : route.continue());
  return () => page.unroute(commit);
}
