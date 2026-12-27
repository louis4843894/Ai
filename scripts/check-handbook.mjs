import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, basename, dirname, extname, sep } from "node:path";
import { pathToFileURL } from "node:url";

const source = resolve(process.argv[2] ?? "../期末驗收_互動檢查表.html");
const reports = source.startsWith(resolve("reports") + sep) ? dirname(source) : resolve("reports");
const exported = join(reports, "handbook-test-export.html");
if (source === exported) throw new Error("Use a separate source file for handbook export tests");
const evidenceKeys = ["US-01-AC01", "US-03-AC01"].flatMap((id) =>
  ["date", "environment", "version", "steps", "expected", "actual", "proof", "status"].map((key) => `${id}-${key}`));
const sample = Object.fromEntries(evidenceKeys.map((id) => [id, `\n測試 ${id}\n繁中「」 & <文字> </textarea> "$&" '$$'`]));
const records = (page, embedded = false) => page.evaluate((embedded) => ({
  checks: Array.from(document.querySelectorAll('input[type=checkbox]')).map((box) => [box.id, embedded ? box.defaultChecked : box.checked]),
  notes: Array.from(document.querySelectorAll('textarea:not([data-evidence])')).map((area) => embedded ? area.defaultValue : area.value),
  evidence: Object.fromEntries(Array.from(document.querySelectorAll('textarea[data-evidence]')).map((area) =>
    [area.dataset.evidence, embedded ? area.defaultValue : area.value])),
}), embedded);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const candidates = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean).map((root) => join(root, "Google", "Chrome", "Application", "chrome.exe"))];
const executablePath = candidates.find((candidate) => candidate && existsSync(candidate));
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ acceptDownloads: true });
mkdirSync(reports, { recursive: true });
try {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pathToFileURL(source).href);
  const checkboxes = page.locator('input[type=checkbox]');
  const checkboxCount = await checkboxes.count();
  if (checkboxCount !== 178) throw new Error("Historical checkbox count changed");
  if (await page.locator("#current-ac tbody tr").count() !== 84) throw new Error("Latest AC rows missing");
  const initial = await records(page);
  const notes = page.locator("textarea:not([data-evidence])");
  if (initial.notes.length !== 40 || !equal(Object.keys(initial.evidence), evidenceKeys)
      || !equal(await page.locator("textarea").evaluateAll((areas) => areas.slice(40).map((area) => area.id)), evidenceKeys)) {
    throw new Error("Manual evidence IDs or historical memo indices changed");
  }
  const backup = process.argv[3]
    ? resolve(process.argv[3])
    : join(dirname(source), `${basename(source, extname(source))}_本輪前備份.html`);
  if (process.argv[3] && !existsSync(backup)) throw new Error("Explicit handbook backup required for comparison");
  if (existsSync(backup)) {
    const previous = await context.newPage();
    await previous.goto(pathToFileURL(backup).href);
    const before = await records(previous, true);
    const after = await records(page, true);
    if (!equal(before.checks, after.checks) || !equal(before.notes, after.notes)
        || Object.entries(before.evidence).some(([id, value]) => after.evidence[id] !== value)) {
      throw new Error("Original embedded manual records changed");
    }
    await previous.close();
  }
  const original = await checkboxes.first().isChecked();
  const finalOriginal = await checkboxes.last().isChecked();
  await checkboxes.first().setChecked(!original);
  await checkboxes.last().setChecked(!finalOriginal);
  if ((await checkboxes.first().isChecked()) === original) throw new Error("Checkbox interaction failed");
  const memo = "驗收下載測試：繁中、引號「」與 & 符號";
  await notes.first().fill(memo);
  await notes.last().fill("原備註末欄");
  // Simulate a pre-upgrade browser with only checked and notes stored.
  await page.evaluate(() => {
    const key = "group-buy-acceptance-v1:" + location.pathname;
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.evidence;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  if ((await checkboxes.first().isChecked()) === original || (await checkboxes.last().isChecked()) === finalOriginal
      || await notes.first().inputValue() !== memo || await notes.last().inputValue() !== "原備註末欄"
      || !equal((await records(page)).evidence, initial.evidence)) {
    throw new Error("Pre-upgrade local persistence or embedded evidence failed after reload");
  }
  for (const [id, value] of Object.entries(sample)) await page.locator("#" + id).fill(value);
  const filled = await records(page);
  if (!equal(filled.evidence, sample)) throw new Error("Manual evidence fields not writable");
  await page.reload();
  if (!equal(await records(page), filled)) throw new Error("Local persistence lost manual records");
  const newFolder = mkdtempSync(join(reports, "handbook-moved-"));
  try {
    const copy = join(newFolder, basename(source));
    copyFileSync(source, copy);
    const moved = await context.newPage();
    await moved.goto(pathToFileURL(copy).href);
    if (!equal(await records(moved), filled)) throw new Error("Moving the file to another folder lost manual records");
    await moved.close();
  } finally { rmSync(newFolder, { recursive: true }); }
  await page.emulateMedia({ media: "print" });
  const printed = page.locator("#manual-evidence .paper:visible");
  if (!equal(await printed.allTextContents(), Object.values(sample))) {
    throw new Error("Print preview omits manual evidence");
  }
  await page.emulateMedia({ media: null });
  const checked = await page.locator('input[type=checkbox]:checked').count();
  if (await page.locator("#stats").textContent() !== `已核對 ${checked} / ${checkboxCount} 項`) throw new Error("Incorrect progress text");
  const progress = await page.locator("#bar").evaluate((element) => ({ max: element.max, value: element.value }));
  if (progress.max !== checkboxCount || progress.value !== checked) throw new Error("Incorrect progress bar");
  const passCount = await page.locator('#current-ac tbody tr[data-ac-status="PASS"]').count();
  await page.locator("#ac-filter").selectOption("PASS");
  if (await page.locator('#current-ac tbody tr:not(.filtered-out)').count() !== passCount) throw new Error("AC filter does not match the matrix");
  await page.locator("#check-query").fill("本輪實作與驗收證據");
  if (!await page.locator("#p29").isVisible() || await page.locator("#p01").isVisible()) throw new Error("Search filter failed");
  const totals = await page.locator("#progress-overview table").nth(1).locator("tbody tr td:nth-child(2)").allTextContents();
  const [done, all] = [0, 1].map((index) => totals.reduce((sum, text) => sum + Number(text.split("/")[index]), 0));
  if (totals.length !== 13 || done !== passCount || all !== 84) throw new Error("Progress overview does not match the matrix");
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#save").click();
  const downloaded = await downloadPromise;
  await downloaded.saveAs(exported);
  const other = await browser.newContext();
  try {
    const reopened = await other.newPage();
    reopened.on("pageerror", (error) => errors.push(error.message));
    await reopened.goto(pathToFileURL(exported).href);
    if (!equal(await records(reopened), filled)) throw new Error("Downloaded form lost manual values");
    const [commit, pr, run] = await reopened.locator("#p29").evaluate((section) =>
      ["/commit/", "/pull/", "/actions/runs/"].map((part) => section.querySelector(`a[href*="${part}"]`)?.href.split(part)[1] ?? ""));
    const refresh = () => execFileSync(process.execPath, ["scripts/update-checklist.mjs", exported, commit, pr, run]);
    refresh();
    const once = readFileSync(exported);
    refresh();
    if (!once.equals(readFileSync(exported))) throw new Error("Repeated checklist generation changed the exported form");
    await reopened.reload();
    if (!equal(await records(reopened, true), filled) || !equal(await records(reopened), filled)) {
      throw new Error("Regeneration lost embedded manual records");
    }
    if (await reopened.locator("#toc a[href='#p29']").count() !== 1) throw new Error("Duplicate chapter navigation");
    if (await reopened.locator("#current-ac tbody tr").count() !== 84 || await reopened.locator('input[type=checkbox]').count() !== checkboxCount) throw new Error("Export lost AC rows or manual checkboxes");
  } finally { await other.close(); }
  await page.locator("#check-query").fill("");
  await page.locator("#ac-filter").selectOption("all");
  await checkboxes.first().setChecked(original);
  await checkboxes.last().setChecked(finalOriginal);
  await notes.first().fill(initial.notes[0]);
  await notes.last().fill(initial.notes.at(-1));
  for (const [id, value] of Object.entries(initial.evidence)) await page.locator("#" + id).fill(value);
  if (!equal(await records(page), initial)) throw new Error("Temporary answers leaked into the final preview");
  await page.emulateMedia({ media: "print" });
  if (await page.locator("#stats").isVisible() || await printed.count() !== evidenceKeys.length) {
    throw new Error("Print styles did not hide navigation or render all evidence fields");
  }
  const pdf = join(reports, "handbook-preview.pdf");
  await page.pdf({ path: pdf, printBackground: true, preferCSSPageSize: true });
  const pdfBytes = readFileSync(pdf);
  if (pdfBytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid print PDF");
  const pages = (pdfBytes.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
  if (!pages) throw new Error("No PDF pages were produced");
  if (errors.length) throw new Error(`Browser errors: ${errors.join(", ")}`);
  console.log(`PASS: ${checkboxCount} preserved checkboxes, 40 memos, 16 evidence fields, 84 AC rows, progress, legacy storage, reload, moved file, search, AC filter, export, reopened values, repeat generation, navigation and print PDF`);
  console.log(`${pdf} (${pages} pages)`);
} finally {
  await context.close();
  await browser.close();
}
