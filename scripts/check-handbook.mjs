import { chromium } from "@playwright/test";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = resolve(process.argv[2] ?? "../期末驗收_互動檢查表.html");
const candidates = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean).map((root) => join(root, "Google", "Chrome", "Application", "chrome.exe"))];
const executablePath = candidates.find((candidate) => candidate && existsSync(candidate));
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ acceptDownloads: true });
mkdirSync("reports", { recursive: true });
try {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pathToFileURL(source).href);
  const checkboxes = page.locator('input[type=checkbox]');
  if (await checkboxes.count() !== 178) throw new Error("Historical checkboxes missing");
  if (await page.locator("#current-ac tbody tr").count() !== 84) throw new Error("Latest AC rows missing");
  const original = await checkboxes.first().isChecked();
  await checkboxes.first().setChecked(!original);
  if ((await checkboxes.first().isChecked()) === original) throw new Error("Checkbox interaction failed");
  const memo = "驗收下載測試：繁中、引號「」與 & 符號";
  await page.locator("textarea").first().fill(memo);
  await page.reload();
  if ((await checkboxes.first().isChecked()) === original || await page.locator("textarea").first().inputValue() !== memo) {
    throw new Error("Local persistence failed after reload");
  }
  await page.locator("#ac-filter").selectOption("PASS");
  if (await page.locator('#current-ac tbody tr:not(.filtered-out)').count() !== 36) throw new Error("AC filter does not match the matrix");
  await page.locator("#check-query").fill("本輪實作與驗收證據");
  if (!await page.locator("#p29").isVisible() || await page.locator("#p01").isVisible()) throw new Error("Search filter failed");
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#save").click();
  const downloaded = await downloadPromise;
  const exported = resolve("reports/handbook-test-export.html");
  await downloaded.saveAs(exported);
  const other = await browser.newContext();
  try {
    const reopened = await other.newPage();
    reopened.on("pageerror", (error) => errors.push(error.message));
    await reopened.goto(pathToFileURL(exported).href);
    if ((await reopened.locator('input[type=checkbox]').first().isChecked()) === original || await reopened.locator("textarea").first().inputValue() !== memo) throw new Error("Downloaded form lost manual values");
    if (await reopened.locator("#toc a[href='#p29']").count() !== 1) throw new Error("Duplicate chapter navigation");
  } finally { await other.close(); }
  await page.locator("#check-query").fill("");
  await page.locator("#ac-filter").selectOption("all");
  const pdf = resolve("reports/handbook-preview.pdf");
  await page.pdf({ path: pdf, printBackground: true, preferCSSPageSize: true });
  if (readFileSync(pdf).subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid print PDF");
  if (errors.length) throw new Error(`Browser errors: ${errors.join(", ")}`);
  console.log("PASS: 178 checkboxes, 84 AC rows, checkbox toggle, memo, reload, search, AC filter, export, reopened values, navigation and print PDF");
  console.log(pdf);
} finally {
  await context.close();
  await browser.close();
}
