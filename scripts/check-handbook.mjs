import { chromium } from "@playwright/test";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve, basename, dirname, extname } from "node:path";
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
  const checkboxCount = await checkboxes.count();
  if (checkboxCount < 178) throw new Error("Historical checkboxes missing");
  if (await page.locator("#current-ac tbody tr").count() !== 84) throw new Error("Latest AC rows missing");
  const originalMemo = await page.locator("textarea").first().inputValue();
  const backup = process.argv[3]
    ? resolve(process.argv[3])
    : join(dirname(source), `${basename(source, extname(source))}_本輪前備份.html`);
  if (process.argv[3] && !existsSync(backup)) throw new Error("Explicit handbook backup required for comparison");
  if (existsSync(backup)) {
    const previous = await context.newPage();
    await previous.goto(pathToFileURL(backup).href);
    const embedded = (target) => target.evaluate(() => ({
      checks: Array.from(document.querySelectorAll('input[type=checkbox]')).map((box) => [box.id, box.defaultChecked]),
      notes: Array.from(document.querySelectorAll('textarea')).map((area) => area.defaultValue),
    }));
    if (JSON.stringify(await embedded(previous)) !== JSON.stringify(await embedded(page))) throw new Error("Original embedded manual records changed");
    await previous.close();
  }
  const original = await checkboxes.first().isChecked();
  const finalOriginal = await checkboxes.last().isChecked();
  await checkboxes.first().setChecked(!original);
  await checkboxes.last().setChecked(!finalOriginal);
  if ((await checkboxes.first().isChecked()) === original) throw new Error("Checkbox interaction failed");
  const memo = "驗收下載測試：繁中、引號「」與 & 符號";
  await page.locator("textarea").first().fill(memo);
  await page.reload();
  if ((await checkboxes.first().isChecked()) === original || (await checkboxes.last().isChecked()) === finalOriginal || await page.locator("textarea").first().inputValue() !== memo) {
    throw new Error("Local persistence failed after reload");
  }
  const checked = await page.locator('input[type=checkbox]:checked').count();
  if (await page.locator("#stats").textContent() !== `已核對 ${checked} / ${checkboxCount} 項`) throw new Error("Incorrect progress text");
  const progress = await page.locator("#bar").evaluate((element) => ({ max: element.max, value: element.value }));
  if (progress.max !== checkboxCount || progress.value !== checked) throw new Error("Incorrect progress bar");
  const passCount = await page.locator('#current-ac tbody tr[data-ac-status="PASS"]').count();
  await page.locator("#ac-filter").selectOption("PASS");
  if (await page.locator('#current-ac tbody tr:not(.filtered-out)').count() !== passCount) throw new Error("AC filter does not match the matrix");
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
    if ((await reopened.locator('input[type=checkbox]').first().isChecked()) === original || (await reopened.locator('input[type=checkbox]').last().isChecked()) === finalOriginal || await reopened.locator("textarea").first().inputValue() !== memo) throw new Error("Downloaded form lost manual values");
    if (await reopened.locator("#toc a[href='#p29']").count() !== 1) throw new Error("Duplicate chapter navigation");
    if (await reopened.locator("#current-ac tbody tr").count() !== 84 || await reopened.locator('input[type=checkbox]').count() !== checkboxCount) throw new Error("Export lost AC rows or manual checkboxes");
  } finally { await other.close(); }
  await page.locator("#check-query").fill("");
  await page.locator("#ac-filter").selectOption("all");
  await checkboxes.first().setChecked(original);
  await checkboxes.last().setChecked(finalOriginal);
  await page.locator("textarea").first().fill(originalMemo);
  const pdf = resolve("reports/handbook-preview.pdf");
  await page.pdf({ path: pdf, printBackground: true, preferCSSPageSize: true });
  const pdfBytes = readFileSync(pdf);
  if (pdfBytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid print PDF");
  const pages = (pdfBytes.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
  if (!pages) throw new Error("No PDF pages were produced");
  if (errors.length) throw new Error(`Browser errors: ${errors.join(", ")}`);
  console.log(`PASS: ${checkboxCount} preserved checkboxes, 84 AC rows, checkbox toggle, progress, memo, reload, search, AC filter, export, reopened values, navigation and print PDF`);
  console.log(`${pdf} (${pages} pages)`);
} finally {
  await context.close();
  await browser.close();
}
